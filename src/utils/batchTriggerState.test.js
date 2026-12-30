import {
  batchTriggerState,
  isFailedProcessingBatch,
  isValidationFailedBatch,
  validationFailedMessage,
  batchStatusLabel,
  batchStatusColor,
  FAILED_BATCH_EXPLANATION,
  VALIDATION_FAILED_EXPLANATION,
} from "./batchTriggerState";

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

test("a validation-failed batch cannot be triggered; the message says nothing was posted and gives the reason without its code", () => {
  const batch = { batchStatus: "validation_failed", processingFailureReason: "BATCH_PAYMENT_IDS_INVALID: payment 2 repeats the id of payment 1" };
  const st = batchTriggerState(batch);
  expect(st.disabled).toBe(true);
  expect(st.label).toBe("Validation Failed");
  expect(st.explanation).toBe(`${VALIDATION_FAILED_EXPLANATION} Reason: payment 2 repeats the id of payment 1.`);
  expect(st.explanation).toMatch(/nothing reached the ledger/);
  expect(st.explanation).not.toMatch(/BATCH_PAYMENT_IDS_INVALID/);
  expect(isValidationFailedBatch({ batchStatus: " Validation_Failed " })).toBe(true);
  expect(isFailedProcessingBatch(batch)).toBe(false);
  expect(validationFailedMessage({ batchStatus: "validation_failed" })).toBe(VALIDATION_FAILED_EXPLANATION);
});

test("a status the backend would not queue (anything but pending) is not offered for processing", () => {
  expect(batchTriggerState({ batchStatus: "queued_v2" })).toEqual({ disabled: true, label: "queued_v2", explanation: null });
  expect(batchTriggerState({ batchStatus: " Pending " }).disabled).toBe(false);
  expect(batchTriggerState({ batchStatus: "" }).disabled).toBe(false);
});

test("shared status labels and colours (finance batch lists and the batch summary)", () => {
  expect([["processed", "Completed", "success"], ["processing_in_progress", "In Progress", "processing"], ["queued", "Queued", "processing"], ["failed", "Failed", "error"], ["validation_failed", "Validation Failed", "warning"], ["pending", "pending", "default"], ["", "-", "default"], [null, "-", "default"]]
    .map(([s]) => [s, batchStatusLabel(s), batchStatusColor(s)]))
    .toEqual([["processed", "Completed", "success"], ["processing_in_progress", "In Progress", "processing"], ["queued", "Queued", "processing"], ["failed", "Failed", "error"], ["validation_failed", "Validation Failed", "warning"], ["pending", "pending", "default"], ["", "-", "default"], [null, "-", "default"]]);
  expect(batchStatusColor("processing")).toBe("processing");
});
