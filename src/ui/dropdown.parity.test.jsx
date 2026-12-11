/**
 * Parity tests for action-menu dropdowns: written against Ant Design's <Dropdown menu={...}>
 * first, then run unchanged against the kit adapter (src/ui/dropdown.jsx).
 *
 *   DROPDOWN_IMPL=antd CI=true npx react-scripts test --watchAll=false src/ui/dropdown.parity
 *   CI=true npx react-scripts test --watchAll=false src/ui/dropdown.parity      (kit, default)
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Button } from "antd";
import { Tooltip } from "./tooltip";

const IMPL = process.env.DROPDOWN_IMPL === "antd" ? "antd" : "kit";
const Dropdown =
  IMPL === "antd" ? require("antd").Dropdown : require("./dropdown").Dropdown;

const wait = async (ms) => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
};
// antd keeps a closed menu in the DOM (hidden); the kit unmounts it.
const visibleMenu = () =>
  [...document.querySelectorAll("[role=menu]")].find(
    (el) => !el.closest(".ant-dropdown-hidden") && !el.closest("[hidden]"),
  ) || null;
const item = (name) =>
  [...visibleMenu().querySelectorAll("[role=menuitem]")].find(
    (el) => el.textContent.trim() === name,
  );
const click = async (el) => {
  await act(async () => {
    fireEvent.pointerDown(el);
    fireEvent.mouseDown(el);
    fireEvent.pointerUp(el);
    fireEvent.mouseUp(el);
    fireEvent.click(el);
  });
  await wait(50);
};
const openMenu = async (name = "Actions") => {
  await click(screen.getByRole("button", { name }));
  await wait(250);
};

describe(`dropdown menus (${IMPL})`, () => {
  test("click opens a menu with the items, dividers and icons", async () => {
    render(
      <Dropdown
        trigger={["click"]}
        menu={{
          items: [
            {
              key: "edit",
              label: "Edit",
              icon: <span data-testid="edit-icon">✎</span>,
            },
            { type: "divider" },
            { key: "delete", label: "Delete", danger: true },
          ],
        }}
      >
        <Button>Actions</Button>
      </Dropdown>,
    );
    expect(visibleMenu()).toBeNull();
    await openMenu();
    expect(visibleMenu()).not.toBeNull();
    expect(
      [...visibleMenu().querySelectorAll("[role=menuitem]")].map((el) =>
        el.textContent.trim(),
      ),
    ).toEqual(["✎Edit", "Delete"]);
    expect(visibleMenu().querySelectorAll("[role=separator]").length).toBe(1);
    expect(screen.getByTestId("edit-icon")).toBeInTheDocument();
  });

  test("item click: item.onClick then menu.onClick with { key, keyPath, domEvent }, then the menu closes", async () => {
    const calls = [];
    const onOpenChange = jest.fn();
    render(
      <Dropdown
        trigger={["click"]}
        onOpenChange={onOpenChange}
        menu={{
          items: [
            {
              key: "refund",
              label: "Refund",
              onClick: (info) =>
                calls.push(["item", info.key, info.keyPath, !!info.domEvent]),
            },
          ],
          onClick: (info) => calls.push(["menu", info.key]),
        }}
      >
        <Button>Actions</Button>
      </Dropdown>,
    );
    await openMenu();
    await click(item("Refund"));
    await wait(300);
    expect(calls).toEqual([
      ["item", "refund", ["refund"], true],
      ["menu", "refund"],
    ]);
    expect(visibleMenu()).toBeNull();
    expect(
      onOpenChange.mock.calls.map((c) => [c[0], c[1] && c[1].source]),
    ).toEqual([
      [true, "trigger"],
      [false, "menu"],
    ]);
  });

  test("domEvent.stopPropagation keeps the click from reaching a row handler (HeaderDetails)", async () => {
    const row = jest.fn();
    render(
      // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
      <div onClick={row}>
        <Dropdown
          trigger={["click"]}
          menu={{
            items: [
              {
                key: "assign",
                label: "Assign",
                onClick: (e) => e.domEvent.stopPropagation(),
              },
              { key: "other", label: "Other" },
            ],
          }}
        >
          <Button>Actions</Button>
        </Dropdown>
      </div>,
    );
    await openMenu();
    expect(row).toHaveBeenCalledTimes(1); // the trigger click itself bubbles, as before
    await click(item("Assign"));
    expect(row).toHaveBeenCalledTimes(1);
    await openMenu();
    await click(item("Other"));
    // without stopPropagation the item click reaches the row through the React tree
    expect(row).toHaveBeenCalledTimes(3);
  });

  test("a disabled item does nothing and leaves the menu open", async () => {
    const onClick = jest.fn();
    render(
      <Dropdown
        trigger={["click"]}
        menu={{
          items: [
            { key: "approve", label: "Approve", disabled: true, onClick },
          ],
          onClick,
        }}
      >
        <Button>Actions</Button>
      </Dropdown>,
    );
    await openMenu();
    await click(item("Approve"));
    await wait(300);
    expect(onClick).not.toHaveBeenCalled();
    expect(visibleMenu()).not.toBeNull();
  });

  test("the trigger toggles; an outside click closes; Escape closes", async () => {
    render(
      <>
        <Dropdown
          trigger={["click"]}
          menu={{ items: [{ key: "a", label: "Alpha" }] }}
        >
          <Button>Actions</Button>
        </Dropdown>
        <button type="button">elsewhere</button>
      </>,
    );
    await openMenu();
    expect(visibleMenu()).not.toBeNull();
    await openMenu();
    await wait(300);
    expect(visibleMenu()).toBeNull();
    await openMenu();
    await click(screen.getByRole("button", { name: "elsewhere" }));
    await wait(300);
    expect(visibleMenu()).toBeNull();
    await openMenu();
    await act(async () =>
      fireEvent.keyDown(document.activeElement || document.body, {
        key: "Escape",
        keyCode: 27,
      }),
    );
    await wait(300);
    expect(visibleMenu()).toBeNull();
  });

  test("controlled open / onOpenChange (ledger row actions)", async () => {
    function Ledger() {
      const [openKey, setOpenKey] = React.useState(null);
      return ["r1", "r2"].map((rowKey) => (
        <Dropdown
          key={rowKey}
          open={openKey === rowKey}
          trigger={["click"]}
          onOpenChange={(o) => setOpenKey(o ? rowKey : null)}
          menu={{ items: [{ key: `${rowKey}-x`, label: `Reverse ${rowKey}` }] }}
        >
          <Button>{rowKey}</Button>
        </Dropdown>
      ));
    }
    render(<Ledger />);
    await openMenu("r1");
    expect(visibleMenu().textContent).toContain("Reverse r1");
    await click(item("Reverse r1"));
    await wait(300);
    expect(visibleMenu()).toBeNull();
    await openMenu("r2");
    expect(visibleMenu().textContent).toContain("Reverse r2");
  });

  test("disabled dropdown does not open (export menu while not ready)", async () => {
    render(
      <Dropdown
        disabled
        trigger={["click"]}
        menu={{ items: [{ key: "csv", label: "Export CSV" }] }}
      >
        <Button>Actions</Button>
      </Dropdown>,
    );
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Actions" })),
    );
    await wait(250);
    expect(visibleMenu()).toBeNull();
  });

  test("non-button triggers: an icon span and an svg-like element", async () => {
    const onPrint = jest.fn();
    render(
      <Dropdown
        trigger={["click"]}
        placement="bottomRight"
        menu={{ items: [{ key: "print", label: "Print", onClick: onPrint }] }}
      >
        <span data-testid="kebab">⋯</span>
      </Dropdown>,
    );
    await click(screen.getByTestId("kebab"));
    await wait(250);
    await click(item("Print"));
    expect(onPrint).toHaveBeenCalledTimes(1);
  });

  test("the trigger's own onClick still runs (row menu stops propagation)", async () => {
    const row = jest.fn();
    render(
      // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
      <div onClick={row}>
        <Dropdown
          trigger={["click"]}
          menu={{ items: [{ key: "edit", label: "Edit" }] }}
        >
          <Button onClick={(e) => e.stopPropagation()}>Actions</Button>
        </Dropdown>
      </div>,
    );
    await openMenu();
    expect(visibleMenu()).not.toBeNull();
    expect(row).not.toHaveBeenCalled();
  });

  test("hover trigger (antd default) opens after a short delay and closes after leaving", async () => {
    render(
      <Dropdown menu={{ items: [{ key: "a", label: "Alpha" }] }}>
        <span>Menu</span>
      </Dropdown>,
    );
    await act(async () => fireEvent.mouseEnter(screen.getByText("Menu")));
    await wait(400);
    expect(visibleMenu()).not.toBeNull();
    await act(async () => fireEvent.mouseLeave(screen.getByText("Menu")));
    await wait(500);
    expect(visibleMenu()).toBeNull();
  });

  test("icon-only items with a Tooltip label (batch header menu): tooltip shows on hover, click runs", async () => {
    const onEdit = jest.fn();
    render(
      <Dropdown
        trigger={["click"]}
        menu={{
          items: [
            {
              key: "edit",
              label: (
                <Tooltip title="Edit batch details" placement="left">
                  <span>✎</span>
                </Tooltip>
              ),
              onClick: onEdit,
            },
          ],
        }}
      >
        <Button>Actions</Button>
      </Dropdown>,
    );
    await openMenu();
    await act(async () => fireEvent.mouseEnter(screen.getByText("✎")));
    await wait(300);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Edit batch details");
    await click(item("✎"));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });
});

test(`only event handlers reach the trigger; a Dropdown style prop is ignored (${IMPL})`, async () => {
  render(
    <Dropdown style={{ cursor: "pointer" }} menu={{ items: [{ key: "a", label: "Alpha" }] }}>
      {/* eslint-disable-next-line jsx-a11y/anchor-is-valid */}
      <a style={{ color: "rgb(105, 105, 105)" }}>Title</a>
    </Dropdown>
  );
  expect(screen.getByText("Title").style.color).toBe("rgb(105, 105, 105)");
  expect(screen.getByText("Title").style.cursor).toBe("");
});
