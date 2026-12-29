// Trigger Batch on the batch summary page (P0 containment, owner 2026-12-29).
// A batch whose processing failed may already have some of its payments in the ledger, and the backend
// refuses to process it again (409 BATCH_PROCESSING_FAILED). The button is disabled for it, with the
// reason shown, so the screen no longer offers a second posting.

const QUEUED_OR_DONE = ["queued", "processing", "processing_in_progress", "processed"];

export const FAILED_BATCH_EXPLANATION =
  "Processing of this batch failed part-way, so some of its payments may already be posted to the ledger. It cannot be processed again. Ask finance to review the batch's ledger entries.";

const normalise = (status) => String(status ?? "").trim().toLowerCase();

/** True when the batch's processing failed (status "failed", or the backend's permanent marker). */
export function isFailedProcessingBatch(batch) {
  return batch?.processingFailedAt != null || normalise(batch?.batchStatus) === "failed";
}

/**
 * What the Trigger Batch button shows for a batch:
 * { disabled, label, explanation } (explanation only for a failed batch).
 */
export function batchTriggerState(batch) {
  if (isFailedProcessingBatch(batch)) {
    return { disabled: true, label: "Processing Failed", explanation: FAILED_BATCH_EXPLANATION };
  }
  if (batch?.batchStatus != null && QUEUED_OR_DONE.includes(normalise(batch.batchStatus))) {
    return { disabled: true, label: "Batch Queued", explanation: null };
  }
  return { disabled: false, label: "Trigger Batch", explanation: null };
}
