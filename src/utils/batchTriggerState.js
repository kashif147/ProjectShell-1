// Trigger Batch on the batch summary page (P0 containment, owner 2026-12-29).
// A batch whose processing failed may already have some of its payments in the ledger, and the backend
// refuses to process it again (409 BATCH_PROCESSING_FAILED). The button is disabled for it, with the
// reason shown, so the screen no longer offers a second posting.

const QUEUED_OR_DONE = ["queued", "processing", "processing_in_progress", "processed"];

export const FAILED_BATCH_EXPLANATION =
  "Processing of this batch failed part-way, so some of its payments may already be posted to the ledger. It cannot be processed again. Ask finance to review the batch's ledger entries.";

export const VALIDATION_FAILED_EXPLANATION =
  "This batch failed validation before any payment was posted, so nothing reached the ledger. It cannot be processed as it is. Finance can reset it to pending (Batch actions, Reset to pending) to correct or delete it.";

const normalise = (status) => String(status ?? "").trim().toLowerCase();

/** True when the batch was refused before posting started (backend status "validation_failed"). */
export function isValidationFailedBatch(batch) {
  return normalise(batch?.batchStatus) === "validation_failed";
}

// The backend's reason reads "<CODE>: <text>"; the code is for logs, the text is for people.
function validationReasonText(batch) {
  const raw = String(batch?.processingFailureReason ?? "").trim();
  return raw.replace(/^[A-Z][A-Z0-9_]+:\s*/, "");
}

/** The validation message shown for a validation-failed batch (reason included when the API sends it). */
export function validationFailedMessage(batch) {
  const reason = validationReasonText(batch);
  return reason ? `${VALIDATION_FAILED_EXPLANATION} Reason: ${reason}.` : VALIDATION_FAILED_EXPLANATION;
}

/** Status label shared by the finance batch lists and the batch summary. */
export function batchStatusLabel(status) {
  const n = normalise(status);
  if (n === "processed") return "Completed";
  if (n === "processing_in_progress") return "In Progress";
  if (n === "queued") return "Queued";
  if (n === "failed") return "Failed";
  if (n === "validation_failed") return "Validation Failed";
  if (!n) return "-";
  return String(status);
}

/** Tag colour for a batch status. */
export function batchStatusColor(status) {
  const n = normalise(status);
  if (n === "failed") return "error";
  if (n === "validation_failed") return "warning";
  if (n === "processed") return "success";
  if (n === "queued" || n === "processing" || n === "processing_in_progress") return "processing";
  return "default";
}

/** True when the batch's processing failed (status "failed", or the backend's permanent marker). */
export function isFailedProcessingBatch(batch) {
  return batch?.processingFailedAt != null || normalise(batch?.batchStatus) === "failed";
}

/**
 * What the Trigger Batch button shows for a batch:
 * { disabled, label, explanation } (explanation only for a failed or validation-failed batch).
 */
export function batchTriggerState(batch) {
  if (isFailedProcessingBatch(batch)) {
    return { disabled: true, label: "Processing Failed", explanation: FAILED_BATCH_EXPLANATION };
  }
  if (isValidationFailedBatch(batch)) {
    return { disabled: true, label: "Validation Failed", explanation: validationFailedMessage(batch) };
  }
  if (batch?.batchStatus != null && QUEUED_OR_DONE.includes(normalise(batch.batchStatus))) {
    return { disabled: true, label: "Batch Queued", explanation: null };
  }
  // the backend queues only a pending batch (409 BATCH_NOT_PENDING otherwise)
  if (batch?.batchStatus != null && normalise(batch.batchStatus) !== "" && normalise(batch.batchStatus) !== "pending") {
    return { disabled: true, label: batchStatusLabel(batch.batchStatus), explanation: null };
  }
  return { disabled: false, label: "Trigger Batch", explanation: null };
}
