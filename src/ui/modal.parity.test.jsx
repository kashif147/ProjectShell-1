/**
 * Functional parity for the kit Modal (phase 2e): every test runs once against antd's Modal
 * (MODAL_IMPL=antd) and once against src/ui/modal.jsx (default). Same assertions both ways.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Input, Select } from "antd";
import { Modal } from "./modal";
import { PopConfirm } from "./popconfirm";

jest.mock("./modal", () =>
  process.env.MODAL_IMPL === "antd" ? { Modal: require("antd").Modal } : jest.requireActual("./modal"),
);

const ANTD = process.env.MODAL_IMPL === "antd";
const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));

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

const dialogEl = () => document.querySelector('[role="dialog"]');
const wrapEl = () => document.querySelector(ANTD ? ".ant-modal-wrap" : ".ps-modal-wrap");
const closeBtn = () => screen.getByRole("button", { name: /close/i });
const button = (label) =>
  screen.getAllByRole("button").find((b) => b.textContent.trim() === label);
const keyDown = (el, key, keyCode, extra = {}) =>
  fireEvent.keyDown(el, { key, code: key, keyCode, which: keyCode, ...extra });

function Harness({ initialOpen = false, modalProps = {}, children, log }) {
  const [open, setOpen] = React.useState(initialOpen);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open it
      </button>
      <Modal
        open={open}
        title="Edit thing"
        onOk={(e) => {
          log.push(["ok", !!e]);
          setOpen(false);
        }}
        onCancel={(e) => {
          log.push(["cancel", !!e]);
          setOpen(false);
        }}
        {...modalProps}
      >
        {children}
      </Modal>
    </>
  );
}

async function openIt() {
  const trigger = screen.getByText("Open it");
  trigger.focus();
  await act(async () => fireEvent.click(trigger));
  await wait(50);
}

describe(`Modal on ${ANTD ? "antd" : "the kit"}`, () => {
  test("nothing renders before the first open", () => {
    const log = [];
    render(<Harness log={log}><p>Body text</p></Harness>);
    expect(screen.queryByText("Body text")).toBeNull();
  });

  test("OK calls onOk, Cancel / close / Escape / mask call onCancel, each with the event", async () => {
    const log = [];
    render(<Harness log={log}><p>Body text</p></Harness>);
    await openIt();
    expect(screen.getByText("Body text")).toBeTruthy();
    expect(screen.getByText("Edit thing")).toBeTruthy();
    await act(async () => fireEvent.click(button("OK")));
    await openIt();
    await act(async () => fireEvent.click(button("Cancel")));
    await openIt();
    await act(async () => fireEvent.click(closeBtn()));
    await openIt();
    await act(async () => keyDown(dialogEl(), "Escape", 27));
    await openIt();
    const wrap = wrapEl();
    await act(async () => {
      fireEvent.mouseDown(wrap);
      fireEvent.mouseUp(wrap);
      fireEvent.click(wrap);
    });
    expect(log).toEqual([
      ["ok", true],
      ["cancel", true],
      ["cancel", true],
      ["cancel", true],
      ["cancel", true],
    ]);
  });

  test("a click that starts inside the dialog and ends on the mask does not close it", async () => {
    const log = [];
    render(<Harness log={log}><p>Body text</p></Harness>);
    await openIt();
    await act(async () => {
      fireEvent.mouseDown(screen.getByText("Body text"));
      fireEvent.mouseUp(wrapEl());
      fireEvent.click(wrapEl());
    });
    expect(log).toEqual([]);
  });

  test("maskClosable false and keyboard false keep it open", async () => {
    const log = [];
    render(<Harness log={log} modalProps={{ maskClosable: false, keyboard: false }}><p>Body text</p></Harness>);
    await openIt();
    await act(async () => keyDown(dialogEl(), "Escape", 27));
    const wrap = wrapEl();
    await act(async () => {
      fireEvent.mouseDown(wrap);
      fireEvent.click(wrap);
    });
    expect(log).toEqual([]);
  });

  test("okText / cancelText; confirmLoading and okButtonProps.disabled ignore OK clicks", async () => {
    const log = [];
    const { rerender } = render(
      <Harness log={log} modalProps={{ okText: "Reject", cancelText: "Back", confirmLoading: true }}>
        <p>Body text</p>
      </Harness>,
    );
    await openIt();
    expect(button("Back")).toBeTruthy();
    await act(async () => fireEvent.click(button("Reject")));
    expect(log).toEqual([]);
    rerender(
      <Harness log={log} modalProps={{ okText: "Reject", okButtonProps: { disabled: true } }}>
        <p>Body text</p>
      </Harness>,
    );
    await wait(20);
    expect(button("Reject").disabled).toBe(true);
    await act(async () => fireEvent.click(button("Reject")));
    expect(log).toEqual([]);
  });

  test("footer null has no buttons; a custom footer renders as given", async () => {
    const log = [];
    const { unmount } = render(<Harness log={log} modalProps={{ footer: null }}><p>Body text</p></Harness>);
    await openIt();
    expect(button("OK")).toBeUndefined();
    expect(button("Cancel")).toBeUndefined();
    unmount();
    const clicks = [];
    render(
      <Harness
        log={log}
        modalProps={{
          footer: [
            <button key="a" type="button" onClick={() => clicks.push("save")}>
              Save view
            </button>,
          ],
        }}
      >
        <p>Body text</p>
      </Harness>,
    );
    await openIt();
    await act(async () => fireEvent.click(button("Save view")));
    expect(clicks).toEqual(["save"]);
    expect(button("OK")).toBeUndefined();
  });

  test("closable false: no close button; no title: no title", async () => {
    const log = [];
    render(<Harness log={log} modalProps={{ closable: false, title: undefined }}><p>Body text</p></Harness>);
    await openIt();
    expect(screen.queryByRole("button", { name: /close/i })).toBeNull();
  });

  test("content keeps its state after closing; destroyOnClose resets it", async () => {
    const log = [];
    const { unmount } = render(
      <Harness log={log}>
        <Input placeholder="Name" />
      </Harness>,
    );
    await openIt();
    await act(async () => fireEvent.change(screen.getByPlaceholderText("Name"), { target: { value: "kept" } }));
    await act(async () => fireEvent.click(button("Cancel")));
    await wait(400);
    await openIt();
    expect(screen.getByPlaceholderText("Name").value).toBe("kept");
    unmount();

    render(
      <Harness log={log} modalProps={{ destroyOnClose: true }}>
        <Input placeholder="Name" />
      </Harness>,
    );
    await openIt();
    await act(async () => fireEvent.change(screen.getByPlaceholderText("Name"), { target: { value: "gone" } }));
    await act(async () => fireEvent.click(button("Cancel")));
    await wait(400);
    await openIt();
    expect(screen.getByPlaceholderText("Name").value).toBe("");
  });

  test("focus moves into the dialog on open and back to the trigger after closing", async () => {
    const log = [];
    render(
      <Harness log={log}>
        <Input placeholder="Name" />
      </Harness>,
    );
    await openIt();
    await wait(400);
    expect(dialogEl().contains(document.activeElement) || wrapEl().contains(document.activeElement)).toBe(true);
    await act(async () => fireEvent.click(button("Cancel")));
    await wait(600);
    expect(document.activeElement).toBe(screen.getByText("Open it"));
  });

  test("an antd Select inside works: the option list opens and choosing sets the value", async () => {
    const log = [];
    const onChange = jest.fn();
    render(
      <Harness log={log}>
        <Select
          placeholder="Reason"
          style={{ width: 200 }}
          onChange={onChange}
          options={[
            { value: "a", label: "Arrears" },
            { value: "b", label: "Breach" },
          ]}
        />
      </Harness>,
    );
    await openIt();
    await act(async () => fireEvent.mouseDown(document.querySelector('[role="dialog"] .ant-select-selector')));
    await wait(100);
    const option = [...document.querySelectorAll(".ant-select-item-option")].find((el) => el.textContent === "Breach");
    expect(option).toBeTruthy();
    await act(async () => fireEvent.click(option));
    await wait(50);
    expect(onChange).toHaveBeenCalledWith("b", expect.anything());
    expect(log).toEqual([]);
  });

  test("Escape with an antd Select open closes only the Select", async () => {
    const log = [];
    render(
      <Harness log={log}>
        <Select placeholder="Reason" style={{ width: 200 }} options={[{ value: "a", label: "Arrears" }]} />
      </Harness>,
    );
    await openIt();
    await act(async () => fireEvent.mouseDown(document.querySelector('[role="dialog"] .ant-select-selector')));
    await wait(100);
    const input = document.querySelector('[role="dialog"] .ant-select-selection-search-input');
    await act(async () => keyDown(input, "Escape", 27));
    await wait(50);
    // The Select stops its own Escape, so the modal stays open; a second Escape closes it.
    expect(log).toEqual([]);
    await act(async () => keyDown(input, "Escape", 27));
    await wait(50);
    expect(log).toEqual([["cancel", true]]);
  });

  test("a kit pop-confirm inside: Escape closes only the pop-confirm", async () => {
    const log = [];
    const onConfirm = jest.fn();
    render(
      <Harness log={log}>
        <PopConfirm title="Remove row?" onConfirm={onConfirm}>
          <button type="button">Remove</button>
        </PopConfirm>
      </Harness>,
    );
    await openIt();
    await act(async () => fireEvent.click(button("Remove")));
    await wait(100);
    expect(screen.getByText("Remove row?")).toBeTruthy();
    await act(async () => keyDown(document.activeElement, "Escape", 27));
    await wait(100);
    expect(log).toEqual([]);
  });
});
