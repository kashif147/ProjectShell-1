/**
 * Kit-only Table tests (Phase 4b-1): what antd has no counterpart for or draws differently -
 * the Compact Productivity density root, the scroll container going back to the top on a change
 * (antd scrolls its body the same way), the single <table> with a sticky header, and the
 * TableSelectionBar. Behaviour shared with antd is in table.parity.test.jsx.
 */
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { Table, TableSelectionBar } from "./table";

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

const DATA = Array.from({ length: 30 }, (_, i) => ({ key: `k${i}`, n: i }));
const cols = [{ title: "N", dataIndex: "n", sorter: (a, b) => a.n - b.n }];

test("compact density root, one table, sticky header with scroll.y", () => {
  const { container } = render(<Table pagination={false} scroll={{ x: "max-content", y: 300 }} dataSource={DATA} columns={cols} />);
  const root = container.firstChild;
  expect(root.getAttribute("data-ps-density")).toBe("compact");
  expect(container.querySelectorAll("table")).toHaveLength(1);
  expect(container.querySelector(".ps-table").classList.contains("ps-table--sticky")).toBe(true);
  expect(container.querySelector(".ps-table__container").style.maxHeight).toBe("300px");
});

test("a change scrolls the container back to the top unless scrollToFirstRowOnChange is false", () => {
  const { container, rerender } = render(<Table pagination={false} scroll={{ y: 300 }} dataSource={DATA} columns={cols} />);
  const box = container.querySelector(".ps-table__container");
  box.scrollTop = 120;
  fireEvent.click(container.querySelector("th"));
  expect(box.scrollTop).toBe(0);
  rerender(<Table pagination={false} scroll={{ y: 300, scrollToFirstRowOnChange: false }} dataSource={DATA} columns={cols} />);
  box.scrollTop = 120;
  fireEvent.click(container.querySelector("th"));
  expect(box.scrollTop).toBe(120);
});

test("loading overlay is a status; aria-busy on the table", () => {
  const { container } = render(<Table loading dataSource={DATA.slice(0, 2)} columns={cols} />);
  expect(container.querySelector("[role=status]").getAttribute("aria-label")).toBe("Loading");
  expect(container.querySelector(".ps-table").getAttribute("aria-busy")).toBe("true");
});

test("row checkboxes are labelled", () => {
  const { container } = render(<Table pagination={false} rowSelection={{}} dataSource={DATA.slice(0, 2)} columns={cols} />);
  const labels = Array.from(container.querySelectorAll("tbody input[type=checkbox]")).map((i) => i.getAttribute("aria-label"));
  expect(labels).toEqual(["Select row", "Select row"]);
});

