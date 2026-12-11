/**
 * Kit-only behaviour of the pop-confirm adapter (src/ui/popconfirm.jsx): the deliberate
 * differences from antd (focus, Escape inside a Drawer, danger tone) and reduced motion.
 * Behaviour shared with antd is covered by popconfirm.parity.test.jsx.
 */
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Button, Drawer } from "antd";
import { PopConfirm } from "./popconfirm";

const flush = async (ms = 200) => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
};
const button = (name) => screen.getByRole("button", { name: new RegExp(`^${name}$`) });
const panel = () => document.querySelector("[data-ps-popconfirm]");

async function openFrom(trigger) {
  await act(async () => {
    trigger.focus();
    fireEvent.click(trigger);
  });
  await flush();
}

function Example(props) {
  return (
    <PopConfirm title="Delete this draft run?" description="This permanently removes the draft." okText="Delete" {...props}>
      <Button>Remove run</Button>
    </PopConfirm>
  );
}

test("opens as a labelled dialog with focus on Cancel, so Enter does not confirm", async () => {
  const onConfirm = jest.fn();
  render(<Example onConfirm={onConfirm} okButtonProps={{ danger: true }} />);
  await openFrom(button("Remove run"));
  const dialog = screen.getByRole("dialog", { name: "Delete this draft run?" });
  expect(dialog).toHaveAccessibleDescription("This permanently removes the draft.");
  await waitFor(() => expect(button("Cancel")).toHaveFocus());
  expect(button("Delete")).not.toHaveFocus();
  expect(onConfirm).not.toHaveBeenCalled();
});

test.each(["Cancel", "Escape", "OK"])("closing with %s returns focus to the trigger", async (how) => {
  render(<Example />);
  const trigger = button("Remove run");
  await openFrom(trigger);
  await act(async () => {
    if (how === "Cancel") fireEvent.click(button("Cancel"));
    if (how === "OK") fireEvent.click(button("Delete"));
    if (how === "Escape") fireEvent.keyDown(document.activeElement, { key: "Escape" });
  });
  await flush();
  expect(panel()).toBeNull();
  expect(trigger).toHaveFocus();
});

test("Escape inside an antd Drawer closes only the pop-confirm", async () => {
  const onClose = jest.fn();
  render(
    <Drawer open onClose={onClose} title="Batch">
      <Example />
    </Drawer>
  );
  await flush();
  await openFrom(button("Remove run"));
  expect(panel()).not.toBeNull();
  await act(async () => {
    fireEvent.keyDown(document.activeElement, { key: "Escape", keyCode: 27 });
  });
  await flush();
  expect(panel()).toBeNull();
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByText("Batch")).toBeInTheDocument();
});

test("danger pop-confirms show a red OK button and a warning icon; others a neutral OK", async () => {
  const { unmount } = render(<Example okButtonProps={{ danger: true }} />);
  await openFrom(button("Remove run"));
  expect(button("Delete").className).toContain("tw-bg-danger");
  expect(panel().querySelector("[data-tone]").getAttribute("data-tone")).toBe("danger");
  unmount();
  await flush();

  render(<Example okType="danger" okText="Reject" />);
  await openFrom(button("Remove run"));
  expect(button("Reject").className).toContain("tw-bg-danger");
  await act(async () => fireEvent.click(button("Cancel")));
  await flush();

  render(
    <PopConfirm title="Send notifications?" okText="Send">
      <Button>Send</Button>
    </PopConfirm>
  );
  await openFrom(screen.getAllByRole("button", { name: "Send" })[0]);
  const ok = screen.getAllByRole("button", { name: "Send" }).find((b) => panel().contains(b));
  expect(ok.className).toContain("tw-bg-brand");
  expect(panel().querySelector("[data-tone]").getAttribute("data-tone")).toBe("warning");
});

test("icon={null} hides the icon; okButtonProps.disabled disables OK", async () => {
  const onConfirm = jest.fn();
  render(<Example icon={null} okButtonProps={{ disabled: true }} onConfirm={onConfirm} />);
  await openFrom(button("Remove run"));
  expect(panel().querySelector("[data-tone]")).toBeNull();
  expect(button("Delete")).toBeDisabled();
  fireEvent.click(button("Delete"));
  expect(onConfirm).not.toHaveBeenCalled();
});

test("stays above the antd layer it opens from, including nested Drawers", async () => {
  render(
    <div style={{ position: "relative", zIndex: 1200 }}>
      <Example />
    </div>
  );
  await openFrom(button("Remove run"));
  expect(Number(panel().style.zIndex)).toBe(1260);
});

test("opens at z-index 1060 (antd Popconfirm) outside any layer", async () => {
  render(<Example />);
  await openFrom(button("Remove run"));
  expect(Number(panel().style.zIndex)).toBe(1060);
});

test("placement maps to a side and alignment", async () => {
  render(<Example placement="bottomRight" />);
  await openFrom(button("Remove run"));
  const content = screen.getByRole("dialog");
  expect(content.getAttribute("data-side")).toBe("bottom");
  expect(content.getAttribute("data-align")).toBe("end");
});

describe("motion", () => {
  test("panel and busy spinner animations switch off under Reduce motion", async () => {
    render(<Example onConfirm={() => new Promise(() => {})} />);
    await openFrom(button("Remove run"));
    fireEvent.click(button("Delete"));
    await flush();
    const box = panel().firstElementChild;
    const spinner = button("Delete").querySelector("svg");
    for (const el of [box, spinner]) {
      expect(el.getAttribute("class")).toMatch(/tw-animate-(pop|spin)/);
      expect(el.getAttribute("class")).toContain("motion-reduce:tw-animate-none");
    }
    expect(button("Delete")).toHaveAttribute("aria-busy", "true");
  });

  test.each([
    ["animations running (Reduce motion off)", "ps-pop"],
    ["animations off (Reduce motion on)", "none"],
  ])("OK, Cancel and Escape close at once with %s", async (_label, animationName) => {
    const real = window.getComputedStyle;
    jest.spyOn(window, "getComputedStyle").mockImplementation((el, pseudo) => {
      const style = real(el, pseudo);
      return new Proxy(style, {
        get: (target, prop) => (prop === "animationName" ? animationName : Reflect.get(target, prop)),
      });
    });
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    render(<Example onConfirm={onConfirm} onCancel={onCancel} />);
    for (const how of ["ok", "cancel", "escape"]) {
      await openFrom(button("Remove run"));
      expect(panel()).not.toBeNull();
      await act(async () => {
        if (how === "ok") fireEvent.click(button("Delete"));
        if (how === "cancel") fireEvent.click(button("Cancel"));
        if (how === "escape") fireEvent.keyDown(document.activeElement, { key: "Escape" });
      });
      expect(panel()).toBeNull();
    }
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
    window.getComputedStyle.mockRestore();
  });
});

test("a wrapper's non-handler props (style, className) never reach the trigger", () => {
  render(
    <PopConfirm title="Delete?" style={{ color: "red" }} className="from-wrapper">
      <button type="button" className="own" style={{ fontWeight: 600 }}>
        trigger
      </button>
    </PopConfirm>
  );
  const button = screen.getByRole("button", { name: "trigger" });
  expect(button).toHaveClass("own");
  expect(button).not.toHaveClass("from-wrapper");
  expect(button.style.fontWeight).toBe("600");
  expect(button.style.color).toBe("");
});
