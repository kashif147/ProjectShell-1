/**
 * Parity tests for Pagination: written against Ant Design 5.29 (rc-pagination 5.1.0) first, then
 * run unchanged against the kit Pagination (src/ui/pagination.jsx).
 *
 *   PAGINATION_IMPL=antd CI=true npx react-scripts test --watchAll=false src/ui/pagination.parity
 *   CI=true npx react-scripts test --watchAll=false src/ui/pagination.parity        (kit, default)
 *
 * Covers the page window and its edges, clamping, total 0, onChange / onShowSizeChange order and
 * arguments, the size changer (default visibility, Number() options incl. a non-numeric one, the
 * current size added), the quick jumper (Enter, blur, invalid text, only when total > pageSize),
 * simple mode, disabled, hideOnSinglePage, showTotal ranges, titles and keyboard (Enter).
 */
import React from "react";
import { act, fireEvent, render } from "@testing-library/react";

const IMPL = process.env.PAGINATION_IMPL === "antd" ? "antd" : "kit";
const Pagination = IMPL === "antd" ? require("antd").Pagination : require("./pagination").Pagination;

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
        rootDisabled: "ant-pagination-disabled",
        total: ".ant-pagination-total-text",
        item: "ant-pagination-item",
        itemActive: "ant-pagination-item-active",
        itemDisabled: "ant-pagination-item-disabled",
        prev: "ant-pagination-prev",
        next: "ant-pagination-next",
        jumpPrev: "ant-pagination-jump-prev",
        jumpNext: "ant-pagination-jump-next",
        options: "ant-pagination-options",
        disabledArrow: "ant-pagination-disabled",
        selectControl: ".ant-pagination-options .ant-select-selector",
        selectValue: ".ant-pagination-options .ant-select-selection-item",
        selectDisabled: ".ant-pagination-options .ant-select-disabled",
        option: ".ant-select-item-option",
        jumper: ".ant-pagination-options-quick-jumper input",
        simple: "ant-pagination-simple-pager",
        simpleInput: ".ant-pagination-simple-pager input",
      }
    : {
        root: ".ps-pagination",
        rootDisabled: "is-disabled",
        total: ".ps-pagination__total",
        item: "ps-pagination__item",
        itemActive: "is-active",
        itemDisabled: "is-disabled",
        prev: "ps-pagination__prev",
        next: "ps-pagination__next",
        jumpPrev: "ps-pagination__jump-prev",
        jumpNext: "ps-pagination__jump-next",
        options: "ps-pagination__options",
        disabledArrow: "is-disabled",
        selectControl: ".ps-pagination__options .ps-select__control",
        selectValue: ".ps-pagination__options .ps-select__value",
        selectDisabled: ".ps-pagination__options .ps-select--disabled, .ps-pagination__options [aria-disabled='true'], .ps-pagination__options input:disabled",
        option: ".ps-select__option",
        jumper: ".ps-pagination__jumper input",
        simple: "ps-pagination__simple",
        simpleInput: ".ps-pagination__simple input",
      };

const wait = (ms = 20) => act(() => new Promise((r) => setTimeout(r, ms)));
const root = () => document.querySelector(K.root);
const lis = () => [...root().children];
const has = (el, c) => el.classList.contains(c);
/** The pager as tokens: "<" prev, page numbers, "«" / "»" jumps, ">" next, "[simple]". */
const tokens = () =>
  lis()
    .map((li) => {
      if (has(li, K.prev)) return "<";
      if (has(li, K.next)) return ">";
      if (has(li, K.jumpPrev)) return "«";
      if (has(li, K.jumpNext)) return "»";
      if (has(li, K.simple)) return "[simple]";
      if (has(li, K.item)) return Number(li.textContent);
      return null;
    })
    .filter((t) => t !== null);
