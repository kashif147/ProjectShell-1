/**
 * Phase 3e-5 (finance date pickers): the payment form drawer's six dates and the direct debit run
 * form's period range and two dates, run once against antd's DatePicker / RangePicker
 * (DATEPICKER_IMPL=antd swaps the whole ui/date-picker module) and once against the kit (default).
 * Same assertions both ways unless a test says otherwise. Run with TZ=Europe/Dublin and
 * TZ=America/New_York as well as the default.
 *
 * What is pinned is the exact request the forms build (APIs mocked; nothing is saved or created):
 * - Payment forms send each date as `toISOString()` of the picker's value, with no start of day,
 *   so an untouched date goes back byte-identical (a stored time included); a pick, a typed date
 *   or a pick into an empty field sends local midnight of that day; a cleared date is left out
 *   (signature dates) or blocks Save with the field's message (start, commencing, DD signed).
 *   An "active" form is read only: every date is disabled.
 * - The direct debit run sends periodStartDate at the start and periodEndDate at the end of the
 *   day, collectionDate and submissionDueDate at the start of the day (submissionDueDate left out
 *   when empty); a cleared or half-filled period is a validation error, never a TypeError.
 *
 * "Now" is fixed at 29 March 2026 10:07:01.234 local time (Dublin's daylight-saving day); a picked
 * period runs from 8 March (New York's) to 29 March, and setFromRun loads a period across both
 * October / November changes, so end of day is checked on either side of every change.
 *
 * Owner decision (a), 2026-12-21: picking the same day again on a stored value with a time keeps
 * the stored value on the kit (antd sent the start of that day). On the payment forms that value is
 * the payload, so the test pins both, per implementation.
 */
import React from "react";
import { ConfigProvider } from "antd";
import dayjs from "dayjs";
import { act, fireEvent, render, screen } from "@testing-library/react";
import * as api from "../../api/paymentFormApi";
import PaymentFormDetailDrawer from "../paymentForms/PaymentFormDetailDrawer";
import CreateDirectDebitRunForm from "./CreateDirectDebitRunForm";
import { fetchTenantOrganisationProfile } from "../../services/tenantBrandingService";

// Unconditional mock that reads the switch in its factory (a jest.mock inside `if` is never applied).
jest.mock("../../ui/date-picker", () => {
  if (process.env.DATEPICKER_IMPL !== "antd") return jest.requireActual("../../ui/date-picker");
  const { DatePicker } = jest.requireActual("antd");
  return { __esModule: true, DatePicker, RangePicker: DatePicker.RangePicker, default: DatePicker };
});
jest.mock("antd/es/input/TextArea", () => require("antd/lib/input/TextArea"));
// 3h-3: the form container on antd's Form (FORM_IMPL=antd) or the kit Form (default)
jest.mock("../../ui/form", () =>
  process.env.FORM_IMPL === "antd" ? { Form: require("antd").Form } : jest.requireActual("../../ui/form"),
);
jest.mock("../../api/paymentFormApi");
jest.mock("../../ui/feedback", () => ({
  message: { success: jest.fn(), error: jest.fn(), warning: jest.fn(), info: jest.fn() },
}));
const mockState = {
  lookups: { branchOptions: [], workLocationOptions: [{ value: "WL1", key: "WL1", label: "Riverside Clinic" }] },
  countries: { countriesOptions: [{ label: "Ireland" }] },
};
const mockDispatch = () => {};
jest.mock("react-redux", () => ({ useDispatch: () => mockDispatch, useSelector: (fn) => fn(mockState) }));
jest.mock("../profile/MemberSearch", () => () => <input aria-label="Member search" />);
// Fictional creditor details (IE29AIBK93115212345678 is the published example IBAN).
jest.mock("../../services/tenantBrandingService", () => ({
  fetchTenantOrganisationProfile: jest.fn(),
  mapOrganisationProfileToCreditorSnapshot: () => ({
    name: "Example Union",
    oin: "IE00ZZZ000000",
    iban: "IE29AIBK93115212345678",
    bic: "AIBKIE2D",
  }),
  getCreditorSnapshotMissingFields: () => [],
}));

