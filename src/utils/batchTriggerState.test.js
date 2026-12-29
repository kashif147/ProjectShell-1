import { batchTriggerState, isFailedProcessingBatch, FAILED_BATCH_EXPLANATION } from "./batchTriggerState";

test("a failed batch, in any case or spacing, cannot be triggered and says why", () => {
  for (const batchStatus of ["failed", "Failed", " FAILED "]) {
    expect(batchTriggerState({ batchStatus })).toEqual({
      disabled: true,
      label: "Processing Failed",
      explanation: FAILED_BATCH_EXPLANATION,
    });
  }
  expect(FAILED_BATCH_EXPLANATION).toMatch(/may already be posted/);
});

test("the backend's permanent marker disables it whatever the status says", () => {
  expect(batchTriggerState({ batchStatus: "pending", processingFailedAt: "2026-03-01T10:00:00.000Z" }).disabled).toBe(true);
  expect(isFailedProcessingBatch({ batchStatus: "queued", processingFailedAt: "2026-03-01T10:00:00.000Z" })).toBe(true);
});

test("queued, processing and processed batches stay disabled as before", () => {
  for (const batchStatus of ["queued", "processing", "processing_in_progress", "processed", " Processed "]) {
    expect(batchTriggerState({ batchStatus })).toEqual({ disabled: true, label: "Batch Queued", explanation: null });
  }
});

test("a pending batch, or one without a status, can still be triggered", () => {
  for (const batch of [{ batchStatus: "pending" }, { batchStatus: null }, {}, null, undefined]) {
    expect(batchTriggerState(batch)).toEqual({ disabled: false, label: "Trigger Batch", explanation: null });
  }
  expect(batchTriggerState({ batchStatus: "pending", processingFailedAt: null }).disabled).toBe(false);
});
