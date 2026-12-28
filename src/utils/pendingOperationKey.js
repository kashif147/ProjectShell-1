/**
 * Idempotency key for a financial submission whose outcome may be uncertain (P0 fixes, 2026-12-28).
 * account-service performs at most one operation per key; this module decides when the CRM reuses a
 * key and when it makes a new one. Used by Manual Payment Entry (utils/manualPaymentKey) and Create
 * Batch Payment.
 *
 * - The key is saved under `storageKey` (this tab's sessionStorage) before the request is sent.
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
 * Limitations: the key is per browser tab, so another tab, browser or device, or a cleared session,
 * starts with a new key and the server cannot tell it from a new operation; the user is told to check
 * the existing records first (assessment: docs/ANTD_TO_TAILWIND_MIGRATION.md, key-retention risks).
 */
import { newOperationKey } from "./applicationDecisionRequest";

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

export function pendingOperationKey(storageKey) {
  return {
    /** The key to send: the kept key if there is one, else a new one. */
    take() {
      const entry = read(storageKey) || { key: newOperationKey(), uncertain: false };
      write(storageKey, entry);
      return entry.key;
    },
    /** True while a submission with the kept key has an unknown outcome. */
    isUncertain() {
      return read(storageKey)?.uncertain === true;
    },
    /**
     * Keep the key for the next submission although the request answered: the operation is not
     * complete (e.g. a batch created whose file import failed: submitting again finishes it).
     */
    keep() {
      const entry = read(storageKey);
      if (entry) write(storageKey, { key: entry.key, uncertain: true });
    },
    /** After the request: forget the key only once its own outcome is known. */
    settle(error) {
      const entry = read(storageKey);
      const known = keyOutcomeOf(error);
      if (!error || known?.applied === true || known?.released === true) return write(storageKey, null);
      if (isUncertainOutcome(error)) return write(storageKey, { key: entry?.key, uncertain: true });
      if (!entry?.uncertain) write(storageKey, null);
    },
  };
}