describe("TableSelectionBar", () => {
  test("nothing for 0 rows", () => {
    const { container } = render(<TableSelectionBar count={0} onClear={() => {}} />);
    expect(container.firstChild).toBeNull();
  });

  test("count, Clear selection and actions", () => {
    const onClear = jest.fn();
    const onAction = jest.fn();
    render(
      <TableSelectionBar count={3} onClear={onClear}>
        <button type="button" onClick={onAction}>
          Export
        </button>
      </TableSelectionBar>
    );
    const region = document.querySelector("[role=region]");
    expect(region.getAttribute("aria-label")).toBe("Selected rows");
    expect(region.textContent).toContain("3 selected");
    fireEvent.click(screen.getByText("Clear selection"));
    expect(onClear).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText("Export"));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  test("with the table: the bar follows the controlled selection and clears it", () => {
    function Screen() {
      const [keys, setKeys] = React.useState([]);
      return (
        <>
          <TableSelectionBar count={keys.length} onClear={() => setKeys([])} />
          <Table pagination={false} rowSelection={{ selectedRowKeys: keys, onChange: setKeys }} dataSource={DATA.slice(0, 3)} columns={cols} />
        </>
      );
    }
    const { container } = render(<Screen />);
    const boxes = () => Array.from(container.querySelectorAll("tbody input[type=checkbox]"));
    fireEvent.click(boxes()[0]);
    fireEvent.click(boxes()[2]);
    expect(container.textContent).toContain("2 selected");
    fireEvent.click(screen.getByText("Clear selection"));
    expect(boxes().map((b) => b.checked)).toEqual([false, false, false]);
    expect(container.querySelector("[role=region]")).toBeNull();
  });
});

describe("header cell scope (a11y)", () => {
  test('every column header is a th with scope="col", selection and expand columns included', () => {
    const { container } = render(
      <Table
        rowKey="id"
        dataSource={[{ id: 1, name: "Alex Example", amount: 10 }]}
        rowSelection={{ selectedRowKeys: [], onChange: () => {} }}
        expandable={{ expandedRowRender: () => "detail" }}
        columns={[
          { title: "Name", dataIndex: "name", sorter: (a, b) => a.name.localeCompare(b.name) },
          { title: "Amount", dataIndex: "amount", filters: [{ text: "10", value: 10 }], onFilter: (v, r) => r.amount === v },
        ]}
      />
    );
    const ths = [...container.querySelectorAll("thead th")];
    expect(ths.length).toBe(4);
    expect(ths.map((th) => th.getAttribute("scope"))).toEqual(["col", "col", "col", "col"]);
  });

  test('a header spanning columns gets scope="colgroup"; a custom header cell component gets none', () => {
    const { container } = render(
      <Table rowKey="id" dataSource={[{ id: 1, a: "x", b: "y" }]} columns={[{ title: "AB", dataIndex: "a", onHeaderCell: () => ({ colSpan: 2 }) }, { title: "B", dataIndex: "b", onHeaderCell: () => ({ colSpan: 0 }) }]} />
    );
    expect([...container.querySelectorAll("thead th")].map((th) => th.getAttribute("scope"))).toEqual(["colgroup"]);
    const Custom = (props) => <th data-custom="1" {...props} />;
    const { container: c2 } = render(<Table rowKey="id" components={{ header: { cell: Custom } }} dataSource={[{ id: 1, a: "x" }]} columns={[{ title: "A", dataIndex: "a" }]} />);
    expect(c2.querySelector("thead th[data-custom]").hasAttribute("scope")).toBe(false);
  });
});

describe("scroll.y and the header height variable (4c pager position)", () => {
  test("with scroll.y the container carries --ps-table-head-h (the header's measured height) and takes a calc() height as given", () => {
    const orig = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function rect() {
      return this.tagName === "THEAD" ? { top: 0, left: 0, width: 100, height: 41, right: 100, bottom: 41 } : orig.call(this);
    };
    try {
      const { container } = render(<Table pagination={false} scroll={{ y: "calc(590px + var(--ps-table-head-h, 0px))" }} dataSource={DATA} columns={cols} />);
      const box = container.querySelector(".ps-table__container");
      expect(box.style.getPropertyValue("--ps-table-head-h")).toBe("41px");
      expect(box.style.maxHeight).toBe("calc(590px + var(--ps-table-head-h, 0px))");
      expect(box.style.overflowY).toBe("auto");
    } finally {
      HTMLElement.prototype.getBoundingClientRect = orig;
    }
  });

  test("showHeader false gives 0px; without scroll.y no variable and no max height", () => {
    const { container } = render(<Table pagination={false} showHeader={false} scroll={{ y: 300 }} dataSource={DATA} columns={cols} />);
    const box = container.querySelector(".ps-table__container");
    expect(box.style.getPropertyValue("--ps-table-head-h")).toBe("0px");
    expect(box.style.maxHeight).toBe("300px");
    const { container: c2 } = render(<Table pagination={false} dataSource={DATA} columns={cols} />);
    const b2 = c2.querySelector(".ps-table__container");
    expect(b2.style.getPropertyValue("--ps-table-head-h")).toBe("");
    expect(b2.style.maxHeight).toBe("");
  });
});
