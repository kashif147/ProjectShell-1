/**
 * Manual Payment Entry idempotency key (P0 fix, 2026-12-28). account-service adds at most one
 * payment per key (POST /batch-details/add-profile, `idempotencyKey` in the body); this module
 * decides when the CRM reuses a key and when it makes a new one.
 *
 * - The key is saved for the batch (this tab's sessionStorage) before the request is sent.
 * - The outcome is UNCERTAIN when there is no response (network failure, timeout), a 5xx or a 408:
 *   the payment may have been added. The key is KEPT, whatever is typed next, so submitting again
 *   either replays the stored result (same details) or is refused with 409 IDEMPOTENCY_KEY_REUSED
 *   (changed details) - it can never add a second payment. Kept across a refresh and reopening the
 *   drawer, in the same tab.
 * - A NEW key is used only after a success or a definite refusal (any other 4xx response: nothing
 *   was added), so a genuinely new payment, even with identical details, is a new payment.
 *
 * Limitation: the key is per browser tab. Another tab, browser or device, or a cleared session,
 * starts with a new key, and the server cannot tell such a submission from a new payment; after an
 * uncertain outcome, check the batch's payments before entering the payment elsewhere.
 */
import { newOperationKey } from "./applicationDecisionRequest";

const KEY_RE = /^[A-Za-z0-9._:-]{8,128}$/;
const storageKey = (batchId) => `ps.manualPaymentEntry.pendingKey.${batchId}`;

function read(batchId) {
  try {
    const v = window.sessionStorage.getItem(storageKey(batchId));
    return v && KEY_RE.test(v) ? v : null;
  } catch {
    return null;
  }
}
function write(batchId, key) {
  try {
    if (key) window.sessionStorage.setItem(storageKey(batchId), key);
    else window.sessionStorage.removeItem(storageKey(batchId));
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

export function pendingEntryKey(batchId) {
  let key = null;
  return {
    /** The key to send: the batch's pending key if an earlier outcome is uncertain, else a new one. */
    take() {
      key = read(batchId) || newOperationKey();
      write(batchId, key);
      return key;
    },
    /** After the request: forget the key on success or a definite refusal, keep it otherwise. */
    settle(error) {
      if (!error || !isUncertainOutcome(error)) write(batchId, null);
    },
    describeFailure(error) {
      const code = error?.response?.data?.code;
      if (code === "IDEMPOTENCY_KEY_REUSED") {
        return "An earlier submission for this batch may already have been added with different details. Check the batch's payments before submitting again.";
      }
      if (isUncertainOutcome(error)) {
        return "The outcome of this submission is unknown. Submitting it again will not add the payment twice; check the batch's payments if in doubt.";
      }
      return error?.response?.data?.message || "Failed to add payment entry";
    },
  };
}
