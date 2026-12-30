// P0 containment (owner, 2026-12-29), page level: on the batch summary a batch whose processing failed
// shows Trigger Batch disabled with its explanation, never calls the process API, and offers no Delete
// (nor Edit); a pending batch still triggers and can be deleted. Fictional batch data; the page's
// drawers and the batch fetch are stubbed (they are not under test).
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import axios from "axios";
import BatchMemberSummary from "./BatchMemberSummary";
import { FAILED_BATCH_EXPLANATION, VALIDATION_FAILED_EXPLANATION } from "../../utils/batchTriggerState";
import { dialog } from "../../ui/dialogs";
import { message } from "../../ui/feedback";

jest.mock("axios");
// the kit dialog's open animation (radix Presence -> getComputedStyle) trips over a Tailwind selector jsdom cannot
// parse; confirm() is captured instead and its content and onOk are exercised directly
jest.mock("../../ui/dialogs", () => {
  const actual = jest.requireActual("../../ui/dialogs");
  return { ...actual, dialog: { ...actual.dialog, confirm: jest.fn() } };
});
jest.mock("../../features/profiles/BatchDetailsSlice", () => ({
  getBatchDetailsById: () => ({ type: "test/getBatchDetailsById" }),
  clearBatchDetails: () => ({ type: "test/clearBatchDetails" }),
  deleteBatchDetail: () => ({ type: "test/deleteBatchDetail" }),
  excludeBatchPayments: () => ({ type: "test/excludeBatchPayments" }),
}));
jest.mock("../../component/finanace/TrigerBatchMemberDrawer", () => () => null);
jest.mock("../../component/finanace/ManualPaymentEntryDrawer", () => () => null);
jest.mock("../../component/common/CreateBatchPayment", () => () => null);
jest.mock("../../component/profile/MemberSearch", () => () => null);
jest.mock("../../component/common/Breadcrumb", () => () => null);
jest.mock("../../component/common/MyDrawer", () => () => null);

const batch = (extra) => ({
  _id: "64b000000000000000000042",
  type: "deduction",
  referenceNumber: "BR-EXAMPLE-1",
  description: "Example batch",
  batchDate: "2026-03-01",
  paymentDate: "2026-03-05",
  batchPayments: [{ membershipNumber: "B00099", fullName: "Alex Example", fileRow: { valueForPeriodSelected: 1515 } }],
  batchExceptions: [],
  totalTransactions: 1,
  processedTransactions: 0,
  ...extra,
});

function renderPage(data) {
  const actions = [];
  const store = configureStore({
    reducer: { batchDetails: () => ({ data, loading: false }), log: (s = [], a) => (actions.push(a.type), s) },
    middleware: (gdm) => gdm({ serializableCheck: false, immutableCheck: false }),
  });
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[`/batch/${data._id}`]}>
        <Routes>
          <Route path="/batch/:batchId" element={<BatchMemberSummary />} />
        </Routes>
      </MemoryRouter>
    </Provider>
  );
  return actions;
}

const triggerButton = () => screen.getByRole("button", { name: /Processing Failed|Trigger Batch|Batch Queued|Validation Failed/ });

// by role attribute and text: getByRole's style checks trip over an imported Tailwind selector jsdom cannot parse
async function openActions() {
  fireEvent.click(document.querySelector('[aria-label="Batch actions"]'));
  return waitFor(() => {
    const items = [...document.querySelectorAll('[role="menuitem"]')];
    if (!items.length) throw new Error("menu not open");
    return items;
  });
}
// the items are icon-only (antd icons carry aria-label "edit" / "delete")
const item = (items, icon) => items.find((el) => el.querySelector(`[aria-label="${icon}"]`));

beforeAll(() => {
  // antd's responsive observer (the page's remaining antd parts) needs matchMedia, absent in jsdom
  window.matchMedia = window.matchMedia || ((query) => ({ matches: false, media: query, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false }));
});

beforeEach(() => {
  axios.get.mockResolvedValue({ data: { data: [] } });
  axios.post.mockResolvedValue({ data: {} });
});

