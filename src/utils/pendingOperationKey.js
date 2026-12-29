/**
 * Idempotency key for a financial submission whose outcome may be uncertain (P0 fixes, 2026-12-28).
 * account-service performs at most one operation per key; this module decides when the CRM reuses a
 * key and when it makes a new one. Used by Manual Payment Entry (utils/manualPaymentKey) and Create
 * Batch Payment.
 *
 * - The key is saved under `storageKey` in this tab's sessionStorage before the request is sent, so a
 *   refresh or reopening the drawer in this tab reuses it. A key in flight is never shared: two tabs
 *   entering different payments at the same time each have their own key.
 * - The outcome is UNCERTAIN when there is no response (network failure, timeout), a 5xx or a 408:
 *   the operation may have been applied. From then on the key is KEPT until a response establishes
 *   what that key itself did (P0 key retention, 2026-12-28):
 *     - a success (the operation sent with this key was applied, or replayed), or
 *     - a 409 whose `keyOutcome.applied` is true (an earlier submission with this key was applied;
 *       the API says what it was, see `keyOutcome`), or
 *     - a 409 whose `keyOutcome.released` is true (the earlier submission was never applied and the
 *       API has retired the key for good; Manual Payment Entry only).
 *   Any other answer (a 400 / 403 / 404 for changed details, a 409 without `keyOutcome.applied`) says
 *   nothing about the earlier submission, so the key is kept and sent again with whatever is
 *   submitted next: the API applies at most one operation per key, and releases a claimed key whose
 *   operation never happened (see account-service idempotency.md).
 * - A key that never had an uncertain outcome is replaced after any refusal (nothing was applied).
 * - A NEW key is therefore used only for a genuinely new operation, even with identical details.
 *
 * Shared recovery (Option A, owner 2026-12-29): an UNCERTAIN key is also kept in localStorage under
 * `<storageKey>:unresolved:v1:<tenantId>:<userId>` (tenant and user from the session token only), so
 * another tab or a restarted browser of the same user on this machine picks it up: a tab without a
 * key of its own adopts the oldest unresolved one. Only the key and when it became uncertain are
 * stored, never member or payment details. Every change is bound to the key this handle sent, so a
 * late answer in one tab never clears or changes another tab's key. Unresolved keys do not expire and
 * survive sign-out (they are scoped to the user). With no usable tenant or user nothing is shared.
 *
 * Limitations: another browser or device, a private window, or cleared site data starts with a new
 * key and the server cannot tell it from a new operation; the user is told to check the existing
 * records first (docs/ANTD_TO_TAILWIND_MIGRATION.md, key-retention risks).
 */
import { newOperationKey } from "./applicationDecisionRequest";
import { sessionTenantId, sessionUserId } from "./tenantStorage";

const KEY_RE = /^[A-Za-z0-9._:-]{8,128}$/;

function read(storageKey) {
  try {
    const v = window.sessionStorage.getItem(storageKey);
    if (!v) return null;
    if (KEY_RE.test(v)) return { key: v, uncertain: true }; // stored by the earlier version: kept only when uncertain
    const parsed = JSON.parse(v);
    return parsed && KEY_RE.test(parsed.key) ? { key: parsed.key, uncertain: parsed.uncertain === true } : null;
  } catch {
    return null;
  }
}
function write(storageKey, entry) {
  try {
    if (entry) window.sessionStorage.setItem(storageKey, JSON.stringify(entry));
    else window.sessionStorage.removeItem(storageKey);
  } catch {
    /* storage unavailable: the key still lives for this submission */
  }
}

/** True when the request may have been applied (no response, 5xx, 408). */
export function isUncertainOutcome(error) {
  const status = error?.response?.status;
  if (!error?.response) return true;
  return status >= 500 || status === 408;
}

/** The API's account of what an earlier submission with this key did (409 responses), or null. */
export function keyOutcomeOf(error) {
  return error?.response?.status === 409 ? error?.response?.data?.keyOutcome ?? null : null;
}

function sharedSlot(storageKey) {
  const tenantId = sessionTenantId();
  const userId = sessionUserId();
  return tenantId && userId ? `${storageKey}:unresolved:v1:${tenantId}:${userId}` : null;
}
function readShared(slot) {
  if (!slot) return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(slot) || "null");
    const keys = Array.isArray(parsed?.keys) ? parsed.keys : [];
    return keys
      .filter((e) => e && KEY_RE.test(e.key))
      .map((e) => ({ key: e.key, at: Number.isFinite(e.at) ? e.at : 0 }));
  } catch {
    return [];
  }
}
function writeShared(slot, keys) {
  if (!slot) return;
  try {
    if (keys.length) window.localStorage.setItem(slot, JSON.stringify({ keys }));
    else window.localStorage.removeItem(slot);
  } catch {
    /* storage unavailable: the key is still kept in this tab */
  }
}
function share(slot, key) {
  const keys = readShared(slot);
  if (key && !keys.some((e) => e.key === key)) writeShared(slot, [...keys, { key, at: Date.now() }]);
}
function unshare(slot, key) {
  const keys = readShared(slot);
  if (keys.some((e) => e.key === key)) writeShared(slot, keys.filter((e) => e.key !== key));
}

export function pendingOperationKey(storageKey) {
  const slot = sharedSlot(storageKey);
  let sent = null; // the key this handle sent: every later change is bound to it
  const forgetMine = () => {
    if (read(storageKey)?.key === sent) write(storageKey, null);
  };
  return {
    /** The key to send: this tab's kept key, else the oldest unresolved shared key, else a new one. */
    take() {
      let entry = read(storageKey);
      // an uncertain key this tab already held (e.g. kept before shared recovery existed) is shared too
      if (entry?.uncertain) share(slot, entry.key);
      if (!entry) {
        const shared = readShared(slot).sort((a, b) => a.at - b.at)[0];
        entry = shared ? { key: shared.key, uncertain: true } : { key: newOperationKey(), uncertain: false };
      }
      write(storageKey, entry);
      sent = entry.key;
      return entry.key;
    },
    /**
     * True while a submission's outcome is unknown: this tab's kept key, or (shared recovery) an
     * unresolved key of this user that the next take() would adopt.
     */
    isUncertain() {
      const mine = read(storageKey);
      if (mine) return mine.uncertain === true;
      return readShared(slot).length > 0;
    },
    /**
     * Keep the key for the next submission although the request answered: the operation is not
     * complete (e.g. a batch created whose file import failed: submitting again finishes it).
     */
    keep() {
      if (!sent) return;
      write(storageKey, { key: sent, uncertain: true });
      share(slot, sent);
    },
    /** After the request: forget the key only once its own outcome is known. */
    settle(error) {
      if (!sent) return;
      const known = keyOutcomeOf(error);
      if (!error || known?.applied === true || known?.released === true) {
        unshare(slot, sent);
        return forgetMine();
      }
      if (isUncertainOutcome(error)) {
        write(storageKey, { key: sent, uncertain: true });
        return share(slot, sent);
      }
      const mine = read(storageKey);
      const wasUncertain = (mine?.key === sent && mine.uncertain) || readShared(slot).some((e) => e.key === sent);
      if (!wasUncertain) forgetMine();
    },
  };
}
