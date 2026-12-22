/**
 * Phase 3f (Member Search): the real MemberSearch inside two finance call sites (every other suite
 * mocks it), once on antd's AutoComplete + Input (AUTOCOMPLETE_IMPL=antd) and once on the kit.
 * What reaches the host is pinned, with the APIs mocked (nothing is saved or created):
 * - payment form compose: the picked member's _id goes to the prefill request, and the form type
 *   it returns is shown; the member search request is the same GET as before.
 * - write-off: the identifier the drawer submits is the member's memberId (else _id), as before.
 *
 * Fixtures are fictional.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import axios from "axios";
import * as api from "../../api/paymentFormApi";
import PaymentFormDetailDrawer from "../paymentForms/PaymentFormDetailDrawer";
import WriteOffDrawer from "../finanace/WriteOffDrawer";
import { ExcelContext } from "../../context/ExcelContext";

jest.mock("../../ui/auto-complete", () => {
  if (process.env.AUTOCOMPLETE_IMPL !== "antd") return jest.requireActual("../../ui/auto-complete");
  const { AutoComplete } = jest.requireActual("antd");
  return { __esModule: true, AutoComplete, default: AutoComplete };
});
jest.mock("../../ui/input", () => {
  if (process.env.AUTOCOMPLETE_IMPL !== "antd") return jest.requireActual("../../ui/input");
  const { Input } = jest.requireActual("antd");
  return { __esModule: true, Input, default: Input };
});
jest.mock("antd/es/input/TextArea", () => require("antd/lib/input/TextArea"));
jest.mock("antd/es/checkbox/Checkbox", () => require("antd/lib/checkbox/Checkbox"));
jest.mock("axios");
jest.mock("../../api/paymentFormApi");
jest.mock("../../ui/feedback", () => ({
  message: { success: jest.fn(), error: jest.fn(), warning: jest.fn(), info: jest.fn() },
}));
jest.mock("../common/MyAlert", () => jest.fn());
jest.mock("../../context/TableColumnsContext ", () => ({ useTableColumns: () => ({ ProfileDetails: [] }) }));
const mockState = {
  lookups: { branchOptions: [], workLocationOptions: [{ label: "x" }] },
  countries: { countriesOptions: [], countriesData: [], loadingC: false },
  applications: { applications: [], applicationsLoading: false },
  contactType: { contactTypes: [], contactTypesloading: false, error: null },
  contact: { contacts: [], contactsLoading: false },
};
jest.mock("react-redux", () => ({
  useDispatch: () => () => ({ unwrap: () => Promise.resolve({}) }),
  useSelector: (fn) => fn(mockState),
}));
jest.mock("react-router-dom", () => ({ useLocation: () => ({ pathname: "/Finance" }), useNavigate: () => jest.fn() }));
jest.mock("../../context/UnsavedFormContext", () => ({
  useConfirmUnsavedLeave: () => () => Promise.resolve(true),
  useAllowNextNavigationAfterConfirm: () => () => {},
  useRegisterUnsavedFormGuard: () => {},
}));

const ANTD = process.env.AUTOCOMPLETE_IMPL === "antd";
const OPTION = ANTD
  ? ".ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option"
  : ".ps-autocomplete__option";
const BASE = "https://profile.example.test/api";
const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const options = () => [...document.querySelectorAll(OPTION)];
const memberField = () => document.querySelector('input[placeholder^="Search by name"]');

const ANN = {
  _id: "p-ann",
  memberId: "M-ann",
  membershipNumber: "EX102",
  personalInfo: { forename: "Ann", surname: "Example" },
  contactInfo: { personalEmail: "ann@example.com" },
};
const BOB = { _id: "p-bob", membershipNumber: "EX10", personalInfo: { forename: "Bob", surname: "Sample" }, contactInfo: {} };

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
  process.env.REACT_APP_PROFILE_SERVICE_URL = BASE;
});
beforeEach(() => {
  localStorage.setItem("token", "test-token-not-real");
  axios.get.mockReset();
  axios.get.mockImplementation(() => Promise.resolve({ data: { data: { results: [ANN, BOB] } } }));
  jest.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  console.log.mockRestore();
  document.body.innerHTML = "";
});

const searchAndPick = async (text, index) => {
  act(() => memberField().focus());
  fireEvent.change(memberField(), { target: { value: text } });
  await wait(400);
  expect(axios.get).toHaveBeenCalledWith(`${BASE}/profile/search?q=${text}`, {
    headers: { Authorization: "Bearer test-token-not-real" },
  });
  fireEvent.click(options()[index]);
  await wait(100);
};

test("payment form compose: the picked member's _id goes to the prefill request", async () => {
  api.prefillPaymentForm.mockResolvedValue({ formType: "SALARY_DEDUCTION", allowedFormType: "SALARY_DEDUCTION" });
  render(<PaymentFormDetailDrawer open createMode createFormType="STANDING_ORDER" onClose={jest.fn()} />);
  await wait(50);
  await searchAndPick("ex", 1);
  expect(api.prefillPaymentForm).toHaveBeenCalledTimes(1);
  expect(api.prefillPaymentForm).toHaveBeenCalledWith("p-ann", undefined);
  await wait(50);
  expect(screen.getAllByText(/salary deduction/i).length).toBeGreaterThan(0);
  expect(api.createPaymentForm).not.toHaveBeenCalled();
});

test("write-off: the submitted identifier is the member's memberId (else _id)", async () => {
  const onSubmit = jest.fn(() => false);
  render(
    <ExcelContext.Provider value={{ batchTotals: {}, excelData: [] }}>
      <WriteOffDrawer open onClose={jest.fn()} onSubmit={onSubmit} prefillWriteOffAmountEuro={12.5} />
    </ExcelContext.Provider>,
  );
  await wait(50);
  await searchAndPick("ex", 1);
  // period bucket (kit Select via CustomSelect): open, pick "Overdue (Arrears)"
  const bucket = [...document.querySelectorAll(".ps-select")].find((el) =>
    el.closest(".my-input-wrapper, .ps-field")?.textContent.includes("Period"),
  ) || document.querySelector(".ps-select");
  fireEvent.mouseDown(bucket.querySelector(".ps-select__control"));
  await wait(20);
  fireEvent.click([...document.querySelectorAll(".ps-select__option")].find((o) => o.textContent === "Overdue (Arrears)"));
  await wait(20);
  const submit = [...document.querySelectorAll("button")].find((b) => /^(Submit|Add|Save)$/.test(b.textContent.trim()));
  await act(async () => fireEvent.click(submit));
  await wait(20);
  expect(onSubmit).toHaveBeenCalledTimes(1);
  expect(onSubmit.mock.calls[0][0].memberId).toBe("M-ann");
  expect(onSubmit.mock.calls[0][0].amountEuros).toBe(12.5);
});