for (const [label, extra] of [
  ["status failed", { batchStatus: "failed" }],
  ["status Failed with the permanent marker", { batchStatus: "Failed", processingFailedAt: "2026-03-05T10:00:00.000Z" }],
  ["the marker on a batch whose status reads pending", { batchStatus: "pending", processingFailedAt: "2026-03-05T10:00:00.000Z" }],
]) {
  test(`failed processing (${label}): Trigger Batch disabled with the explanation, no process call`, async () => {
    renderPage(batch(extra));
    const btn = triggerButton();
    expect(btn).toHaveTextContent("Processing Failed");
    expect(btn).toBeDisabled();
    const note = screen.getByRole("note");
    expect(note).toHaveTextContent(FAILED_BATCH_EXPLANATION);
    expect(btn).toHaveAttribute("aria-describedby", note.id);
    fireEvent.click(btn);
    expect(axios.post).not.toHaveBeenCalled();
  });
}

test("validation failed: Trigger Batch disabled with the validation message and reason, status tag reads Validation Failed, no process call", async () => {
  renderPage(batch({ batchStatus: "validation_failed", processingFailureReason: "BATCH_PAYMENT_IDS_INVALID: payment 2 repeats the id of payment 1" }));
  const btn = triggerButton();
  expect(btn).toHaveTextContent("Validation Failed");
  expect(btn).toBeDisabled();
  const note = screen.getByRole("note");
  expect(note).toHaveTextContent(VALIDATION_FAILED_EXPLANATION);
  expect(note).toHaveTextContent("Reason: payment 2 repeats the id of payment 1.");
  expect(note.textContent).not.toMatch(/BATCH_PAYMENT_IDS_INVALID/);
  expect(btn).toHaveAttribute("aria-describedby", note.id);
  expect(screen.getAllByText("Validation Failed").length).toBeGreaterThanOrEqual(2);
  fireEvent.click(btn);
  expect(axios.post).not.toHaveBeenCalled();
});

test("a failed batch offers no Delete and no Edit, and a click on them deletes nothing", async () => {
  const actions = renderPage(batch({ batchStatus: "failed", processingFailedAt: "2026-03-05T10:00:00.000Z" }));
  const menu = await openActions();
  const del = item(menu, "delete");
  const edit = item(menu, "edit");
  expect(del).toHaveAttribute("aria-disabled", "true");
  expect(edit).toHaveAttribute("aria-disabled", "true");
  fireEvent.click(del);
  expect(screen.queryByText("Are you sure you want to proceed?")).toBeNull();
  expect(actions).not.toContain("test/deleteBatchDetail");
  expect(axios.delete).not.toHaveBeenCalled();
});

test("the marker on a batch whose status reads pending: Delete and Edit are not offered either", async () => {
  renderPage(batch({ batchStatus: "pending", processingFailedAt: "2026-03-05T10:00:00.000Z" }));
  const menu = await openActions();
  expect(item(menu, "delete")).toHaveAttribute("aria-disabled", "true");
  expect(item(menu, "edit")).toHaveAttribute("aria-disabled", "true");
});

test("control: a pending batch can be triggered (one process call) and offers Delete", async () => {
  renderPage(batch({ batchStatus: "pending" }));
  const btn = triggerButton();
  expect(btn).toHaveTextContent("Trigger Batch");
  expect(btn).toBeEnabled();
  expect(screen.queryByRole("note")).toBeNull();
  fireEvent.click(btn);
  await waitFor(() => expect(axios.post).toHaveBeenCalledTimes(1));
  expect(axios.post.mock.calls[0][0]).toMatch(/\/batch-details\/process\/64b000000000000000000042$/);
  const menu = await openActions();
  expect(item(menu, "delete")).not.toHaveAttribute("aria-disabled", "true");
});

test("a 409 BATCH_PROCESSING_FAILED from the API refreshes the batch", async () => {
  axios.post.mockRejectedValue({ response: { status: 409, data: { code: "BATCH_PROCESSING_FAILED", message: "Processing of this batch failed part-way" } } });
  const actions = renderPage(batch({ batchStatus: "pending" }));
  const before = actions.filter((t) => t === "test/getBatchDetailsById").length;
  fireEvent.click(triggerButton());
  await waitFor(() => expect(actions.filter((t) => t === "test/getBatchDetailsById").length).toBe(before + 1));
});