const IMPL = process.env.DATEPICKER_IMPL === "antd" ? "antd" : "kit";
// From 3h-5 the kit fields read only the kit's form contexts and antd's only antd's, so a test of the
// form's disabled state reaching the date fields runs with the form and the pickers on the same
// implementation (both kit, as the app, or both antd); the mixed runs (no longer a combination the
// app has) passed up to 3h-4 with these same literal expectations.
const kitFormTest = (process.env.FORM_IMPL === "antd") === (IMPL === "antd") ? test : test.skip;
const ANTD = IMPL === "antd";
const VISIBLE = ".ant-picker-dropdown:not(.ant-picker-dropdown-hidden)";
const SEL = ANTD
  ? {
      root: ".ant-picker",
      range: ".ant-picker-range",
      popup: VISIBLE,
      day: (d) => `${VISIBLE} td.ant-picker-cell-in-view[title="${d}"] .ant-picker-cell-inner`,
      clear: ".ant-picker-clear",
    }
  : {
      root: ".ps-date",
      range: ".ps-date--range",
      popup: ".ps-date__popup",
      day: (d) => `.ps-date__popup td[data-day="${d}"]:not([data-outside]) button`,
      clear: ".ps-date__clear",
    };

// ---- a fixed "now" ------------------------------------------------------------------------------
const RealDate = Date;
const NOW = () => new RealDate(2026, 2, 29, 10, 7, 1, 234).getTime();
beforeAll(() => {
  global.Date = class extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(NOW());
      else super(...args);
    }
    static now() {
      return NOW();
    }
  };
  Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || (() => {});
  Element.prototype.scrollTo = Element.prototype.scrollTo || (() => {});
  window.scrollTo = () => {};
  window.matchMedia =
    window.matchMedia ||
    (() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  if (!window.ResizeObserver)
    window.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
});
afterAll(() => {
  global.Date = RealDate;
});
beforeEach(() => {
  jest.clearAllMocks();
  // the body is captured; the save then fails, so the drawer keeps the form as edited
  api.updatePaymentForm.mockImplementation(() => Promise.reject(new Error("not saved in tests")));
  fetchTenantOrganisationProfile.mockResolvedValue({ name: "Example Union" });
});
afterEach(() => {
  document.body.innerHTML = "";
});

// local wall-clock time -> the ISO string the app sends
const iso = (y, mo, d, h = 0, mi = 0, s = 0, ms = 0) => new RealDate(y, mo - 1, d, h, mi, s, ms).toISOString();
const endOfDay = (y, mo, d) => iso(y, mo, d, 23, 59, 59, 999);

// ---- helpers ------------------------------------------------------------------------------------
const wait = (ms = 40) => act(() => new Promise((r) => setTimeout(r, ms)));
const button = (label) => screen.queryAllByRole("button").find((b) => b.textContent.trim() === label);
const itemFor = (label) =>
  [...document.querySelectorAll(".ant-form-item, .ps-form-item")].find((el) => {
    const l = el.querySelector(".ant-form-item-label label, .ps-form-item__label label");
    return l && l.textContent.trim().startsWith(label);
  });
const fieldFor = (label, n = 0) => itemFor(label).querySelectorAll(SEL.root)[n];
const inputFor = (label, n = 0) => fieldFor(label).querySelectorAll("input")[n];
const errorFor = (label) => {
  const e = itemFor(label).querySelector(".ant-form-item-explain-error, .ps-form-item__explain-item--error");
  return e ? e.textContent : null;
};
const isOpen = () => !!document.querySelector(SEL.popup);
const openField = async (input) => {
  await act(async () => {
    fireEvent.mouseDown(input);
    input.focus();
    fireEvent.focus(input);
    fireEvent.mouseUp(input);
    fireEvent.click(input);
  });
  await wait(80);
};
const pick = async (d) => {
  const el = document.querySelector(SEL.day(d));
  if (!el) throw new Error(`day ${d} not shown`);
  await act(async () => fireEvent.click(el));
  await wait();
};
const key = (el, k, code) =>
  act(async () => {
    const init = { key: k, code: k, keyCode: code, which: code };
    fireEvent.keyDown(el, init);
    fireEvent.keyUp(el, init);
  });
