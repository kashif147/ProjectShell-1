/**
 * Functional parity for the multi-select grid filter (phase 2d-3a): run once against antd's
 * Dropdown (DROPDOWN_IMPL=antd) and once against the kit panel (default). Same assertions both
 * ways: onApply calls, badge, open / closed state, operator Select inside the panel.
 */
import React from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import MultiFilterDropdown from "./MultiFilterDropdown";

jest.mock("../../ui/dropdown", () =>
  process.env.DROPDOWN_IMPL === "antd"
    ? { Dropdown: require("antd").Dropdown }
    : jest.requireActual("../../ui/dropdown"),
);
// Phase 3b-3a: the panel's Checkbox, antd (CHOICE_IMPL=antd) or the kit (default).
jest.mock("../../ui/checkbox", () =>
  process.env.CHOICE_IMPL === "antd"
    ? { Checkbox: require("antd").Checkbox }
    : jest.requireActual("../../ui/checkbox"),
);

// Phase 3d-6: the Select inside the panel, antd (SELECT3D6_IMPL=antd) or the kit (default). The mock
// is unconditional and reads the switch in its factory (a jest.mock inside `if` is never applied).
jest.mock("../../ui/select", () => {
  if (process.env.SELECT3D6_IMPL !== "antd") return jest.requireActual("../../ui/select");
  const { Select } = jest.requireActual("antd");
  return { __esModule: true, Select, default: Select };
});
const SELECT_IMPL = process.env.SELECT3D6_IMPL === "antd" ? "antd" : "kit";
// the implementation under test, checked where the Select is first used
const expectSelectImpl = (root) =>
  expect(root.closest(SELECT_IMPL === "kit" ? ".ps-select" : ".ant-select")).not.toBeNull();
const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const panelOpen = () =>
  [...document.querySelectorAll(".filter-dropdown-menu")].some(
    (el) =>
      !el.closest(".ant-dropdown-hidden") &&
      !el.closest('[data-state="closed"]'),
  );

function Harness({ onApply, initial = ["Active"] }) {
  const [state, setState] = React.useState({
    selectedValues: initial,
    operator: "==",
  });
  return (
    <>
      <MultiFilterDropdown
        label="Membership Status"
        options={["Active", "Renewed", "Cancelled"]}
        selectedValues={state.selectedValues}
        operator={state.operator}
        onApply={(next) => {
          onApply(next);
          setState({
            selectedValues: next.selectedValues,
            operator: next.operator,
          });
        }}
      />
      <button type="button">outside</button>
    </>
  );
}

async function openFilter() {
  await act(async () => fireEvent.click(screen.getByText("Membership Status")));
  await wait(50);
}

describe(`MultiFilterDropdown on ${process.env.DROPDOWN_IMPL === "antd" ? "antd" : "the kit"}`, () => {
  test("ticking applies immediately, keeps the panel open and updates the badge", async () => {
    const onApply = jest.fn();
    render(<Harness onApply={onApply} />);
    await openFilter();
    expect(panelOpen()).toBe(true);
    await act(async () => fireEvent.click(screen.getByText("Renewed")));
    expect(onApply).toHaveBeenLastCalledWith({
      label: "Membership Status",
      operator: "==",
      selectedValues: ["Active", "Renewed"],
    });
    expect(panelOpen()).toBe(true);
    expect(document.querySelector(".filter-button1.active")).not.toBeNull();
    expect(
      document
        .querySelector(".red-badge .ant-scroll-number")
        .getAttribute("title"),
    ).toBe("2");
  });

  test("operator Select inside the panel applies the operator and keeps the panel open", async () => {
    const onApply = jest.fn();
    render(<Harness onApply={onApply} />);
    await openFilter();
    const select = document.querySelector(
      ".filter-dropdown-menu .ant-select-selector, .filter-dropdown-menu .ps-select__control",
    );
    expectSelectImpl(select);
    await act(async () => fireEvent.mouseDown(select));
    await wait(50);
    await act(async () => fireEvent.click(screen.getByTitle("!= (not equal)")));
    await wait(50);
    expect(onApply).toHaveBeenLastCalledWith({
      label: "Membership Status",
      operator: "!=",
      selectedValues: ["Active"],
    });
    expect(panelOpen()).toBe(true);
  });

  test("Reset Filters clears the selection and keeps the panel open", async () => {
    const onApply = jest.fn();
    render(<Harness onApply={onApply} />);
    await openFilter();
    await act(async () => fireEvent.click(screen.getByText("Reset Filters")));
    expect(onApply).toHaveBeenLastCalledWith({
      label: "Membership Status",
      operator: "==",
      selectedValues: [],
    });
    expect(panelOpen()).toBe(true);
    expect(document.querySelector(".red-badge")).toBeNull();
  });

  test("outside click and Escape close; reopening shows the applied selection", async () => {
    const onApply = jest.fn();
    render(<Harness onApply={onApply} />);
    await openFilter();
    await act(async () => fireEvent.click(screen.getByText("Renewed")));
    await act(async () => {
      fireEvent.mouseDown(screen.getByText("outside"));
      fireEvent.pointerDown(screen.getByText("outside"));
      fireEvent.click(screen.getByText("outside"));
    });
    await wait(300);
    expect(panelOpen()).toBe(false);
    await openFilter();
    expect(panelOpen()).toBe(true);
    const checked = [
      ...document.querySelectorAll(".ant-checkbox-wrapper, .ps-check"),
    ]
      .filter((w) => w.querySelector("input[type=checkbox]").checked)
      .map((w) => w.textContent.trim());
    expect(checked).toEqual(["Active", "Renewed"]);
    await act(async () => {
      fireEvent.keyDown(document.activeElement || document.body, {
        key: "Escape",
        keyCode: 27,
      });
      fireEvent.keyDown(window, { key: "Escape", keyCode: 27 });
    });
    await waitFor(() => expect(panelOpen()).toBe(false));
    expect(onApply).toHaveBeenCalledTimes(1);
  });
});
