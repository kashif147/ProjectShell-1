/**
 * Functional parity for the text, number and date-range grid filters (phase 2d-3b): run once
 * against antd's Dropdown + Menu (DROPDOWN_IMPL=antd) and once against the kit pair (default).
 * Same assertions both ways: onApply payloads, Apply / Reset / Enter closing, Escape and outside
 * click, reopen state, and antd controls (Select, DatePicker, InputNumber) working in the panel.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import TextFilter from "./TextFilter";
import NumberFilter from "./NumberFilter";
import DateRang from "./DateRang";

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

// Phase 3d-6: the Select inside the panel, antd (SELECT3D6_IMPL=antd) or the kit (default). The mock
// is unconditional and reads the switch in its factory (a jest.mock inside `if` is never applied).
// Phase 3e-4a: DateRang's date fields, antd (DATEPICKER_IMPL=antd) or the kit DatePicker (default).
jest.mock("../../ui/date-picker", () => {
  if (process.env.DATEPICKER_IMPL !== "antd") return jest.requireActual("../../ui/date-picker");
  const { DatePicker } = jest.requireActual("antd");
  return { __esModule: true, DatePicker, default: DatePicker };
});

jest.mock("../../ui/select", () => {
  if (process.env.SELECT3D6_IMPL !== "antd") return jest.requireActual("../../ui/select");
  const { Select } = jest.requireActual("antd");
  return { __esModule: true, Select, default: Select };
});
const SELECT_IMPL = process.env.SELECT3D6_IMPL === "antd" ? "antd" : "kit";
// the implementation under test, checked where the Select is first used
const expectSelectImpl = (root) =>
  expect(root.closest(SELECT_IMPL === "kit" ? ".ps-select" : ".ant-select")).not.toBeNull();
const ANTD = process.env.DROPDOWN_IMPL === "antd";
const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const visibleMenu = () =>
  [...document.querySelectorAll(".filter-dropdown-menu")].find(
    (el) =>
      !el.closest(".ant-dropdown-hidden") &&
      !el.closest('[data-state="closed"]'),
  );
const panelOpen = () => !!visibleMenu();
const inPanel = (selector) => visibleMenu().querySelector(selector);
const radio = (label) =>
  // Radio option wrapper: antd `.ant-radio-wrapper` until 3b-2a, kit `.ps-radio` since.
  [...visibleMenu().querySelectorAll(".ant-radio-wrapper, .ps-radio")].find(
    (el) => el.textContent.trim() === label,
  );
const button = (label) =>
  [...visibleMenu().querySelectorAll("button")].find(
    (el) => el.textContent.trim() === label,
  );

beforeAll(() => {
  if (!window.matchMedia)
    window.matchMedia = () => ({
      matches: false,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
    });
});

function Harness({ Filter, label, initialOperator, onApply }) {
  const [state, setState] = React.useState({
    selectedValues: [],
    operator: initialOperator,
  });
  return (
    <>
      <Filter
        label={label}
        selectedValues={state.selectedValues}
        operator={state.operator}
        onApply={(next) => {
          onApply(next);
          setState({ selectedValues: next.selectedValues, operator: next.operator });
        }}
      />
      <button type="button">outside</button>
    </>
  );
}

async function open(label) {
  await act(async () => fireEvent.click(screen.getByText(label)));
  await wait(50);
}
const badge = () => document.querySelector(".filter-button1 .ant-scroll-number");

describe(`grid filters on ${ANTD ? "antd" : "the kit"}`, () => {
  test("TextFilter: mode + text, Enter applies and closes; reopen keeps them; Escape; outside; Reset", async () => {
    const onApply = jest.fn();
    render(<Harness Filter={TextFilter} label="Reason" initialOperator="contains" onApply={onApply} />);
    await open("Reason");
    expect(panelOpen()).toBe(true);
    await act(async () => fireEvent.click(radio("Starts with")));
    const input = inPanel("input[placeholder=\"Enter text\"]");
    await act(async () => fireEvent.click(input));
    await act(async () => fireEvent.change(input, { target: { value: "ab c" } }));
    await wait(20);
    expect(panelOpen()).toBe(true);
    await act(async () =>
      fireEvent.keyDown(input, { key: "Enter", code: "Enter", keyCode: 13, which: 13 }),
    );
    await wait(50);
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply).toHaveBeenLastCalledWith({
      label: "Reason",
      operator: "starts_with",
      selectedValues: ["ab c"],
    });
    expect(panelOpen()).toBe(false);
    expect(document.querySelector(".filter-button1.active")).not.toBeNull();
    expect(badge().getAttribute("title")).toBe("1");

    await open("Reason");
    expect(radio("Starts with").querySelector("input[type=radio]").checked).toBe(true);
    expect(inPanel("input[placeholder=\"Enter text\"]").value).toBe("ab c");
    await act(async () => fireEvent.keyDown(document.activeElement, { key: "Escape", code: "Escape", keyCode: 27, which: 27 }));
    await wait(50);
    expect(panelOpen()).toBe(false);

    await open("Reason");
    await act(async () => {
      fireEvent.mouseDown(screen.getByText("outside"));
      fireEvent.pointerDown(screen.getByText("outside"));
      fireEvent.click(screen.getByText("outside"));
    });
    await wait(50);
    expect(panelOpen()).toBe(false);

    await open("Reason");
    await act(async () => fireEvent.click(button("Reset")));
    await wait(50);
    expect(onApply).toHaveBeenLastCalledWith({
      label: "Reason",
      operator: "contains",
      selectedValues: [],
    });
    expect(panelOpen()).toBe(false);
    expect(document.querySelector(".filter-button1.active")).toBeNull();
  });

  test("NumberFilter: value Apply closes with the number; between range; reopen; Reset", async () => {
    const onApply = jest.fn();
    render(<Harness Filter={NumberFilter} label="Amount" initialOperator="==" onApply={onApply} />);
    await open("Amount");
    const amount = inPanel("input[role=\"spinbutton\"]");
    await act(async () => fireEvent.change(amount, { target: { value: "5" } }));
    await act(async () => fireEvent.blur(amount));
    await wait(20);
    expect(panelOpen()).toBe(true);
    await act(async () => fireEvent.click(button("Apply")));
    await wait(50);
    expect(onApply).toHaveBeenLastCalledWith({
      label: "Amount",
      operator: "==",
      selectedValues: [5],
    });
    expect(panelOpen()).toBe(false);
    expect(badge().getAttribute("title")).toBe("1");

    await open("Amount");
    expect(inPanel("input[role=\"spinbutton\"]").value).toBe("5.00");
    await act(async () => fireEvent.click(radio("Between (range)")));
    const [min, max] = visibleMenu().querySelectorAll("input[role=\"spinbutton\"]");
    await act(async () => fireEvent.change(min, { target: { value: "1" } }));
    await act(async () => fireEvent.change(max, { target: { value: "9.5" } }));
    await act(async () => fireEvent.blur(max));
    await act(async () => fireEvent.click(button("Apply")));
    await wait(50);
    expect(onApply).toHaveBeenLastCalledWith({
      label: "Amount",
      operator: "between",
      selectedValues: [1, 9.5],
    });
    expect(panelOpen()).toBe(false);

    await open("Amount");
    expect(radio("Between (range)").querySelector("input[type=radio]").checked).toBe(true);
    await act(async () => fireEvent.click(button("Reset")));
    await wait(50);
    expect(onApply).toHaveBeenLastCalledWith({
      label: "Amount",
      operator: "==",
      selectedValues: [],
    });
    expect(panelOpen()).toBe(false);
    expect(document.querySelector(".filter-button1.active")).toBeNull();
    expect(onApply).toHaveBeenCalledTimes(3);
  });

  test("DateRang: Select popup inside the panel keeps it open; within Apply; reopen; Reset", async () => {
    const onApply = jest.fn();
    render(<Harness Filter={DateRang} label="Created At" initialOperator="between" onApply={onApply} />);
    await open("Created At");
    await act(async () => fireEvent.click(radio("Within the last")));
    const num = inPanel("input[role=\"spinbutton\"]");
    await act(async () => fireEvent.change(num, { target: { value: "3" } }));
    await act(async () => fireEvent.blur(num));
    // Open the unit Select (its popup renders in document.body, outside the panel DOM).
    const selector = inPanel(".ant-select-selector, .ps-select__control");
    expectSelectImpl(selector);
    await act(async () => fireEvent.mouseDown(selector));
    await wait(100);
    const option = [...document.querySelectorAll(".ant-select-item-option, .ps-select__option")].find(
      (el) => el.textContent === "days",
    );
    expect(option).toBeTruthy();
    await act(async () => {
      fireEvent.pointerDown(option);
      fireEvent.mouseDown(option);
      fireEvent.click(option);
    });
    await wait(50);
    expect(panelOpen()).toBe(true);
    await act(async () => fireEvent.click(button("Apply")));
    await wait(50);
    expect(onApply).toHaveBeenLastCalledWith({
      label: "Created At",
      operator: "within",
      selectedValues: [3, "days"],
    });
    expect(panelOpen()).toBe(false);
    expect(badge().getAttribute("title")).toBe("1");

    await open("Created At");
    expect(radio("Within the last").querySelector("input[type=radio]").checked).toBe(true);
    expect(inPanel("input[role=\"spinbutton\"]").value).toBe("3");
    await act(async () => fireEvent.click(button("Reset")));
    await wait(50);
    expect(onApply).toHaveBeenLastCalledWith({
      label: "Created At",
      operator: "between",
      selectedValues: [],
    });
    expect(panelOpen()).toBe(false);
  });

  test("DateRang: picking a date in the DatePicker popup keeps the panel open; Apply sends it", async () => {
    const onApply = jest.fn();
    render(<Harness Filter={DateRang} label="Created At" initialOperator="between" onApply={onApply} />);
    await open("Created At");
    const start = inPanel('input[placeholder="Start date"]');
    await act(async () => {
      fireEvent.mouseDown(start);
      fireEvent.click(start);
      fireEvent.focus(start);
    });
    await wait(100);
    const ANTD_DATE = process.env.DATEPICKER_IMPL === "antd";
    const cell = ANTD_DATE
      ? [...document.querySelectorAll(".ant-picker-dropdown td.ant-picker-cell-in-view")].find((td) => td.textContent === "15")
      : document.querySelector('.ps-date__popup td[data-day$="-15"]:not([data-outside])');
    expect(cell).toBeTruthy();
    const day = cell.getAttribute(ANTD_DATE ? "title" : "data-day");
    await act(async () => {
      fireEvent.pointerDown(cell.firstChild);
      fireEvent.mouseDown(cell.firstChild);
      fireEvent.click(cell.firstChild);
    });
    await wait(50);
    expect(panelOpen()).toBe(true);
    await act(async () => fireEvent.click(button("Apply")));
    await wait(50);
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply.mock.calls[0][0]).toEqual({
      label: "Created At",
      operator: "between",
      selectedValues: [`${day} 00:00:00`],
    });
    expect(panelOpen()).toBe(false);

    // Reopen shows the date; Reset clears it, and the next reopen shows an empty date on both.
    // (While closed, antd's popup skips re-rendering, so its hidden input briefly keeps the old
    // date; the kit's hidden panel re-renders. Not visible: the panel is closed.)
    await open("Created At");
    expect(inPanel('input[placeholder="Start date"]').value).toBe(day);
    await act(async () => fireEvent.click(button("Reset")));
    await wait(50);
    expect(panelOpen()).toBe(false);
    await open("Created At");
    expect(inPanel('input[placeholder="Start date"]').value).toBe("");
  });
});