const typeInto = async (el, text) => {
  await act(async () => fireEvent.change(el, { target: { value: text } }));
  await wait();
};
const blurAway = async () => {
  await act(async () => {
    fireEvent.mouseDown(document.body);
    if (document.activeElement) document.activeElement.blur();
  });
  await wait(300);
};
const clearField = async (root) => {
  await act(async () => fireEvent.mouseEnter(root));
  const x = root.querySelector(SEL.clear);
  if (!x) throw new Error("no clear icon");
  await act(async () => {
    fireEvent.mouseDown(x);
    fireEvent.mouseUp(x);
    fireEvent.click(x);
  });
  await wait(100);
};
const shownDay = (stored) => dayjs(stored).format("DD/MM/YYYY");
const dayIso = (stored) => dayjs(stored).format("YYYY-MM-DD");

// ---- payment forms ------------------------------------------------------------------------------
// Fictional records; one stored date in each form has a time of day.
const IBAN = "IE29AIBK93115212345678";
const SO_START = "2027-01-04T00:00:00.000Z";
const SO_SIG1 = "2026-12-01T14:25:00.000Z";
const SO_SIG2 = "2026-12-02T00:00:00.000Z";
const SO = (extra = {}) => ({
  _id: "f1",
  status: "draft",
  formType: "STANDING_ORDER",
  membershipNumber: "B1",
  ...extra,
  standingOrder: {
    debtorBankName: "Example Savings Bank",
    debtorIbanPlain: IBAN,
    startDate: SO_START,
    paymentFrequency: "Quarterly",
    installmentAmountEur: 74.75,
    annualMembershipFeeEur: 299,
    authorisationMode: "digital",
    signatureDates: [SO_SIG1, SO_SIG2],
    ...(extra.standingOrder || {}),
  },
});
const SD_COMMENCE = "2027-01-04T00:00:00.000Z";
const SD_SIGNED = "2026-12-01T09:30:15.500Z";
const SD = {
  _id: "f1",
  status: "draft",
  formType: "SALARY_DEDUCTION",
  membershipNumber: "B1",
  salaryDeduction: {
    memberFullName: "ANN EXAMPLE",
    employedAt: "Example General Hospital",
    payrollStaffNo: "P0001",
    commencingDate: SD_COMMENCE,
    signedDate: SD_SIGNED,
    authorisationMode: "digital",
  },
};
const DD_SIGNED = "2026-12-01T16:45:00.000Z";
const DD = {
  _id: "f1",
  status: "draft",
  formType: "DD_MANDATE",
  membershipNumber: "B1",
  directDebitMandate: {
    debtorName: "Ann Example",
    debtorAddress: "1 Example Street",
    debtorCity: "Exampletown",
    debtorPostcode: "X00 X000",
    debtorCountry: "Ireland",
    debtorIbanPlain: IBAN,
    signedDate: DD_SIGNED,
    authorisationMode: "digital",
    paymentTypeRecurrent: true,
  },
};

const renderForm = async (record) => {
  api.getPaymentForm.mockResolvedValue(record);
  render(<PaymentFormDetailDrawer open formId="f1" onClose={jest.fn()} onUpdated={jest.fn()} />);
  await wait(150);
};
const save = async () => {
  await act(async () => fireEvent.click(button("Save draft")));
  await wait(150);
};
const lastBody = () => api.updatePaymentForm.mock.calls[api.updatePaymentForm.mock.calls.length - 1][1];

