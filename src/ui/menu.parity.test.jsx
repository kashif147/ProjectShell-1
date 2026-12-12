/**
 * Functional parity for the compat Menu inside a custom dropdown panel (phase 2d-3b): run once
 * against antd's Dropdown + Menu (DROPDOWN_IMPL=antd) and once against the kit pair (default).
 * Both are swapped together: an antd Menu in the kit panel, or the reverse, is neither baseline.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Checkbox, Input } from "antd";
import { Dropdown } from "./dropdown";
import { Menu } from "./menu";

jest.mock("./dropdown", () =>
  process.env.DROPDOWN_IMPL === "antd"
    ? { Dropdown: require("antd").Dropdown }
    : jest.requireActual("./dropdown"),
);
jest.mock("./menu", () =>
  process.env.DROPDOWN_IMPL === "antd"
    ? { Menu: require("antd").Menu }
    : jest.requireActual("./menu"),
);

const ANTD = process.env.DROPDOWN_IMPL === "antd";
const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const isOpen = () =>
  [...document.querySelectorAll(".ant-dropdown-menu-root")].some(
    (el) =>
      !el.closest(".ant-dropdown-hidden") &&
      !el.closest('[data-state="closed"]'),
  );

function Harness({ menu, onOpenChange, controlled = false, trigger = ["click"] }) {
  const [open, setOpen] = React.useState(false);
  const extra = controlled
    ? {
        open,
        onOpenChange: (next, info) => {
          if (onOpenChange) onOpenChange(next, info);
          setOpen(next);
        },
      }
    : { onOpenChange };
  return (
    <>
      <Dropdown popupRender={() => menu} trigger={trigger} {...extra}>
        <button type="button">Open</button>
      </Dropdown>
      <button type="button">outside</button>
    </>
  );
}

// rc-menu (antd) also renders a hidden copy of the children to measure them: use the visible one.
const visible = (text) =>
  screen
    .getAllByText(text)
    .find((el) => !el.closest('[aria-hidden="true"]') && !el.closest('[style*="display: none"]'));

async function openIt() {
  await act(async () => fireEvent.click(screen.getByText("Open")));
  await wait(50);
}

describe(`compat Menu in a dropdown panel on ${ANTD ? "antd" : "the kit"}`, () => {
  test("item click: item onClick, menu onClick, then the dropdown closes (source menu)", async () => {
    const onItem = jest.fn();
    const onMenu = jest.fn();
    const onOpenChange = jest.fn();
    const menu = (
      <Menu onClick={onMenu}>
        <Menu.Item key="view" onClick={onItem}>
          View
        </Menu.Item>
        <Menu.Item key="edit">Edit</Menu.Item>
      </Menu>
    );
    render(<Harness menu={menu} onOpenChange={onOpenChange} />);
    await openIt();
    expect(isOpen()).toBe(true);
    await act(async () => fireEvent.click(visible("View")));
    await wait(50);
    expect(onItem).toHaveBeenCalledTimes(1);
    expect(onItem.mock.calls[0][0]).toMatchObject({ key: "view", keyPath: ["view"] });
    expect(onItem.mock.calls[0][0].domEvent).toBeTruthy();
    expect(onMenu).toHaveBeenCalledTimes(1);
    expect(onMenu.mock.calls[0][0]).toMatchObject({ key: "view" });
    expect(onOpenChange).toHaveBeenLastCalledWith(false, { source: "menu" });
    expect(isOpen()).toBe(false);
  });

  test("controlled dropdown: an item click asks the owner to close", async () => {
    const onOpenChange = jest.fn();
    const menu = (
      <Menu>
        <Menu.Item key="a">Alpha</Menu.Item>
      </Menu>
    );
    render(<Harness menu={menu} controlled onOpenChange={onOpenChange} />);
    await openIt();
    expect(onOpenChange).toHaveBeenLastCalledWith(true, { source: "trigger" });
    await act(async () => fireEvent.click(visible("Alpha")));
    await wait(50);
    expect(onOpenChange).toHaveBeenLastCalledWith(false, { source: "menu" });
    expect(isOpen()).toBe(false);
  });

  test("a child that stops propagation keeps it open and skips the item's onClick", async () => {
    const onItem = jest.fn();
    const onInner = jest.fn();
    const menu = (
      <Menu>
        <Menu.Item key="tr" onClick={onItem}>
          <div
            onClick={(e) => {
              e.stopPropagation();
              onInner();
            }}
          >
            Transfer Requests
          </div>
        </Menu.Item>
      </Menu>
    );
    render(<Harness menu={menu} />);
    await openIt();
    await act(async () => fireEvent.click(visible("Transfer Requests")));
    await wait(50);
    expect(onInner).toHaveBeenCalledTimes(1);
    expect(onItem).not.toHaveBeenCalled();
    expect(isOpen()).toBe(true);
  });

  test("e.domEvent.stopPropagation() inside the item's onClick still closes it", async () => {
    const onItem = jest.fn((e) => e.domEvent.stopPropagation());
    const menu = (
      <Menu>
        <Menu.Item key="undo" onClick={onItem}>
          Undo Cancel
        </Menu.Item>
      </Menu>
    );
    render(<Harness menu={menu} />);
    await openIt();
    await act(async () => fireEvent.click(visible("Undo Cancel")));
    await wait(50);
    expect(onItem).toHaveBeenCalledTimes(1);
    expect(isOpen()).toBe(false);
  });

  test("disabled item: no call, stays open", async () => {
    const onItem = jest.fn();
    const onMenu = jest.fn();
    const menu = (
      <Menu onClick={onMenu}>
        <Menu.Item key="d" disabled onClick={onItem}>
          Locked
        </Menu.Item>
      </Menu>
    );
    render(<Harness menu={menu} />);
    await openIt();
    await act(async () => fireEvent.click(visible("Locked")));
    await wait(50);
    expect(onItem).not.toHaveBeenCalled();
    expect(onMenu).not.toHaveBeenCalled();
    expect(isOpen()).toBe(true);
  });

  test("content outside items (group body, plain div) never closes it", async () => {
    const onChange = jest.fn();
    const menu = (
      <Menu className="filter-dropdown-menu" style={{ padding: "16px" }}>
        <Menu.ItemGroup title="Filters (Profile)">
          <Checkbox onChange={onChange}>Email</Checkbox>
          <button type="button">Reset group</button>
        </Menu.ItemGroup>
        <div>
          <button type="button">Apply</button>
        </div>
        <Menu.Divider className="my-3" />
      </Menu>
    );
    render(<Harness menu={menu} />);
    await openIt();
    await act(async () => fireEvent.click(visible("Email")));
    await act(async () => fireEvent.click(visible("Reset group")));
    await act(async () => fireEvent.click(visible("Apply")));
    await wait(50);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(isOpen()).toBe(true);
    // Same class hooks as antd for the app's existing CSS.
    const root = document.querySelector(".ant-dropdown-menu-root");
    expect(root.classList.contains("filter-dropdown-menu")).toBe(true);
    expect(root.classList.contains("ant-dropdown-menu-vertical")).toBe(true);
    expect(root.style.padding).toBe("16px");
    expect(
      document.querySelector(".ant-dropdown-menu-item-group-title").textContent,
    ).toBe("Filters (Profile)");
    expect(
      document.querySelector(".ant-dropdown-menu-item-group-list"),
    ).not.toBeNull();
    const divider = document.querySelector(".ant-dropdown-menu-item-divider");
    expect(divider.classList.contains("my-3")).toBe(true);
  });

  test("items markup: item, only-child, icon, title-content, danger and disabled classes", async () => {
    const menu = (
      <Menu
        items={[
          { key: "csv", label: "Export as CSV", icon: <span className="my-icon">i</span> },
          { key: "plain", label: "Plain" },
          { type: "divider" },
          { key: "del", label: "Delete", danger: true },
          { key: "off", label: "Off", disabled: true },
        ]}
      />
    );
    render(<Harness menu={menu} />);
    await openIt();
    const items = [...document.querySelectorAll("li.ant-dropdown-menu-item")];
    expect(items.map((li) => li.textContent)).toEqual([
      "iExport as CSV",
      "Plain",
      "Delete",
      "Off",
    ]);
    expect(items.every((li) => li.getAttribute("role") === "menuitem")).toBe(true);
    expect(items[0].querySelector(".my-icon.ant-dropdown-menu-item-icon")).not.toBeNull();
    expect(items[0].classList.contains("ant-dropdown-menu-item-only-child")).toBe(false);
    expect(items[1].classList.contains("ant-dropdown-menu-item-only-child")).toBe(true);
    expect(items[1].querySelector(".ant-dropdown-menu-title-content").textContent).toBe("Plain");
    expect(items[2].classList.contains("ant-dropdown-menu-item-danger")).toBe(true);
    expect(items[3].classList.contains("ant-dropdown-menu-item-disabled")).toBe(true);
    expect(items[3].getAttribute("aria-disabled")).toBe("true");
  });

  test("keys from fragments and mapped arrays reach onClick", async () => {
    const onMenu = jest.fn();
    const keys = ["Export PDF", "Export CSV"];
    const menu = (
      <Menu onClick={onMenu}>
        <>
          {keys.map((k) => (
            <Menu.Item key={k}>{k}</Menu.Item>
          ))}
        </>
      </Menu>
    );
    render(<Harness menu={menu} />);
    await openIt();
    await act(async () => fireEvent.click(visible("Export CSV")));
    expect(onMenu.mock.calls[0][0].key).toBe("Export CSV");
  });

  test("typing in a search box inside an item keeps it open; Enter takes the item's click path", async () => {
    const onItem = jest.fn();
    const onSearch = jest.fn();
    const menu = (
      <Menu>
        <Menu.Item key="search" onClick={onItem}>
          <Input
            placeholder="Search filters..."
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => onSearch(e.target.value)}
          />
        </Menu.Item>
      </Menu>
    );
    render(<Harness menu={menu} />);
    await openIt();
    const input = screen.getByPlaceholderText("Search filters...");
    await act(async () => fireEvent.click(input));
    await act(async () => fireEvent.change(input, { target: { value: "em a" } }));
    await act(async () => fireEvent.keyDown(input, { key: " ", code: "Space", keyCode: 32, which: 32 }));
    await wait(50);
    expect(onSearch).toHaveBeenLastCalledWith("em a");
    expect(isOpen()).toBe(true);
    await act(async () => fireEvent.keyDown(input, { key: "Enter", code: "Enter", keyCode: 13, which: 13 }));
    await wait(50);
    expect(onItem).toHaveBeenCalledTimes(1);
    expect(isOpen()).toBe(false);
  });

  test("Enter in a search box inside a disabled item also closes it (rc-menu has no disabled check on Enter)", async () => {
    const menu = (
      <Menu>
        <Menu.Item key="search" disabled>
          <Input placeholder="Search columns..." onClick={(e) => e.stopPropagation()} />
        </Menu.Item>
        <Menu.Item key="a">Alpha</Menu.Item>
      </Menu>
    );
    render(<Harness menu={menu} />);
    await openIt();
    const input = screen
      .getAllByPlaceholderText("Search columns...")
      .find((el) => !el.closest('[aria-hidden="true"]') && !el.closest('[style*="display: none"]'));
    await act(async () => fireEvent.click(input));
    await wait(30);
    expect(isOpen()).toBe(true);
    await act(async () =>
      fireEvent.keyDown(input, { key: "Enter", code: "Enter", keyCode: 13, which: 13 }),
    );
    await wait(50);
    expect(isOpen()).toBe(false);
  });

  test("arrow / Home / End keys in a text box inside the menu: antd swallows them, the kit leaves them to the input", async () => {
    const menu = (
      <Menu>
        <Menu.Item key="search">
          <Input placeholder="in item" onClick={(e) => e.stopPropagation()} />
        </Menu.Item>
        <div>
          <Input placeholder="plain" />
        </div>
      </Menu>
    );
    render(<Harness menu={menu} />);
    await openIt();
    for (const ph of ["in item", "plain"]) {
      const input = screen
        .getAllByPlaceholderText(ph)
        .find((el) => !el.closest('[aria-hidden="true"]') && !el.closest('[style*="display: none"]'));
      for (const [key, keyCode] of [["ArrowLeft", 37], ["ArrowRight", 39], ["ArrowUp", 38], ["ArrowDown", 40], ["Home", 36], ["End", 35]]) {
        const notPrevented = fireEvent.keyDown(input, { key, keyCode, which: keyCode });
        // Deliberate kit difference (caret keys work in filter / search boxes); antd's baseline kept here.
        expect(notPrevented).toBe(!ANTD);
      }
    }
    expect(isOpen()).toBe(true);
  });

  test("hover-opened panel: item click closes it", async () => {
    const onItem = jest.fn();
    const menu = (
      <Menu>
        <Menu.Item key="view" onClick={onItem}>
          View
        </Menu.Item>
      </Menu>
    );
    render(<Harness menu={menu} trigger={["hover"]} />);
    await act(async () => fireEvent.mouseEnter(screen.getByText("Open")));
    await wait(300);
    expect(isOpen()).toBe(true);
    await act(async () => fireEvent.click(visible("View")));
    await wait(300);
    expect(onItem).toHaveBeenCalledTimes(1);
    expect(isOpen()).toBe(false);
  });
});
