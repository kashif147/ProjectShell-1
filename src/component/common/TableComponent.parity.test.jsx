/**
 * TableComponent behaviour (Phase 4c), pinned on the antd TableComponent first (7ff9b5f, where it rendered
 * antd's Table) and run unchanged on the kit Table afterwards. Queries are implementation-neutral: rows by
 * data-row-key, headers and checkboxes by element, the filter trigger / panel / spinner by either
 * implementation's class.
 *
 *   CI=true npx react-scripts test --watchAll=false src/component/common/TableComponent.parity
 *
 * Covers row keys (applicationId / key / id / _id), the isGride columns in order, "No Data", the column
 * ids from onHeaderCell / onCell, the draggable header cells, multi-column sorting (Full Name, Station,
 * Duty with sorter.multiple), the Station filter, selection (internal, select-all, disabled rows,
 * external keys with onSelectionChange(keys, rows), radio, none), the row click (external handler and
 * the ExcelContext defaults; not from a checkbox; nothing with disableDefaultRowClick), loading, the
 * 500-row page and its total text, the editable cell (Enter saves through setGridData) and the first
 * column (legacy row chrome, or the actions column's render with rowActionsInGridmenu).
 * Heavy children (drawers, menus) are stubbed; the columns context supplies the columns. No network.
 */
import React from "react";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ExcelContext } from "../../context/ExcelContext";

const mockCtx = { value: null };
jest.mock("../../context/AuthorizationContext", () => {
  const value = { hasPermission: () => false };
  return { useAuthorization: () => value };
});
jest.mock("../../context/TableColumnsContext ", () => ({ useTableColumns: () => mockCtx.value }));
jest.mock("react-redux", () => {
  const NONE = Object.freeze([]);
  const slice = Object.freeze({ data: NONE, applications: NONE, applicationsLoading: false, permissions: NONE });
  const state = new Proxy({}, { get: () => slice });
  return {
    useSelector: (fn) => {
      try {
        return fn(state);
      } catch {
        return undefined;
      }
    },
    useDispatch: () => () => {},
  };
});
for (const m of [
  "../TransferRequests",
  "../cornmarket/CornMarketDrawer",
  "./Gridmenu",
  "../reminders/TrigerReminderDrawer",
  "./cancallation/CancallationDrawer",
  "../finanace/TrigerBatchMemberDrawer",
  "./MyDrawer",
  "./SimpleMenu",
]) {
  jest.mock(m, () => () => null);
}

const TableComponent = require("./TableComponent").default;

const show = (v) => (v == null ? "" : String(v));
const COLS = [
  { title: "Full Name", dataIndex: "fullName", isGride: true, render: show },
  { title: "Station", dataIndex: "station", isGride: true, render: show },
  { title: "Duty", dataIndex: "duty", isGride: true, render: show },
  { title: "Hidden Col", dataIndex: "hidden", isGride: false, render: show },
];
const DATA = [
  { key: "r1", fullName: "Ann", station: "GALC", duty: "D1" },
  { key: "r2", fullName: "Ann", station: "DUBC", duty: "D2" },
  { key: "r4", fullName: "Ann", station: "STOC", duty: "D4" },
  { key: "r3", fullName: "Bob", station: "STOC", duty: "D3" },
];

const setGridData = jest.fn();
const setSelectedRowData = jest.fn();
const setSelectedRowIndex = jest.fn();
const EXCEL = { selectedRowIndex: null, setSelectedRowIndex, selectedRowData: null, setSelectedRowData, setExcelData: () => {} };

function mount(props = {}, cols = COLS, path = "/Deductions") {
  mockCtx.value = {
    columns: { TestScreen: cols },
    gridData: [],
    setGridData,
    getProfile: () => {},
    profilNextBtnFtn: () => {},
    ColumnProp: () => {},
    disableFtn: () => {},
    reorderGridColumns: () => {},
  };
  return render(
    <ExcelContext.Provider value={EXCEL}>
      <MemoryRouter initialEntries={[path]}>
        <TableComponent data={DATA} screenName="TestScreen" {...props} />
      </MemoryRouter>
    </ExcelContext.Provider>
  );
}

const wait = (ms = 30) => act(() => new Promise((r) => setTimeout(r, ms)));
const rows = () => Array.from(document.querySelectorAll("tbody tr[data-row-key]"));
const rowKeys = () => rows().map((r) => r.getAttribute("data-row-key"));
const headers = () => Array.from(document.querySelectorAll("thead th"));
const headerTexts = () => headers().map((th) => th.textContent.trim()).filter(Boolean);
const header = (text) => headers().find((th) => th.textContent.includes(text));
const rowBox = (key) => rows().find((r) => r.getAttribute("data-row-key") === key).querySelector("input[type=checkbox], input[type=radio]");
const headBox = () => document.querySelector("thead input[type=checkbox]");
const button = (text) => Array.from(document.querySelectorAll("button")).find((b) => b.textContent.trim() === text);
const filterTrigger = (text) => header(text)?.querySelector(".ant-table-filter-trigger, .ps-table__filter-trigger") || null;
const filterItem = (text) =>
  Array.from(document.querySelectorAll(".ant-table-filter-dropdown .ant-dropdown-menu-item, .ps-table-filter__item")).find((el) =>
    el.textContent.includes(text)
  );
