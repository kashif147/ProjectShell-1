/**
 * Parity tests for confirmation dialogs: written against Ant Design's Modal.confirm / Modal.info
 * first, then run unchanged against the kit adapter (src/ui/dialogs.js).
 *
 *   DIALOG_IMPL=antd CI=true npx react-scripts test --watchAll=false src/ui/dialogs.parity
 *   CI=true npx react-scripts test --watchAll=false src/ui/dialogs.parity      (kit, default)
 *
 * Only behaviour callers rely on is asserted (not markup or animation).
 */
import { act, fireEvent, screen, waitFor } from "@testing-library/react";

const IMPL = process.env.DIALOG_IMPL === "antd" ? "antd" : "kit";

function loadImpl() {
  if (IMPL === "antd") {
    const { Modal } = require("antd");
    return {
      confirm: (c) => Modal.confirm(c),
      info: (c) => Modal.info(c),
      destroyAll: () => Modal.destroyAll(),
    };
  }
  const { dialog } = require("./dialogs");
  return dialog;
}

const impl = loadImpl();
const DIALOG = /^(alert)?dialog$/;

const flush = async (ms = 400) => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
};

// hidden: a modal hides what is behind it from assistive tech, including a dialog underneath.
const openDialogs = () => screen.queryAllByRole(DIALOG, { hidden: true });
// Ant Design renders the title twice (visible plus a labelled copy), so match on dialog text.
const shown = (text) => openDialogs().some((d) => d.textContent.includes(text));
const okButton = (name = "OK") => screen.getByRole("button", { name: new RegExp(`^${name}$`) });
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

async function open(config) {
  let ref;
  await act(async () => {
    ref = impl.confirm(config);
  });
  await flush();
  return ref;
}

afterEach(async () => {
  await act(async () => impl.destroyAll());
  await flush(500);
});

