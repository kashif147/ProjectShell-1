/**
 * Kit Select long lists (Phase 3d-2): over 100 options only the rows in view are rendered, as
 * antd's virtual list does. Kit-only (antd's virtual list renders differently in jsdom); the real
 * scrolling is checked in the browser test.
 */
import React from "react";
import { act, fireEvent, render } from "@testing-library/react";
import { Select } from "./select";

const MANY = Array.from({ length: 1000 }, (_, i) => ({ value: `v${i}`, label: `Option ${i}` }));
const rows = () => [...document.querySelectorAll(".ps-select__option")];
const key = (el, k, code) => fireEvent.keyDown(el, { key: k, code: k, keyCode: code, which: code });

afterEach(() => {
  document.body.innerHTML = "";
});

test("1000 options: only a window of rows is rendered, with spacers for the full height", () => {
  const { container } = render(<Select options={MANY} />);
  act(() => fireEvent.mouseDown(container.querySelector(".ps-select__control")));
  const n = rows().length;
  expect(n).toBeGreaterThan(5);
  expect(n).toBeLessThan(30);
  expect(rows()[0].textContent).toBe("Option 0");
  const list = document.querySelector(".ps-select__popup");
  const spacer = list.lastElementChild;
  expect(parseInt(spacer.style.height, 10)).toBe((1000 - n) * 36);
});

test("keyboard wrap to the last option renders it and points aria-activedescendant at it", () => {
  const onChange = jest.fn();
  const { container } = render(<Select options={MANY} onChange={onChange} />);
  const input = container.querySelector("input");
  act(() => input.focus());
  act(() => key(input, "ArrowDown", 40));
  act(() => key(input, "ArrowUp", 38));
  const active = document.querySelector(".ps-select__option--active");
  expect(active.textContent).toBe("Option 999");
  expect(input.getAttribute("aria-activedescendant")).toBe(active.id);
  act(() => key(input, "Enter", 13));
  expect(onChange).toHaveBeenCalledWith("v999", expect.objectContaining({ value: "v999" }));
});

test("scrolling the list moves the window", () => {
  const { container } = render(<Select options={MANY} />);
  act(() => fireEvent.mouseDown(container.querySelector(".ps-select__control")));
  const list = document.querySelector(".ps-select__popup");
  act(() => {
    list.scrollTop = 500 * 36;
    fireEvent.scroll(list, { target: { scrollTop: 500 * 36 } });
  });
  const texts = rows().map((r) => r.textContent);
  expect(texts).toContain("Option 500");
  expect(texts).not.toContain("Option 0");
  act(() => fireEvent.click(rows().find((r) => r.textContent === "Option 500")));
  expect(container.querySelector(".ps-select__value").textContent).toBe("Option 500");
});

test("a search that leaves 100 or fewer renders them all; virtual={false} renders every row", () => {
  const { container, unmount } = render(<Select options={MANY} showSearch optionFilterProp="label" />);
  act(() => fireEvent.mouseDown(container.querySelector(".ps-select__control")));
  act(() => fireEvent.change(container.querySelector("input"), { target: { value: "Option 9" } }));
  // Option 9, 90-99, 900-999: 111 -> still windowed; narrow further
  act(() => fireEvent.change(container.querySelector("input"), { target: { value: "Option 99" } }));
  expect(rows().map((r) => r.textContent)).toEqual(["Option 99", ...Array.from({ length: 10 }, (_, i) => `Option ${990 + i}`)]);
  unmount();
  const b = render(<Select options={MANY} virtual={false} />);
  act(() => fireEvent.mouseDown(b.container.querySelector(".ps-select__control")));
  expect(rows()).toHaveLength(1000);
});
