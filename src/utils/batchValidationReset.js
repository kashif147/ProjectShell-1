// Controlled reset of a validation-failed batch (owner, 2026-12-29). The account-service resets a batch
// refused before posting back to pending only after it has positively established that nothing was posted
// (POST /batch-details/reset-validation/:id {reason}); when that cannot be confirmed nothing changes, and when
// traces of a posting are found it freezes the batch for reconciliation instead. This module only validates the
// reason and turns each answer into what finance is told; the server makes every decision.

export const RESET_REASON_MIN = 3;
export const RESET_REASON_MAX = 500;

/** Why a reset reason is not acceptable (null when it is). Same bounds as the server. */
export function resetReasonError(reason) {
  const text = String(reason ?? "").trim();
  if (text.length < RESET_REASON_MIN) return `Enter a reason of at least ${RESET_REASON_MIN} characters.`;
  if (text.length > RESET_REASON_MAX) return `The reason can be at most ${RESET_REASON_MAX} characters.`;
  return null;
}

/**
 * The outcome of a reset request, from the server's answer:
 * { ok, refresh, level: "success" | "warning" | "error", text }.
 * `refresh` is true when the batch's state changed or may have changed, so the page should reload it.
 */
export function resetOutcome({ status, code, message } = {}) {
  if (status >= 200 && status < 300) {
    return { ok: true, refresh: true, level: "success", text: "Batch reset to pending. It can now be corrected or deleted." };
  }
  if (code === "BATCH_INTEGRITY_FAILURE") {
    return {
      ok: false,
      refresh: true,
      level: "error",
      text: "Reset refused: ledger traces were found for this batch, so it has been frozen for finance reconciliation.",
    };
  }
  if (code === "BATCH_RESET_UNCERTAIN" || code === "LEDGER_INTEGRITY_UNCONFIRMED" || code === "LEDGER_TRANSACTIONS_UNAVAILABLE") {
    return {
      ok: false,
      refresh: false,
      level: "warning",
      text: "The system could not confirm that nothing was posted for this batch, so nothing was changed. Try again later.",
    };
  }
  if (code === "BATCH_NOT_VALIDATION_FAILED" || code === "BATCH_CHANGED" || code === "BATCH_PROCESSING_FAILED") {
    return { ok: false, refresh: true, level: "warning", text: "The batch has changed since it was loaded; its current state is shown." };
  }
  if (code === "RESET_REASON_REQUIRED") {
    return { ok: false, refresh: false, level: "error", text: `Enter a reason of ${RESET_REASON_MIN} to ${RESET_REASON_MAX} characters.` };
  }
  if (status === 403) {
    return { ok: false, refresh: false, level: "error", text: "You do not have permission to reset this batch." };
  }
  return { ok: false, refresh: false, level: "error", text: message || "Failed to reset the batch." };
}

/** Sends the reset and returns its outcome. `post(url, body)` is the caller's HTTP client (axios-like). */
export async function resetValidationFailedBatch({ baseUrl, batchId, reason, post }) {
  const invalid = resetReasonError(reason);
  if (invalid) return { ok: false, refresh: false, level: "error", text: invalid };
  try {
    const res = await post(`${baseUrl}/batch-details/reset-validation/${batchId}`, { reason: String(reason).trim() });
    return resetOutcome({ status: res?.status ?? 200 });
  } catch (error) {
    const r = error?.response;
    // no answer at all: the reset may or may not have happened, so reload the batch rather than guess
    if (!r) return { ok: false, refresh: true, level: "warning", text: "No answer was received from the server; the batch's current state is shown." };
    return resetOutcome({ status: r.status, code: r.data?.code, message: r.data?.message });
  }
}
