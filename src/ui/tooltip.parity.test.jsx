/**
 * Parity tests for tooltips: written against Ant Design's <Tooltip> first, then run unchanged
 * against the kit adapter (src/ui/tooltip.jsx).
 *
 *   TOOLTIP_IMPL=antd CI=true npx react-scripts test --watchAll=false src/ui/tooltip.parity
 *   CI=true npx react-scripts test --watchAll=false src/ui/tooltip.parity      (kit, default)
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Button } from "antd";
import { PopConfirm } from "./popconfirm";

const IMPL = process.env.TOOLTIP_IMPL === "antd" ? "antd" : "kit";
const Tooltip = IMPL === "antd" ? require("antd").Tooltip : require("./tooltip").Tooltip;

const wait = async (ms) => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
};
// antd keeps a hidden tooltip in the DOM with a hidden class (and marks it with both
// .ant-tooltip and an inner role=tooltip); the kit unmounts it. One element per visible tooltip:
const visibleTips = () => {
  const all = [...document.querySelectorAll(".ant-tooltip, [role=tooltip]")].filter(
    (el) => !el.closest(".ant-tooltip-hidden")
  );
  return all.filter((el) => !all.some((other) => other !== el && other.contains(el)));
};
const shown = (text) => visibleTips().some((el) => el.textContent.includes(text));
const hover = (el) => act(async () => fireEvent.mouseEnter(el));
const leave = (el) => act(async () => fireEvent.mouseLeave(el));

describe(`tooltips (${IMPL})`, () => {
  test("hover shows the title after a short delay and leaving hides it after a short delay", async () => {
    render(
      <Tooltip title="Refresh the list">
        <Button>Refresh</Button>
      </Tooltip>
    );
    const button = screen.getByRole("button", { name: "Refresh" });
    await hover(button);
    expect(shown("Refresh the list")).toBe(false);
    await wait(300);
    expect(shown("Refresh the list")).toBe(true);
    await leave(button);
    expect(shown("Refresh the list")).toBe(true);
    await wait(400);
    expect(shown("Refresh the list")).toBe(false);
  });

  test("moving onto the tooltip keeps it open", async () => {
    render(
      <Tooltip title="Long explanation">
        <span>Info</span>
      </Tooltip>
    );
    await hover(screen.getByText("Info"));
    await wait(300);
    await leave(screen.getByText("Info"));
    const tip = [...document.querySelectorAll(".ant-tooltip, [role=tooltip]")].find((el) =>
      el.textContent.includes("Long explanation")
    );
    await act(async () => fireEvent.mouseEnter(tip.querySelector("*") || tip));
    await wait(400);
    expect(shown("Long explanation")).toBe(true);
  });

  test("no title: nothing shows; title 0 is a title", async () => {
    render(
      <>
        <Tooltip title="">
          <span>Empty</span>
        </Tooltip>
        <Tooltip title={undefined}>
          <span>Undefined</span>
        </Tooltip>
        <Tooltip title={0}>
          <span>Zero</span>
        </Tooltip>
      </>
    );
    for (const t of ["Empty", "Undefined", "Zero"]) await hover(screen.getByText(t));
    await wait(300);
    expect(visibleTips().map((t) => t.textContent)).toEqual(["0"]);
  });

  test("a text child is wrapped in a span and still gets the tooltip", async () => {
    render(<Tooltip title="Wrapped">plain text</Tooltip>);
    const span = screen.getByText("plain text");
    expect(span.tagName).toBe("SPAN");
    await hover(span);
    await wait(300);
    expect(shown("Wrapped")).toBe(true);
  });

  test("hover trigger ignores focus; hover+focus opens on focus and closes on blur", async () => {
    render(
      <>
        <Tooltip title="Hover only">
          <Button>Plain</Button>
        </Tooltip>
        <Tooltip title="Badge help" trigger={["hover", "focus"]} mouseEnterDelay={0.05} mouseLeaveDelay={0.05}>
          <span tabIndex={0}>Badge</span>
        </Tooltip>
      </>
    );
    await act(async () => screen.getByRole("button", { name: "Plain" }).focus());
    await wait(300);
    expect(shown("Hover only")).toBe(false);
    await act(async () => screen.getByText("Badge").focus());
    await wait(300);
    expect(shown("Badge help")).toBe(true);
    await act(async () => screen.getByText("Badge").blur());
    await wait(300);
    expect(shown("Badge help")).toBe(false);
  });

  test("clicking the hovered child runs its onClick and keeps the tooltip", async () => {
    const onClick = jest.fn();
    render(
      <Tooltip title="Saves the view">
        <Button onClick={onClick}>Save</Button>
      </Tooltip>
    );
    const button = screen.getByRole("button", { name: "Save" });
    await hover(button);
    await wait(300);
    await act(async () => fireEvent.click(button));
    await wait(100);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(shown("Saves the view")).toBe(true);
  });

  // A disabled button's tooltip is checked in Chrome (scratchpad harness): jsdom sends no mouse
  // events to disabled buttons, for antd or the kit.

  test("click trigger toggles; onOpenChange reports open and close", async () => {
    const onOpenChange = jest.fn();
    render(
      <Tooltip title="Clicked tip" trigger="click" onOpenChange={onOpenChange}>
        <Button>Toggle</Button>
      </Tooltip>
    );
    const button = screen.getByRole("button", { name: "Toggle" });
    await act(async () => fireEvent.click(button));
    await wait(300);
    expect(shown("Clicked tip")).toBe(true);
    await act(async () => fireEvent.click(button));
    await wait(300);
    expect(shown("Clicked tip")).toBe(false);
    expect(onOpenChange.mock.calls.map((c) => c[0])).toEqual([true, false]);
  });

  test("inside a pop-confirm (CasesDetails delete comment): hover shows the tip, click opens the pop-confirm", async () => {
    const onConfirm = jest.fn();
    render(
      <PopConfirm title="Delete this comment?" okText="Delete" okButtonProps={{ danger: true }} onConfirm={onConfirm}>
        <Tooltip title="Delete comment">
          <span role="button" tabIndex={0}>
            del
          </span>
        </Tooltip>
      </PopConfirm>
    );
    const trigger = screen.getByRole("button", { name: "del" });
    await hover(trigger);
    await wait(300);
    expect(shown("Delete comment")).toBe(true);
    await act(async () => {
      fireEvent.mouseDown(trigger);
      fireEvent.click(trigger);
    });
    await wait(300);
    expect(screen.getByText("Delete this comment?")).toBeInTheDocument();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /^Delete$/ })));
    await wait(100);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
