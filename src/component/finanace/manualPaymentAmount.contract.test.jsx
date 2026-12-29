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
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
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
// "Pick member" selects mockPick (a fictional member); "Clear member" runs onClear
let mockPick = null;
const ALEX = { _id: "p1", membershipNumber: "B00099", personalInfo: { forename: "Alex", surname: "Example" }, professionalDetails: { payrollNo: "PR-1" } };
jest.mock("../profile/MemberSearch", () => ({ onSelectCallback, onClear }) => (
  <>
    <button type="button" onClick={() => onSelectCallback(mockPick)}>
      Pick member
    </button>
    <button type="button" onClick={() => onClear && onClear()}>
      Clear member
    </button>
  </>
));
jest.mock("../../context/TableColumnsContext ", () => ({ useTableColumns: () => ({ ProfileDetails: [] }) }));
// Option C: the possible-duplicate confirmation is answered by the test (mockConfirmDuplicate)
const mockConfirmDuplicate = jest.fn();
jest.mock("../../utils/possibleDuplicate", () => ({
  ...jest.requireActual("../../utils/possibleDuplicate"),
  confirmPossibleDuplicate: (...args) => mockConfirmDuplicate(...args),
}));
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
  mockPick = ALEX;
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

// Duplicate-submission protection (P0 fixes, 2026-12-28): once a submission's outcome is uncertain
// (no response, 5xx, 408) the key is kept - whatever is typed next, and across a remount (refresh /
// reopening the drawer) in the same tab - until a response establishes that key's outcome (a success,
// or a 409 with keyOutcome.applied). A key that was never uncertain is replaced after any refusal.
// account-service adds at most one payment per key.
describe("idempotency key", () => {
  const keys = () => axios.post.mock.calls.map((c) => c[1].idempotencyKey);
  const submit = async () => act(async () => fireEvent.click(button("Submit")));
  const settle = () => wait(20);
  const networkError = () => Promise.reject(Object.assign(new Error("Network Error"), { request: {} }));
  beforeEach(() => window.sessionStorage.clear());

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
    ["a network failure", networkError],
    ["a 502", () => Promise.reject({ response: { status: 502, data: {} } })],
    ["a 503", () => Promise.reject({ response: { status: 503, data: { code: "IDEMPOTENCY_STORE_UNAVAILABLE" } } })],
    ["a 408", () => Promise.reject({ response: { status: 408, data: {} } })],
  ])("after %s (uncertain), the retry reuses the key and the user is told it will not add twice", async (_, fail) => {
    axios.post.mockImplementationOnce(fail);
    renderDrawer();
    await enter({ current: "15.15" });
    await submit();
    await settle();
    expect(message.error).toHaveBeenLastCalledWith(expect.stringContaining("will not add the payment twice"));
    await submit();
    await settle();
    expect(keys()).toHaveLength(2);
    expect(keys()[1]).toBe(keys()[0]);
  });

  test("after an uncertain outcome, changed details still reuse the key (the API refuses a second payment)", async () => {
    axios.post.mockImplementationOnce(networkError);
    renderDrawer();
    await enter({ current: "15.15" });
    await submit();
    await settle();
    fireEvent.change(amountInput("Current"), { target: { value: "15.16" } });
    await settle();
    await submit();
    expect(axios.post.mock.calls.map((c) => c[1].amountCents)).toEqual([1515, 1516]);
    expect(keys()[1]).toBe(keys()[0]);
  });

  test("after an uncertain outcome, reopening the drawer (remount) reuses the key; another batch does not", async () => {
    axios.post.mockImplementationOnce(networkError);
    const first = render(
      <ExcelContext.Provider value={{ batchTotals: {}, excelData: [] }}>
        <ManualPaymentEntry open onClose={jest.fn()} onSuccess={jest.fn()} batchId="b1" batchSummryData={{ batchRef: "BR-7" }} />
      </ExcelContext.Provider>,
    );
    await enter({ current: "15.15" });
    await submit();
    await settle();
    first.unmount();
    renderDrawer();
    await enter({ current: "15.15" });
    await submit();
    await settle();
    expect(keys()[1]).toBe(keys()[0]);
    cleanup();
    render(
      <ExcelContext.Provider value={{ batchTotals: {}, excelData: [] }}>
        <ManualPaymentEntry open onClose={jest.fn()} onSuccess={jest.fn()} batchId="b2" batchSummryData={{ batchRef: "BR-8" }} />
      </ExcelContext.Provider>,
    );
    await enter({ current: "15.15" });
    await submit();
    expect(keys()[2]).not.toBe(keys()[0]);
  });

  test.each([
    ["400", { status: 400, data: { code: "INVALID_AMOUNT_CENTS" } }],
    ["403", { status: 403, data: {} }],
    ["404", { status: 404, data: {} }],
  ])("after a definite refusal (%s), the next submission gets a new key", async (_, response) => {
    axios.post.mockImplementationOnce(() => Promise.reject({ response }));
    renderDrawer();
    await enter({ current: "15.15" });
    await submit();
    await settle();
    await submit();
    expect(keys()).toHaveLength(2);
    expect(keys()[1]).not.toBe(keys()[0]);
  });

  // P0 key retention (2026-12-28): once an outcome was uncertain, the key is kept until a response
  // establishes what that key did (a success, or a 409 with keyOutcome.applied).
  const reject = (response) => () => Promise.reject({ response });
  const afterUncertain = async (second) => {
    axios.post.mockImplementationOnce(networkError).mockImplementationOnce(second);
    renderDrawer();
    await enter({ current: "15.15" });
    await submit();
    await settle();
    fireEvent.change(amountInput("Current"), { target: { value: "15.16" } });
    await settle();
    await submit();
    await settle();
    await submit();
    await settle();
    return keys();
  };

  test.each([
    ["400", { status: 400, data: { code: "INVALID_AMOUNT_CENTS" } }],
    ["403", { status: 403, data: {} }],
    ["404", { status: 404, data: {} }],
    ["409 without keyOutcome (older API)", { status: 409, data: { code: "IDEMPOTENCY_KEY_REUSED" } }],
    ["409, earlier payment not added yet", { status: 409, data: { code: "IDEMPOTENCY_KEY_REUSED", keyOutcome: { applied: false, batchDetailId: "b1", membershipNumber: "B00099", amountCents: 1515 } } }],
    ["503 (service restarting)", { status: 503, data: { code: "IDEMPOTENCY_STORE_UNAVAILABLE" } }],
    ["408 (timeout)", { status: 408, data: {} }],
  ])("after an uncertain outcome, a %s on changed details keeps the original key", async (_, response) => {
    const k = await afterUncertain(reject(response));
    expect(k).toHaveLength(3);
    expect(new Set(k).size).toBe(1);
  });

  test("409 not yet applied: the user is told to wait; nothing is said to be added", async () => {
    await afterUncertain(reject({ status: 409, data: { code: "IDEMPOTENCY_KEY_REUSED", keyOutcome: { applied: false } } }));
    expect(message.error).toHaveBeenCalledWith(expect.stringContaining("still being confirmed"));
  });

  test("409 with keyOutcome.applied: the user is told what was added; only then does a new submission get a new key", async () => {
    const k = await afterUncertain(reject({ status: 409, data: { code: "IDEMPOTENCY_KEY_REUSED", keyOutcome: { applied: true, batchDetailId: "b1", membershipNumber: "B00099", amountCents: 1515 } } }));
    expect(message.error).toHaveBeenCalledWith(expect.stringContaining("already added: a payment of €15.15 for member B00099"));
    expect(k[1]).toBe(k[0]);
    expect(k[2]).not.toBe(k[0]);
  });

  test("409 released (the earlier submission was never added; the key is retired): the user is told; the next submission gets a new key", async () => {
    const k = await afterUncertain(reject({ status: 409, data: { code: "IDEMPOTENCY_KEY_REUSED", keyOutcome: { applied: false, released: true, batchDetailId: "b1", membershipNumber: "B00099", amountCents: 1515 } } }));
    expect(message.error).toHaveBeenCalledWith(expect.stringContaining("Your earlier submission was not added"));
    expect(k[1]).toBe(k[0]);
    expect(k[2]).not.toBe(k[0]);
  });

  test("a key kept by the earlier version (plain string in sessionStorage) is treated as uncertain and kept after a refusal", async () => {
    window.sessionStorage.setItem("ps.manualPaymentEntry.pendingKey.b1", "legacy-key-0001-aaaa");
    axios.post.mockImplementationOnce(reject({ status: 400, data: {} }));
    renderDrawer();
    await enter({ current: "15.15" });
    await submit();
    await settle();
    await submit();
    await settle();
    expect(keys()).toEqual(["legacy-key-0001-aaaa", "legacy-key-0001-aaaa"]);
  });

  test("after a success, a second payment with identical details gets a new key, also after a remount", async () => {
    axios.post.mockImplementation(() => Promise.resolve({ data: {} }));
    const first = render(
      <ExcelContext.Provider value={{ batchTotals: {}, excelData: [] }}>
        <ManualPaymentEntry open onClose={jest.fn()} onSuccess={jest.fn()} batchId="b1" batchSummryData={{ batchRef: "BR-7" }} />
      </ExcelContext.Provider>,
    );
    await enter({ current: "15.15" });
    await submit();
    await settle();
    expect(window.sessionStorage.length).toBe(0);
    await enter({ current: "15.15" });
    await submit();
    await settle();
    first.unmount();
    renderDrawer();
    await enter({ current: "15.15" });
    await submit();
    expect(axios.post.mock.calls.map((c) => c[1].amountCents)).toEqual([1515, 1515, 1515]);
    expect(new Set(keys()).size).toBe(3);
  });

  // Option B (owner, 2026-12-29): the batch's recent payments in the drawer, reloaded after each
  // submission, with a note when the last outcome is unknown
  test("shows the batch's recent payments; after a submission with no response it reloads them and says to check", async () => {
    const recentUrl = "https://account.example.test/api/batch-details/b1/recent-manual-payments?limit=5";
    axios.get.mockImplementation((url) =>
      Promise.resolve({ data: url === recentUrl ? { data: [{ membershipNumber: "B00099", memberName: "Alex Example", amountCents: 1515, addedAt: "2026-03-05T14:02:00.000Z", addedBy: "Sam Staff", addedByMe: true }] } : { data: null } }),
    );
    axios.post.mockImplementationOnce(networkError);
    renderDrawer();
    await enter({ current: "15.15" });
    const recentCalls = () => axios.get.mock.calls.filter((c) => c[0] === recentUrl).length;
    expect(recentCalls()).toBe(1);
    expect(screen.getByRole("region", { name: "Recent payments in this batch" }).textContent).toContain("B00099 · Alex Example€15.15");
    expect(screen.queryByText(/Check whether it is listed here/)).toBeNull();
    await submit();
    await settle();
    expect(recentCalls()).toBe(2);
    expect(screen.getByText(/outcome is unknown\. Check whether it is listed here before submitting it again/)).toBeTruthy();
  });

  // Option C (owner, 2026-12-29): a possible duplicate is confirmed or declined by the user
  const possibleDuplicate = () =>
    Promise.reject({ response: { status: 409, data: { code: "POSSIBLE_DUPLICATE", possibleDuplicate: { kind: "manualPayment", count: 1, membershipNumber: "B00099", amountCents: 1515, addedByMe: true } } } });
  test("possible duplicate, declined: nothing more is sent, the user is told nothing was added", async () => {
    mockConfirmDuplicate.mockResolvedValue(false);
    axios.post.mockImplementationOnce(possibleDuplicate);
    renderDrawer();
    await enter({ current: "15.15" });
    await submit();
    await settle();
    expect(mockConfirmDuplicate).toHaveBeenCalledWith(expect.objectContaining({ kind: "manualPayment", membershipNumber: "B00099", amountCents: 1515 }));
    expect(axios.post).toHaveBeenCalledTimes(1);
    expect(axios.post.mock.calls[0][1].confirmPossibleDuplicate).toBeUndefined();
    expect(message.info).toHaveBeenCalledWith("Nothing was added.");
    expect(message.error).not.toHaveBeenCalled();
  });
  test("possible duplicate, confirmed: the same payment is sent again with confirmPossibleDuplicate and added", async () => {
    mockConfirmDuplicate.mockResolvedValue(true);
    axios.post.mockImplementationOnce(possibleDuplicate).mockImplementationOnce(() => Promise.resolve({ data: {} }));
    renderDrawer();
    await enter({ current: "15.15" });
    await submit();
    await settle();
    expect(axios.post).toHaveBeenCalledTimes(2);
    const [first, second] = axios.post.mock.calls.map((c) => c[1]);
    expect(second).toEqual({ ...first, idempotencyKey: second.idempotencyKey, confirmPossibleDuplicate: true });
    expect(message.success).toHaveBeenCalledWith("Payment added successfully");
    expect(message.error).not.toHaveBeenCalled();
    expect(window.sessionStorage.length).toBe(0);
  });
  test("an uncertain submission retried and then warned keeps its key for the confirmed submission", async () => {
    mockConfirmDuplicate.mockResolvedValue(true);
    axios.post
      .mockImplementationOnce(networkError)
      .mockImplementationOnce(possibleDuplicate)
      .mockImplementationOnce(() => Promise.resolve({ data: {} }));
    renderDrawer();
    await enter({ current: "15.15" });
    await submit();
    await settle();
    await submit();
    await settle();
    expect(keys()).toHaveLength(3);
    expect(new Set(keys()).size).toBe(1);
  });
});

