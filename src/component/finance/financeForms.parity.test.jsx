/**
 * Phase 3h-3 (finance forms): Year-End Renewal, the direct debit run form, Manual Payment Entry and
 * Create Batch Payment, with the form container on antd's Form (FORM_IMPL=antd) and on the kit Form
 * (default). Same assertions both ways. Everything is offline: axios and the services are mocked,
 * nothing is created, posted or executed.
 *
 * Pinned: the exact request bodies; that Enter submits only where antd did (Year-End's onFinish) and
 * nowhere else; that two clicks in the same moment and a click while loading send one request;
 * validation messages and blocked requests; disabled states; reset to the defaults. Two
 * pre-existing finance defects are pinned as they are (recorded separately, not fixed here): the
 * manual payment amount is a float of the euro total times 100, and two Submit clicks in the same
 * moment post twice; two same-moment batch form submits post the batch twice.
 *
 * Other finance suites switch the container with FORM_IMPL too: financeDatePickers (direct debit
 * run payloads), financeSelects (run type, fiscal year) and financeBatchDrawers (manual payment).
 */
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ConfigProvider } from "antd";
import axios from "axios";
import dayjs from "dayjs";
import { message } from "../../ui/feedback";
import { ExcelContext } from "../../context/ExcelContext";
import YearEndRenewal from "../../pages/membership/YearEndRenewal";
import CreateDirectDebitRunForm from "./CreateDirectDebitRunForm";
import ManualPaymentEntry from "../finanace/ManualPaymentEntryDrawer";
import CreateBatchPayment from "../common/CreateBatchPayment";

jest.mock("../../ui/form", () =>
  process.env.FORM_IMPL === "antd" ? { Form: require("antd").Form } : jest.requireActual("../../ui/form"),
);
jest.mock("antd/es/input/TextArea", () => require("antd/lib/input/TextArea"));
jest.mock("axios");
jest.mock("../../ui/feedback", () => ({
  message: { success: jest.fn(), error: jest.fn(), warning: jest.fn(), info: jest.fn() },
}));
jest.mock("../../config/serviceUrls", () => ({
  ...jest.requireActual("../../config/serviceUrls"),
  getSubscriptionServiceBaseUrl: () => "https://subscription.test/api",
  getAccountServiceBaseUrl: () => "https://account.test/api",
}));
// Fictional creditor details (IE29AIBK93115212345678 is the published example IBAN).
jest.mock("../../services/tenantBrandingService", () => ({
  fetchTenantOrganisationProfile: jest.fn(() => Promise.resolve({ id: "org" })),
  mapOrganisationProfileToCreditorSnapshot: () => ({
    name: "Example Union",
    oin: "IE00ZZZ000000",
    iban: "IE29AIBK93115212345678",
    bic: "AIBKIE2D",
  }),
  getCreditorSnapshotMissingFields: () => [],
}));
jest.mock("../../context/TableColumnsContext ", () => ({ useTableColumns: () => ({ ProfileDetails: [] }) }));
// Option C: the possible-duplicate confirmation is answered by the test (mockConfirmDuplicate)
const mockConfirmDuplicate = jest.fn();
jest.mock("../../utils/possibleDuplicate", () => ({
  ...jest.requireActual("../../utils/possibleDuplicate"),
  confirmPossibleDuplicate: (...args) => mockConfirmDuplicate(...args),
}));
// the member search picks a fictional member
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
const mockState = { lookups: { workLocationOptions: [], branchOptions: [] }, countries: { countriesData: [] } };
const mockDispatch = jest.fn();
jest.mock("react-redux", () => ({ useDispatch: () => mockDispatch, useSelector: (fn) => fn(mockState) }));
let mockPath = "/";
jest.mock("react-router-dom", () => ({ useLocation: () => ({ pathname: mockPath }), useNavigate: () => jest.fn() }));

const IMPL = process.env.FORM_IMPL === "antd" ? "antd" : "kit";
const wait = (ms = 0) => act(() => new Promise((r) => setTimeout(r, ms)));
const button = (label) => screen.queryAllByRole("button").find((b) => b.textContent.trim() === label);
const formEl = () => document.querySelector("form");
const errorLines = () =>
  [...document.querySelectorAll(".ant-form-item-explain-error, .ps-form-item__explain-item--error")].map((e) =>
    e.textContent.trim(),
  );
