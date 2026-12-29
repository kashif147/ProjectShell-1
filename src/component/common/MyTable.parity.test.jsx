/**
 * MyTable behaviour (Phase 4b-2), pinned on the antd MyTable first (the parent commit of the switch,
 * where MyTable rendered antd's Table) and run unchanged on the kit Table afterwards. The queries
 * are implementation-neutral: rows by data-row-key, headers and checkboxes by element, the filter
 * trigger / panel / spinner by either implementation's class.
 *
 *   CI=true npx react-scripts test --watchAll=false src/component/common/MyTable.parity
 *
 * Covers row keys (key / id / _id), the page size (500) and pages with the "x-y of n items" total,
 * sorting (compare, a function sorter, defaultSortField / Order and the fall-back to it when a sort
 * is cleared, alwaysFirstSortField), back to page 1 on a sort or filter, filters (onFilter, the
 * default equality when a column has filters but no onFilter, filterSearch, a custom filterDropdown),
 * selection (internal, select-all = current page, keys of removed rows dropped, external with
 * onSelectionChange(keys, rows), an external rowSelection with its own onChange, selection={false},
 * radio), onRowClick(record, index) (not from a checkbox), loading, "No Data", the Batch Name link,
 * the infinite footer (texts, scroll to load more, all rows when infiniteLoadOnScroll is false) and
 * expandable.
 */
import React from "react";
import { act, fireEvent, render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import MyTable from "./MyTable";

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
});

const wait = (ms = 30) => act(() => new Promise((r) => setTimeout(r, ms)));
const mount = (props) => render(<MemoryRouter>{<MyTable {...props} />}</MemoryRouter>);
const rows = () => Array.from(document.querySelectorAll("tbody tr[data-row-key]"));
const rowKeys = () => rows().map((r) => r.getAttribute("data-row-key"));
const dataCells = (tr) => Array.from(tr.querySelectorAll("td")).filter((td) => !td.querySelector("input[type=checkbox], input[type=radio]"));
const col = (i) => rows().map((r) => dataCells(r)[i]?.textContent);
const header = (text) => Array.from(document.querySelectorAll("thead th")).find((th) => th.textContent.includes(text));
const rowBoxes = () => rows().map((r) => r.querySelector("input[type=checkbox], input[type=radio]"));
const headBox = () => document.querySelector("thead input[type=checkbox]");
const filterTrigger = (text) => header(text).querySelector(".ant-table-filter-trigger, .ps-table__filter-trigger");
const filterItem = (text) =>
  Array.from(document.querySelectorAll(".ant-table-filter-dropdown .ant-dropdown-menu-item, .ps-table-filter__item")).find((el) =>
    el.textContent.includes(text)
  );
const button = (text) => Array.from(document.querySelectorAll("button")).find((b) => b.textContent.trim() === text);
const spinner = () => document.querySelector(".ant-spin-spinning, .ps-table__spin");
const scrollBody = () => document.querySelector(".ant-table-body, .ps-table__container");

const PEOPLE = [
  { key: "p1", name: "Aoife", age: 32, team: "north", amount: 5 },
  { key: "p2", name: "Brian", age: 25, team: "south", amount: 5 },
  { key: "p3", name: "Ciara", age: 41, team: "north", amount: 2 },
  { key: "p4", name: "Declan", age: 19, team: "east", amount: 9 },
];
const nameCol = { title: "Name", dataIndex: "name", key: "name", sorter: { compare: (a, b) => a.name.localeCompare(b.name) } };
const ageCol = { title: "Age", dataIndex: "age", key: "age", sorter: { compare: (a, b) => a.age - b.age } };

afterEach(() => {
  document.body.innerHTML = "";
});