const itemLi = (n) => lis().find((li) => has(li, K.item) && li.textContent === String(n));
const active = () => {
  const li = lis().find((l) => has(l, K.item) && has(l, K.itemActive));
  return li ? Number(li.textContent) : null;
};
const liOf = (cls) => lis().find((li) => has(li, cls));
const click = async (el) => {
  await act(async () => fireEvent.click(el));
};
const enterOn = async (el) => {
  await act(async () => fireEvent.keyDown(el, { key: "Enter", code: "Enter", keyCode: 13, which: 13 }));
};
const totalText = () => document.querySelector(K.total)?.textContent ?? null;
const hasSizeChanger = () => !!document.querySelector(K.selectControl);
const openSize = async () => {
  await act(async () => fireEvent.mouseDown(document.querySelector(K.selectControl)));
  await wait(50);
};
const sizeOptions = () => [...document.querySelectorAll(K.option)].map((o) => o.textContent);
const pickSize = async (label) => {
  await openSize();
  const opt = [...document.querySelectorAll(K.option)].find((o) => o.textContent === label);
  await act(async () => fireEvent.click(opt));
  await wait(20);
};
const sizeValue = () => document.querySelector(K.selectValue)?.textContent ?? null;
const jumper = () => document.querySelector(K.jumper);
const typeIn = async (input, text) => {
  await act(async () => fireEvent.change(input, { target: { value: text } }));
};
const keyUp = async (input, keyCode) => {
  await act(async () => fireEvent.keyUp(input, { keyCode, which: keyCode }));
};

/** Controlled host as the app's wrappers use it: records calls and updates both values. */
function Host({ initial = {}, record, ...rest }) {
  const [current, setCurrent] = React.useState(initial.current ?? 1);
  const [pageSize, setPageSize] = React.useState(initial.pageSize ?? 10);
  return (
    <Pagination
      current={current}
      pageSize={pageSize}
      onChange={(p, s) => {
        record.push(["onChange", p, s]);
        setCurrent(p);
        setPageSize(s);
      }}
      onShowSizeChange={(c, s) => record.push(["onShowSizeChange", c, s])}
      {...rest}
    />
  );
}