// antd's message lines enter with a motion (a second or more in jsdom): poll for them
const until = async (fn, ms = 3000) => {
  for (let t = 0; t < ms && !fn(); t += 50) await wait(50);
  return fn();
};
const wrap = (ui) => <ConfigProvider>{ui}</ConfigProvider>;

beforeAll(() => {
  window.matchMedia =
    window.matchMedia ||
    ((query) => ({
      matches: false,
      media: query,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
    }));
});
beforeEach(() => {
  jest.clearAllMocks();
  mockPath = "/";
});

test(`the containers render on ${IMPL}`, async () => {
  axios.get.mockImplementation(() => Promise.resolve({ data: { data: null } }));
  render(wrap(<YearEndRenewal />));
  await wait(50);
  expect(formEl().classList.contains(IMPL === "kit" ? "ps-form" : "ant-form")).toBe(true);
  expect(formEl().classList.contains(IMPL === "kit" ? "ps-form--inline" : "ant-form-inline")).toBe(true);
});

describe(`Year-End Renewal (${IMPL})`, () => {
  const YEARS = {
    defaultFiscalYear: 2026,
    years: [
      { fiscalYear: 2027, status: "NOT_STARTED", canCreatePreview: true },
      { fiscalYear: 2026, status: "NOT_STARTED", canCreatePreview: true },
    ],
  };
  beforeEach(() => {
    axios.get.mockImplementation((url) =>
      Promise.resolve({ data: { data: /year-options$/.test(url) ? YEARS : null } }),
    );
  });
  const nameInput = () => document.querySelector('input[id="name"]');
  const previewPosts = () => axios.post.mock.calls.filter((c) => c[0] === "https://subscription.test/api/renewalBatches");
  const setup = async () => {
    render(wrap(<YearEndRenewal />));
    await wait(150);
  };

  test("both fields marked required; the watched year names the batch", async () => {
    await setup();
    const req = [...document.querySelectorAll("label")].map((l) => [
      l.textContent.replace(/[*:]/g, "").trim(),
      l.classList.contains("ant-form-item-required") || l.classList.contains("ps-form-item__label-text--required"),
    ]);
    expect(req).toEqual([
      ["Fiscal year", true],
      ["Batch name", true],
    ]);
    expect(nameInput().value).toBe("Year-end renewal 2026");
  });

  test("Enter (the form's submit) sends the preview once with exactly the name and the year as a number", async () => {
    axios.post.mockImplementation(() => new Promise(() => {}));
    await setup();
    fireEvent.change(nameInput(), { target: { value: "Renewal run A" } });
    await act(async () => fireEvent.submit(formEl()));
    await wait(50);
    expect(previewPosts()).toHaveLength(1);
    expect(previewPosts()[0][1]).toEqual({ name: "Renewal run A", fiscalYear: 2026 });
    expect(axios.post).toHaveBeenCalledTimes(1);
  });

  test("an emptied batch name shows its message and blocks Create Preview and Enter", async () => {
    await setup();
    fireEvent.change(nameInput(), { target: { value: "" } });
    expect(await until(() => errorLines().includes("Batch name is required"))).toBe(true);
    await act(async () => fireEvent.click(button("Create Preview")));
    await act(async () => fireEvent.submit(formEl()));
    await wait(100);
    expect(axios.post).not.toHaveBeenCalled();
  });

  test("two clicks in the same moment, then a click while loading: one preview request", async () => {
    axios.post.mockImplementation(() => new Promise(() => {}));
    await setup();
    await act(async () => {
      fireEvent.click(button("Create Preview"));
      fireEvent.click(button("Create Preview"));
    });
    await wait(100);
    expect(previewPosts()).toHaveLength(1);
    expect(button("Create Preview").className).toMatch(/ant-btn-loading/);
    await act(async () => fireEvent.click(button("Create Preview")));
    await wait(100);
    expect(previewPosts()).toHaveLength(1);
  });
});