describe("MyTable", () => {
  test("row keys from key, id or _id; 'No Data' when empty", () => {
    const { unmount } = mount({ selection: false, columns: [nameCol], dataSource: [{ key: "k1", name: "A" }, { id: "i2", name: "B" }, { _id: "u3", name: "C" }] });
    expect(rowKeys()).toEqual(["k1", "i2", "u3"]);
    unmount();
    mount({ selection: false, columns: [nameCol], dataSource: [] });
    expect(document.querySelector("tbody").textContent).toContain("No Data");
  });

  test("500 rows a page, the total text and page 2", async () => {
    const data = Array.from({ length: 520 }, (_, i) => ({ key: `r${i}`, n: i }));
    mount({ selection: false, columns: [{ title: "N", dataIndex: "n", key: "n" }], dataSource: data });
    await wait();
    expect(rows()).toHaveLength(500);
    expect(document.body.textContent).toContain("1-500 of 520 items");
    fireEvent.click(document.querySelector('.ps-pagination li[title="2"], .ant-pagination li[title="2"]'));
    await wait();
    expect(rows()).toHaveLength(20);
    expect(col(0)[0]).toBe("500");
    expect(document.body.textContent).toContain("501-520 of 520 items");
  });

  test("sort by compare: ascend, descend, cleared; back to page 1", async () => {
    const data = Array.from({ length: 520 }, (_, i) => ({ key: `r${i}`, n: (i * 7) % 520 }));
    mount({ selection: false, columns: [{ title: "N", dataIndex: "n", key: "n", sorter: { compare: (a, b) => a.n - b.n } }], dataSource: data });
    await wait();
    fireEvent.click(document.querySelector('.ps-pagination li[title="2"], .ant-pagination li[title="2"]'));
    await wait();
    fireEvent.click(header("N"));
    await wait();
    expect(col(0).slice(0, 3)).toEqual(["0", "1", "2"]);
    expect(rows()).toHaveLength(500);
    expect(header("N").getAttribute("aria-sort")).toBe("ascending");
    fireEvent.click(header("N"));
    await wait();
    expect(col(0)[0]).toBe("519");
    expect(header("N").getAttribute("aria-sort")).toBe("descending");
    fireEvent.click(header("N"));
    await wait();
    expect(col(0).slice(0, 3)).toEqual(["0", "7", "14"]);
    expect(header("N").getAttribute("aria-sort")).toBeNull();
  });

  test("a function sorter: MyTable sorts by the field, antd sorts the page with the function", async () => {
    const byAmountThenName = jest.fn((a, b) => a.amount - b.amount || a.name.localeCompare(b.name));
    mount({
      selection: false,
      columns: [nameCol, { title: "Amount", dataIndex: "amount", key: "amount", sorter: byAmountThenName }],
      dataSource: PEOPLE,
    });
    fireEvent.click(header("Amount"));
    await wait();
    expect(col(0)).toEqual(["Ciara", "Aoife", "Brian", "Declan"]);
    expect(byAmountThenName).toHaveBeenCalled();
  });

  test("defaultSortField / defaultSortOrder: initial order, and the fall-back after a cleared sort", async () => {
    mount({ selection: false, columns: [nameCol, ageCol], dataSource: PEOPLE, defaultSortField: "age", defaultSortOrder: "descend" });
    expect(col(1)).toEqual(["41", "32", "25", "19"]);
    expect(header("Age").getAttribute("aria-sort")).toBe("descending");
    fireEvent.click(header("Age"));
    await wait();
    // descend is the last direction: the cleared sort falls back to the default (still descend)
    expect(col(1)).toEqual(["41", "32", "25", "19"]);
    fireEvent.click(header("Name"));
    await wait();
    expect(col(0)).toEqual(["Aoife", "Brian", "Ciara", "Declan"]);
    fireEvent.click(header("Name"));
    fireEvent.click(header("Name"));
    await wait();
    expect(col(1)).toEqual(["41", "32", "25", "19"]);
  });

  test("alwaysFirstSortField compares that column first", async () => {
    const amountCol = { title: "Amount", dataIndex: "amount", key: "amount", sorter: { compare: (a, b) => a.amount - b.amount } };
    mount({
      selection: false,
      columns: [nameCol, ageCol, amountCol],
      dataSource: PEOPLE,
      alwaysFirstSortField: "amount",
      alwaysFirstSortOrder: "descend",
    });
    fireEvent.click(header("Age"));
    await wait();
    expect(col(0)).toEqual(["Declan", "Brian", "Aoife", "Ciara"]);
  });

  test("filters with onFilter; back to page 1; reset", async () => {
    const data = Array.from({ length: 520 }, (_, i) => ({ key: `r${i}`, n: i, team: i % 2 ? "odd" : "even" }));
    mount({
      selection: false,
      columns: [
        { title: "N", dataIndex: "n", key: "n" },
        {
          title: "Team",
          dataIndex: "team",
          key: "team",
          filters: [
            { text: "Odd", value: "odd" },
            { text: "Even", value: "even" },
          ],
          onFilter: (v, r) => r.team === v,
        },
      ],
      dataSource: data,
    });
    await wait();
    fireEvent.click(document.querySelector('.ps-pagination li[title="2"], .ant-pagination li[title="2"]'));
    await wait();
    fireEvent.click(filterTrigger("Team"));
    await wait();
    fireEvent.click(filterItem("Odd"));
    fireEvent.click(button("OK"));
    await wait();
    expect(col(0).slice(0, 3)).toEqual(["1", "3", "5"]);
    expect(rows()).toHaveLength(260);
    expect(document.body.textContent).toContain("1-260 of 260 items");
    fireEvent.click(filterTrigger("Team"));
    await wait();
    fireEvent.click(button("Reset"));
    fireEvent.click(button("OK"));
    await wait();
    expect(rows()).toHaveLength(500);
  });

  test("filters without onFilter use MyTable's equality on the field (string values only)", async () => {
    const { unmount } = mount({
      selection: false,
      columns: [nameCol, { title: "Team", dataIndex: "team", key: "team", filters: [{ text: "East", value: "east" }] }],
      dataSource: PEOPLE,
    });
    fireEvent.click(filterTrigger("Team"));
    await wait();
    fireEvent.click(filterItem("East"));
    fireEvent.click(button("OK"));
    await wait();
    expect(col(0)).toEqual(["Declan"]);
    unmount();
    // Pinned as is (latent defect, recorded in the tracker): a numeric filter value is compared
    // with String(field), so it matches nothing. No MyTable call site has filters without onFilter.
    mount({
      selection: false,
      columns: [nameCol, { title: "Age", dataIndex: "age", key: "age", filters: [{ text: "Nineteen", value: 19 }] }],
      dataSource: PEOPLE,
    });
    fireEvent.click(filterTrigger("Age"));
    await wait();
    fireEvent.click(filterItem("Nineteen"));
    fireEvent.click(button("OK"));
    await wait();
    expect(rows()).toHaveLength(0);
  });

  test("filterSearch narrows the filter list", async () => {
    mount({
      selection: false,
      columns: [
        nameCol,
        {
          title: "Team",
          dataIndex: "team",
          key: "team",
          filterSearch: true,
          filters: ["north", "south", "east"].map((t) => ({ text: t, value: t })),
          onFilter: (v, r) => r.team === v,
        },
      ],
      dataSource: PEOPLE,
    });
    fireEvent.click(filterTrigger("Team"));
    await wait();
    fireEvent.change(document.querySelector("input[placeholder='Search in filters']"), { target: { value: "so" } });
    await wait();
    const shown = Array.from(document.querySelectorAll(".ant-table-filter-dropdown .ant-dropdown-menu-item, .ps-table-filter__item")).map((el) =>
      el.textContent.trim()
    );
    expect(shown).toEqual(["south"]);
    fireEvent.click(filterItem("south"));
    fireEvent.click(button("OK"));
    await wait();
    expect(col(0)).toEqual(["Brian"]);
  });

  test("a custom filterDropdown (search box, as the cases tab)", async () => {
    mount({
      selection: false,
      columns: [
        {
          ...nameCol,
          filterDropdown: ({ setSelectedKeys, selectedKeys, confirm, clearFilters }) => (
            <div>
              <input aria-label="search name" value={selectedKeys[0] || ""} onChange={(e) => setSelectedKeys(e.target.value ? [e.target.value] : [])} />
              <button type="button" onClick={() => confirm()}>
                Search
              </button>
              <button type="button" onClick={() => clearFilters && clearFilters()}>
                Clear
              </button>
            </div>
          ),
          onFilter: (value, record) => record.name.toLowerCase().includes(String(value).toLowerCase()),
        },
      ],
      dataSource: PEOPLE,
    });
    fireEvent.click(filterTrigger("Name"));
    await wait();
    fireEvent.change(document.querySelector("input[aria-label='search name']"), { target: { value: "an" } });
    fireEvent.click(button("Search"));
    await wait();
    expect(col(0)).toEqual(["Brian", "Declan"]);
  });

  test("internal selection: rows, select-all of the page, keys of removed rows dropped", async () => {
    const { rerender } = mount({ columns: [nameCol], dataSource: PEOPLE });
    fireEvent.click(rowBoxes()[1]);
    expect(rowBoxes().map((b) => b.checked)).toEqual([false, true, false, false]);
    fireEvent.click(headBox());
    expect(rowBoxes().every((b) => b.checked)).toBe(true);
    rerender(
      <MemoryRouter>
        <MyTable columns={[nameCol]} dataSource={PEOPLE.slice(2)} />
      </MemoryRouter>
    );
    await wait();
    expect(rowBoxes().map((b) => b.checked)).toEqual([true, true]);
    fireEvent.click(rowBoxes()[0]);
    expect(rowBoxes().map((b) => b.checked)).toEqual([false, true]);
  });

  test("external selection: onSelectionChange(keys, rows); the table follows rowSelection.selectedRowKeys", () => {
    const onSelectionChange = jest.fn();
    const { rerender } = mount({ columns: [nameCol], dataSource: PEOPLE, rowSelection: { selectedRowKeys: ["p1"] }, onSelectionChange });
    expect(rowBoxes().map((b) => b.checked)).toEqual([true, false, false, false]);
    fireEvent.click(rowBoxes()[2]);
    expect(onSelectionChange).toHaveBeenCalledWith(["p1", "p3"], [PEOPLE[0], PEOPLE[2]]);
    expect(rowBoxes()[2].checked).toBe(false);
    rerender(
      <MemoryRouter>
        <MyTable columns={[nameCol]} dataSource={PEOPLE} rowSelection={{ selectedRowKeys: ["p1", "p3"] }} onSelectionChange={onSelectionChange} />
      </MemoryRouter>
    );
    expect(rowBoxes().map((b) => b.checked)).toEqual([true, false, true, false]);
  });

  test("a rowSelection with its own onChange (no onSelectionChange) replaces MyTable's", () => {
    const onChange = jest.fn();
    mount({ columns: [nameCol], dataSource: PEOPLE, rowSelection: { selectedRowKeys: [], onChange } });
    fireEvent.click(rowBoxes()[3]);
    expect(onChange.mock.calls[0][0]).toEqual(["p4"]);
    expect(onChange.mock.calls[0][1]).toEqual([PEOPLE[3]]);
    expect(rowBoxes()[3].checked).toBe(false);
  });

  test("selection={false} has no checkboxes; selectionType radio", () => {
    const { unmount } = mount({ selection: false, columns: [nameCol], dataSource: PEOPLE });
    expect(document.querySelectorAll("input[type=checkbox]")).toHaveLength(0);
    unmount();
    mount({ selectionType: "radio", columns: [nameCol], dataSource: PEOPLE });
    expect(document.querySelectorAll("tbody input[type=radio]")).toHaveLength(4);
    fireEvent.click(rowBoxes()[1]);
    fireEvent.click(rowBoxes()[2]);
    expect(rowBoxes().map((b) => b.checked)).toEqual([false, false, true, false]);
  });

  test("onRowClick(record, index); a checkbox click does not call it", () => {
    const onRowClick = jest.fn();
    mount({ columns: [nameCol], dataSource: PEOPLE, onRowClick });
    fireEvent.click(dataCells(rows()[2])[0]);
    expect(onRowClick).toHaveBeenCalledWith(PEOPLE[2], 2);
    fireEvent.click(rowBoxes()[0]);
    expect(onRowClick).toHaveBeenCalledTimes(1);
  });

  test("loading shows the spinner", () => {
    mount({ loading: true, columns: [nameCol], dataSource: PEOPLE });
    expect(spinner()).toBeTruthy();
  });

  test("a Batch Name column without render links to the batch summary", () => {
    mount({ selection: false, columns: [{ title: "Batch Name", dataIndex: "batchName", key: "batchName" }], dataSource: [{ key: "b1", batchName: "Batch Example" }] });
    const link = document.querySelector("tbody a");
    expect(link.textContent).toBe("Batch Example");
    expect(link.getAttribute("href")).toBe("/BatchMemberSummary");
  });

  test("columns render(value, record, index), align and ellipsis titles", () => {
    mount({
      selection: false,
      columns: [
        { title: "Name", dataIndex: "name", key: "name", ellipsis: true },
        { title: "Age", dataIndex: "age", key: "age", align: "right", render: (v, r, i) => `${v}/${r.key}/${i}` },
      ],
      dataSource: PEOPLE.slice(0, 2),
    });
    const tds = dataCells(rows()[1]);
    expect(tds[0].getAttribute("title")).toBe("Brian");
    expect(tds[1].textContent).toBe("25/p2/1");
    expect(tds[1].style.textAlign).toBe("right");
  });

  describe("infinite footer", () => {
    const many = Array.from({ length: 130 }, (_, i) => ({ key: `t${i}`, n: i }));
    const cols = [{ title: "N", dataIndex: "n", key: "n" }];

    test("texts, and scrolling near the bottom loads the next chunk", async () => {
      mount({ selection: false, columns: cols, dataSource: many, footerVariant: "infinite" });
      await wait();
      expect(rows()).toHaveLength(60);
      expect(document.body.textContent).toContain("Showing 60 of 130 — scroll the list for more");
      const body = scrollBody();
      Object.defineProperty(body, "scrollHeight", { configurable: true, value: 2000 });
      Object.defineProperty(body, "clientHeight", { configurable: true, value: 300 });
      body.scrollTop = 1650;
      fireEvent.scroll(body);
      await wait();
      expect(rows()).toHaveLength(120);
      expect(document.body.textContent).toContain("Showing 120 of 130 — scroll the list for more");
      fireEvent.scroll(body);
      await wait();
      expect(rows()).toHaveLength(130);
      expect(document.body.textContent).toContain("130 transactions — scroll inside the table");
    });

    test("infiniteLoadOnScroll false keeps every row; no rows reads 'No transactions'", async () => {
      const { unmount } = mount({ selection: false, columns: cols, dataSource: many, footerVariant: "infinite", infiniteLoadOnScroll: false });
      await wait();
      expect(rows()).toHaveLength(130);
      expect(document.body.textContent).toContain("130 transactions — scroll inside the table");
      unmount();
      mount({ selection: false, columns: cols, dataSource: [], footerVariant: "infinite" });
      await wait();
      expect(document.body.textContent).toContain("No transactions");
    });
  });

  test("expandable passes through", () => {
    mount({ selection: false, columns: [nameCol], dataSource: PEOPLE, expandable: { expandedRowRender: (r) => <p>Products in {r.name}</p> } });
    fireEvent.click(document.querySelector("button[aria-label='Expand row']"));
    expect(document.body.textContent).toContain("Products in Aoife");
  });
});
