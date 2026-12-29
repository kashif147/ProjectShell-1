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

jest.mock("axios");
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
