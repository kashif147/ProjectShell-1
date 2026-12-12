/**
 * Kit-only behaviour of the tooltip adapter (src/ui/tooltip.jsx): Escape, accessibility,
 * stacking, no remount of the child, reduced motion. Shared behaviour: tooltip.parity.test.jsx.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Button } from "antd";
import { Tooltip } from "./tooltip";
import { PopConfirm } from "./popconfirm";

const wait = async (ms) => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
};
const tip = () => document.querySelector("[data-ps-tooltip]");
async function hoverOpen(el) {
  await act(async () => fireEvent.mouseEnter(el));
  await wait(250);
}

test("shown tooltip is role=tooltip and describes its trigger only while shown", async () => {
  render(
    <Tooltip title="Refresh the list">
      <Button>Refresh</Button>
    </Tooltip>
  );
  const button = screen.getByRole("button", { name: "Refresh" });
  expect(button).not.toHaveAttribute("aria-describedby");
  await hoverOpen(button);
  expect(screen.getByRole("tooltip")).toHaveTextContent("Refresh the list");
  expect(button).toHaveAccessibleDescription("Refresh the list");
  await act(async () => fireEvent.mouseLeave(button));
  await wait(250);
  expect(tip()).toBeNull();
  expect(button).not.toHaveAttribute("aria-describedby");
});

test("Escape hides the tooltip without consuming the key", async () => {
  const outer = jest.fn();
  document.addEventListener("keydown", outer);
  render(
    <Tooltip title="Help">
      <Button>Help</Button>
    </Tooltip>
  );
  await hoverOpen(screen.getByRole("button", { name: "Help" }));
  await act(async () => fireEvent.keyDown(screen.getByRole("button", { name: "Help" }), { key: "Escape" }));
  expect(tip()).toBeNull();
  expect(outer).toHaveBeenCalledTimes(1);
  document.removeEventListener("keydown", outer);
});

test("with a tooltip showing inside a pop-confirm, one Escape still closes the pop-confirm", async () => {
  render(
    <PopConfirm title="Delete draft?" okText="Delete">
      <Button>Remove</Button>
    </PopConfirm>
  );
  await act(async () => {
    screen.getByRole("button", { name: "Remove" }).focus();
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
  });
  await wait(200);
  // a tooltip on an element inside the open pop-confirm panel
  const panel = document.querySelector("[data-ps-popconfirm]");
  expect(panel).not.toBeNull();
  const { unmount } = render(
    <Tooltip title="Inside tip">
      <span>inside</span>
    </Tooltip>,
    { container: panel.appendChild(document.createElement("div")) }
  );
  await hoverOpen(screen.getByText("inside"));
  expect(tip()).not.toBeNull();
  await act(async () => fireEvent.keyDown(document.activeElement, { key: "Escape" }));
  await wait(200);
  expect(tip()).toBeNull();
  expect(document.querySelector("[data-ps-popconfirm]")).toBeNull();
  unmount();
});

test("the child is not remounted when the tooltip appears", async () => {
  const mounts = jest.fn();
  function Child(props) {
    React.useEffect(() => mounts(), []);
    return <button {...props}>Counter</button>;
  }
  render(
    <Tooltip title="Tip">
      <Child />
    </Tooltip>
  );
  await hoverOpen(screen.getByRole("button", { name: "Counter" }));
  expect(tip()).not.toBeNull();
  expect(mounts).toHaveBeenCalledTimes(1);
});

test("handlers passed by a wrapping component reach the child", async () => {
  const onClick = jest.fn();
  const own = jest.fn();
  render(
    <Tooltip title="Tip" onClick={onClick}>
      <Button onClick={own}>Wrapped</Button>
    </Tooltip>
  );
  fireEvent.click(screen.getByRole("button", { name: "Wrapped" }));
  expect(own).toHaveBeenCalledTimes(1);
  expect(onClick).toHaveBeenCalledTimes(1);
});

test("z-index 1070 at page level and above the layer it opens from", async () => {
  render(
    <>
      <Tooltip title="Page tip">
        <span>page</span>
      </Tooltip>
      <div style={{ position: "relative", zIndex: 1200 }}>
        <Tooltip title="Drawer tip">
          <span>nested</span>
        </Tooltip>
      </div>
    </>
  );
  await hoverOpen(screen.getByText("page"));
  expect(Number(tip().style.zIndex)).toBe(1070);
  await act(async () => fireEvent.mouseLeave(screen.getByText("page")));
  await wait(250);
  await hoverOpen(screen.getByText("nested"));
  expect(Number(tip().style.zIndex)).toBe(1270);
});

test("placement maps to a side; the tooltip is not rendered at all while closed", async () => {
  render(
    <Tooltip title="Below" placement="bottomLeft">
      <span>anchor</span>
    </Tooltip>
  );
  expect(tip()).toBeNull();
  await hoverOpen(screen.getByText("anchor"));
  expect(tip().getAttribute("data-side")).toBe("bottom");
  expect(tip().getAttribute("data-align")).toBe("start");
});

describe("motion", () => {
  test("the entry fade switches off under Reduce motion", async () => {
    render(
      <Tooltip title="Faded">
        <span>fade</span>
      </Tooltip>
    );
    await hoverOpen(screen.getByText("fade"));
    const box = tip().firstElementChild;
    expect(box).toHaveClass("ps-legacy-tooltip");
    // The box is styled in tailwind.css (outside .ps-ui); its fade must stop under Reduce motion.
    const css = require("fs").readFileSync(require("path").join(__dirname, "styles", "tailwind.css"), "utf8");
    expect(css).toMatch(/\[data-ps-tooltip\] > \.ps-legacy-tooltip \{[^}]*animation: ps-legacy-overlay-in/);
    const reduce = css.match(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\}\s*\}/);
    expect(reduce && reduce[1]).toMatch(/\[data-ps-tooltip\] > \.ps-legacy-tooltip[\s\S]*animation: none/);
  });

  test.each([
    ["animations running (Reduce motion off)", "ps-overlay-in"],
    ["animations off (Reduce motion on)", "none"],
  ])("hiding never waits on animation with %s", async (_label, animationName) => {
    const real = window.getComputedStyle;
    jest.spyOn(window, "getComputedStyle").mockImplementation((el, pseudo) => {
      const style = real(el, pseudo);
      return new Proxy(style, {
        get: (target, prop) => (prop === "animationName" ? animationName : Reflect.get(target, prop)),
      });
    });
    render(
      <Tooltip title="Quick">
        <span>quick</span>
      </Tooltip>
    );
    await hoverOpen(screen.getByText("quick"));
    expect(tip()).not.toBeNull();
    await act(async () => fireEvent.keyDown(document.body, { key: "Escape" }));
    expect(tip()).toBeNull();
    window.getComputedStyle.mockRestore();
  });
});

test("a wrapper's non-handler props (style, className) never reach the child", () => {
  render(
    <Tooltip title="Tip" style={{ color: "red" }} className="from-wrapper" data-x="1">
      <span className="own" style={{ fontWeight: 600 }}>
        styled
      </span>
    </Tooltip>
  );
  const span = screen.getByText("styled");
  expect(span).toHaveClass("own");
  expect(span).not.toHaveClass("from-wrapper");
  expect(span.style.fontWeight).toBe("600");
  expect(span.style.color).toBe("");
  expect(span).not.toHaveAttribute("data-x");
});

describe("legacy titles (BatchMemberSummary row notes)", () => {
  test("render outside the kit .ps-ui scope, so lists and inline styles keep their antd look", async () => {
    render(
      <Tooltip
        color="#fff"
        title={
          <div style={{ color: "rgba(0, 0, 0, 0.88)" }}>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              <li>Amount differs from the expected subscription</li>
            </ul>
          </div>
        }
      >
        <span>notes</span>
      </Tooltip>
    );
    await hoverOpen(screen.getByText("notes"));
    const li = screen.getByText("Amount differs from the expected subscription");
    expect(li.closest(".ps-ui")).toBeNull();
    expect(tip().closest("[data-ps-legacy-portal]")).not.toBeNull();
  });

  test("`color` sets the tooltip background, as in antd; no color keeps the kit surface", async () => {
    render(
      <>
        <Tooltip color="#fff" title="white">
          <span>light</span>
        </Tooltip>
        <Tooltip title="dark">
          <span>default</span>
        </Tooltip>
      </>
    );
    await hoverOpen(screen.getByText("light"));
    expect(tip().firstElementChild.style.background).toMatch(/rgb\(255, 255, 255\)|#fff/);
    await act(async () => fireEvent.mouseLeave(screen.getByText("light")));
    await wait(250);
    await hoverOpen(screen.getByText("default"));
    expect(tip().firstElementChild.style.background).toBe("");
  });
});
