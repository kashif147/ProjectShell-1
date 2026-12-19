/**
 * Kit Select maxTagCount="responsive" (Phase 3d-6b): as many tags as fit on one line beside the
 * search input, then "+ N ...", counted as antd's rc-overflow does. Kit-only: jsdom has no layout,
 * so the box width and each tag's width are stubbed (a tag is 10px + 10px per character, the
 * search input 10px, no gap). The real widths, and antd against the kit, are compared in the
 * browser harness.
 */
import React from "react";
import { act, fireEvent, render } from "@testing-library/react";
import { Select } from "./select";

const OPTIONS = [
  { value: "a", label: "Alpha" }, // 60px
  { value: "b", label: "Bravo" }, // 60px
  { value: "c", label: "Charlie" }, // 80px
  { value: "d", label: "Delta" }, // 60px
];
const ALL = ["a", "b", "c", "d"];

let boxWidth = 0;
let observers = [];
let rectSpy;
let widthSpy;
beforeEach(() => {
  boxWidth = 0;
  observers = [];
  rectSpy = jest.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function rect() {
    let width = 0;
    if (this.classList.contains("ps-select__tag")) width = 10 + 10 * this.textContent.length;
    else if (this.classList.contains("ps-select__search")) width = 10;
    return { width, height: 24, top: 0, left: 0, right: width, bottom: 24, x: 0, y: 0, toJSON() {} };
  });
  widthSpy = jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function cw() {
    return this.classList.contains("ps-select__control") ? boxWidth : 0;
  });
  global.ResizeObserver = class {
    constructor(cb) {
      this.cb = cb;
      observers.push(this);
    }
    observe() {}
    disconnect() {}
  };
});
afterEach(() => {
  rectSpy.mockRestore();
  widthSpy.mockRestore();
  delete global.ResizeObserver;
  document.body.innerHTML = "";
});

const shownTags = (c) =>
  [...c.querySelectorAll(".ps-select__tag")]
    .filter((t) => !t.classList.contains("ps-select__tag--measure"))
    .map((t) => t.textContent);
const resize = (w) =>
  act(() => {
    boxWidth = w;
    observers.forEach((o) => o.cb([]));
  });

test("all tags fit: every tag shows and no '+ N ...'", () => {
  boxWidth = 400; // 10 + 60 + 60 + 80 + 60 = 270
  const { container } = render(<Select mode="multiple" maxTagCount="responsive" value={ALL} options={OPTIONS} />);
  expect(shownTags(container)).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
  expect(container.querySelector(".ps-select")).toHaveClass("ps-select--responsive");
});

test("not all fit: as many as fit beside '+ N ...'; the hidden values are named on it", () => {
  boxWidth = 200; // search 10 + Alpha 60 + Bravo 60 = 130, + "+ 2 ..." (80) = 210 > 200 -> 1 tag
  const { container } = render(<Select mode="multiple" maxTagCount="responsive" value={ALL} options={OPTIONS} />);
  expect(shownTags(container)).toEqual(["Alpha", "+ 3 ..."]);
  const rest = container.querySelector(".ps-select__tag--rest");
  expect(rest.getAttribute("title")).toBe("Bravo, Charlie, Delta");
  expect(rest.getAttribute("aria-label")).toBe("3 more selected: Bravo, Charlie, Delta");
  // the hidden tags stay in the DOM for measuring, hidden from assistive technology
  const hidden = [...container.querySelectorAll(".ps-select__tag--measure")].map((t) => [t.textContent, t.getAttribute("aria-hidden")]);
  expect(hidden).toEqual([["Bravo", "true"], ["Charlie", "true"], ["Delta", "true"]]);
});

test("resizing changes only what is shown: values are kept and onChange is not called", () => {
  boxWidth = 400;
  const onChange = jest.fn();
  const { container } = render(<Select mode="multiple" maxTagCount="responsive" value={ALL} options={OPTIONS} onChange={onChange} />);
  expect(shownTags(container)).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
  resize(250); // 10 + 60 + 60 = 130, + Charlie 80 = 210, + "+ 1 ..." 80 = 290 > 250 -> 2 tags
  expect(shownTags(container)).toEqual(["Alpha", "Bravo", "+ 2 ..."]);
  resize(60); // even the first tag does not fit beside "+ N ...": none shows
  expect(shownTags(container)).toEqual(["+ 4 ..."]);
  resize(400);
  expect(shownTags(container)).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
  expect(onChange).not.toHaveBeenCalled();
  // every value is still selected in the open list
  act(() => fireEvent.mouseDown(container.querySelector(".ps-select__control")));
  expect([...document.querySelectorAll(".ps-select__option--selected")].map((o) => o.textContent)).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
});

test("a hidden value can still be removed: Backspace removes the last value, shown or not", () => {
  boxWidth = 200;
  const onChange = jest.fn();
  const { container } = render(<Select mode="multiple" maxTagCount="responsive" value={ALL} options={OPTIONS} onChange={onChange} />);
  const input = container.querySelector("input");
  act(() => input.focus());
  act(() => fireEvent.keyDown(input, { key: "Backspace", code: "Backspace", keyCode: 8, which: 8 }));
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange.mock.calls[0][0]).toEqual(["a", "b", "c"]);
});

test("no layout (width 0): every tag shows, as before", () => {
  const { container } = render(<Select mode="multiple" maxTagCount="responsive" value={ALL} options={OPTIONS} />);
  expect(shownTags(container)).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
});

test("a numeric maxTagCount is unchanged, and its '+ N ...' names the hidden values too", () => {
  boxWidth = 400;
  const { container } = render(<Select mode="multiple" maxTagCount={2} value={ALL} options={OPTIONS} />);
  expect(shownTags(container)).toEqual(["Alpha", "Bravo", "+ 2 ..."]);
  expect(container.querySelector(".ps-select__tag--rest").getAttribute("title")).toBe("Charlie, Delta");
  expect(container.querySelector(".ps-select")).not.toHaveClass("ps-select--responsive");
  expect(container.querySelectorAll(".ps-select__tag--measure")).toHaveLength(0);
});