describe(`Pagination parity (${IMPL})`, () => {
  describe("page window", () => {
    const at = async (total, current, extra = {}) => {
      const r = render(<Pagination total={total} current={current} pageSize={10} onChange={() => {}} {...extra} />);
      await wait();
      const t = tokens();
      r.unmount();
      return t;
    };

    test("up to 7 pages: every page", async () => {
      expect(await at(70, 4)).toEqual(["<", 1, 2, 3, 4, 5, 6, 7, ">"]);
      expect(await at(1, 1)).toEqual(["<", 1, ">"]);
    });

    test("more than 7 pages: first, current +/- 2, last and the jumps, with antd's edges", async () => {
      const cases = {
        1: ["<", 1, 2, 3, 4, 5, "»", 20, ">"],
        2: ["<", 1, 2, 3, 4, 5, "»", 20, ">"],
        3: ["<", 1, 2, 3, 4, 5, "»", 20, ">"],
        4: ["<", 1, 2, 3, 4, 5, 6, "»", 20, ">"],
        5: ["<", 1, "«", 3, 4, 5, 6, 7, "»", 20, ">"],
        10: ["<", 1, "«", 8, 9, 10, 11, 12, "»", 20, ">"],
        16: ["<", 1, "«", 14, 15, 16, 17, 18, "»", 20, ">"],
        17: ["<", 1, "«", 15, 16, 17, 18, 19, 20, ">"],
        18: ["<", 1, "«", 16, 17, 18, 19, 20, ">"],
        20: ["<", 1, "«", 16, 17, 18, 19, 20, ">"],
      };
      for (const [c, want] of Object.entries(cases)) {
        expect([c, await at(200, Number(c))]).toEqual([c, want]);
      }
      expect(await at(80, 4)).toEqual(["<", 1, 2, 3, 4, 5, 6, "»", 8, ">"]);
    });

    test("showLessItems: up to 5 pages, then current +/- 1", async () => {
      expect(await at(50, 3, { showLessItems: true })).toEqual(["<", 1, 2, 3, 4, 5, ">"]);
      expect(await at(200, 10, { showLessItems: true })).toEqual(["<", 1, "«", 9, 10, 11, "»", 20, ">"]);
    });

    test("current beyond the last page is shown as the last page; below 1 as 1", async () => {
      render(<Pagination total={25} current={9} pageSize={10} onChange={() => {}} showTotal={(t, r) => `${r[0]}-${r[1]} of ${t}`} />);
      await wait();
      expect([active(), totalText()]).toEqual([3, "21-25 of 25"]);
    });

    test("total 0: one disabled 1, range [0, 0], prev and next disabled, nothing on click", async () => {
      const onChange = jest.fn();
      render(<Pagination total={0} current={1} pageSize={10} onChange={onChange} showTotal={(t, r) => `${r[0]}-${r[1]} of ${t}`} />);
      await wait();
      expect(tokens()).toEqual(["<", 1, ">"]);
      expect(has(itemLi(1), K.itemDisabled)).toBe(true);
      expect(totalText()).toBe("0-0 of 0");
      expect([liOf(K.prev).querySelector("button").disabled, liOf(K.next).querySelector("button").disabled]).toEqual([true, true]);
      await click(itemLi(1));
      await click(liOf(K.next));
      expect(onChange).not.toHaveBeenCalled();
    });
  });

  describe("changing page", () => {
    test("a page, prev, next and the jumps call onChange(page, pageSize); the current page does not", async () => {
      const calls = [];
      render(<Host record={calls} total={200} />);
      await wait();
      await click(itemLi(1));
      expect(calls).toEqual([]);
      await click(itemLi(3));
      await click(liOf(K.next));
      await click(liOf(K.jumpNext));
      await click(liOf(K.jumpPrev));
      await click(liOf(K.prev));
      expect(calls).toEqual([
        ["onChange", 3, 10],
        ["onChange", 4, 10],
        ["onChange", 9, 10],
        ["onChange", 4, 10],
        ["onChange", 3, 10],
      ]);
      expect(active()).toBe(3);
    });

    test("the jumps stop at the first and last page", async () => {
      const calls = [];
      const r = render(<Host record={calls} total={200} initial={{ current: 16 }} />);
      await wait();
      await click(liOf(K.jumpNext));
      r.unmount();
      render(<Host record={calls} total={200} initial={{ current: 5 }} />);
      await wait();
      await click(liOf(K.jumpPrev));
      expect(calls).toEqual([
        ["onChange", 20, 10],
        ["onChange", 1, 10],
      ]);
    });

    test("prev on the first page and next on the last do nothing", async () => {
      const calls = [];
      render(<Host record={calls} total={30} />);
      await wait();
      await click(liOf(K.prev));
      await click(itemLi(3));
      await click(liOf(K.next));
      expect(calls).toEqual([["onChange", 3, 10]]);
    });

    test("Enter on a page, prev, next or a jump activates it", async () => {
      const calls = [];
      render(<Host record={calls} total={200} />);
      await wait();
      await enterOn(itemLi(2));
      await enterOn(liOf(K.next));
      await enterOn(liOf(K.prev));
      await enterOn(liOf(K.jumpNext));
      expect(calls).toEqual([
        ["onChange", 2, 10],
        ["onChange", 3, 10],
        ["onChange", 2, 10],
        ["onChange", 7, 10],
      ]);
    });

    test("uncontrolled: defaultCurrent, then the clicked page is shown", async () => {
      const onChange = jest.fn();
      render(<Pagination defaultCurrent={2} total={50} onChange={onChange} />);
      await wait();
      expect(active()).toBe(2);
      await click(itemLi(4));
      expect(active()).toBe(4);
      expect(onChange).toHaveBeenCalledWith(4, 10);
    });

    test("controlled without updating current: onChange is called, the page shown stays", async () => {
      const onChange = jest.fn();
      render(<Pagination current={1} total={50} onChange={onChange} />);
      await wait();
      await click(itemLi(3));
      expect(onChange).toHaveBeenCalledWith(3, 10);
      expect(active()).toBe(1);
    });

    test("disabled: no onChange from pages, prev, next or the jumps", async () => {
      const onChange = jest.fn();
      render(<Pagination current={5} total={200} pageSize={10} disabled onChange={onChange} />);
      await wait();
      expect(has(root(), K.rootDisabled)).toBe(true);
      await click(itemLi(6));
      await click(liOf(K.next));
      await click(liOf(K.prev));
      await click(liOf(K.jumpNext));
      expect(onChange).not.toHaveBeenCalled();
    });
  });

  describe("titles, focus and total", () => {
    test("titles as antd's English locale", async () => {
      render(<Pagination current={10} total={200} onChange={() => {}} />);
      await wait();
      expect([liOf(K.prev).title, itemLi(10).title, liOf(K.jumpPrev).title, liOf(K.jumpNext).title, liOf(K.next).title]).toEqual([
        "Previous Page",
        "10",
        "Previous 5 Pages",
        "Next 5 Pages",
        "Next Page",
      ]);
    });

    test("pages and enabled arrows are focusable list items; a disabled arrow is not", async () => {
      render(<Pagination current={1} total={30} onChange={() => {}} />);
      await wait();
      expect(itemLi(2).getAttribute("tabindex")).toBe("0");
      expect(liOf(K.prev).hasAttribute("tabindex")).toBe(false);
      expect(liOf(K.next).getAttribute("tabindex")).toBe("0");
      expect(has(liOf(K.prev), K.disabledArrow)).toBe(true);
      expect(liOf(K.prev).querySelector("button").disabled).toBe(true);
    });

    test("showTotal(total, [first, last]) on every page", async () => {
      const seen = [];
      const calls = [];
      render(<Host record={calls} total={25} showTotal={(t, r) => { seen.push([t, ...r]); return `${r[0]}-${r[1]} of ${t} items`; }} />);
      await wait();
      expect(totalText()).toBe("1-10 of 25 items");
      await click(itemLi(3));
      expect(totalText()).toBe("21-25 of 25 items");
      expect(seen[seen.length - 1]).toEqual([25, 21, 25]);
    });

    test("hideOnSinglePage: nothing when everything fits on one page", async () => {
      const { container } = render(<Pagination total={10} pageSize={10} hideOnSinglePage />);
      await wait();
      expect(container.innerHTML).toBe("");
    });
  });

  describe("size changer", () => {
    test("shown by default only above 50 records; showSizeChanger forces it either way", async () => {
      const r1 = render(<Pagination total={50} />);
      await wait();
      expect(hasSizeChanger()).toBe(false);
      r1.unmount();
      const r2 = render(<Pagination total={51} />);
      await wait();
      expect(hasSizeChanger()).toBe(true);
      r2.unmount();
      const r3 = render(<Pagination total={5} showSizeChanger />);
      await wait();
      expect(hasSizeChanger()).toBe(true);
      r3.unmount();
      render(<Pagination total={500} showSizeChanger={false} />);
      await wait();
      expect(hasSizeChanger()).toBe(false);
      expect(liOf(K.options)).toBeUndefined();
    });

    test("default options, the current size shown, and a missing current size added in order", async () => {
      const r = render(<Pagination total={500} />);
      await wait();
      expect(sizeValue()).toBe("10 / page");
      await openSize();
      expect(sizeOptions()).toEqual(["10 / page", "20 / page", "50 / page", "100 / page"]);
      r.unmount();
      render(<Pagination total={500} pageSize={37} showSizeChanger onChange={() => {}} />);
      await wait();
      expect(sizeValue()).toBe("37 / page");
      await openSize();
      expect(sizeOptions()).toEqual(["10 / page", "20 / page", "37 / page", "50 / page", "100 / page"]);
    });

    test("a size change: onShowSizeChange(current, size), then onChange(page clamped, size)", async () => {
      const calls = [];
      render(<Host record={calls} total={95} initial={{ current: 8 }} showSizeChanger />);
      await wait();
      await pickSize("50 / page");
      expect(calls).toEqual([
        ["onShowSizeChange", 8, 50],
        ["onChange", 2, 50],
      ]);
      expect([active(), sizeValue()]).toEqual([2, "50 / page"]);
      // a size that keeps the page: the page stays
      await pickSize("20 / page");
      expect(calls.slice(2)).toEqual([
        ["onShowSizeChange", 2, 20],
        ["onChange", 2, 20],
      ]);
    });

    test("string pageSizeOptions are converted with Number(): a non-numeric option is NaN (as antd)", async () => {
      const calls = [];
      render(<Host record={calls} total={37} initial={{ pageSize: 4 }} showSizeChanger pageSizeOptions={["4", "10", "All", "500"]} />);
      await wait();
      await openSize();
      expect(sizeOptions()).toEqual(["4 / page", "10 / page", "NaN / page", "500 / page"]);
      const nan = [...document.querySelectorAll(K.option)].find((o) => o.textContent === "NaN / page");
      await act(async () => fireEvent.click(nan));
      await wait(20);
      expect(calls).toHaveLength(2);
      expect(calls[0][0]).toBe("onShowSizeChange");
      expect(calls[0][1]).toBe(1);
      expect(Number.isNaN(calls[0][2])).toBe(true);
      expect(calls[1][0]).toBe("onChange");
      expect(Number.isNaN(calls[1][2])).toBe(true);
    });

    test("uncontrolled size: the chosen size is used", async () => {
      const onShowSizeChange = jest.fn();
      render(<Pagination total={200} onShowSizeChange={onShowSizeChange} />);
      await wait();
      await pickSize("50 / page");
      expect(onShowSizeChange).toHaveBeenCalledWith(1, 50);
      expect(tokens()).toEqual(["<", 1, 2, 3, 4, ">"]);
    });

    test("disabled: the size changer is disabled", async () => {
      render(<Pagination total={200} disabled />);
      await wait();
      expect(document.querySelector(K.selectDisabled)).not.toBeNull();
    });
  });

  describe("quick jumper", () => {
    test("only when there is more than one page", async () => {
      const r = render(<Pagination total={10} pageSize={10} showQuickJumper />);
      await wait();
      expect(jumper()).toBeNull();
      r.unmount();
      render(<Pagination total={11} pageSize={10} showQuickJumper />);
      await wait();
      expect(jumper()).not.toBeNull();
      expect(jumper().getAttribute("aria-label")).toBe("Page");
      expect(liOf(K.options).textContent).toContain("Go to");
    });

    test("Enter goes to the page typed (clamped to the last page) and clears the field", async () => {
      const calls = [];
      render(<Host record={calls} total={95} showQuickJumper />);
      await wait();
      await typeIn(jumper(), "5");
      await keyUp(jumper(), 13);
      expect(jumper().value).toBe("");
      await typeIn(jumper(), "99");
      await keyUp(jumper(), 13);
      expect(calls).toEqual([
        ["onChange", 5, 10],
        ["onChange", 10, 10],
      ]);
    });

    test("other keys, empty text, text that is not a number or the current page: nothing", async () => {
      const calls = [];
      render(<Host record={calls} total={95} showQuickJumper />);
      await wait();
      await typeIn(jumper(), "4");
      await keyUp(jumper(), 65);
      await typeIn(jumper(), "");
      await keyUp(jumper(), 13);
      await typeIn(jumper(), "abc");
      await keyUp(jumper(), 13);
      await typeIn(jumper(), "1");
      await keyUp(jumper(), 13);
      expect(calls).toEqual([]);
    });

    test("leaving the field goes to the page, except when focus moves to a page item", async () => {
      const calls = [];
      render(<Host record={calls} total={95} showQuickJumper />);
      await wait();
      await typeIn(jumper(), "6");
      await act(async () => fireEvent.blur(jumper()));
      expect(calls).toEqual([["onChange", 6, 10]]);
      await typeIn(jumper(), "8");
      await act(async () => fireEvent.blur(jumper(), { relatedTarget: itemLi(7) }));
      expect(calls).toEqual([["onChange", 6, 10]]);
      expect(jumper().value).toBe("");
    });

    test("disabled: the field is disabled", async () => {
      render(<Pagination total={95} showQuickJumper disabled />);
      await wait();
      expect(jumper().disabled).toBe(true);
    });
  });

  describe("simple", () => {
    test("prev, 'n / pages' with an input, next; Enter, ArrowUp / ArrowDown and blur change the page", async () => {
      const calls = [];
      render(<Host record={calls} total={50} simple />);
      await wait();
      expect(tokens()).toEqual(["<", "[simple]", ">"]);
      const input = () => document.querySelector(K.simpleInput);
      expect(liOf(K.simple).textContent).toBe("/5");
      expect(input().value).toBe("1");
      await typeIn(input(), "3");
      await keyUp(input(), 13);
      await keyUp(input(), 40);
      await keyUp(input(), 38);
      await typeIn(input(), "9");
      await act(async () => fireEvent.blur(input()));
      expect(calls).toEqual([
        ["onChange", 3, 10],
        ["onChange", 4, 10],
        ["onChange", 3, 10],
        ["onChange", 5, 10],
      ]);
    });
  });

  test("Configuration's use: uncontrolled page, fixed pageSize 500, no handlers", async () => {
    render(<Pagination defaultCurrent={1} total={1200} pageSize={500} />);
    await wait();
    expect(tokens()).toEqual(["<", 1, 2, 3, ">"]);
    expect(sizeValue()).toBe("500 / page");
    await openSize();
    expect(sizeOptions()).toEqual(["10 / page", "20 / page", "50 / page", "100 / page", "500 / page"]);
    await click(itemLi(2));
    expect(active()).toBe(2);
    // the size is controlled by the fixed prop: choosing another one changes nothing shown
    const opt = [...document.querySelectorAll(K.option)].find((o) => o.textContent === "20 / page");
    await act(async () => fireEvent.click(opt));
    await wait();
    expect([sizeValue(), tokens()]).toEqual(["500 / page", ["<", 1, 2, 3, ">"]]);
  });

  test("className, style and data- attributes go on the root", async () => {
    render(<Pagination total={30} className="extra" style={{ fontSize: "14px" }} data-testid="pg" />);
    await wait();
    expect([has(root(), "extra"), root().style.fontSize, root().getAttribute("data-testid")]).toEqual([true, "14px", "pg"]);
  });
});