// P1 fix (2026-12-28): Manual Payment Entry's Submit validates the member and the batch, not only
// the amounts; nothing is sent otherwise.
describe("member and batch validation", () => {
  const submit = async () => act(async () => fireEvent.click(button("Submit")));
  const typeAmount = async (v = "15.15") => {
    await wait(50);
    fireEvent.change(amountInput("Current"), { target: { value: v } });
    await wait(20);
  };
  const PICK = "Pick a member with a membership number";

  test("no member picked: no request, the member message", async () => {
    renderDrawer();
    await typeAmount();
    await submit();
    expect(axios.post).not.toHaveBeenCalled();
    expect(message.error).toHaveBeenLastCalledWith(expect.stringContaining(PICK));
  });

  test("a member picked, then cleared: no request", async () => {
    renderDrawer();
    await enter({ current: "15.15" });
    await act(async () => fireEvent.click(button("Clear member")));
    await submit();
    expect(axios.post).not.toHaveBeenCalled();
    expect(message.error).toHaveBeenLastCalledWith(expect.stringContaining(PICK));
  });

  test.each([
    ["no membership number", { ...ALEX, membershipNumber: undefined }],
    ["a blank membership number", { ...ALEX, membershipNumber: "   " }],
  ])("a member with %s: no request", async (_, member) => {
    mockPick = member;
    renderDrawer();
    await enter({ current: "15.15" });
    await submit();
    expect(axios.post).not.toHaveBeenCalled();
    expect(message.error).toHaveBeenLastCalledWith(expect.stringContaining(PICK));
  });

  test.each([
    ["no batch reference", { batchSummryData: {} }],
    ["a blank batch reference", { batchSummryData: { batchRef: "  " } }],
    ["no batch id", { batchId: undefined }],
  ])("%s: no request, the batch message", async (_, props) => {
    render(
      <ExcelContext.Provider value={{ batchTotals: {}, excelData: [] }}>
        <ManualPaymentEntry open onClose={jest.fn()} onSuccess={jest.fn()} batchId="b1" batchSummryData={{ batchRef: "BR-7" }} {...props} />
      </ExcelContext.Provider>,
    );
    await enter({ current: "15.15" });
    await submit();
    expect(axios.post).not.toHaveBeenCalled();
    expect(message.error).toHaveBeenLastCalledWith(expect.stringContaining("batch's reference is missing"));
  });

  test("Cancel resets the member too: submitting afterwards without picking sends nothing; picking again sends the member", async () => {
    renderDrawer();
    await enter({ current: "15.15" });
    await act(async () => fireEvent.click(button("Cancel")));
    await typeAmount();
    await submit();
    expect(axios.post).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(button("Pick member")));
    await submit();
    expect(axios.post).toHaveBeenCalledTimes(1);
    expect(axios.post.mock.calls[0][1]).toEqual(expect.objectContaining({ membershipNumber: "B00099", memberName: "Alex Example", badgeReferenceNumber: "BR-7", amountCents: 1515 }));
  });

  test("the member and batch reference are sent trimmed", async () => {
    mockPick = { ...ALEX, membershipNumber: " B00099 " };
    render(
      <ExcelContext.Provider value={{ batchTotals: {}, excelData: [] }}>
        <ManualPaymentEntry open onClose={jest.fn()} onSuccess={jest.fn()} batchId="b1" batchSummryData={{ batchRef: " BR-7 " }} />
      </ExcelContext.Provider>,
    );
    await enter({ current: "15.15" });
    await submit();
    expect(axios.post.mock.calls[0][1]).toEqual(expect.objectContaining({ membershipNumber: "B00099", badgeReferenceNumber: "BR-7" }));
  });
});
