/**
 * Parity tests for Table (Phase 4b-1): written against Ant Design 5.29 (rc-table) first, then run
 * unchanged against the kit Table (src/ui/table.jsx).
 *
 *   TABLE_IMPL=antd CI=true npx react-scripts test --watchAll=false src/ui/table.parity
 *   CI=true npx react-scripts test --watchAll=false src/ui/table.parity        (kit, default)
 *
 * Covers columns (dataIndex paths, render, align, ellipsis titles, className, hidden, onCell /
 * onHeaderCell, colSpan 0), rowKey, sorting (function / compare / true, sortDirections, controlled
 * sortOrder, defaultSortOrder, Enter, aria-sort, tooltip texts, page kept), onChange arguments for
 * sort / filter / paginate, filters (onFilter value types, multiple / single, search, Reset / OK,
 * close applies, custom filterDropdown, Enter in the panel does not sort), pagination (default 10,
 * clamping, filter back to page 1, pagination.onChange), rowSelection (single, all, disabled,
 * indeterminate header, radio, shift ranges, onSelect / onSelectAll, a click not reaching onRow,
 * controlled keys, keys missing from the data dropped), loading, locale.emptyText, onRow,
 * rowClassName, fixed columns, expandable and summary.
 */
import React from "react";
import { act, fireEvent, render } from "@testing-library/react";

const IMPL = process.env.TABLE_IMPL === "antd" ? "antd" : "kit";
const Table = IMPL === "antd" ? require("antd").Table : require("./table").Table;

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

const K =
  IMPL === "antd"
    ? {
        th: ".ant-table-thead th",
        placeholder: ".ant-table-placeholder",
        spinning: ".ant-spin-spinning",
        filterTrigger: ".ant-table-filter-trigger",
        filterItem: ".ant-table-filter-dropdown .ant-dropdown-menu-item",
        fixLeft: "ant-table-cell-fix-left",
        fixRight: "ant-table-cell-fix-right",
        summaryCell: ".ant-table-summary td",
        pageItem: (n) => `.ant-pagination li[title="${n}"]`,
        expandedRow: ".ant-table-expanded-row",
        selectedRow: "ant-table-row-selected",
      }
    : {
        th: ".ps-table__thead th",
        placeholder: ".ps-table__placeholder",
        spinning: ".ps-table__spin",
        filterTrigger: ".ps-table__filter-trigger",
        filterItem: ".ps-table-filter__item",
        fixLeft: "ps-table__cell--fix-left",
        fixRight: "ps-table__cell--fix-right",
        summaryCell: ".ps-table__summary td",
        pageItem: (n) => `.ps-pagination li[title="${n}"]`,
        expandedRow: ".ps-table__expanded-row",
        selectedRow: "ps-table__row--selected",
      };

const wait = (ms = 30) => act(() => new Promise((r) => setTimeout(r, ms)));
const headers = () => Array.from(document.querySelectorAll(K.th));
const header = (text) => headers().find((th) => th.textContent.includes(text));
const rows = () => Array.from(document.querySelectorAll("tbody tr[data-row-key]"));
const rowKeys = () => rows().map((r) => r.getAttribute("data-row-key"));
const cellTexts = (col) => rows().map((r) => r.querySelectorAll("td")[col].textContent);
const rowBoxes = () => rows().map((r) => r.querySelector("input[type=checkbox], input[type=radio]"));
const headBox = () => document.querySelector(`${K.th} input[type=checkbox]`);
const isMixed = (el) => !!el && (el.indeterminate || el.getAttribute("aria-checked") === "mixed");
// rc-table keeps a collapsed expanded row in the DOM, hidden; the kit removes it.
const shownExpanded = () =>
  Array.from(document.querySelectorAll(K.expandedRow)).filter((el) => el.style.display !== "none");
const buttonByText = (text) =>
  Array.from(document.querySelectorAll("button")).find((b) => b.textContent.trim() === text);

const DATA = [
  { key: "a", name: "Aoife", age: 32, team: "north", meta: { city: "Cork" } },
  { key: "b", name: "Brian", age: 25, team: "south", meta: { city: "Galway" } },
  { key: "c", name: "Ciara", age: 41, team: "north", meta: { city: "Sligo" } },
  { key: "d", name: "Declan", age: 19, team: "east", meta: { city: "Kerry" } },
];

const byName = (a, b) => a.name.localeCompare(b.name);
const byAge = (a, b) => a.age - b.age;

afterEach(() => {
  document.body.innerHTML = "";
});

