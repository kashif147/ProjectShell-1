/**
 * Phase 3d-7 (finance selectors): the payment form drawer's selects, run once against antd's
 * Select (FINANCESELECT_IMPL=antd) and once against the kit Select (default). Same assertions both
 * ways, on the exact request body "Save draft" sends (the API is mocked; nothing is saved):
 * a stored value that is not among the options is shown and sent back unchanged; mouse, keyboard
 * and search picks send the option's value; a frequency pick recalculates the instalment from the
 * annual fee (to the cent); clearing the required bank blocks the save with no request.
 * The amount and IBAN/BIC fields are not changed by this phase and their known defects are not
 * pinned here.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import * as api from "../../api/paymentFormApi";
import PaymentFormDetailDrawer from "./PaymentFormDetailDrawer";

jest.mock("antd/es/input/TextArea", () => require("antd/lib/input/TextArea"));
jest.mock("../../ui/form", () =>
  process.env.FORM_IMPL === "antd" ? { Form: require("antd").Form } : jest.requireActual("../../ui/form"),
);
jest.mock("../../api/paymentFormApi");
jest.mock("../../ui/feedback", () => ({
  message: { success: jest.fn(), error: jest.fn(), warning: jest.fn(), info: jest.fn() },
}));
// Fictional lookups: work location values are lookup ids, labels are names (as LookupsSlice).
const mockState = {
  lookups: {
    branchOptions: [],
    workLocationOptions: [
      { value: "WL1", key: "WL1", label: "Riverside Clinic" },
      { value: "WL2", key: "WL2", label: "Hilltop Hospital" },
    ],
  },
  countries: { countriesOptions: [{ label: "Ireland" }, { label: "France" }] },
};
const mockDispatch = () => {};
jest.mock("react-redux", () => ({ useDispatch: () => mockDispatch, useSelector: (fn) => fn(mockState) }));
jest.mock("../profile/MemberSearch", () => () => <input aria-label="Member search" />);

// The mock is unconditional and reads the switch in its factory (a jest.mock inside `if` is never
// applied).
jest.mock("../../ui/select", () => {
  if (process.env.FINANCESELECT_IMPL !== "antd") return jest.requireActual("../../ui/select");
  const { Select } = jest.requireActual("antd");
  return { __esModule: true, Select, default: Select };
});
const SELECT_IMPL = process.env.FINANCESELECT_IMPL === "antd" ? "antd" : "kit";
const SEL = {
  root: SELECT_IMPL === "kit" ? ".ps-select" : ".ant-select",
  control: SELECT_IMPL === "kit" ? ".ps-select__control" : ".ant-select-selector",
  option: SELECT_IMPL === "kit" ? ".ps-select__option" : ".ant-select-item-option",
  clear: SELECT_IMPL === "kit" ? ".ps-select__clear" : ".ant-select-clear",
};

const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const button = (label) => screen.queryAllByRole("button").find((b) => b.textContent.trim() === label);
// the select inside the form item whose label starts with the text
const selectFor = (label) => {
  const item = [...document.querySelectorAll(".ant-form-item, .ps-form-item")].find((el) =>
    (el.querySelector("label")?.textContent || "").trim().startsWith(label),
  );
  return item && item.querySelector(SEL.root);
};
const shownText = (el) => {
  const v = el.querySelector(SELECT_IMPL === "kit" ? ".ps-select__value" : ".ant-select-selection-item");
  return v ? v.textContent.trim() : "";
};
const visibleOptions = () =>
  [...document.querySelectorAll(SEL.option)]
    .filter((o) => !o.closest(".ant-select-dropdown-hidden"))
    .map((o) => o.textContent.trim());
const input = (el) => el.querySelector("input");
const key = (el, k, code) =>
  act(() => {
    const init = { key: k, code: k, keyCode: code, which: code };
    fireEvent.keyDown(input(el), init);
    fireEvent.keyUp(input(el), init);
  });
const open = async (el) => {
  await act(async () => fireEvent.mouseDown(el.querySelector(SEL.control)));
  await wait(50);
};
const pick = async (text) => {
  const o = [...document.querySelectorAll(SEL.option)].find(
    (x) => x.textContent.trim() === text && !x.closest(".ant-select-dropdown-hidden"),
  );
  await act(async () => fireEvent.click(o));
  await wait(50);
};
const type = async (el, text) => {
  await act(async () => fireEvent.change(input(el), { target: { value: text } }));
  await wait(50);
};
const amountShown = () => {
  const item = [...document.querySelectorAll(".ant-form-item, .ps-form-item")].find(
    (el) => (el.querySelector("label")?.textContent || "").trim() === "Amount",
  );
  return item.querySelector("input").value;
};
const save = async () => {
  await act(async () => fireEvent.click(button("Save draft")));
  await wait(100);
};
const lastBody = () => api.updatePaymentForm.mock.calls[api.updatePaymentForm.mock.calls.length - 1][1];

// Fictional records. IE29AIBK93115212345678 is the published example IBAN.
const IBAN = "IE29AIBK93115212345678";
const SO = {
  _id: "f1",
  status: "draft",
  formType: "STANDING_ORDER",
  membershipNumber: "B1",
  standingOrder: {
    debtorBankName: "Example Savings Bank",
    debtorIbanPlain: IBAN,
    startDate: "2027-01-04T00:00:00.000Z",
    paymentFrequency: "Quarterly",
    installmentAmountEur: 74.75,
    annualMembershipFeeEur: 299,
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
    employedAt: "Example General Hospital",
    payrollStaffNo: "P0001",
    commencingDate: "2027-01-04T00:00:00.000Z",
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
    debtorAddress: "1 Example Street",
    debtorCity: "Exampletown",
    debtorPostcode: "X00 X000",
    debtorCountry: "Northern Example",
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
  // the body is captured; the save then fails, so the drawer keeps the form as edited (a success
  // would re-hydrate it from the response)
  api.updatePaymentForm.mockImplementation(() => Promise.reject(new Error("not saved in tests")));
});
afterEach(() => {
  document.body.innerHTML = "";
});

const renderForm = async (record) => {
  api.getPaymentForm.mockResolvedValue(record);
  render(<PaymentFormDetailDrawer open formId="f1" onClose={jest.fn()} onUpdated={jest.fn()} />);
  await wait(100);
};

describe(`Payment form selects (${SELECT_IMPL})`, () => {
  test("renders the implementation under test", async () => {
    await renderForm(SO);
    expect(selectFor("Bank Name")).toBeTruthy();
    expect(selectFor("Bank Name").classList.contains(SELECT_IMPL === "kit" ? "ps-select" : "ant-select")).toBe(true);
    expect(document.querySelector(SELECT_IMPL === "kit" ? ".ant-select" : ".ps-select")).toBeNull();
  });

  test("standing order untouched: a stored bank not in the list, the frequency and the amount are sent unchanged", async () => {
    await renderForm(SO);
    expect(shownText(selectFor("Bank Name"))).toBe("Example Savings Bank");
    expect(shownText(selectFor("Frequency"))).toBe("Quarterly");
    expect(amountShown()).toBe("74.75");
    await save();
    expect(api.updatePaymentForm).toHaveBeenCalledTimes(1);
    const so = lastBody().standingOrder;
    expect(so.debtorBankName).toBe("Example Savings Bank");
    expect(so.paymentFrequency).toBe("Quarterly");
    expect(so.installmentAmountEur).toBe(74.75);
    expect(so.debtorIban).toBe(IBAN);
  });

  test("frequency picks (mouse, then keyboard) recalculate the instalment to the cent and are sent", async () => {
    await renderForm(SO);
    const freq = selectFor("Frequency");
    await open(freq);
    expect(visibleOptions()).toEqual(["Weekly", "Fortnightly", "Monthly", "Quarterly", "Annually"]);
    await pick("Monthly");
    expect(shownText(freq)).toBe("Monthly");
    expect(amountShown()).toBe("24.92");
    await save();
    expect(lastBody().standingOrder).toMatchObject({ paymentFrequency: "Monthly", installmentAmountEur: 24.92 });

    // keyboard: open with ArrowDown, move down to Fortnightly (from Monthly: up one), Enter
    await key(freq, "ArrowDown", 40);
    await wait(50);
    await key(freq, "ArrowUp", 38);
    await key(freq, "Enter", 13);
    await wait(300);
    expect(shownText(freq)).toBe("Fortnightly");
    expect(amountShown()).toBe("11.50");
    await save();
    expect(lastBody().standingOrder).toMatchObject({ paymentFrequency: "Fortnightly", installmentAmountEur: 11.5 });
  });

  test("bank: a search pick sends the option; clearing it blocks Save with no request", async () => {
    await renderForm(SO);
    const bank = selectFor("Bank Name");
    await open(bank);
    await type(bank, "ulst");
    expect(visibleOptions()).toEqual(["Ulster Bank"]);
    await key(bank, "Enter", 13);
    await wait(300);
    expect(shownText(bank)).toBe("Ulster Bank");
    await save();
    expect(lastBody().standingOrder.debtorBankName).toBe("Ulster Bank");

    api.updatePaymentForm.mockClear();
    await act(async () => fireEvent.mouseDown(bank.querySelector(SEL.clear)));
    // antd clears on mousedown (the icon is then gone), the kit on click
    if (bank.querySelector(SEL.clear)) await act(async () => fireEvent.click(bank.querySelector(SEL.clear)));
    await wait(100);
    expect(shownText(bank)).toBe("");
    await save();
    expect(api.updatePaymentForm).not.toHaveBeenCalled();
    const item = bank.closest(".ant-form-item, .ps-form-item");
    expect(item.querySelector(".ant-form-item-explain-error, .ps-form-item__explain-item--error").textContent).toBe("Required");
  });

  test("salary deduction: a stored work location not in the list is sent unchanged; a search pick sends the lookup id", async () => {
    await renderForm(SD);
    const where = selectFor("EMPLOYED AT");
    expect(shownText(where)).toBe("Example General Hospital");
    await save();
    expect(lastBody().salaryDeduction.employedAt).toBe("Example General Hospital");

    await open(where);
    await type(where, "hill");
    expect(visibleOptions()).toEqual(["Hilltop Hospital"]);
    await pick("Hilltop Hospital");
    expect(shownText(where)).toBe("Hilltop Hospital");
    await save();
    expect(lastBody().salaryDeduction).toMatchObject({ employedAt: "WL2", payrollStaffNo: "P0001" });
  });

  test("direct debit: a stored country not in the list is sent unchanged; a pick sends the country name", async () => {
    await renderForm(DD);
    const country = selectFor("Country");
    expect(shownText(country)).toBe("Northern Example");
    await save();
    expect(lastBody().directDebitMandate).toMatchObject({ debtorCountry: "Northern Example", debtorIban: IBAN, paymentTypeRecurrent: true });

    await open(country);
    await type(country, "fra");
    await key(country, "Enter", 13);
    await wait(300);
    expect(shownText(country)).toBe("France");
    await save();
    expect(lastBody().directDebitMandate.debtorCountry).toBe("France");
  });
});