describe(`Year-End Execute and Refresh (${IMPL})`, () => {
  const BASE = "https://subscription.test/api/renewalBatches";
  const READY = { _id: "rb1", status: "READY", fiscalYear: 2026, metrics: {} };
  const mount = async (yearMeta, batch) => {
    axios.get.mockImplementation((url) =>
      Promise.resolve({
        data: {
          data: /year-options$/.test(url)
            ? { defaultFiscalYear: 2026, years: [{ fiscalYear: 2026, status: "PREVIEWED", ...yearMeta }] }
            : /by-year\/2026$/.test(url) || /\/rb1$/.test(url)
              ? batch
              : null,
        },
      }),
    );
    const r = render(wrap(<YearEndRenewal />));
    await wait(200);
    return r;
  };

  test("Execute is disabled with no batch, and on a read-only year even with a READY batch", async () => {
    const first = await mount({ canCreatePreview: true, canExecute: true }, null);
    expect(button("Execute").disabled).toBe(true);
    first.unmount();
    await mount({ canCreatePreview: false, canExecute: true, isReadOnly: true }, READY);
    expect(button("Execute").disabled).toBe(true);
    expect(axios.post).not.toHaveBeenCalled();
  });

  test("a READY batch: Execute posts {} once to the batch (a click while executing sends nothing more); Refresh only reads; neither submits the form", async () => {
    axios.post.mockImplementation(() => new Promise(() => {}));
    await mount({ canCreatePreview: false, canExecute: true }, READY);
    expect(button("Execute").disabled).toBe(false);
    const getsBefore = axios.get.mock.calls.length;
    await act(async () => fireEvent.click(button("Refresh")));
    await wait(100);
    expect(axios.get.mock.calls.length).toBeGreaterThan(getsBefore);
    expect(axios.post).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(button("Execute")));
    await wait(50);
    await act(async () => fireEvent.click(button("Execute")));
    await wait(50);
    expect(axios.post).toHaveBeenCalledTimes(1);
    expect(axios.post.mock.calls[0][0]).toBe(`${BASE}/rb1/execute`);
    expect(axios.post.mock.calls[0][1]).toEqual({});
  });
});

describe(`Direct debit run form (${IMPL})`, () => {
  beforeEach(() => {
    // CRA resets mock implementations before each test
    require("../../services/tenantBrandingService").fetchTenantOrganisationProfile.mockImplementation(() =>
      Promise.resolve({ id: "org" }),
    );
  });
  const setup = async () => {
    const ref = React.createRef();
    render(wrap(<CreateDirectDebitRunForm ref={ref} />));
    await wait(50);
    return ref;
  };
  const defaults = () => ({
    runType: "MONTHLY",
    periodStartDate: dayjs().startOf("month").startOf("day").toISOString(),
    periodEndDate: dayjs().endOf("month").endOf("day").toISOString(),
    collectionDate: dayjs().add(14, "day").startOf("day").toISOString(),
    submissionDueDate: undefined,
    creditorSnapshot: { name: "Example Union", oin: "IE00ZZZ000000", iban: "IE29AIBK93115212345678", bic: "AIBKIE2D" },
  });

  test("Enter sends nothing (no onFinish); submit() returns the default run exactly", async () => {
    const ref = await setup();
    await act(async () => fireEvent.submit(formEl()));
    await wait(50);
    expect(axios.post).not.toHaveBeenCalled();
    let body;
    await act(async () => {
      body = await ref.current.submit();
    });
    expect(body).toEqual(defaults());
  });

  test("reset() after a stored run restores the defaults exactly", async () => {
    const ref = await setup();
    await act(async () =>
      ref.current.setFromRun({
        runType: "AD_HOC",
        periodStartDate: "2026-02-01T00:00:00.000Z",
        periodEndDate: "2026-02-28T23:59:59.999Z",
        collectionDate: "2026-03-05T00:00:00.000Z",
        submissionDueDate: "2026-03-01T00:00:00.000Z",
      }),
    );
    let stored;
    await act(async () => {
      stored = await ref.current.submit();
    });
    expect(stored.runType).toBe("AD_HOC");
    expect(stored.submissionDueDate).toBe(dayjs("2026-03-01T00:00:00.000Z").startOf("day").toISOString());
    await act(async () => ref.current.reset());
    let body;
    await act(async () => {
      body = await ref.current.submit();
    });
    expect(body).toEqual(defaults());
  });

  test("submit() while the creditor details are loading warns and rejects; no body", async () => {
    const { fetchTenantOrganisationProfile } = require("../../services/tenantBrandingService");
    fetchTenantOrganisationProfile.mockImplementationOnce(() => new Promise(() => {}));
    const ref = React.createRef();
    render(wrap(<CreateDirectDebitRunForm ref={ref} />));
    await wait(20);
    await expect(ref.current.submit()).rejects.toThrow("Creditor details loading");
    expect(message.warning).toHaveBeenCalledWith("Organisation profile is still loading.");
  });
});

