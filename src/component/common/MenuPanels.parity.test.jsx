/**
 * Functional parity for the Menu-based dropdown panels (phase 2d-3b): SimpleMenu ("More" filters
 * and row / export action menus), the column chooser (Gridmenu), CreateClaim, MyMenu and
 * JiraLikeMenu. Run once against antd's Dropdown + Menu (DROPDOWN_IMPL=antd) and once against the
 * kit pair (default); the app contexts and the drawers they open are stubbed.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import SimpleMenu from "./SimpleMenu";
import Gridmenu from "./Gridmenu";
import MyMenu from "./MyMenu";
import JiraLikeMenu from "./JiraLikeMenu";
import CreateClaim from "../claim/CreateClaim";

jest.mock("../../ui/dropdown", () =>
  process.env.DROPDOWN_IMPL === "antd"
    ? { Dropdown: require("antd").Dropdown }
    : jest.requireActual("../../ui/dropdown"),
);
jest.mock("../../ui/menu", () =>
  process.env.DROPDOWN_IMPL === "antd"
    ? { Menu: require("antd").Menu }
    : jest.requireActual("../../ui/menu"),
);

// Phase 3b-3a: the menus' Checkbox, antd (CHOICE_IMPL=antd) or the kit (default).
jest.mock("../../ui/checkbox", () =>
  process.env.CHOICE_IMPL === "antd"
    ? { Checkbox: require("antd").Checkbox }
    : jest.requireActual("../../ui/checkbox"),
);

const mockTable = {};
const mockFilters = {};
jest.mock("../../context/TableColumnsContext ", () => ({
  useTableColumns: () => mockTable,
}));
jest.mock("../../context/FilterContext", () => ({
  useFilters: () => mockFilters,
}));
jest.mock("../../context/AuthorizationContext", () => ({
  useAuthorization: () => ({ hasAnyRole: () => false }),
}));
jest.mock("react-redux", () => ({
  useDispatch: () => () => {},
  useSelector: (fn) =>
    fn({
      applications: { applications: [] },
      applicationWithFilter: { applications: [], currentTemplateId: "" },
      paymentFormsWithFilter: { paymentForms: [] },
      screenFilter: { screenFilterChanged: {} },
    }),
}));
const mockDrawerOpen = {};
// A function declaration: jest.mock factories are hoisted above the test's imports.
function mockStub(name) {
  return function MockDrawer(props) {
    const open = props.open ?? props.isOpen ?? props.visible ?? false;
    mockDrawerOpen[name] = open;
    return null;
  };
}
jest.mock("../TransferRequests", () => mockStub("TransferRequests"));
jest.mock("../CareerBreakDrawer", () => mockStub("CareerBreak"));
jest.mock("../details/ChangeCategoryDrawer", () => mockStub("ChangeCategory"));
jest.mock("./ContactDrawer", () => mockStub("Contact"));
jest.mock("./UndoCancellationModal", () => mockStub("UndoCancel"));
jest.mock("./ExportCSV", () => () => <span>Export CSV</span>);
jest.mock("./ExportPDF", () => () => <span>Export PDF</span>);
jest.mock("./MyDrawer", () => (props) => {
  // CreateClaim's drawers: shown by title while open.
  return props.open ? <div data-testid="drawer">{props.title}</div> : null;
});

const ANTD = process.env.DROPDOWN_IMPL === "antd";
const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const menuOpen = () =>
  [...document.querySelectorAll(".ant-dropdown-menu-root")].some(
    (el) =>
      !el.closest(".ant-dropdown-hidden") &&
      !el.closest('[data-state="closed"]'),
  );
// rc-menu (antd) also renders a hidden copy of the children to measure them: use the visible one.
const visible = (text) =>
  screen
    .getAllByText(text)
    .find(
      (el) =>
        !el.closest('[aria-hidden="true"]') &&
        !el.closest('[style*="display: none"]'),
    );
const click = (el) =>
  act(async () => {
    fireEvent.pointerDown(el);
    fireEvent.mouseDown(el);
    fireEvent.mouseUp(el);
    fireEvent.click(el);
  });

beforeAll(() => {
  if (!window.matchMedia)
    window.matchMedia = () => ({
      matches: false,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
    });
  window.alert = jest.fn();
});

beforeEach(() => {
  Object.keys(mockDrawerOpen).forEach((k) => delete mockDrawerOpen[k]);
  Object.assign(mockTable, {
    columns: {},
    searchFilters: {},
    gridData: [],
    setGridData: jest.fn(),
    globleFilters: [],
    getProfile: jest.fn(),
    ProfileDetails: {},
    updateSelectedTitles: jest.fn(),
    updateColumns: jest.fn(),
    handleCheckboxFilterChange: jest.fn(),
    updateSelectedTemplate: jest.fn(),
    reorderGridColumns: jest.fn(),
    topSearchData: {},
    rowIndex: 0,
    state: {},
    updateState: jest.fn(),
    updateLookupValue: jest.fn(),
    filterGridDataFtn: jest.fn(),
    updateCompByTitleColumn: jest.fn(),
    handleCompChang: jest.fn(),
  });
  Object.assign(mockFilters, {
    currentPageFilters: ["Email", "Grade", "Region"],
    visibleFilters: ["Email"],
    toggleFilter: jest.fn(),
    resetFilters: jest.fn(),
    activePage: "Profile",
    filtersState: {},
    applyTemplateFilters: jest.fn(),
  });
});

const inRouter = (ui, path = "/Summary") =>
  render(<MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>);

describe(`Menu-based panels on ${ANTD ? "antd" : "the kit"}`, () => {
  test('SimpleMenu "More": search, ticking and Reset keep it open; leaving closes it', async () => {
    inRouter(<SimpleMenu title="More" triggerClassName="gray-btn butn" />);
    await act(async () => fireEvent.mouseEnter(screen.getByText("More")));
    await wait(300);
    expect(menuOpen()).toBe(true);
    const search = visible("Filters (Profile)") && document.querySelector(
      'input[placeholder="Search filters..."]',
    );
    await click(search);
    await act(async () => fireEvent.change(search, { target: { value: "gr a" } }));
    await wait(30);
    expect(menuOpen()).toBe(true);
    await click(visible("Grade"));
    expect(mockFilters.toggleFilter).toHaveBeenCalledWith("Grade", true);
    await click(visible("Email"));
    expect(mockFilters.toggleFilter).toHaveBeenLastCalledWith("Email", false);
    await click(visible("Reset"));
    expect(mockFilters.resetFilters).toHaveBeenCalledTimes(1);
    await wait(50);
    expect(menuOpen()).toBe(true);
    await act(async () => fireEvent.mouseLeave(screen.getByText("More")));
    await wait(400);
    expect(menuOpen()).toBe(false);
  });

  test("SimpleMenu row actions: plain item calls actions and closes; drawer items stay open", async () => {
    const actions = jest.fn();
    const attachedFtn = jest.fn();
    inRouter(
      <SimpleMenu
        title={<span>dots</span>}
        data={{ Delete: "false", Attached: "false", View: "false", "Transfer Requests": false, "Career Break": false }}
        isCheckBox={false}
        actions={actions}
        attachedFtn={attachedFtn}
        record={{ _id: "r1" }}
        index={0}
      />,
    );
    const open = async () => {
      await act(async () => fireEvent.mouseEnter(screen.getByText("dots")));
      await wait(300);
      expect(menuOpen()).toBe(true);
    };
    await open();
    await click(visible("View"));
    await wait(300);
    expect(actions).toHaveBeenCalledTimes(1);
    expect(actions.mock.calls[0][0].key).toBe("View");
    expect(menuOpen()).toBe(false);

    await open();
    await click(visible("Transfer Requests"));
    await wait(100);
    expect(actions).toHaveBeenCalledTimes(1);
    expect(mockDrawerOpen.TransferRequests).toBe(true);
    expect(menuOpen()).toBe(true);
    await click(visible("Career Break"));
    expect(mockDrawerOpen.CareerBreak).toBe(true);
    expect(mockTable.getProfile).toHaveBeenCalled();
    expect(menuOpen()).toBe(true);

    await click(visible("Attached"));
    await wait(300);
    expect(attachedFtn).toHaveBeenCalledTimes(1);
    expect(actions).toHaveBeenCalledTimes(2);
    expect(actions.mock.calls[1][0].key).toBe("Attached");
    expect(menuOpen()).toBe(false);
  });

  test("SimpleMenu export menu: keys reach actions", async () => {
    const actions = jest.fn();
    inRouter(
      <SimpleMenu title="Export" data={{ "Export PDF": true, "Export CSV": true }} isCheckBox={false} actions={actions} />,
    );
    await act(async () => fireEvent.mouseEnter(screen.getByText("Export")));
    await wait(300);
    await click(visible("Export CSV"));
    await wait(300);
    expect(actions).toHaveBeenCalledTimes(1);
    expect(actions.mock.calls[0][0].key).toBe("Export CSV");
    expect(menuOpen()).toBe(false);
  });

  test("Gridmenu: search filters, ticking keeps it open; outside click closes and clears search", async () => {
    const cols = [
      { title: "Membership No", dataIndex: "regNo", isGride: true },
      { title: "Email", dataIndex: "email", isGride: true },
      { title: "Grade", dataIndex: "grade", isGride: true },
    ];
    const setColumnsDragbe = jest.fn();
    function Harness() {
      const [list, setList] = React.useState(cols);
      return (
        <>
          <Gridmenu
            title="Columns"
            screenName="Profile"
            setColumnsDragbe={setColumnsDragbe}
            columnsForFilter={list}
            setColumnsForFilter={setList}
          />
          <button type="button">outside</button>
        </>
      );
    }
    inRouter(<Harness />);
    await click(screen.getByText("Columns"));
    await wait(50);
    expect(menuOpen()).toBe(true);
    const search = document.querySelector('input[placeholder="Search columns..."]');
    await click(search);
    await act(async () => fireEvent.change(search, { target: { value: "em" } }));
    await wait(30);
    expect(menuOpen()).toBe(true);
    expect(visible("Email")).toBeTruthy();
    expect(screen.queryAllByText("Grade").filter((el) => !el.closest('[aria-hidden="true"]') && !el.closest('[style*="display: none"]'))).toHaveLength(0);
    const emailBox = visible("Email").closest("label").querySelector("input");
    await click(emailBox);
    await wait(30);
    expect(mockTable.handleCheckboxFilterChange).toHaveBeenCalledWith("email", false, "Profile", undefined);
    expect(setColumnsDragbe).toHaveBeenCalledTimes(1);
    expect(
      setColumnsDragbe.mock.calls[0][0].map((c) => [c.dataIndex, c.isGride]),
    ).toEqual([
      ["regNo", true],
      ["grade", true],
    ]);
    expect(mockTable.reorderGridColumns).toHaveBeenLastCalledWith("Profile", ["regNo", "grade"]);
    expect(menuOpen()).toBe(true);
    await act(async () => {
      fireEvent.pointerDown(screen.getByText("outside"));
      fireEvent.mouseDown(screen.getByText("outside"));
      fireEvent.click(screen.getByText("outside"));
    });
    await wait(50);
    expect(menuOpen()).toBe(false);
    await click(screen.getByText("Columns"));
    await wait(50);
    expect(document.querySelector('input[placeholder="Search columns..."]').value).toBe("");
    expect(visible("Grade")).toBeTruthy();
    await act(async () =>
      fireEvent.keyDown(document.querySelector('input[placeholder="Search columns..."]'), {
        key: "Escape", code: "Escape", keyCode: 27, which: 27,
      }),
    );
    await wait(50);
    expect(menuOpen()).toBe(false);
  });

  test("CreateClaim: item click opens its drawer once and closes; search box click closes", async () => {
    inRouter(<CreateClaim />, "/ClaimSummary");
    const open = async () => {
      await click(screen.getByText("Create"));
      await wait(50);
      expect(menuOpen()).toBe(true);
    };
    await open();
    await click(visible("Life Assurance (Member)"));
    await wait(50);
    expect(screen.getAllByTestId("drawer").map((d) => d.textContent)).toEqual([
      "Garda Life Assurance Claim",
    ]);
    expect(menuOpen()).toBe(false);

    await open();
    // The menu's search box (the menu's only text input; antd's or, since 3c-9, the kit's).
    const searchBox = document.querySelector(
      '.ant-dropdown-menu-root input:not([type="checkbox"])',
    );
    expect(searchBox).not.toBeNull();
    await click(searchBox);
    await wait(50);
    expect(menuOpen()).toBe(false);
  });

  test("CreateClaim: a checkbox inside an item toggles its drawer once and closes the menu", async () => {
    inRouter(<CreateClaim />, "/ClaimSummary");
    await click(screen.getByText("Create"));
    await wait(50);
    const label = visible("Life Assurance (Partner)");
    await click(label.closest("label").querySelector("input"));
    await wait(50);
    expect(screen.queryAllByTestId("drawer").map((d) => d.textContent)).toEqual([
      "Partner Life Assurance Claim",
    ]);
    expect(menuOpen()).toBe(false);
  });

  test("MyMenu: items API; item onClick runs and the menu closes", async () => {
    const onExport = jest.fn();
    render(
      <MyMenu
        items={[
          { key: "export_csv", label: "Export as CSV", icon: <i className="xls" />, onClick: onExport },
        ]}
      />,
    );
    await click(document.querySelector(".anticon-ellipsis"));
    await wait(50);
    expect(menuOpen()).toBe(true);
    const item = visible("Export as CSV").closest("li");
    expect(item.querySelector(".xls.ant-dropdown-menu-item-icon")).not.toBeNull();
    await click(visible("Export as CSV"));
    await wait(50);
    expect(onExport).toHaveBeenCalledTimes(1);
    expect(onExport.mock.calls[0][0].key).toBe("export_csv");
    expect(menuOpen()).toBe(false);
  });

  test("JiraLikeMenu: clicking a lookup's checkbox input updates it and keeps it open", async () => {
    mockTable.searchFilters = {
      Profile: [{ titleColumn: "Grade", lookups: { Senior: false, Junior: false }, comp: "=" }],
    };
    render(
      <MemoryRouter initialEntries={[{ pathname: "/Summary", state: { search: "Profile" } }]}>
        <JiraLikeMenu title="Grade" isSimple />
      </MemoryRouter>,
    );
    await click(screen.getByText("Grade"));
    await wait(50);
    expect(menuOpen()).toBe(true);
    await click(visible("Senior").closest("label").querySelector("input"));
    await wait(50);
    expect(mockTable.updateLookupValue).toHaveBeenCalledWith("Grade", "Senior", true);
    expect(mockTable.filterGridDataFtn).toHaveBeenCalledWith("Grade", "Senior", "=");
    expect(menuOpen()).toBe(true);
  });
});