describe(`Payment form dates (${IMPL})`, () => {
  test("renders the implementation under test; stored dates shown as DD/MM/YYYY; untouched Save sends them back byte-identical", async () => {
    await renderForm(SO());
    const start = inputFor("Start Date");
    expect(start.closest(SEL.root)).not.toBeNull();
    expect(start.closest(ANTD ? ".ps-date" : ".ant-picker")).toBeNull();
    expect(start.value).toBe(shownDay(SO_START));
    expect(inputFor("Signature Date").value).toBe(shownDay(SO_SIG1));
    const sigs = [...document.querySelectorAll(".ant-form-item, .ps-form-item")].filter((el) =>
      (el.querySelector(".ant-form-item-label label, .ps-form-item__label label")?.textContent || "").trim() === "Signature Date",
    );
    expect(sigs.map((el) => el.querySelector("input").value)).toEqual([shownDay(SO_SIG1), shownDay(SO_SIG2)]);
    await save();
    expect(api.updatePaymentForm).toHaveBeenCalledTimes(1);
    expect(lastBody().standingOrder).toMatchObject({ startDate: SO_START, signatureDates: [SO_SIG1, SO_SIG2] });
  });

  test("standing order: another day, a typed date and a pick into an empty field send local midnight", async () => {
    await renderForm(SO({ standingOrder: { signatureDates: [] } }));
    // the start date: another day of the shown month
    await openField(inputFor("Start Date"));
    expect(isOpen()).toBe(true);
    await pick("2027-01-11");
    expect(isOpen()).toBe(false);
    expect(inputFor("Start Date").value).toBe("11/01/2027");
    // an empty signature date opens on today's month; 29 March (Dublin's change) at midnight
    await openField(inputFor("Signature Date"));
    await pick("2026-03-29");
    await save();
    expect(lastBody().standingOrder).toMatchObject({
      startDate: iso(2027, 1, 11),
      signatureDates: [iso(2026, 3, 29)],
    });
    // typed, then Enter
    const start = inputFor("Start Date");
    await openField(start);
    await typeInto(start, "15/02/2027");
    await key(start, "Enter", 13);
    await wait(100);
    await blurAway();
    expect(inputFor("Start Date").value).toBe("15/02/2027");
    await save();
    expect(lastBody().standingOrder.startDate).toBe(iso(2027, 2, 15));
  });

  test("standing order: the same day picked again on a stored time (owner decision (a): kit keeps it, antd sent the start of the day)", async () => {
    await renderForm(SO());
    await openField(inputFor("Signature Date"));
    await pick(dayIso(SO_SIG1));
    expect(inputFor("Signature Date").value).toBe(shownDay(SO_SIG1));
    await save();
    const first = lastBody().standingOrder.signatureDates[0];
    if (ANTD) expect(first).toBe(dayjs(SO_SIG1).startOf("day").toISOString());
    else expect(first).toBe(SO_SIG1);
  });

  test("standing order: a cleared signature date is left out; a cleared start date blocks Save with its message", async () => {
    await renderForm(SO());
    const sig2 = [...document.querySelectorAll(".ant-form-item, .ps-form-item")]
      .filter((el) => (el.querySelector(".ant-form-item-label label, .ps-form-item__label label")?.textContent || "").trim() === "Signature Date")[1]
      .querySelector(SEL.root);
    await clearField(sig2);
    expect(sig2.querySelector("input").value).toBe("");
    await save();
    expect(lastBody().standingOrder.signatureDates).toEqual([SO_SIG1]);

    api.updatePaymentForm.mockClear();
    await clearField(fieldFor("Start Date"));
    expect(inputFor("Start Date").value).toBe("");
    await save();
    expect(api.updatePaymentForm).not.toHaveBeenCalled();
    expect(errorFor("Start Date")).toBe("Start date is required");
  });

  test("Enter in a date field sends nothing (closed, and after a typed date)", async () => {
    await renderForm(SO());
    const start = inputFor("Start Date");
    await act(async () => start.focus());
    await key(start, "Enter", 13);
    await wait(100);
    expect(api.updatePaymentForm).not.toHaveBeenCalled();
    await openField(start);
    await typeInto(start, "18/01/2027");
    await key(start, "Enter", 13);
    await wait(100);
    await key(inputFor("Start Date"), "Enter", 13);
    await wait(100);
    expect(api.updatePaymentForm).not.toHaveBeenCalled();
    expect(api.submitPaymentForm).not.toHaveBeenCalled();
    await blurAway();
    expect(inputFor("Start Date").value).toBe("18/01/2027");
  });

  kitFormTest("an active (read-only) standing order: every date is disabled and there is no Save", async () => {
    await renderForm(SO({ status: "active" }));
    const dateInputs = ["Start Date", "Signature Date"].map((l) => inputFor(l));
    const all = [...document.querySelectorAll(`.payment-form-drawer ${SEL.root} input, ${SEL.root} input`)];
    expect(all.length).toBeGreaterThanOrEqual(3);
    all.forEach((i) => expect(i.disabled).toBe(true));
    dateInputs.forEach((i) => expect(i.disabled).toBe(true));
    await openField(dateInputs[0]);
    expect(isOpen()).toBe(false);
    expect(button("Save draft")).toBeUndefined();
  });

  test("salary deduction: untouched dates go back unchanged; a pick sends midnight; a cleared commencing date blocks Save", async () => {
    await renderForm(SD);
    expect(inputFor("Commencing date").value).toBe(shownDay(SD_COMMENCE));
    expect(inputFor("DATE").value).toBe(shownDay(SD_SIGNED));
    await save();
    expect(lastBody().salaryDeduction).toMatchObject({ commencingDate: SD_COMMENCE, signedDate: SD_SIGNED });

    await openField(inputFor("DATE"));
    await pick("2026-12-03");
    await save();
    expect(lastBody().salaryDeduction).toMatchObject({ commencingDate: SD_COMMENCE, signedDate: iso(2026, 12, 3) });

    api.updatePaymentForm.mockClear();
    await clearField(fieldFor("Commencing date"));
    await save();
    expect(api.updatePaymentForm).not.toHaveBeenCalled();
    expect(errorFor("Commencing date")).toBe("Commencing date is required");
  });

  test("direct debit mandate: untouched signed date unchanged; a typed date sends midnight; cleared blocks Save", async () => {
    await renderForm(DD);
    expect(inputFor("Signature & Date").value).toBe(shownDay(DD_SIGNED));
    await save();
    expect(lastBody().directDebitMandate.signedDate).toBe(DD_SIGNED);

    const signed = inputFor("Signature & Date");
    await openField(signed);
    await typeInto(signed, "07/12/2026");
    await key(signed, "Enter", 13);
    await wait(100);
    await blurAway();
    await save();
    expect(lastBody().directDebitMandate.signedDate).toBe(iso(2026, 12, 7));

    api.updatePaymentForm.mockClear();
    await clearField(fieldFor("Signature & Date"));
    await save();
    expect(api.updatePaymentForm).not.toHaveBeenCalled();
    expect(errorFor("Signature & Date")).toBe("Signature date is required");
  });
});