describe(`Manual Payment Entry (${IMPL})`, () => {
  const setup = async () => {
    const onSuccess = jest.fn();
    render(
      wrap(
        <ExcelContext.Provider value={{ batchTotals: {}, excelData: [] }}>
          <ManualPaymentEntry open onClose={jest.fn()} onSuccess={onSuccess} batchId="b1" batchSummryData={{ batchRef: "BR-7" }} />
        </ExcelContext.Provider>,
      ),
    );
    await wait(50);
    return { onSuccess };
  };
  const amountInput = (label) => {
    const lab = [...document.querySelectorAll("label")].find((l) => l.textContent.trim().startsWith(label));
    return lab.closest(".ps-field, .my-input-wrapper").querySelector("input");
  };

  test("the member fields are disabled; the payload is the member, the batch ref and amountCents (exact whole cents, P0 fix)", async () => {
    axios.post.mockImplementation(() => new Promise(() => {}));
    await setup();
    for (const l of ["Member Name", "Member No", "Payroll No", "Batch Ref No"]) expect(amountInput(l).disabled).toBe(true);
    await act(async () => fireEvent.click(button("Pick member")));
    fireEvent.change(amountInput("Arrears"), { target: { value: "10.10" } });
    fireEvent.change(amountInput("Current"), { target: { value: "5.05" } });
    await wait(20);
    // Enter in an amount: the container has no onFinish, nothing is sent
    await act(async () => fireEvent.submit(formEl()));
    await wait(20);
    expect(axios.post).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(button("Submit")));
    expect(axios.post).toHaveBeenCalledTimes(1);
    expect(axios.post.mock.calls[0][0]).toBe("https://account.test/api/batch-details/add-profile/b1");
    // P0 fix (2026-12-28): 10.10 + 5.05 is summed in whole cents (1010 + 505), sent as amountCents;
    // before, the float total times 100 was sent as `amount` (1514.9999999999998) and posted 100x
    expect(axios.post.mock.calls[0][1]).toEqual({
      membershipNumber: "B00099",
      memberName: "Alex Example",
      badgeReferenceNumber: "BR-7",
      amountCents: 1515,
      idempotencyKey: expect.stringMatching(/^[A-Za-z0-9._:-]{8,128}$/),
    });
  });

  test("two Submit clicks in the same moment send one request (P0 fix: guarded before the loading state)", async () => {
    axios.post.mockImplementation(() => new Promise(() => {}));
    await setup();
    await act(async () => fireEvent.click(button("Pick member")));
    fireEvent.change(amountInput("Current"), { target: { value: "12" } });
    await wait(20);
    await act(async () => {
      fireEvent.click(button("Submit"));
      fireEvent.click(button("Submit"));
    });
    expect(axios.post).toHaveBeenCalledTimes(1);
    // once loading shows, a click sends nothing more
    await act(async () => fireEvent.click(button("Submit")));
    expect(axios.post).toHaveBeenCalledTimes(1);
  });
});

