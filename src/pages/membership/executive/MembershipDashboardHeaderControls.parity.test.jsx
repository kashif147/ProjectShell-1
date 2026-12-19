/**
 * Phase 3d-8: the aggregate membership report header chip selects (Month, Year; Rolling and
 * Audience on the workplace breakdown report). The page header renders them (Toolbar, variant
 * "inline") on /StatisticsReport and /WorkplaceBreakdownReport only: /MembershipDashboard is a
 * non-grid-toolbar route, so the chips are never shown there. They are run once against antd's Select
 * (DASHSELECT_IMPL=antd) and once against the kit Select (default). Same assertions both ways:
 * the options, the shown value, mouse and keyboard picks send the same header patch (numbers stay
 * numbers) and trigger the same reload once; re-picking the current value changes nothing.
 */
import React from "react";
import { act, fireEvent, render } from "@testing-library/react";
import MembershipDashboardHeaderControls from "./MembershipDashboardHeaderControls";
import { useFilters } from "../../../context/FilterContext";
import { bumpMembershipStatisticsReportReload } from "../../../utils/membershipStatisticsReportWorkspace";
import { bumpWorkplaceBreakdownReportReload } from "../../../utils/workplaceBreakdownReportWorkspace";

// The mock is unconditional and reads the switch in its factory (a jest.mock inside `if` is never
// applied).
jest.mock("../../../ui/select", () => {
  if (process.env.DASHSELECT_IMPL !== "antd") return jest.requireActual("../../../ui/select");
  const { Select } = jest.requireActual("antd");
  return { __esModule: true, Select, default: Select };
});
const SELECT_IMPL = process.env.DASHSELECT_IMPL === "antd" ? "antd" : "kit";
const SEL = {
  root: SELECT_IMPL === "kit" ? ".ps-select" : ".ant-select",
  control: SELECT_IMPL === "kit" ? ".ps-select__control" : ".ant-select-selector",
  option: SELECT_IMPL === "kit" ? ".ps-select__option" : ".ant-select-item-option",
  value: SELECT_IMPL === "kit" ? ".ps-select__value" : ".ant-select-selection-item",
};

let mockPath = "/StatisticsReport";
jest.mock("react-router-dom", () => ({ useLocation: () => ({ pathname: mockPath }) }));
jest.mock("../../../context/FilterContext", () => ({ useFilters: jest.fn() }));
jest.mock("../../../utils/membershipStatisticsReportWorkspace", () => ({ bumpMembershipStatisticsReportReload: jest.fn() }));
jest.mock("../../../utils/workplaceBreakdownReportWorkspace", () => ({ bumpWorkplaceBreakdownReportReload: jest.fn() }));

const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const chip = (label) =>
  [...document.querySelectorAll(".exec-dashboard-filter-chip")].find(
    (el) => el.querySelector(".filter-label")?.textContent.trim() === label,
  );
const selectIn = (label) => chip(label).querySelector(SEL.root);
const shown = (label) => selectIn(label).querySelector(SEL.value)?.textContent.trim();
const visibleOptions = () =>
  [...document.querySelectorAll(SEL.option)]
    .filter((o) => !o.closest(".ant-select-dropdown-hidden"))
    .map((o) => o.textContent.trim());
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
const key = (el, k, code) =>
  act(() => {
    const init = { key: k, code: k, keyCode: code, which: code };
    fireEvent.keyDown(el.querySelector("input"), init);
    fireEvent.keyUp(el.querySelector("input"), init);
  });

let ctx;
beforeAll(() => {
  Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || (() => {});
});
beforeEach(() => {
  ctx = {
    membershipDashboardHeader: { month: 3, year: 2026, includeStudents: false, includeHonorary: false, rollingMonths: 12, audienceScope: "full" },
    updateMembershipDashboardHeader: jest.fn(),
    bumpMembershipDashboardApply: jest.fn(),
    filtersState: {},
    updateFilter: jest.fn(),
    filterOptions: {},
  };
  useFilters.mockImplementation(() => ctx);
});
afterEach(() => {
  document.body.innerHTML = "";
});

