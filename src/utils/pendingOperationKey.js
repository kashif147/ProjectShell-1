/**
 * Idempotency key for a financial submission whose outcome may be uncertain (P0 fixes, 2026-12-28).
 * account-service performs at most one operation per key; this module decides when the CRM reuses a
 * key and when it makes a new one. Used by Manual Payment Entry (utils/manualPaymentKey) and Create
 * Batch Payment.
 *
 * - The key is saved under `storageKey` (this tab's sessionStorage) before the request is sent.
 * - The outcome is UNCERTAIN when there is no response (network failure, timeout), a 5xx or a 408:
 *   the operation may have been applied. The key is KEPT, whatever is typed next, so submitting
 *   again either replays the stored result (same details) or is refused with 409
 *   IDEMPOTENCY_KEY_REUSED (changed details) - it can never apply the operation twice. Kept across a
 *   refresh and reopening the form, in the same tab.
 * - A NEW key is used only after a success or a definite refusal (any other 4xx: nothing was
 *   applied), so a genuinely new operation, even with identical details, is a new operation.
 *
 * Limitations: the key is per browser tab, so another tab, browser or device, or a cleared session,
 * starts with a new key and the server cannot tell it from a new operation. A 409 also clears the
 * key: after an uncertain outcome, a submission with other details (409) followed by the original
 * details again gets a new key. In both cases the user is told to check the existing records first.
 */
import { newOperationKey } from "./applicationDecisionRequest";

const KEY_RE = /^[A-Za-z0-9._:-]{8,128}$/;

function read(storageKey) {
  try {
    const v = window.sessionStorage.getItem(storageKey);
    return v && KEY_RE.test(v) ? v : null;
  } catch {
    return null;
  }
}
function write(storageKey, key) {
  try {
    if (key) window.sessionStorage.setItem(storageKey, key);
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

export function pendingOperationKey(storageKey) {
  return {
    /** The key to send: the pending key if an earlier outcome is uncertain, else a new one. */
    take() {
      const key = read(storageKey) || newOperationKey();
      write(storageKey, key);
      return key;
    },
    /** After the request: forget the key on success or a definite refusal, keep it otherwise. */
    settle(error) {
      if (!error || !isUncertainOutcome(error)) write(storageKey, null);
    },
  };
}
