import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { DatePicker } from "antd";
import { Drawer, drawerWidth } from "./drawer";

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

describe("drawerWidth (approved mapping to 480 / 640 / 880)", () => {
  test.each([
    [undefined, 480],
    [378, 480],
    [500, 480],
    [520, 480],
    ["526px", 480],
    [560, 480],
    ["578px", 640],
    [600, 640],
    [720, 640],
    [760, 640],
    ["785px", 880],
    [900, 880],
    [960, 880],
    [1000, 1000],
    ["1040px", 1040],
    [1500, 1500],
    ["33%", 480],
    ["40%", 640],
    ["50%", 640],
    ["70%", "70%"],
    ["min(96vw, 1100px)", "min(96vw, 1100px)"],
  ])("%p -> %p", (input, expected) => {
    expect(drawerWidth(input)).toBe(expected);
  });
});

describe("kit Drawer", () => {
  function Nested() {
    const [outer, setOuter] = React.useState(true);
    const [inner, setInner] = React.useState(false);
    return (
      <Drawer open={outer} title="Outer" onClose={() => setOuter(false)} width={900}>
        <button type="button" onClick={() => setInner(true)}>
          Open inner
        </button>
        <Drawer open={inner} title="Inner" onClose={() => setInner(false)} width={500}>
          <p>Inner body</p>
        </Drawer>
      </Drawer>
    );
  }

  test("standard widths, header / body / footer structure, title labels the dialog", async () => {
    render(
      <Drawer open title="Edit member" subtitle="Personal details" width={900} footer={<button type="button">Save</button>} onClose={() => {}}>
        <p>Body</p>
      </Drawer>,
    );
    await wait(0);
    const panel = screen.getByRole("dialog", { name: "Edit member" });
    expect(panel.style.width).toBe("880px");
    expect(panel.querySelector(".ps-drawer__header .ps-drawer__subtitle").textContent).toBe("Personal details");
    expect(panel.querySelector(".ps-drawer__body").textContent).toBe("Body");
    expect(panel.querySelector(".ps-drawer__footer").textContent).toBe("Save");
    // Close button sits after the title (on the right).
    const header = panel.querySelector(".ps-drawer__header");
    expect(header.lastElementChild.getAttribute("aria-label")).toBe("Close");
  });

  test("a nested drawer sits 100 above its parent and pushes it 180px aside until closed", async () => {
    render(<Nested />);
    await wait(0);
    const outerRoot = screen.getByText("Outer").closest("[data-ps-drawer]");
    const outerPanel = screen.getByRole("dialog", { name: "Outer" });
    expect(outerRoot.style.zIndex).toBe("1000");
    expect(outerPanel.style.transform).toBe("");
    await act(async () => fireEvent.click(screen.getByText("Open inner")));
    await wait(0);
    const innerRoot = screen.getByText("Inner").closest("[data-ps-drawer]");
    expect(innerRoot.style.zIndex).toBe("1100");
    expect(outerPanel.style.transform).toBe("translateX(-180px)");
    await act(async () => fireEvent.click(screen.getAllByRole("button", { name: "Close" })[1]));
    await wait(0);
    expect(outerPanel.style.transform).toBe("");
  });

  test("page scroll is locked while open and released after closing", async () => {
    function H() {
      const [open, setOpen] = React.useState(true);
      return (
        <Drawer open={open} title="T" onClose={() => setOpen(false)}>
          x
        </Drawer>
      );
    }
    render(<H />);
    await wait(0);
    expect(document.body.style.overflowY).toBe("hidden");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Close" })));
    await wait(0);
    expect(document.body.style.overflowY).toBe("");
  });

  test("mask false: no mask, page stays usable (root lets clicks through)", async () => {
    render(
      <Drawer open mask={false} title="T" onClose={() => {}}>
        x
      </Drawer>,
    );
    await wait(0);
    expect(document.querySelector(".ps-drawer-mask")).toBeNull();
    expect(document.body.style.overflowY).toBe("");
  });

  test("an open antd date picker takes the first Escape; the next one closes the drawer", async () => {
    const onClose = jest.fn();
    render(
      <Drawer open title="T" onClose={onClose}>
        <DatePicker placeholder="When" />
      </Drawer>,
    );
    await wait(0);
    const input = screen.getByPlaceholderText("When");
    await act(async () => {
      fireEvent.mouseDown(input);
      fireEvent.click(input);
    });
    await wait(50);
    expect(document.querySelector(".ant-picker-dropdown:not(.ant-picker-dropdown-hidden)")).toBeTruthy();
    const esc = () => fireEvent.keyDown(input, { key: "Escape", code: "Escape", keyCode: 27, which: 27 });
    await act(async () => esc());
    await wait(400);
    expect(onClose).not.toHaveBeenCalled();
    expect(document.querySelector(".ant-picker-dropdown:not(.ant-picker-dropdown-hidden)")).toBeNull();
    await act(async () => esc());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("Escape from another field while a picker is open (opened from an icon) closes the drawer, as before", async () => {
    const onClose = jest.fn();
    render(
      <Drawer open title="T" onClose={onClose}>
        <input aria-label="Name" />
        <DatePicker placeholder="When" open />
      </Drawer>,
    );
    await wait(50);
    expect(document.querySelector(".ant-picker-dropdown:not(.ant-picker-dropdown-hidden)")).toBeTruthy();
    const name = screen.getByLabelText("Name");
    await act(async () =>
      fireEvent.keyDown(name, { key: "Escape", code: "Escape", keyCode: 27, which: 27 }),
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("loading shows a status spinner instead of the content", async () => {
    render(
      <Drawer open loading title="T" onClose={() => {}}>
        <p>Content</p>
      </Drawer>,
    );
    await wait(0);
    expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
    expect(screen.queryByText("Content")).toBeNull();
  });
});