describe(`Dashboard header chips (${SELECT_IMPL})`, () => {
  test("renders the implementation under test; Month and Year show the header values", () => {
    mockPath = "/StatisticsReport";
    render(<MembershipDashboardHeaderControls variant="inline" />);
    expect(selectIn("Month").classList.contains(SELECT_IMPL === "kit" ? "ps-select" : "ant-select")).toBe(true);
    expect(document.querySelector(SELECT_IMPL === "kit" ? ".ant-select" : ".ps-select")).toBeNull();
    expect(shown("Month")).toBe("March");
    expect(shown("Year")).toBe("2026");
    expect(chip("Rolling")).toBeUndefined();
  });

  test("statistics report: a mouse month pick sends a numeric patch and reloads that report once; re-picking the value does nothing", async () => {
    mockPath = "/StatisticsReport";
    render(<MembershipDashboardHeaderControls variant="inline" />);
    await open(selectIn("Month"));
    expect(visibleOptions().slice(0, 3)).toEqual(["January", "February", "March"]);
    await pick("July");
    expect(ctx.updateMembershipDashboardHeader).toHaveBeenCalledTimes(1);
    expect(ctx.updateMembershipDashboardHeader).toHaveBeenCalledWith({ month: 7 });
    expect(bumpMembershipStatisticsReportReload).toHaveBeenCalledTimes(1);

    await open(selectIn("Year"));
    await pick("2026");
    expect(ctx.updateMembershipDashboardHeader).toHaveBeenCalledTimes(1);
    expect(bumpMembershipStatisticsReportReload).toHaveBeenCalledTimes(1);
    expect(ctx.bumpMembershipDashboardApply).not.toHaveBeenCalled();
  });

  test("statistics report: a keyboard year pick (ArrowDown opens on 2026, ArrowDown, Enter) sends the number", async () => {
    mockPath = "/StatisticsReport";
    render(<MembershipDashboardHeaderControls variant="inline" />);
    const year = selectIn("Year");
    const current = new Date().getUTCFullYear();
    await key(year, "ArrowDown", 40);
    await wait(50);
    await key(year, "ArrowDown", 40);
    await key(year, "Enter", 13);
    await wait(300);
    const sent = ctx.updateMembershipDashboardHeader.mock.calls[0][0];
    expect(typeof sent.year).toBe("number");
    // the list runs from the current year down; 2026 is followed by the year before it
    expect(sent).toEqual({ year: current >= 2026 ? 2025 : current - 1 });
    expect(bumpMembershipStatisticsReportReload).toHaveBeenCalledTimes(1);
  });

  test("workplace breakdown report: Rolling and Audience picks send their values and reload that report", async () => {
    mockPath = "/WorkplaceBreakdownReport";
    render(<MembershipDashboardHeaderControls variant="inline" />);
    expect(shown("Rolling")).toBe("12 months");
    expect(shown("Audience")).toBe("Full overview");
    await open(selectIn("Rolling"));
    expect(visibleOptions()).toEqual(["6 months", "12 months", "13 months"]);
    await pick("6 months");
    expect(ctx.updateMembershipDashboardHeader).toHaveBeenLastCalledWith({ rollingMonths: 6 });
    await open(selectIn("Audience"));
    expect(visibleOptions()).toEqual(["Full overview", "Individual official", "Manager summary"]);
    await pick("Manager summary");
    expect(ctx.updateMembershipDashboardHeader).toHaveBeenLastCalledWith({ audienceScope: "manager" });
    expect(bumpWorkplaceBreakdownReportReload).toHaveBeenCalledTimes(2);
    expect(bumpMembershipStatisticsReportReload).not.toHaveBeenCalled();
    expect(ctx.bumpMembershipDashboardApply).not.toHaveBeenCalled();
  });
});
