/**
 * Kit-only behaviour of the confirmation dialog adapter (src/ui/dialogs.jsx): Refined styling hooks,
 * accessibility, focus return, and that closing never waits on animation (Reduce motion or not).
 * Ant Design parity lives in dialogs.parity.test.jsx.
 */
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { dialog } from "./dialogs";

const flush = async (ms = 50) => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
};
const open = async (kind, config) => {
  let ref;
  await act(async () => {
    ref = dialog[kind](config);
  });
  await flush();
  return ref;
};
const dialogs = () => screen.queryAllByRole("alertdialog", { hidden: true });
const button = (name) => screen.getByRole("button", { name });

afterEach(async () => {
  await act(async () => dialog.destroyAll());
  await flush();
  jest.restoreAllMocks();
});

test("is an alertdialog named by its title and described by its content", async () => {
  await open("confirm", { title: "Delete batch", content: "This cannot be undone." });
  const d = screen.getByRole("alertdialog", { name: "Delete batch" });
  expect(d).toHaveAccessibleDescription("This cannot be undone.");
});

test("tone: neutral by default, danger for okType danger or okButtonProps.danger, info for info()", async () => {
  await open("confirm", { title: "A", content: "x" });
  expect(document.querySelector('[data-tone="default"]')).toBeInTheDocument();
  expect(button("OK").className).toContain("tw-bg-brand");
  await act(async () => dialog.destroyAll());

  await open("confirm", { title: "B", content: "x", okType: "danger", okText: "Delete" });
  expect(document.querySelector('[data-tone="danger"]')).toBeInTheDocument();
  expect(button("Delete").className).toContain("tw-bg-danger");
  await act(async () => dialog.destroyAll());

  await open("confirm", { title: "C", content: "x", okButtonProps: { danger: true }, okText: "Reverse" });
  expect(button("Reverse").className).toContain("tw-bg-danger");
  await act(async () => dialog.destroyAll());

  await open("info", { title: "D", content: "x" });
  expect(document.querySelector('[data-tone="info"]')).toBeInTheDocument();
});

test("icon: null hides the tone icon", async () => {
  await open("confirm", { title: "A", content: "x", icon: null });
  expect(document.querySelector("[data-tone]")).not.toBeInTheDocument();
});

test("width maps to the Refined S/M/L modal widths", async () => {
  await open("confirm", { title: "A", content: "x" });
  expect(dialogs()[0].className).toContain("tw-w-modal-s");
  await act(async () => dialog.destroyAll());
  await open("confirm", { title: "B", content: "x", width: 500 });
  expect(dialogs()[0].className).toContain("tw-w-modal-m");
  await act(async () => dialog.destroyAll());
  await open("confirm", { title: "C", content: "x", width: "800px" });
  expect(dialogs()[0].className).toContain("tw-w-modal-l");
});

test("the header close button cancels like Cancel and Escape", async () => {
  const onCancel = jest.fn();
  const onOk = jest.fn();
  await open("confirm", { title: "A", content: "x", onCancel, onOk });
  fireEvent.click(button("Close"));
  await flush();
  expect(onCancel).toHaveBeenCalledTimes(1);
  expect(onOk).not.toHaveBeenCalled();
  expect(dialogs()).toHaveLength(0);
});

test("autoFocusButton cancel focuses Cancel", async () => {
  await open("confirm", { title: "A", content: "x", autoFocusButton: "cancel", cancelText: "No" });
  await waitFor(() => expect(button("No")).toHaveFocus());
});

test("focus returns to the control that opened the dialog", async () => {
  const trigger = document.createElement("button");
  trigger.textContent = "Delete";
  document.body.appendChild(trigger);
  trigger.focus();
  await open("confirm", { title: "A", content: "x", cancelText: "No" });
  await waitFor(() => expect(button("OK")).toHaveFocus());
  fireEvent.click(button("No"));
  await flush();
  expect(trigger).toHaveFocus();
  trigger.remove();
});

test("OK shows a busy spinner while onOk is pending and for okButtonProps.loading", async () => {
  let resolve;
  await open("confirm", { title: "A", content: "x", onOk: () => new Promise((r) => (resolve = r)) });
  fireEvent.click(button("OK"));
  await flush();
  expect(button("OK")).toHaveAttribute("aria-busy", "true");
  await act(async () => resolve());
  await flush();
  expect(dialogs()).toHaveLength(0);

  const ref = await open("confirm", { title: "B", content: "x", okText: "Approve" });
  expect(button("Approve")).not.toHaveAttribute("aria-busy");
  await act(async () => ref.update({ okButtonProps: { loading: true } }));
  expect(button("Approve")).toHaveAttribute("aria-busy", "true");
});

test("one host root serves every dialog", async () => {
  await open("confirm", { title: "A", content: "x" });
  await open("confirm", { title: "B", content: "y" });
  expect(document.querySelectorAll("[data-ps-dialog-host]")).toHaveLength(1);
});

describe("motion", () => {
  test("overlay, panel and spinner animations switch off under Reduce motion", async () => {
    await open("confirm", { title: "A", content: "x", onOk: () => new Promise(() => {}) });
    fireEvent.click(button("OK"));
    await flush();
    const panel = dialogs()[0];
    const overlay = document.querySelector(".tw-animate-overlay-in");
    const spinner = button("OK").querySelector("svg");
    for (const el of [panel, overlay, spinner]) {
      expect(el.getAttribute("class")).toMatch(/tw-animate-(pop|overlay-in|spin)/);
      expect(el.getAttribute("class")).toContain("motion-reduce:tw-animate-none");
    }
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
    const onOk = jest.fn();
    const onCancel = jest.fn();
    for (const close of ["ok", "cancel", "escape"]) {
      await open("confirm", { title: "A", content: "x", onOk, onCancel, cancelText: "No" });
      if (close === "ok") fireEvent.click(button("OK"));
      if (close === "cancel") fireEvent.click(button("No"));
      if (close === "escape") fireEvent.keyDown(document.activeElement, { key: "Escape" });
      await act(async () => {});
      expect(dialogs()).toHaveLength(0);
    }
    expect(onOk).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(2);
  });
});

test("a dialog opened as another closes keeps focus, then returns it to the original control", async () => {
  const trigger = document.createElement("button");
  trigger.textContent = "Process";
  document.body.appendChild(trigger);
  trigger.focus();
  await open("confirm", { title: "First", content: "x", okText: "Next" });
  await waitFor(() => expect(button("Next")).toHaveFocus());
  // close the first and open the second in the same tick (e.g. a follow-up question)
  await act(async () => {
    dialog.destroyAll();
    dialog.confirm({ title: "Second", content: "y", okText: "Confirm", cancelText: "Back" });
  });
  await flush(100);
  await waitFor(() => expect(button("Confirm")).toHaveFocus());
  fireEvent.click(button("Back"));
  await flush(100);
  expect(trigger).toHaveFocus();
  trigger.remove();
});

test("closing a stacked confirm returns focus to the dialog underneath", async () => {
  await open("confirm", { title: "Outer", content: "x", okText: "Process" });
  await waitFor(() => expect(button("Process")).toHaveFocus());
  await open("confirm", { title: "Inner", content: "y", okText: "Continue", cancelText: "Stop" });
  await waitFor(() => expect(button("Continue")).toHaveFocus());
  fireEvent.click(button("Stop"));
  await flush(100);
  expect(button("Process")).toHaveFocus();
});