describe(`Create Batch Payment (${IMPL})`, () => {
  const excel = () => ({
    excelData: [],
    setExcelData: jest.fn(),
    setBatchTotals: jest.fn(),
    batchTotals: {},
    setUploadedFile: jest.fn(),
    uploadedFile: null,
  });
  const setup = async () => {
    const ref = React.createRef();
    render(
      wrap(
        <ExcelContext.Provider value={excel()}>
          <CreateBatchPayment ref={ref} />
        </ExcelContext.Provider>,
      ),
    );
    await wait(50);
    return ref;
  };

  test("an empty Create: the required message, null, nothing sent; Enter sends nothing", async () => {
    const ref = await setup();
    await act(async () => fireEvent.submit(formEl()));
    await wait(20);
    let result;
    await act(async () => {
      result = await ref.current.submit();
    });
    expect(result).toBeNull();
    expect(message.error).toHaveBeenCalledWith("Please fill all required fields.");
    expect(axios.post).not.toHaveBeenCalled();
  });

  test("on Deductions the batch type is set and its select disabled", async () => {
    mockPath = "/Deductions";
    await setup();
    const lab = [...document.querySelectorAll("label")].find((l) => l.textContent.trim().startsWith("Batch Type"));
    const field = lab.closest(".ps-field, .my-input-wrapper");
    // a disabled CustomSelect renders its native select
    const select = field.querySelector("select");
    expect(select.disabled).toBe(true);
    expect(select.value).toBe("deduction");
  });

  const useDeductionLocations = () => {
    mockPath = "/Deductions";
    mockState.lookups.workLocationOptions = [
      { label: "North Office", value: "wl1", processSalaryDeduction: true },
      { label: "No Deductions Office", value: "wl2", processSalaryDeduction: false },
    ];
  };
  const fillDeduction = async () => {
  const fieldOf = (label) =>
    [...document.querySelectorAll("label")].find((l) => l.textContent.trim().startsWith(label)).closest(".ps-field, .my-input-wrapper");
  const typeDate = async (label, text) => {
    const input = fieldOf(label).querySelector("input");
    await act(async () => {
      fireEvent.mouseDown(input);
      input.focus();
      fireEvent.focus(input);
      fireEvent.click(input);
    });
    await act(async () => fireEvent.change(input, { target: { value: text } }));
    await act(async () => fireEvent.keyDown(input, { key: "Enter", code: "Enter", keyCode: 13, which: 13 }));
    await wait(50);
    await act(async () => fireEvent.mouseDown(document.body));
    await wait(20);
  };
  await typeDate("Batch Month", "03/2026");
  await typeDate("Payment Date", "15/03/2026");
  fireEvent.change(fieldOf("Batch Ref No.").querySelector("input"), { target: { value: "DED-0001" } });
  // only the work locations that process salary deductions are offered
  const loc = fieldOf("Work Location");
  const select = loc.querySelector("select");
  if (select) {
    expect([...select.options].map((o) => o.textContent)).toEqual(["Select...", "North Office"]);
    fireEvent.change(select, { target: { value: "North Office" } });
  } else {
    fireEvent.mouseDown(loc.querySelector(".ps-select__control"));
    await wait(50);
    const opts = [...document.querySelectorAll(".ps-select__popup .ps-select__option")];
    expect(opts.map((o) => o.textContent)).toEqual(["North Office"]);
    await act(async () => fireEvent.click(opts[0]));
  }
  await wait(20);
  };
  afterEach(() => {
    mockState.lookups.workLocationOptions = [];
    window.sessionStorage.clear();
  });

  test("Deductions filled: the exact FormData posted to /batch-details; two submits in the same moment send one (P0 fix)", async () => {
    useDeductionLocations();
    axios.post.mockImplementation(() => new Promise(() => {}));
    const ref = await setup();
    await fillDeduction();
    // Enter sends nothing
    await act(async () => fireEvent.submit(formEl()));
    expect(axios.post).not.toHaveBeenCalled();
    await act(async () => {
      ref.current.submit();
      ref.current.submit();
    });
    await wait(50);
    expect(axios.post).toHaveBeenCalledTimes(1);
    const [url, body] = axios.post.mock.calls[0];
    expect(url).toBe("https://account.test/api/batch-details");
    expect([...body.entries()]).toEqual([
      ["type", "deduction"],
      ["date", "2026-03-15"],
      ["batchDate", "2026-03-01"],
      ["paymentDate", "2026-03-15"],
      ["workLocation", "North Office"],
      ["referenceNumber", "DED-0001"],
      ["description", ""],
      ["comments", ""],
      ["idempotencyKey", expect.stringMatching(/^[A-Za-z0-9._:-]{8,128}$/)],
    ]);
  });

  // Duplicate protection (P0 fixes, 2026-12-28): once the outcome is uncertain (no response, 5xx,
  // 408) the key is kept - also across a remount (refresh / reopening the drawer) in this tab - until
  // a response establishes that key's outcome; a key never uncertain is replaced after any refusal.
  const sentKeys = () => axios.post.mock.calls.map((c) => c[1].get("idempotencyKey"));
  const submitOnce = async (ref) => {
    let result;
    await act(async () => {
      result = await ref.current.submit();
    });
    await wait(20);
    return result;
  };
  const networkError = () => Promise.reject(Object.assign(new Error("Network Error"), { request: {} }));
  const created = () => Promise.resolve({ status: 201, data: { data: { _id: "batch-1" } } });

  test.each([
    ["a network failure", networkError],
    ["a 502", () => Promise.reject({ response: { status: 502, data: {} } })],
    ["a 503", () => Promise.reject({ response: { status: 503, data: { code: "IDEMPOTENCY_STORE_UNAVAILABLE" } } })],
  ])("after %s (uncertain), the retry sends the same key and says it will not create the batch twice", async (_, fail) => {
    useDeductionLocations();
    axios.post.mockImplementationOnce(fail).mockImplementationOnce(created);
    const ref = await setup();
    await fillDeduction();
    expect(await submitOnce(ref)).toBeNull();
    expect(message.error).toHaveBeenLastCalledWith(expect.stringContaining("will not create the batch twice"));
    expect(await submitOnce(ref)).toEqual(expect.objectContaining({ _id: "batch-1" }));
    expect(sentKeys()).toHaveLength(2);
    expect(sentKeys()[1]).toBe(sentKeys()[0]);
  });

  test.each([
    ["503 BATCH_IMPORT_IN_PROGRESS", 503, "BATCH_IMPORT_IN_PROGRESS", "still being imported"],
    ["502 BATCH_IMPORT_FAILED", 502, "BATCH_IMPORT_FAILED", "retry the import"],
  ])("%s (batch exists, import not complete): not shown as success, the retry keeps the key", async (_, status, code, text) => {
    useDeductionLocations();
    axios.post.mockImplementationOnce(() => Promise.reject({ response: { status, data: { code } } })).mockImplementationOnce(created);
    const ref = await setup();
    await fillDeduction();
    expect(await submitOnce(ref)).toBeNull();
    expect(message.error).toHaveBeenLastCalledWith(expect.stringContaining(text));
    await submitOnce(ref);
    expect(sentKeys()[1]).toBe(sentKeys()[0]);
  });

  test("409 BATCH_IMPORT_INCOMPLETE: not shown as success; points to the batch list; a new key next time", async () => {
    useDeductionLocations();
    axios.post
      .mockImplementationOnce(() => Promise.reject({ response: { status: 409, data: { code: "BATCH_IMPORT_INCOMPLETE", keyOutcome: { applied: true, batchId: "batch-0" } } } }))
      .mockImplementationOnce(created);
    const ref = await setup();
    await fillDeduction();
    expect(await submitOnce(ref)).toBeNull();
    expect(message.error).toHaveBeenLastCalledWith(expect.stringContaining("Open the batch from the batch list"));
    await submitOnce(ref);
    expect(sentKeys()[1]).not.toBe(sentKeys()[0]);
  });

  test("after an uncertain outcome, reopening the drawer (remount) reuses the key", async () => {
    useDeductionLocations();
    axios.post.mockImplementationOnce(networkError).mockImplementationOnce(created);
    const ref1 = await setup();
    await fillDeduction();
    await submitOnce(ref1);
    cleanup();
    const ref2 = await setup();
    await fillDeduction();
    await submitOnce(ref2);
    expect(sentKeys()[0]).toMatch(/^[A-Za-z0-9._:-]{8,128}$/);
    expect(sentKeys()[1]).toBe(sentKeys()[0]);
  });

  test.each([
    ["400", { status: 400, data: { message: "type is required" } }],
    ["403", { status: 403, data: {} }],
  ])("after a definite refusal (%s), the next submission gets a new key", async (_, response) => {
    useDeductionLocations();
    axios.post.mockImplementationOnce(() => Promise.reject({ response })).mockImplementationOnce(created);
    const ref = await setup();
    await fillDeduction();
    await submitOnce(ref);
    expect(message.error).toHaveBeenLastCalledWith("Failed to create Deduction batch");
    await submitOnce(ref);
    expect(sentKeys()[1]).not.toBe(sentKeys()[0]);
  });

  // P0 key retention (2026-12-28): once an outcome was uncertain, the key is kept until a response
  // establishes what that key did (a success, or a 409 with keyOutcome.applied).
  const afterUncertainBatch = async (second) => {
    useDeductionLocations();
    axios.post.mockImplementationOnce(networkError).mockImplementationOnce(() => Promise.reject({ response: second })).mockImplementationOnce(created);
    const ref = await setup();
    await fillDeduction();
    await submitOnce(ref);
    await submitOnce(ref);
    await submitOnce(ref);
    return sentKeys();
  };

  test.each([
    ["400", { status: 400, data: { message: "type is required" } }],
    ["403", { status: 403, data: {} }],
    ["409 without keyOutcome (older API)", { status: 409, data: { code: "IDEMPOTENCY_KEY_REUSED" } }],
  ])("after an uncertain outcome, a %s keeps the original key", async (_, response) => {
    const k = await afterUncertainBatch(response);
    expect(k).toHaveLength(3);
    expect(new Set(k).size).toBe(1);
  });

  test("409 with keyOutcome.applied: the user is told which batch exists; only then does a new submission get a new key", async () => {
    const k = await afterUncertainBatch({
      status: 409,
      data: { code: "IDEMPOTENCY_KEY_REUSED", keyOutcome: { applied: true, batchId: "batch-0", referenceNumber: "BR-EXAMPLE", type: "deduction", isDeleted: false, fileImportStatus: null } },
    });
    expect(message.error).toHaveBeenCalledWith(expect.stringContaining('already created batch "BR-EXAMPLE"'));
    expect(k[1]).toBe(k[0]);
    expect(k[2]).not.toBe(k[0]);
  });

  test("409 without keyOutcome.applied: the user is told to wait; nothing is said to be created", async () => {
    await afterUncertainBatch({ status: 409, data: { code: "IDEMPOTENCY_KEY_REUSED" } });
    expect(message.error).toHaveBeenCalledWith(expect.stringContaining("still being confirmed"));
  });

  // An incomplete file import is never reported as a successful import (P0, owner 2026-12-28).
  test("201 with code BATCH_IMPORT_FAILED: not shown as success, no batch returned; the retry keeps the key and then succeeds", async () => {
    useDeductionLocations();
    axios.post
      .mockImplementationOnce(() =>
        Promise.resolve({ status: 201, data: { code: "BATCH_IMPORT_FAILED", message: "Batch is created. File processing failed.", data: { _id: "batch-1", fileImportStatus: "failed" } } }),
      )
      .mockImplementationOnce(() => Promise.resolve({ status: 200, data: { replayed: true, fileImportResumed: true, data: { _id: "batch-1", fileImportStatus: "completed" } } }));
    const ref = await setup();
    await fillDeduction();
    expect(await submitOnce(ref)).toBeNull();
    expect(message.success).not.toHaveBeenCalledWith(expect.stringContaining("created successfully"));
    expect(message.error).toHaveBeenLastCalledWith(expect.stringContaining("its file could not be imported"));
    expect(await submitOnce(ref)).toEqual(expect.objectContaining({ _id: "batch-1" }));
    expect(sentKeys()[1]).toBe(sentKeys()[0]);
    expect(window.sessionStorage.length).toBe(0);
  });

  test("an older API (201 without the code, data.fileImportStatus failed) is treated the same", async () => {
    useDeductionLocations();
    axios.post.mockImplementationOnce(() => Promise.resolve({ status: 201, data: { message: "Batch is created. File processing failed.", data: { _id: "batch-1", fileImportStatus: "failed" } } }));
    const ref = await setup();
    await fillDeduction();
    expect(await submitOnce(ref)).toBeNull();
    expect(message.error).toHaveBeenLastCalledWith(expect.stringContaining("its file could not be imported"));
    expect(window.sessionStorage.length).toBe(1);
  });

  test("after a success, a second batch with identical details gets a new key", async () => {
    useDeductionLocations();
    axios.post.mockImplementation(created);
    const ref = await setup();
    await fillDeduction();
    await submitOnce(ref);
    expect(window.sessionStorage.length).toBe(0);
    await submitOnce(ref);
    expect(sentKeys()).toHaveLength(2);
    expect(sentKeys()[1]).not.toBe(sentKeys()[0]);
  });

  // Option C (owner, 2026-12-29): a possible duplicate batch is confirmed or declined by the user;
  // the caller (the drawer's Create) gets the final result
  const possibleDuplicateBatch = () =>
    Promise.reject({ response: { status: 409, data: { code: "POSSIBLE_DUPLICATE", possibleDuplicate: { kind: "batch", batchId: "batch-0", referenceNumber: "DED-0001", type: "deduction", createdByMe: true } } } });
  test("possible duplicate batch, declined: null, nothing more sent, the user is told nothing was created", async () => {
    useDeductionLocations();
    mockConfirmDuplicate.mockResolvedValue(false);
    axios.post.mockImplementationOnce(possibleDuplicateBatch);
    const ref = await setup();
    await fillDeduction();
    expect(await submitOnce(ref)).toBeNull();
    expect(mockConfirmDuplicate).toHaveBeenCalledWith(expect.objectContaining({ kind: "batch", referenceNumber: "DED-0001" }));
    expect(axios.post).toHaveBeenCalledTimes(1);
    expect(axios.post.mock.calls[0][1].get("confirmPossibleDuplicate")).toBeNull();
    expect(message.info).toHaveBeenCalledWith("Nothing was created.");
    expect(message.error).not.toHaveBeenCalled();
    expect(message.success).not.toHaveBeenCalled();
  });
  test("possible duplicate batch, confirmed: sent again with confirmPossibleDuplicate; the caller gets the created batch", async () => {
    useDeductionLocations();
    mockConfirmDuplicate.mockResolvedValue(true);
    axios.post.mockImplementationOnce(possibleDuplicateBatch).mockImplementationOnce(created);
    const ref = await setup();
    await fillDeduction();
    expect(await submitOnce(ref)).toEqual(expect.objectContaining({ _id: "batch-1" }));
    expect(axios.post).toHaveBeenCalledTimes(2);
    const [first, second] = axios.post.mock.calls.map((c) => c[1]);
    expect(second.get("confirmPossibleDuplicate")).toBe("true");
    for (const field of ["type", "referenceNumber", "batchDate", "paymentDate", "workLocation"]) {
      expect(second.get(field)).toBe(first.get(field));
    }
    expect(message.success).toHaveBeenCalledWith(expect.stringContaining("batch created successfully"));
    expect(message.error).not.toHaveBeenCalled();
  });

  // Option B (owner, 2026-12-29): the user's own recent batches next to the form, reloaded after each
  // creation attempt, with a note when the last outcome is unknown
  test("lists the user's recent batches; after a submission with no response it reloads them and says to check", async () => {
    useDeductionLocations();
    const listUrl = "/batch-details?mine=1&summary=1&limit=5&page=1";
    axios.get.mockImplementation((url) =>
      Promise.resolve({ data: { data: String(url).endsWith(listUrl) ? [{ _id: "x1", referenceNumber: "DED-0001", type: "deduction", createdAt: "2026-03-05T14:02:00.000Z", batchStatus: "pending" }] : null } }),
    );
    axios.post.mockImplementationOnce(() => Promise.reject(new Error("Network Error")));
    const ref = await setup();
    const listCalls = () => axios.get.mock.calls.filter((c) => String(c[0]).endsWith(listUrl)).length;
    expect(listCalls()).toBe(1);
    expect(screen.getByRole("region", { name: "Your recent batches" }).textContent).toContain("DED-0001 · deduction");
    expect(screen.queryByText(/Check whether the batch is listed here/)).toBeNull();
    await fillDeduction();
    expect(await submitOnce(ref)).toBeNull();
    await wait(20);
    expect(listCalls()).toBe(2);
    expect(screen.getByText(/Check whether the batch is listed here before creating it again/)).toBeTruthy();
  });
});

