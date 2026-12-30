import {
  resetReasonError,
  resetOutcome,
  resetValidationFailedBatch,
  RESET_REASON_MAX,
} from "./batchValidationReset";

const BASE = "https://account.example.test/api";

describe("reset reason", () => {
  test("3 to 500 characters after trimming, as the server checks", () => {
    expect(resetReasonError("")).toMatch(/at least 3/);
    expect(resetReasonError("  ab  ")).toMatch(/at least 3/);
    expect(resetReasonError("abc")).toBeNull();
    expect(resetReasonError("x".repeat(RESET_REASON_MAX))).toBeNull();
    expect(resetReasonError("x".repeat(RESET_REASON_MAX + 1))).toMatch(/at most 500/);
  });
});

describe("reset outcome per server answer", () => {
  test.each([
    [{ status: 200 }, true, true, "success", /reset to pending/],
    [{ status: 409, code: "BATCH_INTEGRITY_FAILURE" }, false, true, "error", /frozen for finance reconciliation/],
    [{ status: 503, code: "BATCH_RESET_UNCERTAIN" }, false, false, "warning", /nothing was changed/],
    [{ status: 503, code: "LEDGER_INTEGRITY_UNCONFIRMED" }, false, false, "warning", /nothing was changed/],
    [{ status: 409, code: "BATCH_NOT_VALIDATION_FAILED" }, false, true, "warning", /current state/],
    [{ status: 409, code: "BATCH_CHANGED" }, false, true, "warning", /current state/],
    [{ status: 409, code: "BATCH_PROCESSING_FAILED" }, false, true, "warning", /current state/],
    [{ status: 400, code: "RESET_REASON_REQUIRED" }, false, false, "error", /reason/],
    [{ status: 403 }, false, false, "error", /permission/],
    [{ status: 500, message: "Boom" }, false, false, "error", /^Boom$/],
  ])("%j", (answer, ok, refresh, level, text) => {
    const o = resetOutcome(answer);
    expect([o.ok, o.refresh, o.level]).toEqual([ok, refresh, level]);
    expect(o.text).toMatch(text);
  });
});

describe("resetValidationFailedBatch", () => {
  test("posts the trimmed reason to the batch's reset endpoint", async () => {
    const post = jest.fn().mockResolvedValue({ status: 200, data: {} });
    const o = await resetValidationFailedBatch({ baseUrl: BASE, batchId: "64b0000000000000000000aa", reason: "  wrong file uploaded  ", post });
    expect(post).toHaveBeenCalledWith(`${BASE}/batch-details/reset-validation/64b0000000000000000000aa`, { reason: "wrong file uploaded" });
    expect(o.ok).toBe(true);
  });

  test("an invalid reason sends nothing", async () => {
    const post = jest.fn();
    const o = await resetValidationFailedBatch({ baseUrl: BASE, batchId: "x", reason: "a", post });
    expect(post).not.toHaveBeenCalled();
    expect(o.ok).toBe(false);
  });

  test("a refusal is read from the error response", async () => {
    const post = jest.fn().mockRejectedValue({ response: { status: 409, data: { code: "BATCH_INTEGRITY_FAILURE", message: "x" } } });
    const o = await resetValidationFailedBatch({ baseUrl: BASE, batchId: "x", reason: "abc", post });
    expect([o.ok, o.refresh]).toEqual([false, true]);
    expect(o.text).toMatch(/frozen/);
  });

  test("no response at all (network): the outcome is unknown, so the batch is reloaded, never reported as reset", async () => {
    const post = jest.fn().mockRejectedValue(new Error("Network Error"));
    const o = await resetValidationFailedBatch({ baseUrl: BASE, batchId: "x", reason: "abc", post });
    expect([o.ok, o.refresh, o.level]).toEqual([false, true, "warning"]);
    expect(o.text).toMatch(/current state/);
  });
});
