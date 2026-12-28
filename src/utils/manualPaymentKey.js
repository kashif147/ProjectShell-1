/**
 * Manual Payment Entry idempotency key (P0 fix, 2026-12-28): one pending key per batch, with the
 * rules and limitations of utils/pendingOperationKey. account-service adds at most one payment per
 * key (POST /batch-details/add-profile, `idempotencyKey` in the body).
 */
import { isUncertainOutcome, pendingOperationKey } from "./pendingOperationKey";

export { isUncertainOutcome };

const storageKey = (batchId) => `ps.manualPaymentEntry.pendingKey.${batchId}`;

export function pendingEntryKey(batchId) {
  return {
    ...pendingOperationKey(storageKey(batchId)),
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
