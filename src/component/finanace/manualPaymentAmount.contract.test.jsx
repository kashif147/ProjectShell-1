/**
 * Manual Payment Entry: the request the drawer sends for an amount (P0 release blocker,
 * 2026-12-28). Pinned AS IS, not as intended: the drawer sends `amount` in CENTS
 * (`parseFloat(total) * 100`, a float), while account-service's addPaymentToBatch reads `amount`
 * as EUROS and stores Math.round(amount * 100) cents, so each entry is stored and posted 100 times
 * too large. The other half (stored batch payment and GL journal for these same bodies, and the
 * file import's correct cents) is account-service's src/tests/manualPaymentAmountPath.test.mjs.
 * The monetary-unit contract fix changes these expectations deliberately, in its own PR.
 *
 * Offline: axios, the member search and the store are mocked; nothing is posted. Fictional member.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import axios from "axios";
import { ExcelContext } from "../../context/ExcelContext";
import ManualPaymentEntry from "./ManualPaymentEntryDrawer";

jest.mock("axios");
jest.mock("../../ui/feedback", () => ({
  message: { success: jest.fn(), error: jest.fn(), warning: jest.fn(), info: jest.fn() },
}));
jest.mock("../../config/serviceUrls", () => ({
  ...jest.requireActual("../../config/serviceUrls"),
  getAccountServiceBaseUrl: () => "https://account.example.test/api",
}));
jest.mock("../profile/MemberSearch", () => ({ onSelectCallback }) => (
  <button
    type="button"
    onClick={() =>
      onSelectCallback({
        _id: "p1",
        membershipNumber: "B00099",
        personalInfo: { forename: "Alex", surname: "Example" },
        professionalDetails: { payrollNo: "PR-1" },
      })
    }
  >
    Pick member
  </button>
));
jest.mock("../../context/TableColumnsContext ", () => ({ useTableColumns: () => ({ ProfileDetails: [] }) }));
const mockState = { lookups: { workLocationOptions: [], branchOptions: [] }, countries: { countriesData: [] } };
jest.mock("react-redux", () => ({ useDispatch: () => jest.fn(), useSelector: (fn) => fn(mockState) }));

beforeAll(() => {
  window.matchMedia =
    window.matchMedia ||
    ((query) => ({ matches: false, media: query, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
});

const wait = (ms = 0) => act(() => new Promise((r) => setTimeout(r, ms)));
const button = (label) => screen.queryAllByRole("button").find((b) => b.textContent.trim() === label);
const amountInput = (label) => {
  const lab = [...document.querySelectorAll("label")].find((l) => l.textContent.trim().startsWith(label));
  return lab.closest(".ps-field, .my-input-wrapper").querySelector("input");
};

// [arrears, current, the total shown, the body `amount` sent today]
const CASES = [
  [null, "0.01", "0.01", 1],
  [null, "1.00", "1.00", 100],
  [null, "10.10", "10.10", 1010],
  [null, "15.15", "15.15", 1515],
  [null, "100.00", "100.00", 10000],
  ["5.05", "10.10", "15.15", 1514.9999999999998],
];

test.each(CASES)("arrears %s + current %s: total %s, request amount %s (cents, as is)", async (arrears, current, shown, sent) => {
  axios.post.mockImplementation(() => new Promise(() => {}));
  render(
    <ExcelContext.Provider value={{ batchTotals: {}, excelData: [] }}>
      <ManualPaymentEntry open onClose={jest.fn()} onSuccess={jest.fn()} batchId="b1" batchSummryData={{ batchRef: "BR-7" }} />
    </ExcelContext.Provider>,
  );
  await wait(50);
  await act(async () => fireEvent.click(button("Pick member")));
  fireEvent.change(amountInput("Current"), { target: { value: current } });
  if (arrears) fireEvent.change(amountInput("Arrears"), { target: { value: arrears } });
  await wait(20);
  expect(document.querySelector("div[style*='36px']").textContent).toContain(shown);
  await act(async () => fireEvent.click(button("Submit")));
  expect(axios.post).toHaveBeenCalledTimes(1);
  expect(axios.post.mock.calls[0][0]).toBe("https://account.example.test/api/batch-details/add-profile/b1");
  expect(axios.post.mock.calls[0][1]).toEqual({
    membershipNumber: "B00099",
    memberName: "Alex Example",
    badgeReferenceNumber: "BR-7",
    amount: sent,
  });
});