const spinner = () => document.querySelector(".ant-spin-spinning, .ps-table__spin");
const cellOf = (key, colIndex) => {
  const r = rows().find((x) => x.getAttribute("data-row-key") === key);
  return Array.from(r.querySelectorAll("td")).filter((td) => !td.querySelector("input[type=checkbox], input[type=radio]"))[colIndex];
};

beforeAll(() => {
  if (!window.matchMedia) {
    window.matchMedia = (query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    });
  }
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "warn").mockImplementation(() => {});
});
beforeEach(() => {
  setGridData.mockClear();
  setSelectedRowData.mockClear();
  setSelectedRowIndex.mockClear();
});
afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
});

describe("TableComponent", () => {
  test("row keys from applicationId, key, id or _id; the isGride columns in order; 'No Data' when empty", () => {
    const data = [{ applicationId: "a1", key: "k1", fullName: "A" }, { key: "k2", id: "i2", fullName: "B" }, { id: "i3", _id: "u3", fullName: "C" }, { _id: "u4", fullName: "D" }];
    const { unmount } = mount({ data });
    expect(rowKeys()).toEqual(["a1", "k2", "i3", "u4"]);
    expect(headerTexts()).toEqual(["Full Name", "Station", "Duty"]);
    expect(setGridData).toHaveBeenCalledWith(data);
    unmount();
    mount({ data: [] });
    expect(rows()).toHaveLength(0);
    expect(document.querySelector("tbody").textContent).toContain("No Data");
  });

  test("headers are draggable cells; each column's header and cells carry its id", () => {
    mount();
    const th = header("Station");
    const drag = th.querySelector(".custom-header");
    expect(drag).not.toBeNull();
    expect(drag.textContent).toBe("Station");
    expect(drag.getAttribute("role")).toBe("button");
    const id = th.getAttribute("id");
    expect(id).toBeTruthy();
    expect(cellOf("r1", 2).getAttribute("id")).toBe(id);
    expect(cellOf("r1", 2).textContent).toBe("GALC");
  });

  test("Full Name, Station and Duty sort together, Full Name first (sorter.multiple)", () => {
    const data = [
      { key: "s1", fullName: "Bob", station: "DUBC", duty: "D2" },
      { key: "s2", fullName: "Ann", station: "GALC", duty: "D1" },
      { key: "s3", fullName: "Ann", station: "DUBC", duty: "D3" },
      { key: "s4", fullName: "Bob", station: "STOC", duty: "D4" },
    ];
    mount({ data });
    fireEvent.click(header("Station"));
    expect(rowKeys()).toEqual(["s1", "s3", "s2", "s4"]);
    fireEvent.click(header("Full Name"));
    // Full Name (3) first, then Station (2) within a name; a single sort would give s2, s3, s1, s4
    expect(rowKeys()).toEqual(["s3", "s2", "s1", "s4"]);
    expect(header("Station").getAttribute("aria-sort")).toBe("ascending");
    expect(header("Full Name").getAttribute("aria-sort")).toBe("ascending");
    fireEvent.click(header("Full Name"));
    expect(rowKeys()).toEqual(["s1", "s4", "s3", "s2"]);
    // Duty (1) joins after them; clearing Station keeps the others
    fireEvent.click(header("Duty"));
    expect(header("Duty").getAttribute("aria-sort")).toBe("ascending");
    expect(header("Full Name").getAttribute("aria-sort")).toBe("descending");
    fireEvent.click(header("Station"));
    fireEvent.click(header("Station"));
    expect(header("Station").getAttribute("aria-sort")).toBeNull();
    // Full Name descend, then Duty ascend
    expect(rowKeys()).toEqual(["s1", "s4", "s2", "s3"]);
  });

  test("the Station column filters on GALC / DUBC / STOC; other columns have no filter", async () => {
    mount();
    expect(filterTrigger("Full Name")).toBeNull();
    fireEvent.click(filterTrigger("Station"));
    await wait();
    expect(filterItem("GALC")).toBeTruthy();
    expect(filterItem("DUBC")).toBeTruthy();
    expect(filterItem("STOC")).toBeTruthy();
    fireEvent.click(filterItem("STOC"));
    fireEvent.click(button("OK"));
    await wait();
    expect(rowKeys()).toEqual(["r4", "r3"]);
  });

  test("internal selection: a row checkbox selects it and sets the ExcelContext row, never the row click", () => {
    const onRowClick = jest.fn();
    mount({ onRowClick });
    fireEvent.click(rowBox("r2"));
    expect(rowBox("r2").checked).toBe(true);
    expect(setSelectedRowData).toHaveBeenLastCalledWith([DATA[1]]);
    expect(setSelectedRowIndex).toHaveBeenLastCalledWith(1);
    expect(onRowClick).not.toHaveBeenCalled();
    fireEvent.click(headBox());
    expect(rowKeys().map((k) => rowBox(k).checked)).toEqual([true, true, true, true]);
    fireEvent.click(headBox());
    expect(rowKeys().map((k) => rowBox(k).checked)).toEqual([false, false, false, false]);
  });

  test("disableRowFn disables a row's checkbox and select-all leaves it out", () => {
    mount({ disableRowFn: (r) => r.key === "r3" });
    expect(rowBox("r3").disabled).toBe(true);
    fireEvent.click(headBox());
    expect(rowKeys().map((k) => rowBox(k).checked)).toEqual([true, true, true, false]);
  });

  test("external selection: the keys come from the prop; onSelectionChange(keys, rows)", () => {
    const onSelectionChange = jest.fn();
    mount({ selectedRowKeys: ["r2"], onSelectionChange });
    expect(rowBox("r2").checked).toBe(true);
    expect(rowBox("r1").checked).toBe(false);
    fireEvent.click(rowBox("r1"));
    const [keys, selected] = onSelectionChange.mock.calls[0];
    expect(keys).toEqual(["r2", "r1"]);
    expect(selected.map((r) => r.key)).toEqual(["r2", "r1"]);
    expect(rowBox("r1").checked).toBe(false);
  });

  test("radio selection, and no selection column when disabled", () => {
    const { unmount } = mount({ selectionType: "radio" });
    expect(document.querySelectorAll("tbody input[type=radio]")).toHaveLength(4);
    fireEvent.click(rowBox("r4"));
    expect(rowBox("r4").checked).toBe(true);
    unmount();
    mount({ enableRowSelection: false });
    expect(document.querySelectorAll("input[type=checkbox], input[type=radio]")).toHaveLength(0);
  });

  test("row click: the external handler with (record, index), then the ExcelContext row; nothing with disableDefaultRowClick", () => {
    const onRowClick = jest.fn();
    const { unmount } = mount({ onRowClick });
    fireEvent.click(cellOf("r4", 1));
    expect(onRowClick).toHaveBeenCalledWith(DATA[2], 2);
    expect(setSelectedRowData).toHaveBeenLastCalledWith([DATA[2]]);
    expect(setSelectedRowIndex).toHaveBeenLastCalledWith(2);
    unmount();
    onRowClick.mockClear();
    setSelectedRowData.mockClear();
    mount({ onRowClick, disableDefaultRowClick: true });
    fireEvent.click(cellOf("r4", 1));
    expect(onRowClick).not.toHaveBeenCalled();
    expect(setSelectedRowData).not.toHaveBeenCalled();
  });

  test("loading shows the spinner", () => {
    const { unmount } = mount({ isGrideLoading: true });
    expect(spinner()).not.toBeNull();
    unmount();
    mount({ isGrideLoading: false });
    expect(spinner()).toBeNull();
  });

  test("500 rows a page and the total text", () => {
    const data = Array.from({ length: 501 }, (_, i) => ({ key: `p${i}`, fullName: `N${i}`, station: "GALC", duty: "D" }));
    mount({ data });
    expect(rows()).toHaveLength(500);
    expect(document.body.textContent).toContain("1-500 of 501 items");
  });

  test("an editable cell edits in place and Enter saves the row through setGridData", async () => {
    const cols = [...COLS.slice(0, 1), { title: "Note", dataIndex: "note", isGride: true, editable: true }];
    const data = [{ key: "e1", fullName: "Ann", note: "old" }];
    mount({ data }, cols);
    const wrap = document.querySelector(".editable-cell-value-wrap");
    expect(wrap.textContent).toBe("old");
    fireEvent.click(wrap);
    await wait();
    const input = cellOf("e1", 2).querySelector("input");
    expect(input).not.toBeNull();
    expect(input.value).toBe("old");
    fireEvent.change(input, { target: { value: "new" } });
    fireEvent.keyDown(input, { key: "Enter", code: "Enter", keyCode: 13, which: 13 });
    await wait(60);
    expect(setGridData).toHaveBeenLastCalledWith([{ key: "e1", fullName: "Ann", note: "new" }]);
    expect(document.querySelector(".editable-cell-value-wrap")).not.toBeNull();
  });

  test("first column: the legacy row chrome, or the actions column's render with rowActionsInGridmenu", () => {
    const { unmount } = mount();
    const first = cellOf("r1", 0);
    expect(first.querySelector("input[type=file]")).not.toBeNull();
    expect(first.querySelector("svg")).not.toBeNull();
    unmount();
    const cols = [...COLS, { title: "Actions", key: "actions", dataIndex: "_actions", isGride: true, render: (v, r) => <button type="button">act {r.key}</button> }];
    mount({ rowActionsInGridmenu: true }, cols);
    expect(headerTexts()).toEqual(["Full Name", "Station", "Duty"]);
    expect(cellOf("r1", 0).textContent).toBe("act r1");
    expect(cellOf("r1", 0).querySelector("input[type=file]")).toBeNull();
  });
});
