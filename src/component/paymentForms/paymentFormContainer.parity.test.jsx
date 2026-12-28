/**
 * Phase 3h-4 (payment form drawer and IBAN / BIC fields): the real payment form detail drawer with
 * its form container on antd's Form (FORM_IMPL=antd) and on the kit Form (default). Same
 * assertions both ways. Everything is offline: the payment form API is mocked, nothing is saved,
 * submitted or uploaded.
 *
 * Pinned: the exact request bodies "Save draft" sends for the three form types (untouched and
 * after typing IBAN / BIC: the fields' normalize and display formatting); the IBAN / BIC
 * validation messages, item status and feedback icon; the organisation-IBAN guard; the validation
 * summary message and that a failed validation sends nothing; the "Authorisation on file" guard;
 * that Enter in a field sends nothing; that an active (read-only) form disables every field;
 * what two Save draft clicks in the same moment send (existing form and new form) and show (a
 * spurious "Save failed" beside "Saved": a recorded defect, pinned as it is). The IBAN / BIC
 * focus loss while typing key by key (a recorded defect) is checked in the real browser (harness),
 * not here: jsdom does not move focus when a node is rebuilt the way a browser does.
 * Scroll to the first error (form.scrollToField) needs layout, so it is checked in the harness too.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import * as api from "../../api/paymentFormApi";
import { message } from "../../ui/feedback";
import PaymentFormDetailDrawer from "./PaymentFormDetailDrawer";

jest.mock("antd/es/input/TextArea", () => require("antd/lib/input/TextArea"));
// The mock is unconditional and reads the switch in its factory (a jest.mock inside `if` is never
// applied).
jest.mock("../../ui/form", () =>
  process.env.FORM_IMPL === "antd" ? { Form: require("antd").Form } : jest.requireActual("../../ui/form"),
);
jest.mock("../../api/paymentFormApi");
jest.mock("../../ui/feedback", () => ({
  message: { success: jest.fn(), error: jest.fn(), warning: jest.fn(), info: jest.fn() },
}));
// Fictional lookups.
const mockState = {
  lookups: {
    branchOptions: [],
    workLocationOptions: [{ value: "WL1", key: "WL1", label: "Riverside Clinic" }],
  },
  countries: { countriesOptions: [{ label: "Ireland" }] },
};
const mockDispatch = () => {};
jest.mock("react-redux", () => ({ useDispatch: () => mockDispatch, useSelector: (fn) => fn(mockState) }));
// A new form needs a member: the stand-in picks a fictional one.
jest.mock("../profile/MemberSearch", () => (props) => (
  <button type="button" onClick={() => props.onSelectCallback({ _id: "P-1" })}>
    Pick member
  </button>
));

const IMPL = process.env.FORM_IMPL === "antd" ? "antd" : "kit";
// From 3h-5 the kit fields read only the kit's form contexts, so a test of the form's status or
// disabled state reaching the fields runs on the kit Form only (the app's container); its antd Form
// run (antd's Form with the kit fields, no longer a combination the app has) passed up to 3h-4 with
// these same literal expectations.
const kitFormTest = process.env.FORM_IMPL === "antd" ? test.skip : test;
const ITEM = IMPL === "antd" ? ".ant-form-item" : ".ps-form-item";
const ERR = IMPL === "antd" ? ".ant-form-item-explain-error" : ".ps-form-item__explain-item--error";
const HAS = (status) => (IMPL === "antd" ? `ant-form-item-has-${status}` : `ps-form-item--has-${status}`);
const FEEDBACK = IMPL === "antd" ? ".ant-form-item-feedback-icon" : ".ps-form-item__feedback-icon";

const wait = (ms = 0) => act(() => new Promise((r) => setTimeout(r, ms)));
const button = (label) => screen.queryAllByRole("button").find((b) => b.textContent.trim() === label);
const itemFor = (label) =>
  [...document.querySelectorAll(ITEM)].find((el) => (el.querySelector("label")?.textContent || "").trim() === label);
const inputFor = (label) => itemFor(label).querySelector("input, textarea");
const errorOf = (label) => [...itemFor(label).querySelectorAll(ERR)].map((e) => e.textContent.trim());
const type = async (label, value) => {
  await act(async () => fireEvent.change(inputFor(label), { target: { value } }));
  await wait(50);
};
const save = async () => {
  await act(async () => fireEvent.click(button("Save draft")));
  await wait(100);
};
const lastUpdate = () => api.updatePaymentForm.mock.calls[api.updatePaymentForm.mock.calls.length - 1];

// Fictional records. IE29AIBK93115212345678 is the published example IBAN; IE64IRCE92050112345678
// another published example.
const IBAN = "IE29AIBK93115212345678";
const ORG_IBAN = "IE64IRCE92050112345678";
const SO = {
  _id: "f1",
  status: "draft",
  formType: "STANDING_ORDER",
  membershipNumber: "B1",
  standingOrder: {
    debtorBankName: "Example Savings Bank",
    debtorBankAddress: "1 Example Road",
    debtorAccountName: "Ann Example",
    debtorIbanPlain: IBAN,
    debtorBicPlain: "AIBKIE2D",
    startDate: "2027-01-04T00:00:00.000Z",
    paymentFrequency: "Quarterly",
    installmentAmountEur: 74.75,
    annualMembershipFeeEur: 299,
    signatureDates: ["2026-12-01T00:00:00.000Z"],
    authorisationMode: "digital",
  },
};
const SD = {
  _id: "f1",
  status: "draft",
  formType: "SALARY_DEDUCTION",
  membershipNumber: "B1",
  salaryDeduction: {
    memberFullName: "ANN EXAMPLE",
    employedAt: "WL1",
    payrollStaffNo: "P0001",
    commencingDate: "2027-01-04T00:00:00.000Z",
    signedDate: "2026-12-01T00:00:00.000Z",
    authorisationMode: "digital",
  },
};
const DD = {
  _id: "f1",
  status: "draft",
  formType: "DD_MANDATE",
  membershipNumber: "B1",
  directDebitMandate: {
    debtorName: "Ann Example",
    debtorAddress: "1 Example Street\nApartment 2",
    debtorCity: "Exampletown",
    debtorPostcode: "X00 X000",
    debtorCountry: "Ireland",
    debtorIbanPlain: IBAN,
    signedDate: "2026-12-01T00:00:00.000Z",
    authorisationMode: "digital",
    paymentTypeRecurrent: true,
  },
};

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
  window.scrollTo = () => {};
  Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || (() => {});
});
beforeEach(() => {
  jest.clearAllMocks();
  // the body is captured; the save then fails, so the drawer keeps the form as edited
  api.updatePaymentForm.mockImplementation(() => Promise.reject(new Error("not saved in tests")));
  api.createPaymentForm.mockImplementation(() => Promise.reject(new Error("not saved in tests")));
});
afterEach(() => {
  document.body.innerHTML = "";
});

const renderForm = async (record) => {
  api.getPaymentForm.mockResolvedValue(record);
  render(<PaymentFormDetailDrawer open formId="f1" onClose={jest.fn()} onUpdated={jest.fn()} />);
  await wait(100);
};

describe("payment form container", () => {
  test("renders the form container under test", async () => {
    await renderForm(SO);
    const form = document.querySelector(".payment-form-drawer__panel form");
    expect(form.classList.contains(IMPL === "antd" ? "ant-form" : "ps-form")).toBe(true);
    expect(document.querySelector(IMPL === "antd" ? ".ps-form" : ".ant-form")).toBeNull();
  });

  test("standing order untouched: the exact body Save draft sends; IBAN and BIC shown formatted", async () => {
    await renderForm(SO);
    expect(inputFor("IBAN").value).toBe("IE29 AIBK 9311 5212 3456 78");
    expect(inputFor("BIC").value).toBe("AIBKIE2D");
    await save();
    expect(api.updatePaymentForm).toHaveBeenCalledTimes(1);
    expect(lastUpdate()).toEqual([
      "f1",
      {
        standingOrder: {
          debtorBankName: "Example Savings Bank",
          debtorBankAddress: "1 Example Road",
          debtorAccountName: "Ann Example",
          debtorIban: IBAN,
          debtorBic: "AIBKIE2D",
          startDate: "2027-01-04T00:00:00.000Z",
          paymentFrequency: "Quarterly",
          installmentAmountEur: 74.75,
          signatureDates: ["2026-12-01T00:00:00.000Z"],
          authorisationMode: "digital",
        },
      },
    ]);
  });

  test("salary deduction untouched: the exact body", async () => {
    await renderForm(SD);
    await save();
    expect(api.updatePaymentForm).toHaveBeenCalledTimes(1);
    expect(lastUpdate()).toEqual([
      "f1",
      {
        salaryDeduction: {
          memberFullName: "ANN EXAMPLE",
          employedAt: "WL1",
          payrollStaffNo: "P0001",
          commencingDate: "2027-01-04T00:00:00.000Z",
          signedDate: "2026-12-01T00:00:00.000Z",
          authorisationMode: "digital",
        },
      },
    ]);
  });

  test("direct debit untouched: the exact body (address lines joined, recurrent)", async () => {
    await renderForm(DD);
    expect(inputFor("Debtor account number – IBAN").value).toBe("IE29 AIBK 9311 5212 3456 78");
    await save();
    expect(api.updatePaymentForm).toHaveBeenCalledTimes(1);
    expect(lastUpdate()[1]).toEqual({
      directDebitMandate: {
        debtorName: "Ann Example",
        debtorAddress: "1 Example Street\nApartment 2",
        debtorCity: "Exampletown",
        debtorPostcode: "X00 X000",
        debtorCountry: "Ireland",
        debtorIban: IBAN,
        debtorBic: undefined,
        signedDate: "2026-12-01T00:00:00.000Z",
        authorisationMode: "digital",
        paymentTypeRecurrent: true,
      },
    });
  });

  kitFormTest("typed IBAN / BIC: normalize, display formatting, status and feedback icon, the stored values", async () => {
    await renderForm(DD);
    const ibanLabel = "Debtor account number – IBAN";
    const bicLabel = "Debtor bank identifier code – BIC";
    expect(itemFor(ibanLabel).classList.contains(HAS("success"))).toBe(true);
    expect(itemFor(ibanLabel).querySelector(FEEDBACK)).toBeTruthy();
    expect(itemFor(bicLabel).querySelector(FEEDBACK)).toBeNull();

    await type(ibanLabel, "ie64 irce 9205 0112 3456");
    expect(inputFor(ibanLabel).value).toBe("IE64 IRCE 9205 0112 3456");
    expect(itemFor(ibanLabel).classList.contains(HAS("error"))).toBe(true);
    expect(errorOf(ibanLabel)).toEqual(["IBAN check digits are invalid"]);
    expect(itemFor(ibanLabel).querySelector(FEEDBACK)).toBeTruthy();

    await type(ibanLabel, "ie64 irce 9205 0112 3456 78");
    expect(inputFor(ibanLabel).value).toBe("IE64 IRCE 9205 0112 3456 78");
    // antd removes a cleared error after its leave motion; the kit at once
    await wait(400);
    expect(errorOf(ibanLabel)).toEqual([]);
    expect(itemFor(ibanLabel).classList.contains(HAS("success"))).toBe(true);

    await type(bicLabel, "irce ie2d xyz9");
    expect(inputFor(bicLabel).value).toBe("IRCEIE2DXYZ");
    await type(bicLabel, "ircx");
    expect(errorOf(bicLabel)).toEqual(["Invalid BIC format"]);
    expect(itemFor(bicLabel).classList.contains(HAS("error"))).toBe(true);
    await save();
    expect(api.updatePaymentForm).not.toHaveBeenCalled();
    expect(message.error).toHaveBeenLastCalledWith("Invalid BIC format");

    await type(bicLabel, "irceie2d");
    expect(itemFor(bicLabel).classList.contains(HAS("success"))).toBe(true);
    await save();
    expect(api.updatePaymentForm).toHaveBeenCalledTimes(1);
    expect(lastUpdate()[1].directDebitMandate.debtorIban).toBe("IE64IRCE92050112345678");
    expect(lastUpdate()[1].directDebitMandate.debtorBic).toBe("IRCEIE2D");
  });

  test("an empty IBAN: required message, the item not marked by the status helper", async () => {
    await renderForm(SO);
    await type("IBAN", "");
    expect(errorOf("IBAN")).toEqual(["IBAN is required"]);
    expect(itemFor("IBAN").querySelector(FEEDBACK)).toBeNull();
    await save();
    expect(api.updatePaymentForm).not.toHaveBeenCalled();
    expect(message.error).toHaveBeenLastCalledWith("IBAN is required");
  });

  test("the organisation's own IBAN as the debtor's: the item shows the guard message and nothing is sent", async () => {
    await renderForm({ ...SO, standingOrder: { ...SO.standingOrder, beneficiaryIban: ORG_IBAN } });
    await type("IBAN", ORG_IBAN);
    const shown = errorOf("IBAN");
    expect(shown).toHaveLength(1);
    expect(itemFor("IBAN").classList.contains(HAS("error"))).toBe(true);
    await save();
    expect(api.updatePaymentForm).not.toHaveBeenCalled();
    expect(message.error).toHaveBeenLastCalledWith(shown[0]);
  });

  test("several required fields empty: the summary message lists them in form order; nothing is sent", async () => {
    await renderForm({ ...SD, salaryDeduction: { authorisationMode: "digital" } });
    await save();
    expect(api.updatePaymentForm).not.toHaveBeenCalled();
    expect(message.error.mock.calls).toEqual([
      [
        "Please complete the highlighted fields: Name is required; Employed at is required; Payroll / staff number is required; Commencing date is required",
      ],
    ]);
  });

  test("Authorisation on file without a scan: the guard message; nothing is sent", async () => {
    await renderForm({ ...SO, standingOrder: { ...SO.standingOrder, authorisationMode: "on_file" } });
    await save();
    expect(api.updatePaymentForm).not.toHaveBeenCalled();
    expect(message.error).toHaveBeenLastCalledWith("Upload the scanned form to use 'Authorisation on file'.");
  });

  test("Enter in a field sends nothing", async () => {
    await renderForm(SO);
    const el = inputFor("Account Name");
    await act(async () => {
      fireEvent.keyDown(el, { key: "Enter", code: "Enter", keyCode: 13, which: 13 });
      fireEvent.keyPress(el, { key: "Enter", code: "Enter", keyCode: 13, which: 13, charCode: 13 });
      fireEvent.submit(el.closest("form"));
    });
    await wait(100);
    expect(api.updatePaymentForm).not.toHaveBeenCalled();
    expect(api.createPaymentForm).not.toHaveBeenCalled();
  });

  // 3h-5: the whole drawer, every focusable or role control (buttons, fields, number handlers, the
  // on-file variant too): only Close, Download PDF copy and Cancel stay usable; the same list as on
  // develop's kit code (antd's form contexts) before 3h-5
  kitFormTest("an active form is read-only: every field and button in it is disabled; only Close, Download PDF copy and Cancel are usable", async () => {
    const onFile = (r, key) => ({ ...r, [key]: { ...r[key], authorisationMode: "on_file" } });
    const records = [SO, SD, DD, onFile(SO, "standingOrder"), onFile(SD, "salaryDeduction"), onFile(DD, "directDebitMandate")];
    for (const record of records) {
      await renderForm({ ...record, status: "active" });
      const form = document.querySelector(".payment-form-drawer__panel form");
      const fields = [...form.querySelectorAll("input, textarea, select, button")];
      expect(fields.length).toBeGreaterThan(5);
      expect(fields.filter((c) => !c.disabled).map((c) => c.outerHTML.slice(0, 80))).toEqual([]);
      const usable = [...document.body.querySelectorAll("input, textarea, select, button, a[href], [role='button'], [role='switch'], [role='checkbox'], [role='radio'], [role='combobox'], [role='spinbutton'], [tabindex]:not([tabindex='-1'])")].filter(
        (c) => !(c.matches(":disabled") || c.getAttribute("aria-disabled") === "true" || c.closest("[class*='--disabled'], [class*='-disabled']")) && c.getAttribute("role") !== "dialog",
      );
      expect(usable.map((c) => (c.getAttribute("aria-label") || c.textContent).trim())).toEqual(["Close", "Download PDF copy", "Cancel"]);
      expect(screen.queryByRole("button", { name: /save|submit|approve/i })).toBeNull();
      document.body.innerHTML = "";
    }
  });

  test("existing form: two Save draft clicks in the same moment", async () => {
    await renderForm(SO);
    await act(async () => {
      fireEvent.click(button("Save draft"));
      fireEvent.click(button("Save draft"));
    });
    await wait(150);
    // one request, as on antd's Form (pinned, both ways)
    expect(api.updatePaymentForm).toHaveBeenCalledTimes(1);
  });

  // A recorded defect, pinned as it is on antd's Form (not fixed here): the first click's validation
  // is superseded by the second's and rejects with no field errors, so that click shows the
  // generic "Save failed" while the second click saves.
  test("existing form: two same-moment Save draft clicks with the save succeeding: one request, Saved and a spurious Save failed", async () => {
    api.updatePaymentForm.mockImplementation((id, body) => Promise.resolve({ ...SO, standingOrder: { ...SO.standingOrder } }));
    const onUpdated = jest.fn();
    api.getPaymentForm.mockResolvedValue(SO);
    render(<PaymentFormDetailDrawer open formId="f1" onClose={jest.fn()} onUpdated={onUpdated} />);
    await wait(100);
    await act(async () => {
      fireEvent.click(button("Save draft"));
      fireEvent.click(button("Save draft"));
    });
    await wait(150);
    expect(api.updatePaymentForm).toHaveBeenCalledTimes(1);
    expect(message.success.mock.calls).toEqual([["Saved"]]);
    expect(message.error.mock.calls).toEqual([["Save failed"]]);
    expect(onUpdated).toHaveBeenCalledTimes(1);
  });

  test("new form: two Save clicks in the same moment", async () => {
    api.prefillPaymentForm.mockResolvedValue({ ...SO, _id: undefined, profileId: "P-1", allowedFormType: "STANDING_ORDER" });
    render(<PaymentFormDetailDrawer open createMode createFormType="STANDING_ORDER" onClose={jest.fn()} onUpdated={jest.fn()} />);
    await wait(100);
    await act(async () => fireEvent.click(button("Pick member")));
    await wait(150);
    expect(api.prefillPaymentForm).toHaveBeenCalledTimes(1);
    const saveLabel = screen.queryAllByRole("button").map((b) => b.textContent.trim()).find((t) => /^Save/.test(t));
    await act(async () => {
      fireEvent.click(button(saveLabel));
      fireEvent.click(button(saveLabel));
    });
    await wait(150);
    expect(saveLabel).toBe("Save");
    expect(api.createPaymentForm).toHaveBeenCalledTimes(1);
    expect(api.createPaymentForm.mock.calls[0]).toEqual([
      {
        profileId: "P-1",
        formType: "STANDING_ORDER",
        standingOrder: {
          debtorBankName: "Example Savings Bank",
          debtorBankAddress: "1 Example Road",
          debtorAccountName: "Ann Example",
          debtorIban: IBAN,
          debtorBic: "AIBKIE2D",
          startDate: "2027-01-04T00:00:00.000Z",
          paymentFrequency: "Quarterly",
          installmentAmountEur: 74.75,
          signatureDates: ["2026-12-01T00:00:00.000Z"],
          authorisationMode: "digital",
        },
      },
    ]);
  });
});
