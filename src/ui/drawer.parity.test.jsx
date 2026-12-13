/**
 * Functional parity for the kit Drawer (phase 2f): every test runs once against antd's Drawer
 * (DRAWER_IMPL=antd) and once against src/ui/drawer.jsx (default). Same assertions both ways.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Select } from "antd";
import { Drawer } from "./drawer";
import { PopConfirm } from "./popconfirm";

jest.mock("./drawer", () => {
  if (process.env.DRAWER_IMPL !== "antd") return jest.requireActual("./drawer");
  return { Drawer: require("antd").Drawer, drawerWidth: jest.requireActual("./drawer").drawerWidth };
});

const ANTD = process.env.DRAWER_IMPL === "antd";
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

const maskEl = () => document.querySelector(ANTD ? ".ant-drawer-mask" : ".ps-drawer-mask");
const closeBtn = () => screen.queryByRole("button", { name: /close/i });
const button = (label) => screen.getAllByRole("button").find((b) => b.textContent.trim() === label);
const escapeOn = (el) => fireEvent.keyDown(el, { key: "Escape", code: "Escape", keyCode: 27, which: 27 });
const isShown = (text) => {
  const el = screen.queryByText(text);
  if (!el) return false;
  return !el.closest("[hidden]") && !el.closest(".ant-drawer-hidden") && !el.closest('[style*="display: none"]');
};

function Harness({ initialOpen = false, drawerProps = {}, children, log }) {
  const [open, setOpen] = React.useState(initialOpen);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open it
      </button>
      <Drawer
        open={open}
        title="Edit thing"
        onClose={(e) => {
          log.push(["close", !!e]);
          setOpen(false);
        }}
        {...drawerProps}
      >
        {children}
      </Drawer>
    </>
  );
}

async function openIt() {
  const trigger = screen.getByText("Open it");
  trigger.focus();
  await act(async () => fireEvent.click(trigger));
  await wait(50);
}

describe(`Drawer on ${ANTD ? "antd" : "the kit"}`, () => {
  test("nothing renders before the first open", () => {
    render(<Harness log={[]}><p>Body text</p></Harness>);
    expect(screen.queryByText("Body text")).toBeNull();
  });

  test("close button, Escape and a mask click call onClose with the event", async () => {
    const log = [];
    render(<Harness log={log}><p>Body text</p></Harness>);
    await openIt();
    expect(isShown("Body text")).toBe(true);
    expect(screen.getByText("Edit thing")).toBeTruthy();
    await act(async () => fireEvent.click(closeBtn()));
    await openIt();
    await act(async () => escapeOn(document.activeElement));
    await openIt();
    await act(async () => fireEvent.click(maskEl()));
    expect(log).toEqual([
      ["close", true],
      ["close", true],
      ["close", true],
    ]);
  });

  test("maskClosable false and keyboard false keep it open", async () => {
    const log = [];
    render(<Harness log={log} drawerProps={{ maskClosable: false, keyboard: false }}><p>Body text</p></Harness>);
    await openIt();
    await act(async () => escapeOn(document.activeElement));
    await act(async () => fireEvent.click(maskEl()));
    expect(log).toEqual([]);
    expect(isShown("Body text")).toBe(true);
  });

  test("extra and footer render; closable false hides the close button", async () => {
    render(
      <Harness
        log={[]}
        drawerProps={{
          closable: false,
          extra: <button type="button">Extra action</button>,
          footer: <button type="button">Footer action</button>,
        }}
      >
        <p>Body text</p>
      </Harness>,
    );
    await openIt();
    expect(button("Extra action")).toBeTruthy();
    expect(button("Footer action")).toBeTruthy();
    expect(closeBtn()).toBeNull();
  });

  test("content keeps its state after closing; destroyOnClose resets it", async () => {
    function Counter() {
      const [n, setN] = React.useState(0);
      return (
        <button type="button" onClick={() => setN(n + 1)}>
          count {n}
        </button>
      );
    }
    const { unmount } = render(<Harness log={[]}><Counter /></Harness>);
    await openIt();
    await act(async () => fireEvent.click(screen.getByText("count 0")));
    await act(async () => fireEvent.click(closeBtn()));
    await wait(400);
    await openIt();
    expect(screen.getByText("count 1")).toBeTruthy();
    unmount();
    render(<Harness log={[]} drawerProps={{ destroyOnClose: true }}><Counter /></Harness>);
    await openIt();
    await act(async () => fireEvent.click(screen.getByText("count 0")));
    await act(async () => fireEvent.click(closeBtn()));
    await wait(400);
    await openIt();
    expect(screen.getByText("count 0")).toBeTruthy();
  });

  test("focus moves into the drawer on open and back to the trigger after closing", async () => {
    render(<Harness log={[]}><input aria-label="Name" /></Harness>);
    await openIt();
    // antd moves focus into the panel in browsers (checked in Chrome) but not in jsdom, where its
    // motion never runs; so the "focus inside" half is asserted on the kit only.
    if (!ANTD) expect(document.querySelector("[data-ps-drawer]").contains(document.activeElement)).toBe(true);
    await act(async () => escapeOn(document.activeElement));
    await wait(400);
    expect(document.activeElement).toBe(screen.getByText("Open it"));
  });

  test("a nested drawer: Escape closes only the inner one", async () => {
    const log = [];
    function Nested() {
      const [inner, setInner] = React.useState(false);
      return (
        <>
          <button type="button" onClick={() => setInner(true)}>
            Open inner
          </button>
          <Drawer
            open={inner}
            title="Inner"
            onClose={() => {
              log.push("inner");
              setInner(false);
            }}
          >
            <p>Inner body</p>
          </Drawer>
        </>
      );
    }
    render(<Harness log={log}><Nested /></Harness>);
    await openIt();
    await act(async () => fireEvent.click(button("Open inner")));
    await wait(50);
    expect(isShown("Inner body")).toBe(true);
    await act(async () => escapeOn(screen.getByText("Inner body")));
    await wait(50);
    expect(log).toEqual(["inner"]);
    expect(isShown("Open inner")).toBe(true);
  });

  test("an antd Select inside works: the option list opens and choosing sets the value", async () => {
    function WithSelect() {
      const [v, setV] = React.useState();
      return (
        <>
          <Select
            aria-label="Pick"
            open
            value={v}
            onChange={setV}
            options={[
              { value: "a", label: "Alpha" },
              { value: "b", label: "Beta" },
            ]}
          />
          <span>value {v || "none"}</span>
        </>
      );
    }
    render(<Harness log={[]}><WithSelect /></Harness>);
    await openIt();
    await wait(50);
    const option = document.querySelector('.ant-select-item-option[title="Beta"]');
    expect(option).toBeTruthy();
    await act(async () => fireEvent.click(option));
    expect(screen.getByText("value b")).toBeTruthy();
  });

  test("a kit pop-confirm inside: Escape closes only the pop-confirm", async () => {
    const log = [];
    render(
      <Harness log={log}>
        <PopConfirm title="Sure?" onConfirm={() => {}}>
          <button type="button">Delete row</button>
        </PopConfirm>
      </Harness>,
    );
    await openIt();
    await act(async () => fireEvent.click(button("Delete row")));
    await wait(50);
    expect(screen.getByText("Sure?")).toBeTruthy();
    await act(async () => escapeOn(document.activeElement));
    await wait(50);
    expect(log).toEqual([]);
    expect(button("Delete row")).toBeTruthy();
  });
});
