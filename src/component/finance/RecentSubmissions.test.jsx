/**
 * Option B (owner, 2026-12-29): recent Manual Payment entries in the drawer and the user's own
 * recent batches, so an uncertain submission can be checked from any device before submitting again.
 * Offline: axios is mocked; fictional members and batches.
 */
import React from "react";
import { act, render, screen } from "@testing-library/react";
import axios from "axios";
import { RecentBatches, RecentManualPayments } from "./RecentSubmissions";

jest.mock("axios");
jest.mock("../../config/serviceUrls", () => ({
  ...jest.requireActual("../../config/serviceUrls"),
  getAccountServiceBaseUrl: () => "https://account.example.test/api",
}));

const wait = () => act(() => new Promise((r) => setTimeout(r, 0)));
const ok = (body) => () => Promise.resolve({ data: body });

const ENTRIES = {
  data: [
    { membershipNumber: "B00099", memberName: "Alex Example", amountCents: 1515, addedAt: "2026-03-05T14:02:00.000Z", addedBy: "Sam Staff", addedByMe: true },
    { membershipNumber: "B00098", memberName: "Robin Example", amountCents: 100000, addedAt: "2026-03-05T13:00:00.000Z", addedBy: "Pat Staff", addedByMe: false },
    { membershipNumber: "B00097", memberName: null, amountCents: 1, addedAt: null, addedBy: null, addedByMe: false },
  ],
  totalManualPayments: 3,
};

test("the batch's recent Manual Payment entries: member, amount in euro, who; the API is asked for 5", async () => {
  axios.get.mockImplementation(ok(ENTRIES));
  render(<RecentManualPayments batchId="batch 1" />);
  await wait();
  expect(axios.get).toHaveBeenCalledTimes(1);
  expect(axios.get.mock.calls[0][0]).toBe("https://account.example.test/api/batch-details/batch%201/recent-manual-payments?limit=5");
  const items = screen.getAllByRole("listitem").map((li) => li.textContent);
  expect(items[0]).toContain("B00099 · Alex Example");
  expect(items[0]).toContain("€15.15");
  expect(items[0]).toContain("by you");
  expect(items[1]).toContain("€1000.00"); // centsToEuroText, as the drawer's own total
  expect(items[1]).toContain("by Pat Staff");
  expect(items[2]).toContain("€0.01");
  expect(items[2]).toContain("time not recorded");
  expect(items[2]).toContain("by another user");
});

test("reloads when refreshKey changes (after each submission); says when the last outcome is unknown", async () => {
  axios.get.mockImplementation(ok({ data: [] }));
  const { rerender } = render(<RecentManualPayments batchId="b1" refreshKey={0} />);
  await wait();
  expect(screen.getByText("No Manual Payment Entry payments in this batch yet.")).toBeTruthy();
  expect(screen.queryByText(/outcome is unknown/)).toBeNull();
  axios.get.mockImplementation(ok(ENTRIES));
  rerender(<RecentManualPayments batchId="b1" refreshKey={1} uncertain />);
  await wait();
  expect(axios.get).toHaveBeenCalledTimes(2);
  expect(screen.getByText(/outcome is unknown\. Check whether it is listed here/)).toBeTruthy();
  expect(screen.getAllByRole("listitem")).toHaveLength(3);
});

test("a failure to load is shown in the list and nothing else happens", async () => {
  axios.get.mockImplementation(() => Promise.reject(new Error("Network Error")));
  render(<RecentManualPayments batchId="b1" />);
  await wait();
  expect(screen.getByText(/Could not be loaded/)).toBeTruthy();
});

test("without a batch id nothing is requested", async () => {
  render(<RecentManualPayments batchId={null} />);
  await wait();
  expect(axios.get).not.toHaveBeenCalled();
});

test("the user's recent batches: own batches only, without payment rows; reference, type, status and import status", async () => {
  axios.get.mockImplementation(
    ok({
      data: [
        { _id: "x1", referenceNumber: "BR-EXAMPLE-2", type: "deduction", createdAt: "2026-03-05T14:02:00.000Z", batchStatus: "pending", fileImportStatus: "failed" },
        { _id: "x2", referenceNumber: "BR-EXAMPLE-1", type: "Standing Order", createdAt: "2026-03-04T09:00:00.000Z", batchStatus: "processed" },
      ],
    }),
  );
  render(<RecentBatches uncertain />);
  await wait();
  expect(axios.get.mock.calls[0][0]).toBe("https://account.example.test/api/batch-details?mine=1&summary=1&limit=5&page=1");
  const items = screen.getAllByRole("listitem").map((li) => li.textContent);
  expect(items[0]).toContain("BR-EXAMPLE-2 · deduction");
  expect(items[0]).toContain("pending · file import failed");
  expect(items[1]).toContain("BR-EXAMPLE-1 · Standing Order");
  expect(items[1]).toContain("processed");
  expect(screen.getByText(/Check whether the batch is listed here before creating it again/)).toBeTruthy();
});
