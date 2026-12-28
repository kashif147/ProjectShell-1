/**
 * Parity tests for the CRM's pagination wrappers (Phase 4a) through the real UnifiedPagination and
 * ApiPagination, with hosts shaped like their call sites (MyTable / TableComponent / Emails /
 * BatchMemberSummary: onChange sets the page and a changed size, onShowSizeChange sets page 1 and
 * the size). Written against antd's Pagination first (PAGINATION_IMPL=antd swaps the kit module for
 * antd's), then run unchanged on the kit (default).
 *
 *   PAGINATION_IMPL=antd CI=true npx react-scripts test --watchAll=false pagination.wrappers
 *   CI=true npx react-scripts test --watchAll=false pagination.wrappers
 *
 * Pins as is (known defect, recorded separately in the migration tracker): the wrappers' "All"
 * size option reaches the pager as NaN ("NaN / page"); choosing it shows the default page size
 * (500, or 5000 from 50,000 records), not all records.
 */
import React from "react";
import { act, fireEvent, render } from "@testing-library/react";
import axios from "axios";
import UnifiedPagination, { getDefaultPageSize } from "./UnifiedPagination";
import ApiPagination from "./ApiPagination";

// one switch for both wrappers: antd's Pagination in place of the kit module
jest.mock("../../ui/pagination", () =>
  process.env.PAGINATION_IMPL === "antd"
    ? { __esModule: true, Pagination: require("antd").Pagination, default: require("antd").Pagination }
    : jest.requireActual("../../ui/pagination"),
);
jest.mock("axios");
jest.mock("../../ui/feedback", () => ({ message: { error: jest.fn(), success: jest.fn() } }));

const IMPL = process.env.PAGINATION_IMPL === "antd" ? "antd" : "kit";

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
        root: ".ant-pagination",
        disabled: "ant-pagination-disabled",
        total: ".ant-pagination-total-text",
        item: ".ant-pagination-item",
        active: ".ant-pagination-item-active",
        control: ".ant-pagination-options .ant-select-selector",
        value: ".ant-pagination-options .ant-select-selection-item",
        option: ".ant-select-item-option",
        jumper: ".ant-pagination-options-quick-jumper input",
      }
    : {
        root: ".ps-pagination",
        disabled: "is-disabled",
        total: ".ps-pagination__total",
        item: ".ps-pagination__item",
        active: ".ps-pagination__item.is-active",
        control: ".ps-pagination__options .ps-select__control",
        value: ".ps-pagination__options .ps-select__value",
        option: ".ps-select__option",
        jumper: ".ps-pagination__jumper input",
      };

const wait = (ms = 20) => act(() => new Promise((r) => setTimeout(r, ms)));
const totalText = () => document.querySelector(K.total)?.textContent ?? null;
const activePage = () => Number(document.querySelector(K.active)?.textContent);
const pages = () => [...document.querySelectorAll(K.item)].map((li) => Number(li.textContent));
const sizeValue = () => document.querySelector(K.value)?.textContent ?? null;
const openSize = async () => {
  await act(async () => fireEvent.mouseDown(document.querySelector(K.control)));
  await wait(50);
};
const sizeOptions = async () => {
  await openSize();
  return [...document.querySelectorAll(K.option)].map((o) => o.textContent);
};
const pickSize = async (label) => {
  await openSize();
  const opt = [...document.querySelectorAll(K.option)].find((o) => o.textContent === label);
  await act(async () => fireEvent.click(opt));
  await wait(30);
};
const clickPage = async (n) => {
  const li = [...document.querySelectorAll(K.item)].find((x) => x.textContent === String(n));
  await act(async () => fireEvent.click(li));
  await wait();
};

/** As MyTable / TableComponent / BatchMemberSummary use UnifiedPagination. */
function TableHost({ total, initialPage = 1, record = [], ...rest }) {
  const [currentPage, setCurrentPage] = React.useState(initialPage);
  const [pageSize, setPageSize] = React.useState(rest.initialPageSize ?? getDefaultPageSize(total));
  delete rest.initialPageSize;
  return (
    <UnifiedPagination
      total={total}
      current={currentPage}
      pageSize={pageSize}
      onChange={(page, size) => {
        record.push(["onChange", page, size]);
        setCurrentPage(page);
        if (size !== pageSize) setPageSize(size);
      }}
      onShowSizeChange={(current, size) => {
        record.push(["onShowSizeChange", current, size]);
        setCurrentPage(1);
        setPageSize(size);
      }}
      itemName="items"
      style={{ margin: 0, padding: 0 }}
      {...rest}
    />
  );
}

