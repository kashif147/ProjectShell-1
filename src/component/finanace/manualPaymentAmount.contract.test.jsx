/**
 * Manual Payment Entry: the request the drawer sends for an amount. Monetary-unit contract with
 * account-service (P0 fix, 2026-12-28): `amountCents`, a positive whole number of cents converted
 * exactly from the typed euro text (no floats); no `amount` field. No request unless every amount
 * converts exactly and the total is above zero and at most EUR 1,000.00 (the API's limit too). The API side (stored batch payment, GL journal,
 * member balance, refusal of `amount`) is account-service's src/tests/manualPaymentAmountPath.test.mjs.
 *
 * Offline: axios, the member search and the store are mocked; nothing is posted. Fictional member.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import axios from "axios";
import { ExcelContext } from "../../context/ExcelContext";
import ManualPaymentEntry from "./ManualPaymentEntryDrawer";
import { message } from "../../ui/feedback";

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

function renderDrawer() {
  render(
    <ExcelContext.Provider value={{ batchTotals: {}, excelData: [] }}>
      <ManualPaymentEntry open onClose={jest.fn()} onSuccess={jest.fn()} batchId="b1" batchSummryData={{ batchRef: "BR-7" }} />
    </ExcelContext.Provider>,
  );
}
async function enter({ arrears, current, advance }) {
  await wait(50);
  await act(async () => fireEvent.click(button("Pick member")));
  if (current != null) fireEvent.change(amountInput("Current"), { target: { value: current } });
  if (arrears != null) fireEvent.change(amountInput("Arrears"), { target: { value: arrears } });
  if (advance != null) fireEvent.change(amountInput("Advance"), { target: { value: advance } });
  await wait(20);
}
const totalShown = () => document.querySelector("div[style*='36px']").textContent;

// [arrears, current, advance, the total shown, amountCents sent]
const CASES = [
  [null, "0.01", null, "0.01", 1],
  [null, "1.00", null, "1.00", 100],
  [null, "10.10", null, "10.10", 1010],
  [null, "15.15", null, "15.15", 1515],
  [null, "100.00", null, "100.00", 10000],
  ["5.05", "10.10", null, "15.15", 1515],
  ["0.10", "0.20", "0.03", "0.33", 33],
  [null, "1000.00", null, "1000.00", 100000],
  ["600.00", "300.00", "100.00", "1000.00", 100000],
];

beforeEach(() => {
  axios.post.mockImplementation(() => new Promise(() => {}));
});

test.each(CASES)("arrears %s + current %s + advance %s: total %s, amountCents %s", async (arrears, current, advance, shown, cents) => {
  renderDrawer();
  await enter({ arrears, current, advance });
  expect(totalShown()).toContain(shown);
  await act(async () => fireEvent.click(button("Submit")));
  expect(axios.post).toHaveBeenCalledTimes(1);
  expect(axios.post.mock.calls[0][0]).toBe("https://account.example.test/api/batch-details/add-profile/b1");
  expect(axios.post.mock.calls[0][1]).toEqual({
    membershipNumber: "B00099",
    memberName: "Alex Example",
    badgeReferenceNumber: "BR-7",
    amountCents: cents,
    idempotencyKey: expect.stringMatching(/^[A-Za-z0-9._:-]{8,128}$/),
  });
  expect(Number.isSafeInteger(axios.post.mock.calls[0][1].amountCents)).toBe(true);
  expect(axios.post.mock.calls[0][1]).not.toHaveProperty("amount");
});

test.each([
  [{ current: "10.105" }, "at most two decimal places"],
  [{ current: "-5" }, "at most two decimal places"],
  [{ current: "1,50" }, "at most two decimal places"],
  [{ current: "abc" }, "at most two decimal places"],
  [{ current: "10.10", arrears: "0.001" }, "at most two decimal places"],
  [{}, "greater than zero"],
  [{ current: "0" }, "greater than zero"],
  [{ current: "0.00", arrears: "0" }, "greater than zero"],
  [{ current: "1000.01" }, "cannot exceed €1000.00"],
  [{ arrears: "600.00", current: "400.01" }, "cannot exceed €1000.00"],
  [{ arrears: "326.00", current: "326.00", advance: "350.00" }, "cannot exceed €1000.00"],
])("amounts %p: no request, the message says %p", async (fields, text) => {
  renderDrawer();
  await enter(fields);
  await act(async () => fireEvent.click(button("Submit")));
  expect(axios.post).not.toHaveBeenCalled();
  expect(message.error).toHaveBeenCalledWith(expect.stringContaining(text));
});

// Duplicate-submission protection (P0 fix, 2026-12-28): one idempotency key per payment entry,
// reused only to retry that same entry; account-service refuses a second payment for one key.
describe("idempotency key per payment entry", () => {
  const keys = () => axios.post.mock.calls.map((c) => c[1].idempotencyKey);
  const submit = async () => act(async () => fireEvent.click(button("Submit")));
  const settle = () => wait(20);

  test("two clicks in the same moment send one request", async () => {
    renderDrawer();
    await enter({ current: "15.15" });
    await act(async () => {
      fireEvent.click(button("Submit"));
      fireEvent.click(button("Submit"));
      fireEvent.click(button("Submit"));
    });
    expect(axios.post).toHaveBeenCalledTimes(1);
  });

  test.each([
    ["a network failure", () => Promise.reject(Object.assign(new Error("Network Error"), { request: {} }))],
    ["a 502", () => Promise.reject({ response: { status: 502, data: {} } })],
  ])("after %s, retrying the same entry reuses its key", async (_, fail) => {
    axios.post.mockImplementationOnce(fail).mockImplementationOnce(fail);
    renderDrawer();
    await enter({ current: "15.15" });
    await submit();
    await settle();
    await submit();
    await settle();
    expect(keys()).toHaveLength(2);
    expect(keys()[1]).toBe(keys()[0]);
  });

  test("after a refusal (400 / 409), the next submission gets a new key", async () => {
    axios.post.mockImplementationOnce(() => Promise.reject({ response: { status: 409, data: { code: "IDEMPOTENCY_KEY_REUSED" } } }));
    renderDrawer();
    await enter({ current: "15.15" });
    await submit();
    await settle();
    await submit();
    expect(keys()).toHaveLength(2);
    expect(keys()[1]).not.toBe(keys()[0]);
  });

  test("a changed amount after a failure is a new entry with a new key", async () => {
    axios.post.mockImplementationOnce(() => Promise.reject(Object.assign(new Error("Network Error"), { request: {} })));
    renderDrawer();
    await enter({ current: "15.15" });
    await submit();
    await settle();
    fireEvent.change(amountInput("Current"), { target: { value: "15.16" } });
    await settle();
    await submit();
    expect(axios.post.mock.calls.map((c) => c[1].amountCents)).toEqual([1515, 1516]);
    expect(keys()[1]).not.toBe(keys()[0]);
  });

  test("after a success, a second payment with identical details gets a new key", async () => {
    axios.post.mockImplementation(() => Promise.resolve({ data: {} }));
    renderDrawer();
    await enter({ current: "15.15" });
    await submit();
    await settle();
    await enter({ current: "15.15" });
    await submit();
    await settle();
    expect(axios.post.mock.calls.map((c) => c[1].amountCents)).toEqual([1515, 1515]);
    expect(keys()[1]).not.toBe(keys()[0]);
  });
});
