/**
 * Phase 4d: the non-financial drawer tables, pinned on antd's Table FIRST (the commit before the switch,
 * owner 2027-01-01: "Capture the existing antd drawer behaviour before changing the components,
 * particularly Contact drawer selection ordering") and run unchanged on the kit Table afterwards.
 * Real call sites: MyDrawer's Solicitors table (Add Member) and Approvals table, CareerBreakDrawer,
 * LookupRecordDrawer and ContactDrawer. Queries are implementation-neutral (rows by data-row-key,
 * headers and checkboxes by element, the spinner by either implementation's class).
 * MyDrawer's Critical Illness payments table stays antd (Phase 4e, owner 2027-01-01): not covered here.
 *
 *   CI=true npx react-scripts test --watchAll=false src/component/common/drawerTables.parity
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import MyDrawer from "./MyDrawer";
import CareerBreakDrawer from "../CareerBreakDrawer";
import LookupRecordDrawer from "../configuration/LookupRecordDrawer";
import ContactDrawer from "./ContactDrawer";
import { ExcelContext } from "../../context/ExcelContext";

// Jest runs CommonJS: MyDrawer imports antd's ES build of TextArea directly.
jest.mock("antd/es/input/TextArea", () => require("antd/lib/input/TextArea"));
const mockTableColumns = { selectLokups: {}, lookupsForSelect: {}, disableFtn: jest.fn(), isDisable: false, ProfileDetails: {} };
jest.mock("../../context/TableColumnsContext ", () => ({ useTableColumns: () => mockTableColumns }));
// One stable store state (new arrays on every render would loop MyDrawer's state sync).
const mockState = {
  applications: { applications: [], applicationsLoading: false },
  contactType: { contactTypes: [{ _id: "ct1", contactType: "IRO" }], contactTypesloading: false, error: null },
  contact: {
    contacts: [
      { _id: "c1", surname: "Byrne", forename: "Aoife", contactPhone: "000 0001", contactEmail: "a@example.test", contactTypeId: { contactType: "IRO" }, contactAddress: { buildingOrHouse: "1", eircode: "X00 0001" } },
      { _id: "c2", surname: "Walsh", forename: "Brian", contactTypeId: { contactType: "IRO" } },
      { _id: "c3", surname: "Other", forename: "Not listed", contactTypeId: { contactType: "Solicitor" } },
    ],
    contactsLoading: false,
  },
  lookups: { selectedWorkLocations: [{ _id: "wl1", lookupname: "Fictional Ward" }] },
  countries: { countriesData: [], loadingC: false }, // MyInput (LookupRecordDrawer)
};
const mockDispatch = () => {};
jest.mock("react-redux", () => ({
  useDispatch: () => mockDispatch,
  useSelector: (fn) => fn(mockState),
}));
jest.mock("react-router-dom", () => ({ useNavigate: () => jest.fn(), useLocation: () => ({ pathname: "/x" }) }));
jest.mock("../profile/MemberSearch", () => () => <input aria-label="Member search" />);
jest.mock("./UnifiedPagination", () => () => <nav aria-label="Pagination" />);
jest.mock("./MyDatePicker", () => () => <input aria-label="Date" />);
jest.mock("../configuration/ParentLookupSelect", () => () => <input aria-label="Parent" />);
const mockConfirm = jest.fn();
jest.mock("./MyConfirm", () => (opts) => mockConfirm(opts));
const mockUsers = { list: [] };
jest.mock("../../services/roleUsersService", () => ({
  fetchCatalogRoles: async () => [{ _id: "role-1" }],
  fetchUsersByRoleId: async () => mockUsers.list,
}));
jest.mock("../../utils/officerRoles", () => ({ resolveOfficerRoleIdForDrawer: () => "role-1" }));

beforeAll(() => {
  window.matchMedia =
    window.matchMedia ||
    ((query) => ({ matches: false, media: query, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
});
beforeEach(() => {
  mockConfirm.mockReset();
  mockState.contact.contactsLoading = false;
});
afterEach(() => {
  document.body.innerHTML = "";
});

const wait = (ms = 40) => act(() => new Promise((r) => setTimeout(r, ms)));
const button = (label) => screen.queryAllByRole("button").find((b) => b.textContent.trim() === label);
const tableIn = (root) => root.querySelector("table");
const rowsOf = (table) => Array.from(table.querySelectorAll("tbody tr.ant-table-row, tbody tr.ps-table__row"));
const ANTD_TABLE = (table) => Boolean(table.closest(".ant-table-wrapper"));
const keysOf = (table) => rowsOf(table).map((r) => r.getAttribute("data-row-key"));
const headersOf = (table) =>
  Array.from(table.querySelectorAll("thead th"))
    .map((th) => th.textContent.trim())
    .filter(Boolean);
const rowBox = (table, key) => table.querySelector(`tbody tr[data-row-key="${key}"] input[type=checkbox], tbody tr[data-row-key="${key}"] input[type=radio]`);
const boxAt = (table, i) => rowsOf(table)[i].querySelector("input[type=checkbox], input[type=radio]");
const checkedAt = (table) => rowsOf(table).map((r) => Boolean(r.querySelector("input")?.checked));
const headBox = (table) => table.querySelector("thead input[type=checkbox]");
const checkedKeys = (table) => rowsOf(table).filter((r) => r.querySelector("input")?.checked).map((r) => r.getAttribute("data-row-key"));
const spinning = () => Boolean(document.querySelector(".ant-spin-spinning, .ps-table__spin"));
const emptyText = (table) => table.querySelector("tbody").textContent.trim();
// the drawer-tbl hook (App.css) and the row stripes stay on every migrated table
const hooks = (table) => ({
  drawerTbl: Boolean(table.closest(".drawer-tbl")),
  rowClasses: rowsOf(table).map((r) => (r.className.includes("odd-row") ? "odd" : r.className.includes("even-row") ? "even" : "-")),
});

const withExcel = (ui) => <ExcelContext.Provider value={{ excelData: [], selectedRowIndex: null, selectedRowData: null }}>{ui}</ExcelContext.Provider>;

describe("MyDrawer: Solicitors table (Add Member)", () => {
  const open = async () => {
    render(withExcel(<MyDrawer open title="Fictional" isAddMemeber add={() => {}} onClose={() => {}}><input aria-label="Field" /></MyDrawer>));
    await wait();
    fireEvent.click(button("Add Member"));
    await wait(80);
    const table = Array.from(document.querySelectorAll("table")).find((t) => headersOf(t).includes("Eircode"));
    expect(table).toBeTruthy();
    return table;
  };

  test("columns, the IRO contacts only, nested paths, the hooks", async () => {
    const table = await open();
    expect(headersOf(table).slice(0, 9)).toEqual(["Surname", "Forename", "Phone", "Email", "Building/House", "Street/Road", "Area/Town", "City/Postcode", "Eircode"]);
    // antd (pinned 2027-01-01, before the switch): no rowKey at this call site and the contacts carry no
    // `key`, so the rows had no data-row-key. The kit (owner 2027-01-01): keyed by the contact's _id
    expect(rowsOf(table)).toHaveLength(2);
    expect(keysOf(table)).toEqual(ANTD_TABLE(table) ? [null, null] : ["c1", "c2"]);
    const first = rowsOf(table)[0].textContent;
    expect(first).toContain("Byrne");
    expect(first).toContain("X00 0001");
    expect(rowsOf(table)[1].textContent).toContain("Walsh");
    expect(hooks(table)).toEqual({ drawerTbl: true, rowClasses: ["even", "odd"] });
  });

  test("select-all selects both rows and clears both", async () => {
    const table = await open();
    fireEvent.click(headBox(table));
    await wait();
    expect(checkedAt(table)).toEqual([true, true]);
    expect(headBox(table).checked).toBe(true);
    fireEvent.click(headBox(table));
    await wait();
    expect(checkedAt(table)).toEqual([false, false]);
  });

  // CORRECTION ACCEPTED by the owner 2027-01-01 ("selecting one row must select only that row"): antd keyed
  // these rows all as `undefined`, so ticking ONE row ticked every row (pinned on antd 2027-01-01). The kit keys
  // them by _id, so only the clicked row is ticked. The table's onChange only logs: no data effect either way.
  test("ticking one row: antd ticks every row (shared undefined key); the kit ticks that row only", async () => {
    const table = await open();
    const antd = ANTD_TABLE(table);
    fireEvent.click(boxAt(table, 1));
    await wait();
    expect(checkedAt(table)).toEqual(antd ? [true, true] : [false, true]);
    fireEvent.click(boxAt(table, 1));
    await wait();
    expect(checkedAt(table)).toEqual([false, false]);
  });

  test("loading shows the table spinner", async () => {
    mockState.contact.contactsLoading = true;
    await open();
    expect(spinning()).toBe(true);
  });
});

describe("MyDrawer: Approvals table and CareerBreakDrawer (no data)", () => {
  test("Approvals: the Clm columns, 'No data', header checkbox disabled, the hook", async () => {
    render(withExcel(<MyDrawer open title="Fictional" isAprov add={() => {}} onClose={() => {}}><input aria-label="Field" /></MyDrawer>));
    await wait();
    fireEvent.click(button("Approvals"));
    await wait(80);
    const table = Array.from(document.querySelectorAll("table")).find((t) => headersOf(t).includes("Meeting APL"));
    expect(table).toBeTruthy();
    expect(headersOf(table).slice(0, 4)).toEqual(["Meeting Type", "Meeting", "Meeting Date", "Meeting APL"]);
    expect(rowsOf(table)).toHaveLength(0);
    expect(emptyText(table)).toContain("No data");
    expect(headBox(table).disabled).toBe(true);
    expect(hooks(table).drawerTbl).toBe(true);
  });

  test("CareerBreakDrawer: its History columns, 'No data', header checkbox disabled", async () => {
    render(withExcel(<CareerBreakDrawer open onClose={() => {}} />));
    await wait(80);
    const table = Array.from(document.querySelectorAll("table")).find((t) => headersOf(t).includes("Notes"));
    expect(table).toBeTruthy();
    expect(headersOf(table).slice(0, 3)).toEqual(["Start Date", "End Date", "Notes"]);
    expect(emptyText(table)).toContain("No data");
    expect(headBox(table).disabled).toBe(true);
    expect(hooks(table).drawerTbl).toBe(true);
  });
});

describe("LookupRecordDrawer: Existing records", () => {
  const rows = [
    { _id: "l2", code: "B-2", lookupname: "Bravo", DisplayName: "Bravo", isactive: true },
    { id: "l1", code: "A-1", lookupname: "Alpha", DisplayName: "Alpha", isactive: true },
    { key: "l3", code: "C-3", lookupname: "Charlie", DisplayName: "Charlie", isactive: false },
    { code: "D-4", lookupname: "Disabled User", DisplayName: "Disabled", isactive: true },
  ];
  const mount = (props = {}) =>
    render(
      withExcel(
        <LookupRecordDrawer
          open
          lookupType={{ _id: "t1", lookuptype: "Fictional Type" }}
          tableData={rows}
          features={{}}
          onClose={() => {}}
          {...props}
        />
      )
    );
  const table = () => Array.from(document.querySelectorAll("table")).find((t) => headersOf(t).includes("code"));

  test("rowKey: _id, then id, then key, then the record's position in tableData; the hooks", async () => {
    mount();
    await wait(80);
    expect(keysOf(table())).toEqual(["l2", "l1", "l3", "row-3"]);
    expect(hooks(table())).toEqual({ drawerTbl: true, rowClasses: ["even", "odd", "even", "odd"] });
  });

  test("the code column sorts ascending, then descending, then back to the data order", async () => {
    mount();
    await wait(80);
    const th = () => Array.from(table().querySelectorAll("thead th")).find((x) => x.textContent.trim() === "code");
    fireEvent.click(th());
    await wait();
    expect(keysOf(table())).toEqual(["l1", "l2", "l3", "row-3"]);
    fireEvent.click(th());
    await wait();
    // antd (pinned 2027-01-01): the index fall-back was the row's position in the SORTED rows, so after this
    // sort the keyless record was keyed "0" (its key moved with the order). Owner 2027-01-01: stable, unique keys
    // after sorting and filtering, so it keeps its own key whatever the order.
    expect(keysOf(table())).toEqual(["row-3", "l3", "l2", "l1"]);
    fireEvent.click(th());
    await wait();
    expect(keysOf(table())).toEqual(["l2", "l1", "l3", "row-3"]);
  });

  test("a selected record stays selected, and keeps its key, when the rows are sorted (incl. the keyless record)", async () => {
    mount();
    await wait(80);
    fireEvent.click(rowBox(table(), "row-3"));
    fireEvent.click(rowBox(table(), "l1"));
    await wait();
    const th = () => Array.from(table().querySelectorAll("thead th")).find((x) => x.textContent.trim() === "code");
    fireEvent.click(th());
    fireEvent.click(th()); // descending: the keyless record moves to the top
    await wait();
    expect(keysOf(table())).toEqual(["row-3", "l3", "l2", "l1"]);
    expect(checkedKeys(table()).sort()).toEqual(["l1", "row-3"]);
  });

  test("the caller's rowSelection: onChange(keys, rows), getCheckboxProps disables a row, select-all leaves it out", async () => {
    const onChange = jest.fn();
    mount({ rowSelection: { onChange, getCheckboxProps: (r) => ({ disabled: r.lookupname === "Disabled User" }) } });
    await wait(80);
    expect(rowBox(table(), "row-3").disabled).toBe(true);
    fireEvent.click(rowBox(table(), "l1"));
    await wait();
    expect(onChange.mock.calls[0][0]).toEqual(["l1"]);
    expect(onChange.mock.calls[0][1].map((r) => r.code)).toEqual(["A-1"]);
    fireEvent.click(headBox(table()));
    await wait();
    const [keys, selectedRows] = onChange.mock.calls[1];
    expect([...keys].sort()).toEqual(["l1", "l2", "l3"]);
    expect(selectedRows.map((r) => r.code).sort()).toEqual(["A-1", "B-2", "C-3"]);
    expect(checkedKeys(table())).toEqual(["l2", "l1", "l3"]);
  });

  test("radio selection type and the loading spinner", async () => {
    mount({ selectionType: "radio", tableLoading: true });
    await wait(80);
    expect(table().querySelector("tbody input[type=radio]")).toBeTruthy();
    expect(headBox(table())).toBeNull();
    expect(spinning()).toBe(true);
  });

  test("empty: 'No data'", async () => {
    mount({ tableData: [] });
    await wait(80);
    expect(emptyText(table())).toContain("No data");
  });
});

describe("ContactDrawer: one officer at a time (selection ORDER)", () => {
  const USERS = [
    { _id: "u1", userFirstName: "Aoife", userLastName: "Byrne", userEmail: "u1@example.test" },
    { userFullName: "Brian Walsh", userEmail: "u2@example.test" }, // no _id: keyed by email
    { _id: "u3", userFirstName: "Ciara", userLastName: "Kelly", userEmail: "u3@example.test" },
  ];
  const mount = async (props = {}) => {
    mockUsers.list = USERS;
    const onAssign = jest.fn();
    render(<ContactDrawer open onClose={() => {}} onAssign={onAssign} {...props} />);
    await wait(80);
    const table = Array.from(document.querySelectorAll("table")).find((t) => headersOf(t).includes("Forename"));
    expect(table).toBeTruthy();
    return { table, onAssign };
  };
  const assignedAfterConfirm = async (onAssign) => {
    fireEvent.click(button("Assign"));
    await wait();
    expect(mockConfirm).toHaveBeenCalledTimes(1);
    act(() => mockConfirm.mock.calls[0][0].onConfirm());
    return onAssign.mock.calls[0][0];
  };

  test("rows keyed by _id, else the email; columns and fall-backs; Unassign with nothing selected", async () => {
    const { table } = await mount();
    expect(keysOf(table)).toEqual(["u1", "u2@example.test", "u3"]);
    expect(headersOf(table).slice(0, 5)).toEqual(["Forename", "Surname", "Phone", "Email", "Address"]);
    expect(rowsOf(table)[1].textContent).toContain("Brian");
    expect(rowsOf(table)[1].textContent).toContain("Walsh");
    expect(button("Unassign")).toBeTruthy();
    expect(button("Assign")).toBeFalsy();
  });

  test("a second click replaces the first (the newest row wins, whatever its position)", async () => {
    const { table, onAssign } = await mount();
    fireEvent.click(rowBox(table, "u3"));
    await wait();
    expect(checkedKeys(table)).toEqual(["u3"]);
    fireEvent.click(rowBox(table, "u1")); // earlier in the data than the selected row
    await wait();
    expect(checkedKeys(table)).toEqual(["u1"]);
    fireEvent.click(rowBox(table, "u2@example.test"));
    await wait();
    expect(checkedKeys(table)).toEqual(["u2@example.test"]);
    expect((await assignedAfterConfirm(onAssign)).userEmail).toBe("u2@example.test");
  });

  test("clicking the selected row again clears it (back to Unassign)", async () => {
    const { table } = await mount();
    fireEvent.click(rowBox(table, "u1"));
    await wait();
    fireEvent.click(rowBox(table, "u1"));
    await wait();
    expect(checkedKeys(table)).toEqual([]);
    expect(button("Unassign")).toBeTruthy();
  });

  test("select-all with nothing selected keeps the LAST row of the data", async () => {
    const { table, onAssign } = await mount();
    fireEvent.click(headBox(table));
    await wait();
    expect(checkedKeys(table)).toEqual(["u3"]);
    expect((await assignedAfterConfirm(onAssign))._id).toBe("u3");
  });

  test("select-all with one row selected keeps the last newly added row (the data's last), not the earlier selection", async () => {
    const { table } = await mount();
    fireEvent.click(rowBox(table, "u1"));
    await wait();
    fireEvent.click(headBox(table));
    await wait();
    expect(checkedKeys(table)).toEqual(["u3"]);
  });

  test("select-all when the data's last row is the one selected: every row becomes selected and the last one is kept", async () => {
    const { table } = await mount();
    fireEvent.click(rowBox(table, "u3"));
    await wait();
    fireEvent.click(headBox(table));
    await wait();
    // antd: keys = [u3 (kept), u1, u2] -> the last key is u2
    expect(checkedKeys(table)).toEqual(["u2@example.test"]);
  });
});
