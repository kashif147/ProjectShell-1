/**
 * Kit Select popup width from dropdownStyle (Phase 3d-6). antd positions its list against the page,
 * so a percentage width ("10%" in the correspondence and roster "New ..." action selects) is a share
 * of the page's width. The kit resolves it to pixels the same way. Kit-only: jsdom has no layout,
 * so the page width is stubbed; the real widths are compared in the browser harness.
 */
import React from "react";
import { act, fireEvent, render } from "@testing-library/react";
import { Select } from "./select";

const OPTIONS = [{ value: "a", label: "Alpha" }, { value: "b", label: "Beta" }];
const open = (container) => act(() => fireEvent.mouseDown(container.querySelector(".ps-select__control")));
const popup = () => document.querySelector(".ps-select__popup");

let widthSpy;
beforeEach(() => {
  widthSpy = jest.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(1400);
});
afterEach(() => {
  widthSpy.mockRestore();
  document.body.innerHTML = "";
});

test("a percentage width is a share of the page's width", () => {
  const { container } = render(<Select value={null} options={OPTIONS} dropdownStyle={{ width: "10%" }} />);
  open(container);
  expect(popup().style.width).toBe("140px");
});

test("percentage min/max widths resolve the same way; other style keys are kept", () => {
  const { container } = render(<Select options={OPTIONS} dropdownStyle={{ minWidth: "25%", maxWidth: "50%", color: "red" }} />);
  open(container);
  expect(popup().style.minWidth).toBe("350px");
  expect(popup().style.maxWidth).toBe("700px");
  expect(popup().style.color).toBe("red");
});

test("pixel and numeric widths are passed through unchanged", () => {
  const { container } = render(<Select options={OPTIONS} dropdownStyle={{ width: 220 }} />);
  open(container);
  expect(popup().style.width).toBe("220px");
});