describe(`Table parity (${IMPL})`, () => {
  describe("columns", () => {
    test("dataIndex strings and paths, render(value, record, index), titles in order", () => {
      const render2 = jest.fn((v, r, i) => `${v}:${r.key}:${i}`);
      render(
        <Table
          pagination={false}
          dataSource={DATA}
          columns={[
            { title: "Name", dataIndex: "name" },
            { title: "City", dataIndex: ["meta", "city"] },
            { title: "Age", dataIndex: "age", render: render2 },
            { title: "Whole", key: "whole", render: (v) => v.name.slice(0, 2) },
          ]}
        />
      );
      expect(headers().map((th) => th.textContent)).toEqual(["Name", "City", "Age", "Whole"]);
      expect(cellTexts(0)).toEqual(["Aoife", "Brian", "Ciara", "Declan"]);
      expect(cellTexts(1)).toEqual(["Cork", "Galway", "Sligo", "Kerry"]);
      expect(cellTexts(2)).toEqual(["32:a:0", "25:b:1", "41:c:2", "19:d:3"]);
      expect(cellTexts(3)).toEqual(["Ao", "Br", "Ci", "De"]);
    });

    test("rowKey as a field name and as a function; data-row-key on each row", () => {
      const data = DATA.map(({ key, ...rest }) => ({ ...rest, id: `id-${key}` }));
      const { unmount } = render(
        <Table pagination={false} rowKey="id" dataSource={data} columns={[{ title: "Name", dataIndex: "name" }]} />
      );
      expect(rowKeys()).toEqual(["id-a", "id-b", "id-c", "id-d"]);
      unmount();
      render(
        <Table pagination={false} rowKey={(r) => `fn-${r.name}`} dataSource={data} columns={[{ title: "Name", dataIndex: "name" }]} />
      );
      expect(rowKeys()).toEqual(["fn-Aoife", "fn-Brian", "fn-Ciara", "fn-Declan"]);
    });

    test("align, className, hidden, ellipsis titles", () => {
      render(
        <Table
          pagination={false}
          dataSource={DATA.slice(0, 1)}
          columns={[
            { title: "Name", dataIndex: "name", ellipsis: true, className: "col-name" },
            { title: "Age", dataIndex: "age", align: "right" },
            { title: "Hidden", dataIndex: "team", hidden: true },
            { title: "Tag", dataIndex: "team", ellipsis: true, render: (v) => <b>{v}</b> },
            { title: "Off", dataIndex: "team", ellipsis: { showTitle: false } },
          ]}
        />
      );
      expect(headers().map((th) => th.textContent)).toEqual(["Name", "Age", "Tag", "Off"]);
      const tds = rows()[0].querySelectorAll("td");
      expect(tds[0].classList.contains("col-name")).toBe(true);
      expect(tds[0].getAttribute("title")).toBe("Aoife");
      expect(tds[1].style.textAlign).toBe("right");
      expect(tds[2].getAttribute("title")).toBe("north");
      expect(tds[3].getAttribute("title")).toBeNull();
      expect(header("Name").getAttribute("title")).toBe("Name");
    });

    test("onCell and onHeaderCell props reach the cells; colSpan 0 hides a cell", () => {
      const onCellClick = jest.fn();
      render(
        <Table
          pagination={false}
          dataSource={DATA.slice(0, 2)}
          columns={[
            {
              title: "Name",
              dataIndex: "name",
              onCell: (record, index) => ({
                "data-testid": `cell-${record.key}-${index}`,
                colSpan: index === 0 ? 2 : 1,
                onClick: () => onCellClick(record.key),
              }),
              onHeaderCell: (column) => ({ "data-col": column.dataIndex }),
            },
            { title: "Age", dataIndex: "age", onCell: (_, index) => ({ colSpan: index === 0 ? 0 : 1 }) },
          ]}
        />
      );
      expect(header("Name").getAttribute("data-col")).toBe("name");
      const first = document.querySelector("[data-testid='cell-a-0']");
      expect(first.getAttribute("colspan")).toBe("2");
      expect(rows()[0].querySelectorAll("td")).toHaveLength(1);
      expect(rows()[1].querySelectorAll("td")).toHaveLength(2);
      fireEvent.click(first);
      expect(onCellClick).toHaveBeenCalledWith("a");
    });

    test("a function title gets the sort props", () => {
      const title = jest.fn(() => "Fn title");
      render(<Table pagination={false} dataSource={DATA} columns={[{ title, dataIndex: "name" }]} />);
      expect(header("Fn title")).toBeTruthy();
      expect(title).toHaveBeenCalled();
      const arg = title.mock.calls[title.mock.calls.length - 1][0];
      expect(arg).toHaveProperty("sortColumns");
    });
  });

  describe("sorting", () => {
    test("click cycles ascend, descend, none; aria-sort; onChange sorter info", () => {
      const onChange = jest.fn();
      render(
        <Table
          pagination={false}
          onChange={onChange}
          dataSource={DATA}
          columns={[
            { title: "Name", dataIndex: "name", key: "name", sorter: byName },
            { title: "Age", dataIndex: "age", sorter: { compare: byAge } },
          ]}
        />
      );
      const th = header("Age");
      expect(th.getAttribute("aria-sort")).toBeNull();
      expect(th.getAttribute("tabindex")).toBe("0");
      expect(th.getAttribute("aria-label")).toBe("Age");

      fireEvent.click(th);
      expect(cellTexts(1)).toEqual(["19", "25", "32", "41"]);
      expect(header("Age").getAttribute("aria-sort")).toBe("ascending");
      let [pag, filters, sorter, extra] = onChange.mock.calls[0];
      expect(pag).toEqual({});
      expect(filters).toEqual({});
      expect(sorter.order).toBe("ascend");
      expect(sorter.field).toBe("age");
      expect(sorter.columnKey).toBeUndefined();
      expect(sorter.column.title).toBe("Age");
      expect(extra.action).toBe("sort");
      expect(extra.currentDataSource.map((r) => r.key)).toEqual(["d", "b", "a", "c"]);

      fireEvent.click(header("Age"));
      expect(cellTexts(1)).toEqual(["41", "32", "25", "19"]);
      expect(header("Age").getAttribute("aria-sort")).toBe("descending");
      expect(onChange.mock.calls[1][2].order).toBe("descend");

      fireEvent.click(header("Age"));
      expect(cellTexts(1)).toEqual(["32", "25", "41", "19"]);
      expect(header("Age").getAttribute("aria-sort")).toBeNull();
      sorter = onChange.mock.calls[2][2];
      expect(sorter).toEqual({ column: undefined, order: undefined, field: undefined, columnKey: undefined });

      // another column replaces the sort (single sorter)
      fireEvent.click(header("Name"));
      fireEvent.click(header("Name"));
      expect(cellTexts(0)).toEqual(["Declan", "Ciara", "Brian", "Aoife"]);
      [pag, filters, sorter] = onChange.mock.calls[4];
      expect(sorter.columnKey).toBe("name");
      expect(sorter.order).toBe("descend");
    });

    test("compare(a, b, sortOrder) gets the order; descend negates the result", () => {
      const compare = jest.fn(byAge);
      render(<Table pagination={false} dataSource={DATA} columns={[{ title: "Age", dataIndex: "age", sorter: { compare } }]} />);
      fireEvent.click(header("Age"));
      expect(compare.mock.calls.every((c) => c[2] === "ascend")).toBe(true);
      fireEvent.click(header("Age"));
      expect(compare.mock.calls[compare.mock.calls.length - 1][2]).toBe("descend");
      expect(cellTexts(0)).toEqual(["41", "32", "25", "19"]);
    });

    test("sorter: true reports the change but keeps the data order (server sort)", () => {
      const onChange = jest.fn();
      render(<Table pagination={false} onChange={onChange} dataSource={DATA} columns={[{ title: "Age", dataIndex: "age", sorter: true }]} />);
      fireEvent.click(header("Age"));
      expect(cellTexts(0)).toEqual(["32", "25", "41", "19"]);
      expect(onChange.mock.calls[0][2].order).toBe("ascend");
      expect(header("Age").getAttribute("aria-sort")).toBe("ascending");
    });

    test("Enter on the header sorts", () => {
      render(<Table pagination={false} dataSource={DATA} columns={[{ title: "Age", dataIndex: "age", sorter: byAge }]} />);
      fireEvent.keyDown(header("Age"), { key: "Enter", keyCode: 13, which: 13 });
      expect(cellTexts(0)).toEqual(["19", "25", "32", "41"]);
    });

    test("sortDirections (column and table) and defaultSortOrder", () => {
      const { unmount } = render(
        <Table
          pagination={false}
          dataSource={DATA}
          columns={[{ title: "Age", dataIndex: "age", sorter: byAge, sortDirections: ["descend"] }]}
        />
      );
      fireEvent.click(header("Age"));
      expect(cellTexts(0)).toEqual(["41", "32", "25", "19"]);
      fireEvent.click(header("Age"));
      expect(cellTexts(0)).toEqual(["32", "25", "41", "19"]);
      unmount();

      render(
        <Table
          pagination={false}
          sortDirections={["descend", "ascend"]}
          dataSource={DATA}
          columns={[{ title: "Age", dataIndex: "age", sorter: byAge, defaultSortOrder: "ascend" }]}
        />
      );
      expect(cellTexts(0)).toEqual(["19", "25", "32", "41"]);
      fireEvent.click(header("Age"));
      // after the last direction ("ascend") comes no sort
      expect(cellTexts(0)).toEqual(["32", "25", "41", "19"]);
      fireEvent.click(header("Age"));
      expect(cellTexts(0)).toEqual(["41", "32", "25", "19"]);
    });

    test("controlled sortOrder: the table follows the prop, clicks only report", () => {
      const onChange = jest.fn();
      const cols = (order) => [
        { title: "Name", dataIndex: "name", key: "name", sorter: byName, sortOrder: null },
        { title: "Age", dataIndex: "age", key: "age", sorter: byAge, sortOrder: order },
      ];
      const { rerender } = render(<Table pagination={false} onChange={onChange} dataSource={DATA} columns={cols("descend")} />);
      expect(cellTexts(1)).toEqual(["41", "32", "25", "19"]);
      fireEvent.click(header("Age"));
      expect(onChange.mock.calls[0][2].order).toBeUndefined();
      expect(cellTexts(1)).toEqual(["41", "32", "25", "19"]);
      fireEvent.click(header("Name"));
      expect(onChange.mock.calls[1][2]).toMatchObject({ order: "ascend", columnKey: "name" });
      expect(cellTexts(1)).toEqual(["41", "32", "25", "19"]);
      rerender(<Table pagination={false} onChange={onChange} dataSource={DATA} columns={cols("ascend")} />);
      expect(cellTexts(1)).toEqual(["19", "25", "32", "41"]);
      expect(header("Age").getAttribute("aria-sort")).toBe("ascending");
      rerender(<Table pagination={false} onChange={onChange} dataSource={DATA} columns={cols(null)} />);
      expect(cellTexts(1)).toEqual(["32", "25", "41", "19"]);
    });

    test("sort tooltip texts follow the next direction", async () => {
      render(<Table pagination={false} dataSource={DATA} columns={[{ title: "Age", dataIndex: "age", sorter: byAge }]} />);
      const hover = async () => {
        const title = Array.from(header("Age").querySelectorAll("*")).find((el) => el.textContent === "Age" && !el.children.length);
        fireEvent.mouseOver(title);
        fireEvent.mouseEnter(title);
        await wait(200);
        const text = document.body.textContent;
        fireEvent.mouseOut(title);
        fireEvent.mouseLeave(title);
        await wait(200);
        return text;
      };
      expect(await hover()).toContain("Click to sort ascending");
      fireEvent.click(header("Age"));
      expect(await hover()).toContain("Click to sort descending");
      fireEvent.click(header("Age"));
      expect(await hover()).toContain("Click to cancel sorting");
    });

    test("sorting keeps the current page", () => {
      const data = Array.from({ length: 25 }, (_, i) => ({ key: `k${i}`, n: i }));
      const onChange = jest.fn();
      render(<Table onChange={onChange} dataSource={data} columns={[{ title: "N", dataIndex: "n", sorter: (a, b) => a.n - b.n }]} />);
      fireEvent.click(document.querySelector(K.pageItem(2)));
      expect(cellTexts(0)[0]).toBe("10");
      fireEvent.click(header("N"));
      fireEvent.click(header("N"));
      expect(cellTexts(0)[0]).toBe("14");
      expect(onChange.mock.calls[2][0]).toEqual({ current: 2, pageSize: 10 });
    });

    // Phase 4c: TableComponent's sorters carry sorter.multiple (antd multi-column sorting)
    const multiCols = () => [
      { title: "Name", dataIndex: "name", key: "name", sorter: { compare: byName, multiple: 1 } },
      { title: "Team", dataIndex: "team", key: "team", sorter: { compare: (a, b) => a.team.localeCompare(b.team), multiple: 2 } },
      { title: "Age", dataIndex: "age", key: "age", sorter: byAge },
    ];

    test("sorter.multiple: columns sort together, the higher multiple first; each keeps its own order", () => {
      const onChange = jest.fn();
      render(<Table pagination={false} onChange={onChange} dataSource={DATA} columns={multiCols()} />);
      fireEvent.click(header("Name"));
      expect(rowKeys()).toEqual(["a", "b", "c", "d"]);
      fireEvent.click(header("Team"));
      // team first (multiple 2), then name: east d; north a, c; south b
      expect(rowKeys()).toEqual(["d", "a", "c", "b"]);
      expect(header("Name").getAttribute("aria-sort")).toBe("ascending");
      expect(header("Team").getAttribute("aria-sort")).toBe("ascending");
      let sorter = onChange.mock.calls[1][2];
      expect(Array.isArray(sorter)).toBe(true);
      expect(sorter.map((x) => [x.columnKey, x.order])).toEqual([["name", "ascend"], ["team", "ascend"]]);

      fireEvent.click(header("Team"));
      expect(rowKeys()).toEqual(["b", "a", "c", "d"]);
      fireEvent.click(header("Name"));
      // team descend first, then name descend within a team
      expect(rowKeys()).toEqual(["b", "c", "a", "d"]);
      sorter = onChange.mock.calls[3][2];
      expect(sorter.map((x) => [x.columnKey, x.order])).toEqual([["team", "descend"], ["name", "descend"]]);
      expect(onChange.mock.calls[3][3].currentDataSource.map((r) => r.key)).toEqual(["b", "c", "a", "d"]);

      // clearing one keeps the other
      fireEvent.click(header("Team"));
      expect(header("Team").getAttribute("aria-sort")).toBeNull();
      expect(header("Name").getAttribute("aria-sort")).toBe("descending");
      expect(rowKeys()).toEqual(["d", "c", "b", "a"]);
      sorter = onChange.mock.calls[4][2];
      expect(Array.isArray(sorter)).toBe(false);
      expect([sorter.columnKey, sorter.order]).toEqual(["name", "descend"]);
    });

    test("sorter.multiple: a sorter without multiple replaces them all, and a multiple one then replaces it", () => {
      render(<Table pagination={false} dataSource={DATA} columns={multiCols()} />);
      fireEvent.click(header("Name"));
      fireEvent.click(header("Team"));
      fireEvent.click(header("Age"));
      expect(header("Name").getAttribute("aria-sort")).toBeNull();
      expect(header("Team").getAttribute("aria-sort")).toBeNull();
      expect(header("Age").getAttribute("aria-sort")).toBe("ascending");
      expect(rowKeys()).toEqual(["d", "b", "a", "c"]);
      fireEvent.click(header("Team"));
      expect(header("Age").getAttribute("aria-sort")).toBeNull();
      expect(header("Team").getAttribute("aria-sort")).toBe("ascending");
      // team only: east d; north a, c (data order); south b
      expect(rowKeys()).toEqual(["d", "a", "c", "b"]);
    });
  });

  describe("filters", () => {
    const filterCols = (extra = {}) => [
      { title: "Name", dataIndex: "name" },
      {
        title: "Team",
        dataIndex: "team",
        key: "team",
        filters: [
          { text: "North", value: "north" },
          { text: "South", value: "south" },
          { text: "East", value: "east" },
        ],
        onFilter: (value, record) => record.team === value,
        ...extra,
      },
    ];
    const openFilter = async (col = "Team") => {
      fireEvent.click(header(col).querySelector(K.filterTrigger));
      await wait();
    };
    const item = (text) => Array.from(document.querySelectorAll(K.filterItem)).find((el) => el.textContent.includes(text));

    test("pick values, OK filters and reports; Reset then OK clears", async () => {
      const onChange = jest.fn();
      render(<Table pagination={false} onChange={onChange} dataSource={DATA} columns={filterCols()} />);
      await openFilter();
      expect(buttonByText("Reset").disabled).toBe(true);
      fireEvent.click(item("North"));
      fireEvent.click(item("East"));
      expect(buttonByText("Reset").disabled).toBe(false);
      fireEvent.click(buttonByText("OK"));
      await wait();
      expect(rowKeys()).toEqual(["a", "c", "d"]);
      const [pag, filters, sorter, extra] = onChange.mock.calls[0];
      expect(pag).toEqual({});
      expect(filters).toEqual({ team: ["north", "east"] });
      expect(sorter).toEqual({});
      expect(extra.action).toBe("filter");
      expect(extra.currentDataSource.map((r) => r.key)).toEqual(["a", "c", "d"]);

      await openFilter();
      fireEvent.click(buttonByText("Reset"));
      fireEvent.click(buttonByText("OK"));
      await wait();
      expect(rowKeys()).toEqual(["a", "b", "c", "d"]);
      expect(onChange.mock.calls[1][1]).toEqual({ team: null });
    });

    test("onFilter gets the filter's own value type", async () => {
      const onFilter = jest.fn((value, record) => record.age > value);
      render(
        <Table
          pagination={false}
          dataSource={DATA}
          columns={[{ title: "Age", dataIndex: "age", key: "age", filters: [{ text: "Over 30", value: 30 }], onFilter }]}
        />
      );
      await openFilter("Age");
      fireEvent.click(item("Over 30"));
      fireEvent.click(buttonByText("OK"));
      await wait();
      expect(onFilter.mock.calls[0][0]).toBe(30);
      expect(rowKeys()).toEqual(["a", "c"]);
    });

    test("filterMultiple false keeps one value", async () => {
      const onChange = jest.fn();
      render(<Table pagination={false} onChange={onChange} dataSource={DATA} columns={filterCols({ filterMultiple: false })} />);
      await openFilter();
      fireEvent.click(item("North"));
      fireEvent.click(item("South"));
      fireEvent.click(buttonByText("OK"));
      await wait();
      expect(onChange.mock.calls[0][1]).toEqual({ team: ["south"] });
      expect(rowKeys()).toEqual(["b"]);
    });

    test("filterSearch narrows the list (case-insensitive)", async () => {
      render(<Table pagination={false} dataSource={DATA} columns={filterCols({ filterSearch: true })} />);
      await openFilter();
      const search = document.querySelector("input[placeholder='Search in filters']");
      expect(search).toBeTruthy();
      fireEvent.change(search, { target: { value: "NO" } });
      await wait();
      const texts = Array.from(document.querySelectorAll(K.filterItem)).map((el) => el.textContent.trim());
      expect(texts).toEqual(["North"]);
    });

    test("controlled filteredValue filters and the panel opens on it", async () => {
      const onChange = jest.fn();
      const { rerender } = render(
        <Table pagination={false} onChange={onChange} dataSource={DATA} columns={filterCols({ filteredValue: ["south"] })} />
      );
      expect(rowKeys()).toEqual(["b"]);
      await openFilter();
      fireEvent.click(item("East"));
      fireEvent.click(buttonByText("OK"));
      await wait();
      expect(onChange.mock.calls[0][1]).toEqual({ team: ["south", "east"] });
      expect(rowKeys()).toEqual(["b"]);
      rerender(<Table pagination={false} onChange={onChange} dataSource={DATA} columns={filterCols({ filteredValue: null })} />);
      expect(rowKeys()).toEqual(["a", "b", "c", "d"]);
    });

    test("defaultFilteredValue applies on mount", () => {
      render(<Table pagination={false} dataSource={DATA} columns={filterCols({ defaultFilteredValue: ["north"] })} />);
      expect(rowKeys()).toEqual(["a", "c"]);
    });

    test("custom filterDropdown gets setSelectedKeys / selectedKeys / confirm / clearFilters", async () => {
      const onChange = jest.fn();
      const cols = [
        {
          title: "Name",
          dataIndex: "name",
          key: "name",
          onFilter: (value, record) => record.name.toLowerCase().includes(String(value).toLowerCase()),
          filterDropdown: ({ setSelectedKeys, selectedKeys, confirm, clearFilters }) => (
            <div>
              <input
                aria-label="name search"
                value={selectedKeys[0] || ""}
                onChange={(e) => setSelectedKeys(e.target.value ? [e.target.value] : [])}
              />
              <button type="button" onClick={() => confirm()}>
                Apply
              </button>
              <button type="button" onClick={() => clearFilters && clearFilters({ confirm: true, closeDropdown: true })}>
                Clear
              </button>
            </div>
          ),
        },
      ];
      render(<Table pagination={false} onChange={onChange} dataSource={DATA} columns={cols} />);
      await openFilter("Name");
      fireEvent.change(document.querySelector("input[aria-label='name search']"), { target: { value: "ci" } });
      fireEvent.click(buttonByText("Apply"));
      await wait();
      expect(rowKeys()).toEqual(["c"]);
      expect(onChange.mock.calls[0][1]).toEqual({ name: ["ci"] });
      await openFilter("Name");
      expect(document.querySelector("input[aria-label='name search']").value).toBe("ci");
      fireEvent.click(buttonByText("Clear"));
      await wait();
      expect(rowKeys()).toEqual(["a", "b", "c", "d"]);
      expect(onChange.mock.calls[1][1]).toEqual({ name: null });
    });

    test("Enter and clicks inside the filter panel do not sort the column", async () => {
      const onChange = jest.fn();
      render(
        <Table
          pagination={false}
          onChange={onChange}
          dataSource={DATA}
          columns={filterCols({ sorter: (a, b) => a.team.localeCompare(b.team), filterSearch: true })}
        />
      );
      await openFilter();
      expect(onChange).not.toHaveBeenCalled();
      const search = document.querySelector("input[placeholder='Search in filters']");
      fireEvent.keyDown(search, { key: "Enter", keyCode: 13, which: 13 });
      fireEvent.click(item("North"));
      expect(onChange).not.toHaveBeenCalled();
      expect(header("Team").getAttribute("aria-sort")).toBeNull();
    });

    test("a filter change goes back to page 1 and calls pagination.onChange(1, pageSize)", async () => {
      const data = Array.from({ length: 30 }, (_, i) => ({ key: `k${i}`, n: i, team: i % 2 ? "odd" : "even" }));
      const pagOnChange = jest.fn();
      const onChange = jest.fn();
      render(
        <Table
          onChange={onChange}
          pagination={{ onChange: pagOnChange }}
          dataSource={data}
          columns={[
            { title: "N", dataIndex: "n" },
            {
              title: "Team",
              dataIndex: "team",
              key: "team",
              filters: [{ text: "Odd", value: "odd" }],
              onFilter: (v, r) => r.team === v,
            },
          ]}
        />
      );
      fireEvent.click(document.querySelector(K.pageItem(3)));
      expect(pagOnChange).toHaveBeenLastCalledWith(3, 10);
      expect(onChange.mock.calls[0][0]).toEqual({ current: 3, pageSize: 10 });
      expect(onChange.mock.calls[0][3].action).toBe("paginate");
      await openFilter();
      fireEvent.click(item("Odd"));
      fireEvent.click(buttonByText("OK"));
      await wait();
      expect(pagOnChange).toHaveBeenLastCalledWith(1, 10);
      expect(onChange.mock.calls[1][0]).toEqual({ current: 1, pageSize: 10 });
      expect(cellTexts(0)[0]).toBe("1");
    });
  });

  describe("pagination", () => {
    const data = Array.from({ length: 23 }, (_, i) => ({ key: `k${i}`, n: i }));
    const cols = [{ title: "N", dataIndex: "n" }];

    test("default 10 rows a page; pages move; pagination={false} shows everything", () => {
      const { unmount } = render(<Table dataSource={data} columns={cols} />);
      expect(rows()).toHaveLength(10);
      fireEvent.click(document.querySelector(K.pageItem(3)));
      expect(cellTexts(0)).toEqual(["20", "21", "22"]);
      unmount();
      render(<Table pagination={false} dataSource={data} columns={cols} />);
      expect(rows()).toHaveLength(23);
    });

    test("controlled current / pageSize; the page is clamped to the last one", () => {
      const { rerender } = render(<Table pagination={{ current: 2, pageSize: 5 }} dataSource={data} columns={cols} />);
      expect(cellTexts(0)).toEqual(["5", "6", "7", "8", "9"]);
      rerender(<Table pagination={{ current: 9, pageSize: 5 }} dataSource={data} columns={cols} />);
      expect(cellTexts(0)).toEqual(["20", "21", "22"]);
    });

    test("pagination.total larger than the data: rows shown as given (server paging)", () => {
      const onChange = jest.fn();
      render(<Table onChange={onChange} pagination={{ current: 1, pageSize: 10, total: 95 }} dataSource={data.slice(0, 10)} columns={cols} />);
      expect(rows()).toHaveLength(10);
      fireEvent.click(document.querySelector(K.pageItem(2)));
      expect(onChange.mock.calls[0][0]).toEqual({ current: 2, pageSize: 10, total: 95 });
    });
  });

  describe("rowSelection", () => {
    const cols = [{ title: "Name", dataIndex: "name" }];

    test("single rows and select-all; header indeterminate; onChange(keys, rows, info)", () => {
      const onChange = jest.fn();
      render(<Table pagination={false} rowSelection={{ onChange }} dataSource={DATA} columns={cols} />);
      expect(rowBoxes()).toHaveLength(4);
      expect(headBox().getAttribute("aria-label")).toBe("Select all");
      fireEvent.click(rowBoxes()[1]);
      expect(onChange).toHaveBeenLastCalledWith(["b"], [DATA[1]], { type: "single" });
      expect(rows()[1].classList.contains(K.selectedRow)).toBe(true);
      expect(isMixed(headBox())).toBe(true);
      expect(headBox().checked).toBe(false);
      fireEvent.click(headBox());
      expect(onChange).toHaveBeenLastCalledWith(["b", "a", "c", "d"], [DATA[1], DATA[0], DATA[2], DATA[3]], { type: "all" });
      expect(headBox().checked).toBe(true);
      expect(isMixed(headBox())).toBe(false);
      fireEvent.click(headBox());
      expect(onChange).toHaveBeenLastCalledWith([], [], { type: "all" });
    });

    test("onSelect and onSelectAll arguments", () => {
      const onSelect = jest.fn();
      const onSelectAll = jest.fn();
      render(<Table pagination={false} rowSelection={{ onSelect, onSelectAll }} dataSource={DATA} columns={cols} />);
      fireEvent.click(rowBoxes()[2]);
      expect(onSelect.mock.calls[0][0]).toBe(DATA[2]);
      expect(onSelect.mock.calls[0][1]).toBe(true);
      expect(onSelect.mock.calls[0][2]).toEqual([DATA[2]]);
      fireEvent.click(headBox());
      expect(onSelectAll).toHaveBeenCalledWith(true, [DATA[2], DATA[0], DATA[1], DATA[3]], [DATA[0], DATA[1], DATA[3]]);
    });

    test("getCheckboxProps disabled rows are left out of select-all", () => {
      const onChange = jest.fn();
      render(
        <Table
          pagination={false}
          rowSelection={{ onChange, getCheckboxProps: (r) => ({ disabled: r.key === "c" }) }}
          dataSource={DATA}
          columns={cols}
        />
      );
      expect(rowBoxes()[2].disabled).toBe(true);
      fireEvent.click(headBox());
      expect(onChange.mock.calls[0][0]).toEqual(["a", "b", "d"]);
      expect(headBox().checked).toBe(true);
    });

    test("controlled selectedRowKeys; keys missing from the data are dropped on change", () => {
      const onChange = jest.fn();
      const { rerender } = render(
        <Table pagination={false} rowSelection={{ selectedRowKeys: ["a", "zz"], onChange }} dataSource={DATA} columns={cols} />
      );
      expect(rowBoxes().map((b) => b.checked)).toEqual([true, false, false, false]);
      fireEvent.click(rowBoxes()[3]);
      expect(onChange).toHaveBeenLastCalledWith(["a", "d"], [DATA[0], DATA[3]], { type: "single" });
      expect(rowBoxes()[3].checked).toBe(false);
      rerender(<Table pagination={false} rowSelection={{ selectedRowKeys: ["a", "d"], onChange }} dataSource={DATA} columns={cols} />);
      expect(rowBoxes().map((b) => b.checked)).toEqual([true, false, false, true]);
    });

    test("a checkbox click does not reach onRow's onClick", () => {
      const onRowClick = jest.fn();
      render(
        <Table pagination={false} rowSelection={{}} onRow={(r) => ({ onClick: () => onRowClick(r.key) })} dataSource={DATA} columns={cols} />
      );
      fireEvent.click(rowBoxes()[0]);
      expect(onRowClick).not.toHaveBeenCalled();
      fireEvent.click(rows()[1].querySelectorAll("td")[1]);
      expect(onRowClick).toHaveBeenCalledWith("b");
    });

    test("shift-click selects the range from the last checked row", () => {
      const onChange = jest.fn();
      render(<Table pagination={false} rowSelection={{ onChange }} dataSource={DATA} columns={cols} />);
      fireEvent.click(rowBoxes()[0]);
      fireEvent.click(rowBoxes()[2], { shiftKey: true });
      expect(onChange).toHaveBeenLastCalledWith(["a", "b", "c"], [DATA[0], DATA[1], DATA[2]], { type: "multiple" });
      fireEvent.click(rowBoxes()[0], { shiftKey: true });
      expect(onChange.mock.calls[onChange.mock.calls.length - 1][0]).toEqual([]);
    });

    test("radio selection keeps one key; no select-all", () => {
      const onChange = jest.fn();
      render(<Table pagination={false} rowSelection={{ type: "radio", onChange }} dataSource={DATA} columns={cols} />);
      expect(headBox()).toBeNull();
      fireEvent.click(rowBoxes()[1]);
      fireEvent.click(rowBoxes()[3]);
      expect(onChange).toHaveBeenLastCalledWith(["d"], [DATA[3]], { type: "single" });
      expect(rowBoxes().map((b) => b.checked)).toEqual([false, false, false, true]);
    });

    test("hideSelectAll and columnTitle", () => {
      const { unmount } = render(<Table pagination={false} rowSelection={{ hideSelectAll: true }} dataSource={DATA} columns={cols} />);
      expect(headBox()).toBeNull();
      unmount();
      render(<Table pagination={false} rowSelection={{ columnTitle: "Pick" }} dataSource={DATA} columns={cols} />);
      expect(headers()[0].textContent).toBe("Pick");
    });

    test("select-all covers the current page only", () => {
      const data = Array.from({ length: 12 }, (_, i) => ({ key: `k${i}`, name: `N${i}` }));
      const onChange = jest.fn();
      render(<Table rowSelection={{ onChange }} dataSource={data} columns={cols} />);
      fireEvent.click(headBox());
      expect(onChange.mock.calls[0][0]).toHaveLength(10);
    });
  });

  describe("states and rows", () => {
    const cols = [{ title: "Name", dataIndex: "name" }];

    test("empty: locale.emptyText, else the default text", () => {
      const { unmount } = render(<Table dataSource={[]} columns={cols} locale={{ emptyText: "No Data" }} />);
      expect(document.querySelector(K.placeholder).textContent).toBe("No Data");
      unmount();
      render(<Table dataSource={[]} columns={cols} />);
      expect(document.querySelector(K.placeholder).textContent).toContain("No data");
    });

    test("loading true / { spinning } shows the spinner; false hides it", async () => {
      const { rerender } = render(<Table loading dataSource={DATA} columns={cols} />);
      expect(document.querySelector(K.spinning)).toBeTruthy();
      rerender(<Table loading={{ spinning: false }} dataSource={DATA} columns={cols} />);
      await wait();
      expect(document.querySelector(K.spinning)).toBeNull();
      rerender(<Table loading={{ spinning: true }} dataSource={DATA} columns={cols} />);
      await wait();
      expect(document.querySelector(K.spinning)).toBeTruthy();
      rerender(<Table loading={false} dataSource={DATA} columns={cols} />);
      await wait();
      expect(document.querySelector(K.spinning)).toBeNull();
    });

    test("onRow(record, index) props and rowClassName(record, index)", () => {
      const onRowClick = jest.fn();
      render(
        <Table
          pagination={false}
          rowClassName={(r, i) => (i % 2 ? "odd-row" : "even-row")}
          onRow={(record, index) => ({ onClick: () => onRowClick(record.key, index), "data-extra": record.team })}
          dataSource={DATA}
          columns={cols}
        />
      );
      expect(rows().map((r) => r.classList.contains("even-row"))).toEqual([true, false, true, false]);
      expect(rows()[0].getAttribute("data-extra")).toBe("north");
      fireEvent.click(rows()[2].querySelector("td"));
      expect(onRowClick).toHaveBeenCalledWith("c", 2);
    });

    test("fixed left / right columns are sticky cells", () => {
      render(
        <Table
          pagination={false}
          scroll={{ x: 900 }}
          dataSource={DATA.slice(0, 1)}
          columns={[
            { title: "Name", dataIndex: "name", fixed: "left", width: 120 },
            { title: "Age", dataIndex: "age", width: 400 },
            { title: "Team", dataIndex: "team", fixed: "right", width: 120 },
          ]}
        />
      );
      const tds = rows()[0].querySelectorAll("td");
      expect(tds[0].classList.contains(K.fixLeft)).toBe(true);
      expect(tds[0].style.left).toBe("0px");
      expect(tds[2].classList.contains(K.fixRight)).toBe(true);
      expect(tds[2].style.right).toBe("0px");
      expect(header("Name").classList.contains(K.fixLeft)).toBe(true);
    });

    test("expandable: icon toggles the row; onExpand; rowExpandable; expandRowByClick", () => {
      const onExpand = jest.fn();
      const { unmount } = render(
        <Table
          pagination={false}
          dataSource={DATA}
          columns={cols}
          expandable={{
            expandedRowRender: (r) => <p>Details of {r.name}</p>,
            rowExpandable: (r) => r.key !== "b",
            onExpand,
          }}
        />
      );
      // antd draws a hidden, inert "spaced" button on rows that cannot expand
      const icons = () =>
        Array.from(document.querySelectorAll("button[aria-label='Expand row'], button[aria-label='Collapse row']")).filter(
          (b) => !b.className.includes("spaced")
        );
      expect(icons()).toHaveLength(3);
      fireEvent.click(icons()[0]);
      expect(onExpand).toHaveBeenCalledWith(true, DATA[0]);
      expect(shownExpanded().map((el) => el.textContent)).toEqual(["Details of Aoife"]);
      expect(icons()[0].getAttribute("aria-label")).toBe("Collapse row");
      fireEvent.click(icons()[0]);
      expect(onExpand).toHaveBeenLastCalledWith(false, DATA[0]);
      expect(shownExpanded()).toHaveLength(0);
      unmount();

      const onExpandedRowsChange = jest.fn();
      render(
        <Table
          pagination={false}
          dataSource={DATA}
          columns={cols}
          expandable={{ expandedRowRender: (r) => <p>More {r.name}</p>, expandRowByClick: true, onExpandedRowsChange }}
        />
      );
      fireEvent.click(rows()[2].querySelectorAll("td")[1]);
      expect(onExpandedRowsChange).toHaveBeenCalledWith(["c"]);
      expect(document.body.textContent).toContain("More Ciara");
    });

    test("controlled expandedRowKeys", () => {
      const { rerender } = render(
        <Table pagination={false} dataSource={DATA} columns={cols} expandable={{ expandedRowRender: (r) => `X ${r.name}`, expandedRowKeys: ["d"] }} />
      );
      expect(shownExpanded().map((el) => el.textContent)).toEqual(["X Declan"]);
      rerender(<Table pagination={false} dataSource={DATA} columns={cols} expandable={{ expandedRowRender: (r) => `X ${r.name}`, expandedRowKeys: [] }} />);
      expect(shownExpanded()).toHaveLength(0);
    });

    test("summary(pageData) with Table.Summary.Row / Cell", () => {
      const summary = jest.fn((pageData) => (
        <Table.Summary>
          <Table.Summary.Row>
            <Table.Summary.Cell index={0}>Total</Table.Summary.Cell>
            <Table.Summary.Cell index={1}>{pageData.reduce((s, r) => s + r.age, 0)}</Table.Summary.Cell>
          </Table.Summary.Row>
        </Table.Summary>
      ));
      render(<Table pagination={false} dataSource={DATA} columns={[...cols, { title: "Age", dataIndex: "age" }]} summary={summary} />);
      expect(Array.from(document.querySelectorAll(K.summaryCell)).map((td) => td.textContent)).toEqual(["Total", "117"]);
      expect(summary.mock.calls[0][0]).toHaveLength(4);
    });

    test("scroll.y keeps the header visible and does not change the rows", () => {
      render(<Table pagination={false} scroll={{ x: "max-content", y: 300 }} dataSource={DATA} columns={cols} />);
      expect(headers().map((th) => th.textContent)).toContain("Name");
      expect(rowKeys()).toEqual(["a", "b", "c", "d"]);
    });
  });
});
