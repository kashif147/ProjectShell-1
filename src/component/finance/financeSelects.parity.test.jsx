/**
 * Phase 3d-7 (finance selectors): the direct debit run type and the year-end fiscal year selects,
 * run once against antd's Select (FINANCESELECT_IMPL=antd) and once against the kit Select
 * (default). Same assertions both ways, on the exact values the forms send (APIs mocked; nothing
 * is created): the run type is the enum from <Option> children (default MONTHLY, a mouse or
 * keyboard pick its value); the fiscal year stays a number, a pick loads that year once, a
 * read-only year disables Create Preview, and the preview request carries the picked year.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import axios from "axios";
import CreateDirectDebitRunForm from "./CreateDirectDebitRunForm";
import YearEndRenewal from "../../pages/membership/YearEndRenewal";
import { fetchTenantOrganisationProfile } from "../../services/tenantBrandingService";

jest.mock("axios");
// 3h-3: the form container on antd's Form (FORM_IMPL=antd) or the kit Form (default)
jest.mock("../../ui/form", () =>
  process.env.FORM_IMPL === "antd" ? { Form: require("antd").Form } : jest.requireActual("../../ui/form"),
);
jest.mock("../../ui/feedback", () => ({
  message: { success: jest.fn(), error: jest.fn(), warning: jest.fn(), info: jest.fn() },
}));
jest.mock("../../config/serviceUrls", () => ({
  ...jest.requireActual("../../config/serviceUrls"),
  getSubscriptionServiceBaseUrl: () => "https://subscription.test/api",
}));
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

// The mock is unconditional and reads the switch in its factory (a jest.mock inside `if` is never
// applied).
jest.mock("../../ui/select", () => {
  if (process.env.FINANCESELECT_IMPL !== "antd") return jest.requireActual("../../ui/select");
  const { Select } = jest.requireActual("antd");
  return { __esModule: true, Select, Option: Select.Option, default: Select };
});
const SELECT_IMPL = process.env.FINANCESELECT_IMPL === "antd" ? "antd" : "kit";
const SEL = {
  root: SELECT_IMPL === "kit" ? ".ps-select" : ".ant-select",
  control: SELECT_IMPL === "kit" ? ".ps-select__control" : ".ant-select-selector",
  option: SELECT_IMPL === "kit" ? ".ps-select__option" : ".ant-select-item-option",
};

const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const button = (label) => screen.queryAllByRole("button").find((b) => b.textContent.trim() === label);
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
const isImpl = (el) => el.classList.contains(SELECT_IMPL === "kit" ? "ps-select" : "ant-select");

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
  Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || (() => {});
});
afterEach(() => {
  document.body.innerHTML = "";
});

describe(`Direct debit run type (${SELECT_IMPL})`, () => {
  // set per test: CRA's resetMocks clears jest.fn implementations
  beforeEach(() => fetchTenantOrganisationProfile.mockResolvedValue({ name: "Example Union" }));
  const renderRun = async () => {
    const ref = React.createRef();
    render(<CreateDirectDebitRunForm ref={ref} />);
    await wait(100);
    return ref;
  };

  test("default MONTHLY is sent; a mouse pick sends its enum", async () => {
    const ref = await renderRun();
    const type = selectFor("Run type") || document.querySelector(SEL.root);
    expect(isImpl(type)).toBe(true);
    expect(shownText(type)).toBe("Monthly");
    let body;
    await act(async () => {
      body = await ref.current.submit();
    });
    expect(body.runType).toBe("MONTHLY");
    expect(body.creditorSnapshot).toEqual({
      name: "Example Union",
      oin: "IE00ZZZ000000",
      iban: "IE29AIBK93115212345678",
      bic: "AIBKIE2D",
    });

    await open(type);
    expect(visibleOptions()).toEqual(["Monthly", "Bi-weekly", "Annual", "Ad hoc"]);
    await pick("Bi-weekly");
    expect(shownText(type)).toBe("Bi-weekly");
    await act(async () => {
      body = await ref.current.submit();
    });
    expect(body.runType).toBe("BI_WEEKLY");
  });

  test("keyboard pick (ArrowDown opens on Monthly, ArrowDown twice, Enter) sends its enum; setFromRun shows a run's type", async () => {
    const ref = await renderRun();
    const type = document.querySelector(SEL.root);
    await key(type, "ArrowDown", 40);
    await wait(50);
    await key(type, "ArrowDown", 40);
    await key(type, "ArrowDown", 40);
    await key(type, "Enter", 13);
    await wait(300);
    expect(shownText(type)).toBe("Annual");
    let body;
    await act(async () => {
      body = await ref.current.submit();
    });
    expect(body.runType).toBe("ANNUAL");

    await act(async () =>
      ref.current.setFromRun({
        runType: "AD_HOC",
        periodStartDate: "2027-01-01T00:00:00.000Z",
        periodEndDate: "2027-12-31T00:00:00.000Z",
        collectionDate: "2027-01-15T00:00:00.000Z",
      }),
    );
    await wait(50);
    expect(shownText(type)).toBe("Ad hoc");
    await act(async () => {
      body = await ref.current.submit();
    });
    expect(body.runType).toBe("AD_HOC");
  });
});

describe(`Year-end fiscal year (${SELECT_IMPL})`, () => {
  const YEARS = {
    defaultFiscalYear: 2026,
    years: [
      { fiscalYear: 2027, status: "NOT_STARTED", canCreatePreview: true },
      { fiscalYear: 2026, status: "NOT_STARTED", canCreatePreview: true },
      { fiscalYear: 2025, status: "COMPLETED", canCreatePreview: false },
    ],
  };
  beforeEach(() => {
    jest.clearAllMocks();
    axios.get.mockImplementation((url) =>
      Promise.resolve({ data: { data: /year-options$/.test(url) ? YEARS : null } }),
    );
    // the preview request is captured, then fails (no polling starts)
    axios.post.mockImplementation(() => Promise.reject(new Error("not created in tests")));
  });
  const byYearCalls = () => axios.get.mock.calls.map((c) => c[0]).filter((u) => /by-year/.test(u));

  test("the default year is selected; a pick loads that year once and stays a number in the preview request", async () => {
    render(<YearEndRenewal />);
    await wait(150);
    const year = selectFor("Fiscal year");
    expect(isImpl(year)).toBe(true);
    expect(shownText(year)).toBe("2026");
    await open(year);
    expect(visibleOptions()).toEqual(["2027", "2026", "2025 (COMPLETED)"]);
    const before = byYearCalls().length;
    await pick("2027");
    await wait(100);
    expect(shownText(year)).toBe("2027");
    expect(byYearCalls().slice(before)).toEqual(["https://subscription.test/api/renewalBatches/by-year/2027"]);
    expect(document.querySelector('input[id="name"]').value).toBe("Year-end renewal 2027");

    await act(async () => fireEvent.click(button("Create Preview")));
    await wait(100);
    expect(axios.post).toHaveBeenCalledTimes(1);
    expect(axios.post.mock.calls[0][0]).toBe("https://subscription.test/api/renewalBatches");
    expect(axios.post.mock.calls[0][1]).toEqual({ name: "Year-end renewal 2027", fiscalYear: 2027 });
  });

  test("a read-only (completed) year picked by keyboard disables Create Preview; no request", async () => {
    render(<YearEndRenewal />);
    await wait(150);
    const year = selectFor("Fiscal year");
    await key(year, "ArrowDown", 40);
    await wait(50);
    await key(year, "ArrowDown", 40);
    await key(year, "Enter", 13);
    await wait(300);
    expect(shownText(year)).toBe("2025 (COMPLETED)");
    expect(button("Create Preview").disabled).toBe(true);
    expect(axios.post).not.toHaveBeenCalled();
  });
});