describe(`confirmation dialogs (${IMPL})`, () => {
  test("shows title, content and both buttons with custom text", async () => {
    await open({ title: "Delete batch", content: "This cannot be undone.", okText: "Yes", cancelText: "No" });
    expect(openDialogs()).toHaveLength(1);
    expect(screen.getByRole(DIALOG, { name: "Delete batch" })).toBeInTheDocument();
    expect(shown("This cannot be undone.")).toBe(true);
    expect(okButton("Yes")).toBeInTheDocument();
    expect(okButton("No")).toBeInTheDocument();
  });

  test("default buttons are OK and Cancel; OK has focus so Enter confirms", async () => {
    await open({ title: "Proceed?", content: "x" });
    await waitFor(() => expect(okButton("OK")).toHaveFocus());
    expect(okButton("Cancel")).toBeInTheDocument();
  });

  test("autoFocusButton null leaves both buttons unfocused", async () => {
    await open({ title: "Proceed?", content: "x", autoFocusButton: null, okText: "Yes", cancelText: "No" });
    await flush();
    expect(okButton("Yes")).not.toHaveFocus();
    expect(okButton("No")).not.toHaveFocus();
  });

  test("sync onOk is called once and closes the dialog", async () => {
    const onOk = jest.fn();
    const onCancel = jest.fn();
    await open({ title: "Proceed?", content: "x", onOk, onCancel });
    fireEvent.click(okButton("OK"));
    await flush();
    expect(onOk).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
    expect(openDialogs()).toHaveLength(0);
  });

  test("async onOk keeps the dialog open until it resolves and ignores repeat clicks", async () => {
    const d = deferred();
    const onOk = jest.fn(() => d.promise);
    await open({ title: "Proceed?", content: "x", onOk });
    fireEvent.click(okButton("OK"));
    await flush(50);
    fireEvent.click(screen.getByRole("button", { name: /OK/ }));
    await flush(50);
    expect(onOk).toHaveBeenCalledTimes(1);
    expect(openDialogs()).toHaveLength(1);
    await act(async () => d.resolve());
    await flush();
    expect(openDialogs()).toHaveLength(0);
  });

  test("async onOk that rejects keeps the dialog open, re-raises the error, OK can be pressed again", async () => {
    // Both implementations re-raise the rejection with Promise.reject (an unhandled rejection in the
    // browser, seen by window "unhandledrejection" listeners; it fails Jest). Record and neutralise it.
    const reRaised = [];
    const spy = jest.spyOn(Promise, "reject").mockImplementation((e) => {
      reRaised.push(e);
      return Promise.resolve();
    });
    const failure = new Error("invalid");
    const onOk = jest.fn(() => new Promise((_, rej) => rej(failure)));
    await open({ title: "Proceed?", content: "x", onOk });
    fireEvent.click(okButton("OK"));
    await flush();
    expect(openDialogs()).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: /OK/ }));
    await flush();
    expect(onOk).toHaveBeenCalledTimes(2);
    expect(openDialogs()).toHaveLength(1);
    spy.mockRestore();
    expect(reRaised).toEqual([failure, failure]);
  });

  test("async onCancel that rejects keeps the dialog open and re-raises the error", async () => {
    const reRaised = [];
    const spy = jest.spyOn(Promise, "reject").mockImplementation((e) => {
      reRaised.push(e);
      return Promise.resolve();
    });
    const failure = new Error("cancel failed");
    const onCancel = jest.fn(() => new Promise((_, rej) => rej(failure)));
    await open({ title: "Proceed?", content: "x", onCancel, cancelText: "No" });
    fireEvent.click(okButton("No"));
    await flush();
    spy.mockRestore();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(reRaised).toEqual([failure]);
    expect(openDialogs()).toHaveLength(1);
  });

  test("Cancel calls onCancel once and closes", async () => {
    const onOk = jest.fn();
    const onCancel = jest.fn();
    await open({ title: "Proceed?", content: "x", onOk, onCancel, cancelText: "No" });
    fireEvent.click(okButton("No"));
    await flush();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onOk).not.toHaveBeenCalled();
    expect(openDialogs()).toHaveLength(0);
  });

  test("Escape calls onCancel once and closes", async () => {
    const onCancel = jest.fn();
    await open({ title: "Proceed?", content: "x", onCancel });
    await waitFor(() => expect(okButton("OK")).toHaveFocus());
    fireEvent.keyDown(document.activeElement, { key: "Escape", code: "Escape", keyCode: 27 });
    await flush();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(openDialogs()).toHaveLength(0);
  });

  test("clicking outside the dialog does nothing", async () => {
    const onCancel = jest.fn();
    await open({ title: "Proceed?", content: "x", onCancel });
    fireEvent.pointerDown(document.body);
    fireEvent.mouseDown(document.body);
    fireEvent.click(document.body);
    await flush();
    expect(onCancel).not.toHaveBeenCalled();
    expect(openDialogs()).toHaveLength(1);
  });

  test("Cancel while an async onOk is pending closes and calls onCancel; the pending work continues", async () => {
    const d = deferred();
    const after = jest.fn();
    const onOk = jest.fn(() => d.promise.then(after));
    const onCancel = jest.fn();
    await open({ title: "Proceed?", content: "x", onOk, onCancel });
    fireEvent.click(okButton("OK"));
    await flush(50);
    fireEvent.click(okButton("Cancel"));
    await flush();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(openDialogs()).toHaveLength(0);
    await act(async () => d.resolve());
    await flush(50);
    expect(after).toHaveBeenCalledTimes(1);
    expect(openDialogs()).toHaveLength(0);
  });

  test("update() with an object or a function changes the open dialog", async () => {
    const ref = await open({ title: "First", content: "x", okText: "Go" });
    await act(async () => ref.update({ title: "Second" }));
    await flush();
    expect(screen.getByRole(DIALOG, { name: "Second" })).toBeInTheDocument();
    await act(async () => ref.update((prev) => ({ ...prev, okButtonProps: { disabled: true } })));
    await flush();
    expect(okButton("Go")).toBeDisabled();
    await act(async () => ref.update({ okButtonProps: { disabled: false } }));
    await flush();
    expect(okButton("Go")).not.toBeDisabled();
  });

  test("destroy() closes without calling onOk or onCancel", async () => {
    const onOk = jest.fn();
    const onCancel = jest.fn();
    const ref = await open({ title: "Proceed?", content: "x", onOk, onCancel });
    await act(async () => ref.destroy());
    await flush();
    expect(openDialogs()).toHaveLength(0);
    expect(onOk).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });

  test("destroyAll() closes every open confirmation", async () => {
    await open({ title: "One", content: "x" });
    await open({ title: "Two", content: "y" });
    expect(openDialogs()).toHaveLength(2);
    await act(async () => impl.destroyAll());
    await flush();
    expect(openDialogs()).toHaveLength(0);
  });

  test("a confirm opened from another confirm's onOk stacks on top; its answer reaches the caller", async () => {
    let answer;
    const onOk = jest.fn(
      () =>
        new Promise((resolve) => {
          impl.confirm({
            title: "Inner",
            content: "inner",
            okText: "Continue",
            onOk: () => {
              answer = true;
              resolve();
            },
            onCancel: () => {
              answer = false;
              resolve();
            },
          });
        })
    );
    await open({ title: "Outer", content: "outer", okText: "Process", onOk });
    fireEvent.click(okButton("Process"));
    await flush();
    expect(openDialogs()).toHaveLength(2);
    fireEvent.click(okButton("Continue"));
    await flush();
    expect(answer).toBe(true);
    expect(openDialogs()).toHaveLength(0);
  });

  test("Escape on a stacked confirm closes only the top one", async () => {
    const outerCancel = jest.fn();
    const innerCancel = jest.fn();
    await open({ title: "Outer", content: "outer", onCancel: outerCancel });
    await open({ title: "Inner", content: "inner", okText: "Yes", onCancel: innerCancel });
    await waitFor(() => expect(okButton("Yes")).toHaveFocus());
    fireEvent.keyDown(document.activeElement, { key: "Escape", code: "Escape", keyCode: 27 });
    await flush();
    expect(innerCancel).toHaveBeenCalledTimes(1);
    expect(outerCancel).not.toHaveBeenCalled();
    expect(openDialogs()).toHaveLength(1);
    expect(shown("Outer")).toBe(true);
    expect(shown("Inner")).toBe(false);
  });

  test("info() shows one OK button and calls onOk", async () => {
    const onOk = jest.fn();
    await act(async () => {
      impl.info({ title: "Nothing to reverse", content: "Already reversed." });
    });
    await flush();
    expect(screen.getByRole(DIALOG, { name: "Nothing to reverse" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Cancel$/ })).not.toBeInTheDocument();
    fireEvent.click(okButton("OK"));
    await flush();
    expect(openDialogs()).toHaveLength(0);
    await act(async () => {
      impl.info({ title: "Info", content: "x", onOk });
    });
    await flush();
    fireEvent.click(okButton("OK"));
    await flush();
    expect(onOk).toHaveBeenCalledTimes(1);
  });

  test("JSX content renders inside the dialog", async () => {
    await open({
      title: "Reverse receipt",
      content: (
        <div>
          <p>Receipt RCP-1</p>
          <strong>Amount €10.00</strong>
        </div>
      ),
    });
    const d = openDialogs()[0];
    expect(d).toHaveTextContent("Receipt RCP-1");
    expect(d).toHaveTextContent("Amount €10.00");
  });
});