describe(`UnifiedPagination (${IMPL})`, () => {
  test.each([
    [37, ["4 / page", "10 / page", "19 / page", "500 / page", "1000 / page", "NaN / page"], "500 / page"],
    [1500, ["150 / page", "375 / page", "500 / page", "750 / page", "1000 / page", "NaN / page"], "500 / page"],
    [20000, ["500 / page", "1000 / page", "2000 / page", "5000 / page", "10000 / page"], "500 / page"],
    [60000, ["500 / page", "1000 / page", "5000 / page", "10000 / page"], "5000 / page"],
  ])("%i records: the size options and the default size", async (total, options, value) => {
    render(<TableHost total={total} />);
    await wait();
    expect(sizeValue()).toBe(value);
    expect(await sizeOptions()).toEqual(options);
  });

  test("the default total text names the items", async () => {
    render(<TableHost total={1500} />);
    await wait();
    expect(totalText()).toBe("1-500 of 1500 items");
    await clickPage(3);
    expect([activePage(), totalText()]).toEqual([3, "1001-1500 of 1500 items"]);
  });

  test("a size change from page 3: the callbacks in order and the page shown afterwards", async () => {
    const record = [];
    render(<TableHost total={1500} initialPage={3} record={record} />);
    await wait();
    await pickSize("150 / page");
    expect(record).toEqual([
      ["onShowSizeChange", 3, 150],
      ["onChange", 3, 150],
      ["onChange", 3, 150],
    ]);
    expect([activePage(), sizeValue(), totalText()]).toEqual([3, "150 / page", "301-450 of 1500 items"]);
  });

  test("a size change that leaves fewer pages: the page is clamped", async () => {
    const record = [];
    render(<TableHost total={1500} initialPage={3} initialPageSize={150} record={record} />);
    await wait();
    await pickSize("750 / page");
    expect(record).toEqual([
      ["onShowSizeChange", 3, 750],
      ["onChange", 3, 750],
      ["onChange", 2, 750],
    ]);
    expect([activePage(), totalText()]).toEqual([2, "751-1500 of 1500 items"]);
  });

  test("the 'All' option (shown as NaN / page): the default size is shown, as before", async () => {
    const record = [];
    render(<TableHost total={1500} initialPageSize={150} record={record} />);
    await wait();
    await pickSize("NaN / page");
    expect(record.map((r) => [r[0], r[1], Number.isNaN(r[2]) ? "NaN" : r[2]])).toEqual([
      ["onShowSizeChange", 1, 150],
      ["onChange", 1, 150],
      ["onChange", 1, "NaN"],
    ]);
    expect([sizeValue(), totalText()]).toEqual(["500 / page", "1-500 of 1500 items"]);
  });

  test("pageSize 'All' as a prop shows every record on one page", async () => {
    render(<UnifiedPagination total={37} current={1} pageSize="All" onChange={() => {}} />);
    await wait();
    expect([pages(), totalText(), sizeValue()]).toEqual([[1], "1-37 of 37 items", "37 / page"]);
  });

  test("showTotalFormatter's element is shown in place of the text", async () => {
    render(
      <TableHost
        total={37}
        showTotalFormatter={(t, range) => <span data-testid="tot">{`${range[0]}-${range[1]} of ${t} batches`}</span>}
      />,
    );
    await wait();
    expect(document.querySelector("[data-testid='tot']").textContent).toBe("1-37 of 37 batches");
  });

  test("MyDrawer's use: current 1, quick jumper, onChange(page, size)", async () => {
    const onChange = jest.fn();
    render(<UnifiedPagination total={1200} current={1} showSizeChanger showQuickJumper onChange={onChange} pageSize={500} itemName="items" />);
    await wait();
    const input = document.querySelector(K.jumper);
    await act(async () => fireEvent.change(input, { target: { value: "3" } }));
    await act(async () => fireEvent.keyUp(input, { keyCode: 13, which: 13 }));
    expect(onChange).toHaveBeenCalledWith(3, 500);
  });
});

describe(`ApiPagination (${IMPL})`, () => {
  beforeEach(() => {
    axios.get.mockReset();
  });

  test("after loading: size options for the total, the default size, then page 2 is fetched", async () => {
    axios.get.mockResolvedValue({ data: { data: [], total: 1500 } });
    render(<ApiPagination apiEndpoint="/api/example" />);
    await wait(50);
    expect(axios.get).toHaveBeenCalledTimes(1);
    expect(sizeValue()).toBe("500 / page");
    expect(totalText()).toContain("1500");
    expect(await sizeOptions()).toEqual(["150 / page", "375 / page", "500 / page", "750 / page", "1000 / page", "NaN / page"]);
    await act(async () => fireEvent.keyDown(document.activeElement, { key: "Escape", keyCode: 27 }));
    await clickPage(2);
    await wait(50);
    expect(axios.get).toHaveBeenLastCalledWith("/api/example", expect.objectContaining({ params: expect.objectContaining({ page: 2, pageSize: 500 }) }));
  });

  test("while loading, the pager is disabled", async () => {
    let resolve;
    axios.get.mockImplementation(() => new Promise((r) => (resolve = r)));
    render(<ApiPagination apiEndpoint="/api/example" />);
    await wait();
    expect(document.querySelector(K.root).classList.contains(K.disabled)).toBe(true);
    await act(async () => resolve({ data: { data: [], total: 30 } }));
    await wait();
    expect(document.querySelector(K.root).classList.contains(K.disabled)).toBe(false);
  });
});