// Controlled reset (owner, 2026-12-29): offered only for a validation-failed batch, needs a reason, and the
// server decides; offline (axios mocked), nothing is sent to any service.
const resetItem = (items) => items.find((el) => /Reset to pending/.test(el.textContent));
const resetCalls = () => axios.post.mock.calls.filter(([url]) => /\/batch-details\/reset-validation\//.test(url));
async function openReset() {
  const menu = await openActions();
  fireEvent.click(resetItem(menu));
  await waitFor(() => expect(dialog.confirm).toHaveBeenCalledTimes(1));
  const config = dialog.confirm.mock.calls[0][0];
  const view = render(config.content);
  return { config, box: view.container.querySelector("#batch-reset-reason") };
}

describe("Reset to pending", () => {
  let shown;
  beforeEach(() => {
    dialog.confirm.mockClear();
    shown = [];
    for (const level of ["success", "warning", "error"]) jest.spyOn(message, level).mockImplementation((t) => shown.push([level, t]));
  });
  afterEach(() => jest.restoreAllMocks());

  for (const extra of [{ batchStatus: "pending" }, { batchStatus: "failed", processingFailedAt: "2026-03-05T10:00:00.000Z" }, { batchStatus: "processed" }]) {
    test(`not offered for a ${extra.batchStatus} batch`, async () => {
      renderPage(batch(extra));
      const menu = await openActions();
      expect(resetItem(menu)).toBeUndefined();
    });
  }

  test("validation failed: needs a reason (nothing sent without one), then posts it once and reloads the batch; never queues it", async () => {
    axios.post.mockResolvedValue({ status: 200, data: {} });
    const actions = renderPage(batch({ batchStatus: "validation_failed", processingFailureReason: "BATCH_EMPTY: no payments" }));
    const { config, box } = await openReset();
    expect(config.title).toBe("Reset batch to pending");
    expect(box).not.toBeNull();
    // no reason: the dialog stays open (onOk rejects), nothing is sent
    await expect(config.onOk()).rejects.toThrow(/at least 3 characters/);
    expect(resetCalls()).toHaveLength(0);
    expect(shown).toContainEqual(["error", "Enter a reason of at least 3 characters."]);
    // with a reason
    const before = actions.filter((t) => t === "test/getBatchDetailsById").length;
    fireEvent.change(box, { target: { value: "  wrong file uploaded  " } });
    await config.onOk();
    expect(resetCalls()).toHaveLength(1);
    expect(resetCalls()[0][0]).toMatch(/\/batch-details\/reset-validation\/64b000000000000000000042$/);
    expect(resetCalls()[0][1]).toEqual({ reason: "wrong file uploaded" });
    expect(shown.at(-1)[0]).toBe("success");
    await waitFor(() => expect(actions.filter((t) => t === "test/getBatchDetailsById").length).toBe(before + 1));
    expect(axios.post.mock.calls.filter(([url]) => /\/batch-details\/process\//.test(url))).toHaveLength(0);
  });

  test("validation failed: ledger traces found -> told the batch is frozen, batch reloaded, dialog closes", async () => {
    axios.post.mockRejectedValue({ response: { status: 409, data: { code: "BATCH_INTEGRITY_FAILURE", message: "x" } } });
    const actions = renderPage(batch({ batchStatus: "validation_failed" }));
    const { config, box } = await openReset();
    const before = actions.filter((t) => t === "test/getBatchDetailsById").length;
    fireEvent.change(box, { target: { value: "correct the ids" } });
    await expect(config.onOk()).resolves.toBeUndefined();
    expect(resetCalls()).toHaveLength(1);
    expect(shown.at(-1)).toEqual(["error", expect.stringMatching(/frozen for finance reconciliation/)]);
    await waitFor(() => expect(actions.filter((t) => t === "test/getBatchDetailsById").length).toBe(before + 1));
  });

  test("validation failed: the system cannot confirm nothing was posted -> nothing changed, no reload", async () => {
    axios.post.mockRejectedValue({ response: { status: 503, data: { code: "BATCH_RESET_UNCERTAIN", message: "x" } } });
    const actions = renderPage(batch({ batchStatus: "validation_failed" }));
    const { config, box } = await openReset();
    const before = actions.filter((t) => t === "test/getBatchDetailsById").length;
    fireEvent.change(box, { target: { value: "correct the ids" } });
    await config.onOk();
    expect(shown.at(-1)).toEqual(["warning", expect.stringMatching(/nothing was changed/)]);
    expect(actions.filter((t) => t === "test/getBatchDetailsById").length).toBe(before);
  });
});