// ---- direct debit run ---------------------------------------------------------------------------
const renderRun = async () => {
  const ref = React.createRef();
  // inside ConfigProvider, as in the app (antd's default messages then name the field by its label)
  render(
    <ConfigProvider>
      <CreateDirectDebitRunForm ref={ref} />
    </ConfigProvider>,
  );
  await wait(100);
  return ref;
};
const submit = async (ref) => {
  let body;
  let error;
  await act(async () => {
    try {
      body = await ref.current.submit();
    } catch (e) {
      error = e;
    }
  });
  await wait(50);
  return { body, error };
};
const rangeInputs = () => [...fieldFor("Collection period").querySelectorAll("input")];

describe(`Direct debit run dates (${IMPL})`, () => {
  test("defaults: this month as the period (start and end of day), collection in 14 days, no submission due date", async () => {
    const ref = await renderRun();
    expect(fieldFor("Collection period").matches(SEL.range)).toBe(true);
    expect(rangeInputs().map((i) => i.value)).toEqual(["01/03/2026", "31/03/2026"]);
    expect(inputFor("Collection date").value).toBe("12/04/2026");
    expect(inputFor("Submission due date").value).toBe("");
    const { body, error } = await submit(ref);
    expect(error).toBeUndefined();
    expect(body).toMatchObject({
      runType: "MONTHLY",
      periodStartDate: iso(2026, 3, 1),
      periodEndDate: endOfDay(2026, 3, 31),
      collectionDate: iso(2026, 4, 12),
    });
    expect(body.submissionDueDate).toBeUndefined();
    expect("submissionDueDate" in body).toBe(true);
  });

  test("picks: a period from 8 March to 29 March (both changes), a collection date and a submission due date", async () => {
    const ref = await renderRun();
    await openField(rangeInputs()[0]);
    await pick("2026-03-08");
    await pick("2026-03-29");
    await blurAway();
    expect(rangeInputs().map((i) => i.value)).toEqual(["08/03/2026", "29/03/2026"]);

    await openField(inputFor("Collection date"));
    await pick("2026-04-20");
    await openField(inputFor("Submission due date"));
    await pick("2026-03-31");
    const { body } = await submit(ref);
    expect(body).toMatchObject({
      periodStartDate: iso(2026, 3, 8),
      periodEndDate: endOfDay(2026, 3, 29),
      collectionDate: iso(2026, 4, 20),
      submissionDueDate: iso(2026, 3, 31),
    });
  });

  test("a typed collection date (Enter) is sent at the start of the day", async () => {
    const ref = await renderRun();
    const c = inputFor("Collection date");
    await openField(c);
    await typeInto(c, "05/05/2026");
    await key(c, "Enter", 13);
    await wait(100);
    await blurAway();
    expect(inputFor("Collection date").value).toBe("05/05/2026");
    const { body } = await submit(ref);
    expect(body.collectionDate).toBe(iso(2026, 5, 5));
  });

  test("setFromRun shows a stored run (across the October and November changes) and sends day bounds", async () => {
    const ref = await renderRun();
    const run = {
      runType: "AD_HOC",
      periodStartDate: iso(2026, 10, 20, 9, 15),
      periodEndDate: iso(2026, 11, 3, 18, 40),
      collectionDate: iso(2026, 10, 25, 1, 30),
      submissionDueDate: iso(2026, 11, 1, 12),
    };
    await act(async () => ref.current.setFromRun(run));
    await wait(100);
    expect(rangeInputs().map((i) => i.value)).toEqual(["20/10/2026", "03/11/2026"]);
    expect(inputFor("Collection date").value).toBe("25/10/2026");
    expect(inputFor("Submission due date").value).toBe("01/11/2026");
    const { body } = await submit(ref);
    expect(body).toMatchObject({
      runType: "AD_HOC",
      periodStartDate: iso(2026, 10, 20),
      periodEndDate: endOfDay(2026, 11, 3),
      collectionDate: iso(2026, 10, 25),
      submissionDueDate: iso(2026, 11, 1),
    });
  });

  test("a cleared period, then only a start picked, is a validation error with no body (never a TypeError)", async () => {
    const ref = await renderRun();
    await clearField(fieldFor("Collection period"));
    expect(rangeInputs().map((i) => i.value)).toEqual(["", ""]);
    let r = await submit(ref);
    expect(r.body).toBeUndefined();
    expect(r.error).toBeDefined();
    expect(r.error).not.toBeInstanceOf(TypeError);
    expect(r.error.errorFields.map((f) => [f.name.join("."), f.errors])).toEqual([
      ["periodRange", ["Select period start and end"]],
    ]);

    await openField(rangeInputs()[0]);
    await pick("2026-03-10");
    await blurAway();
    r = await submit(ref);
    expect(r.body).toBeUndefined();
    expect(r.error).not.toBeInstanceOf(TypeError);
    expect(r.error.errorFields.map((f) => f.name.join("."))).toEqual(["periodRange"]);
    expect(errorFor("Collection period")).toBe("Select period start and end");
  });

  test("a cleared collection date is a validation error; a cleared submission due date is left out", async () => {
    const ref = await renderRun();
    await openField(inputFor("Submission due date"));
    await pick("2026-03-31");
    await clearField(fieldFor("Submission due date"));
    let r = await submit(ref);
    expect(r.error).toBeUndefined();
    expect(r.body.submissionDueDate).toBeUndefined();

    await clearField(fieldFor("Collection date"));
    r = await submit(ref);
    expect(r.body).toBeUndefined();
    expect(r.error.errorFields.map((f) => f.name.join("."))).toEqual(["collectionDate"]);
    // 3h-3: the rule has no message; the default one names the field by its label
    for (let t = 0; t < 60 && !errorFor("Collection date"); t++) await wait(50);
    expect(errorFor("Collection date")).toBe("Please enter Collection date (ReqdColltnDt)");
  });
});
