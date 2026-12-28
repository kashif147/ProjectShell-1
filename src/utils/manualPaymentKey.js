/**
 * Manual Payment Entry idempotency key (P0 fix, 2026-12-28): one kept key per batch, with the
 * rules and limitations of utils/pendingOperationKey. account-service adds at most one payment per
 * key (POST /batch-details/add-profile, `idempotencyKey` in the body).
 */
import { isUncertainOutcome, keyOutcomeOf, pendingOperationKey } from "./pendingOperationKey";

export { isUncertainOutcome };

const storageKey = (batchId) => `ps.manualPaymentEntry.pendingKey.${batchId}`;

export function pendingEntryKey(batchId) {
  return {
    ...pendingOperationKey(storageKey(batchId)),
    describeFailure(error) {
      const code = error?.response?.data?.code;
      if (code === "IDEMPOTENCY_KEY_REUSED") {
        const done = keyOutcomeOf(error);
        if (done?.applied) {
          // the earlier, uncertain submission was added: say what it was; the key is now released
          const amount = Number.isSafeInteger(done.amountCents) ? ` of €${(done.amountCents / 100).toFixed(2)}` : "";
          const member = done.membershipNumber ? ` for member ${done.membershipNumber}` : "";
          return `Your earlier submission was already added: a payment${amount}${member}. Nothing new was added. Check the batch's payments; to add this as a separate payment, submit again.`;
        }
        if (done?.released) {
          // the earlier, uncertain submission was never added and its key is retired
          return "Your earlier submission was not added. Nothing was added now either; submit again to add this payment.";
        }
        return "An earlier submission's outcome is still being confirmed. Nothing was added; wait a few minutes and submit again.";
      }
      if (isUncertainOutcome(error)) {
        return "The outcome of this submission is unknown. Submitting it again will not add the payment twice; check the batch's payments if in doubt.";
      }
      return error?.response?.data?.message || "Failed to add payment entry";
    },
  };
}
