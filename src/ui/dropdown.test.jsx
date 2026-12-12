/**
 * Kit-only behaviour of the menu adapter (src/ui/dropdown.jsx): keyboard, focus, Escape inside
 * antd overlays, stacking, mounting, tone, reduced motion. Shared behaviour: dropdown.parity.test.jsx.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Button, Drawer } from "antd";
import { Dropdown } from "./dropdown";

const wait = async (ms) => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
};
const menuEl = () => document.querySelector("[data-ps-menu]");
const items = [
  { key: "edit", label: "Edit" },
  { key: "skip", label: "Skipped", disabled: true },
  { type: "divider" },
  { key: "delete", label: "Delete", danger: true },
];
async function mouseOpen(name = "Actions") {
  const el = screen.getByRole("button", { name });
  await act(async () => {
    el.focus();
    fireEvent.click(el, { detail: 1 });
  });
  await wait(100);
}

test("role=menu, trigger exposes aria-haspopup / aria-expanded, menu is not mounted while closed", async () => {
  render(
    <Dropdown trigger={["click"]} menu={{ items }}>
      <Button>Actions</Button>
    </Dropdown>,
  );
  const trigger = screen.getByRole("button", { name: "Actions" });
  expect(trigger).toHaveAttribute("aria-haspopup", "menu");
  expect(trigger).toHaveAttribute("aria-expanded", "false");
  expect(menuEl()).toBeNull();
  await mouseOpen();
  expect(screen.getByRole("menu")).toBeInTheDocument();
  expect(trigger).toHaveAttribute("aria-expanded", "true");
  expect(screen.getAllByRole("menuitem").map((el) => el.textContent)).toEqual([
    "Edit",
    "Skipped",
    "Delete",
  ]);
});

test("keyboard: Enter on the trigger focuses the first item; arrows skip disabled items; Enter selects", async () => {
  const onClick = jest.fn();
  render(
    <Dropdown trigger={["click"]} menu={{ items, onClick }}>
      <Button>Actions</Button>
    </Dropdown>,
  );
  const trigger = screen.getByRole("button", { name: "Actions" });
  await act(async () => {
    trigger.focus();
    fireEvent.click(trigger, { detail: 0 }); // what a browser sends for Enter / Space on a button
  });
  await wait(100);
  expect(document.activeElement).toHaveTextContent("Edit");
  await act(async () =>
    fireEvent.keyDown(document.activeElement, { key: "ArrowDown" }),
  );
  await wait(20);
  expect(document.activeElement).toHaveTextContent("Delete");
  await act(async () =>
    fireEvent.keyDown(document.activeElement, { key: "Enter" }),
  );
  await wait(100);
  expect(onClick).toHaveBeenCalledWith(
    expect.objectContaining({ key: "delete" }),
  );
  expect(menuEl()).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

test("focus returns to the trigger after Escape and after choosing an item, not after an outside click", async () => {
  render(
    <>
      <Dropdown trigger={["click"]} menu={{ items }}>
        <Button>Actions</Button>
      </Dropdown>
      <input aria-label="elsewhere" />
    </>,
  );
  const trigger = screen.getByRole("button", { name: "Actions" });
  await mouseOpen();
  await act(async () =>
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" }),
  );
  await wait(50);
  expect(menuEl()).toBeNull();
  expect(document.activeElement).toBe(trigger);

  await mouseOpen();
  await act(async () =>
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit" })),
  );
  await wait(50);
  expect(document.activeElement).toBe(trigger);

  await mouseOpen();
  const input = screen.getByRole("textbox", { name: "elsewhere" });
  await act(async () => {
    fireEvent.pointerDown(input);
    input.focus();
  });
  await wait(50);
  expect(menuEl()).toBeNull();
  expect(document.activeElement).toBe(input);
});

test("an item that opens something focusable keeps its focus (no restore to the trigger)", async () => {
  function Page() {
    const [shown, setShown] = React.useState(false);
    const inputRef = React.useRef(null);
    React.useEffect(() => {
      if (shown) inputRef.current.focus();
    }, [shown]);
    return (
      <>
        <Dropdown
          trigger={["click"]}
          menu={{
            items: [
              { key: "edit", label: "Edit", onClick: () => setShown(true) },
            ],
          }}
        >
          <Button>Actions</Button>
        </Dropdown>
        {shown ? <input ref={inputRef} aria-label="editor" /> : null}
      </>
    );
  }
  render(<Page />);
  await mouseOpen();
  await act(async () =>
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit" })),
  );
  await wait(50);
  expect(document.activeElement).toBe(
    screen.getByRole("textbox", { name: "editor" }),
  );
});

test("Escape inside an antd Drawer closes only the menu", async () => {
  const onClose = jest.fn();
  render(
    <Drawer open onClose={onClose} title="Ledger">
      <Dropdown trigger={["click"]} menu={{ items }}>
        <Button>Actions</Button>
      </Dropdown>
    </Drawer>,
  );
  await mouseOpen();
  await act(async () =>
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape", keyCode: 27 }),
  );
  await wait(50);
  expect(menuEl()).toBeNull();
  expect(onClose).not.toHaveBeenCalled();
});

test("danger and disabled items are marked; disabled items keep pointer events", async () => {
  render(
    <Dropdown trigger={["click"]} menu={{ items }}>
      <Button>Actions</Button>
    </Dropdown>,
  );
  await mouseOpen();
  const del = screen.getByRole("menuitem", { name: "Delete" });
  expect(del).toHaveAttribute("data-tone", "danger");
  expect(del.getAttribute("class")).toContain("tw-text-danger");
  const skip = screen.getByRole("menuitem", { name: "Skipped" });
  expect(skip).toHaveAttribute("aria-disabled", "true");
  expect(skip.getAttribute("class")).not.toContain("pointer-events-none");
});

test("z-index 1050 at page level and 50 above the layer it opens from", async () => {
  render(
    <>
      <Dropdown trigger={["click"]} menu={{ items }}>
        <Button>Actions</Button>
      </Dropdown>
      <div style={{ position: "relative", zIndex: 1200 }}>
        <Dropdown trigger={["click"]} menu={{ items }}>
          <Button>Nested</Button>
        </Dropdown>
      </div>
    </>,
  );
  await mouseOpen();
  expect(Number(menuEl().style.zIndex)).toBe(1050);
  await act(async () =>
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" }),
  );
  await wait(50);
  await mouseOpen("Nested");
  expect(Number(menuEl().style.zIndex)).toBe(1250);
});

test("placement maps to a side; bottomLeft by default", async () => {
  render(
    <>
      <Dropdown trigger={["click"]} menu={{ items }}>
        <Button>Actions</Button>
      </Dropdown>
      <Dropdown trigger={["click"]} placement="bottomRight" menu={{ items }}>
        <Button>Right</Button>
      </Dropdown>
    </>,
  );
  await mouseOpen();
  expect(menuEl().getAttribute("data-side")).toBe("bottom");
  expect(menuEl().getAttribute("data-align")).toBe("start");
  await act(async () =>
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" }),
  );
  await wait(50);
  await mouseOpen("Right");
  expect(menuEl().getAttribute("data-align")).toBe("end");
});

test("hover-opened menu does not take focus", async () => {
  render(
    <Dropdown menu={{ items }}>
      <Button>Hover me</Button>
    </Dropdown>,
  );
  const trigger = screen.getByRole("button", { name: "Hover me" });
  await act(async () => trigger.focus());
  await act(async () => fireEvent.mouseEnter(trigger));
  await wait(300);
  expect(menuEl()).not.toBeNull();
  expect(document.activeElement).toBe(trigger);
});

describe("motion", () => {
  test("the entry fade switches off under Reduce motion", async () => {
    render(
      <Dropdown trigger={["click"]} menu={{ items }}>
        <Button>Actions</Button>
      </Dropdown>,
    );
    await mouseOpen();
    const panel = menuEl().firstElementChild;
    expect(panel.getAttribute("class")).toContain("tw-animate-overlay-in");
    expect(panel.getAttribute("class")).toContain(
      "motion-reduce:tw-animate-none",
    );
  });

  test.each([
    ["animations running (Reduce motion off)", "ps-overlay-in"],
    ["animations off (Reduce motion on)", "none"],
  ])(
    "closing never waits on animation with %s",
    async (_label, animationName) => {
      const real = window.getComputedStyle;
      jest
        .spyOn(window, "getComputedStyle")
        .mockImplementation((el, pseudo) => {
          const style = real(el, pseudo);
          return new Proxy(style, {
            get: (target, prop) =>
              prop === "animationName"
                ? animationName
                : Reflect.get(target, prop),
          });
        });
      render(
        <Dropdown trigger={["click"]} menu={{ items }}>
          <Button>Actions</Button>
        </Dropdown>,
      );
      await mouseOpen();
      expect(menuEl()).not.toBeNull();
      await act(async () =>
        fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" }),
      );
      expect(menuEl()).toBeNull();
      window.getComputedStyle.mockRestore();
    },
  );
});

describe("custom-content panel (popupRender / dropdownRender)", () => {
  const panelEl = () => document.querySelector("[data-ps-dropdown-panel]");
  function Panel(props) {
    return (
      <Dropdown
        trigger={["click"]}
        overlayStyle={{ width: 300, padding: "0px" }}
        popupRender={() => (
          <div>
            <input aria-label="first" />
            <input aria-label="second" />
          </div>
        )}
        {...props}
      >
        <Button>Filter</Button>
      </Dropdown>
    );
  }

  test("not mounted before first open; stays mounted (hidden) after closing; overlayStyle applies", async () => {
    render(<Panel />);
    expect(panelEl()).toBeNull();
    await mouseOpen("Filter");
    expect(panelEl()).not.toBeNull();
    expect(panelEl().firstElementChild.style.width).toBe("300px");
    expect(screen.getByRole("button", { name: "Filter" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await act(async () =>
      fireEvent.keyDown(screen.getByRole("textbox", { name: "first" }), {
        key: "Escape",
      }),
    );
    await wait(50);
    expect(panelEl()).not.toBeNull();
    expect(panelEl().style.display).toBe("none");
    expect(panelEl().getAttribute("data-state")).toBe("closed");
  });

  test("keyboard open moves focus to the first control; Escape returns it to the trigger", async () => {
    render(<Panel />);
    const trigger = screen.getByRole("button", { name: "Filter" });
    await act(async () => {
      trigger.focus();
      fireEvent.click(trigger, { detail: 0 });
    });
    await wait(100);
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "first" }),
    );
    await act(async () =>
      fireEvent.keyDown(document.activeElement, { key: "Escape" }),
    );
    await wait(50);
    expect(panelEl().style.display).toBe("none");
    expect(document.activeElement).toBe(trigger);
  });

  test("mouse open leaves focus alone; Tab on the trigger moves into the panel", async () => {
    render(<Panel />);
    const trigger = screen.getByRole("button", { name: "Filter" });
    await mouseOpen("Filter");
    expect(document.activeElement).toBe(trigger);
    await act(async () => fireEvent.keyDown(trigger, { key: "Tab" }));
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "first" }),
    );
  });

  test("Escape inside an antd Drawer closes only the panel", async () => {
    const onClose = jest.fn();
    render(
      <Drawer open onClose={onClose} title="Batch">
        <Panel />
      </Drawer>,
    );
    await mouseOpen("Filter");
    await act(async () =>
      fireEvent.keyDown(screen.getByRole("textbox", { name: "first" }), {
        key: "Escape",
        keyCode: 27,
      }),
    );
    await wait(50);
    expect(panelEl().style.display).toBe("none");
    expect(onClose).not.toHaveBeenCalled();
    // and from the trigger
    await mouseOpen("Filter");
    await act(async () =>
      fireEvent.keyDown(screen.getByRole("button", { name: "Filter" }), {
        key: "Escape",
        keyCode: 27,
      }),
    );
    await wait(50);
    expect(panelEl().style.display).toBe("none");
    expect(onClose).not.toHaveBeenCalled();
  });

  test("Escape on an expanded control inside (open antd Select) is left to that control", async () => {
    render(
      <Dropdown
        trigger={["click"]}
        popupRender={() => (
          <div>
            <input
              aria-label="combo"
              aria-expanded="true"
              role="combobox"
              aria-controls="x"
            />
          </div>
        )}
      >
        <Button>Filter</Button>
      </Dropdown>,
    );
    await mouseOpen("Filter");
    await act(async () =>
      fireEvent.keyDown(screen.getByRole("combobox", { name: "combo" }), {
        key: "Escape",
      }),
    );
    await wait(50);
    expect(panelEl().style.display).not.toBe("none");
  });

  test("z-index 1050 at page level and 50 above the layer it opens from", async () => {
    render(
      <div style={{ position: "relative", zIndex: 1200 }}>
        <Panel />
      </div>,
    );
    await mouseOpen("Filter");
    expect(Number(panelEl().style.zIndex)).toBe(1250);
  });

  test("motion: entry fade with a Reduce motion opt-out (legacy-portal box)", async () => {
    render(<Panel />);
    await mouseOpen("Filter");
    const box = panelEl().firstElementChild;
    expect(box).toHaveClass("ps-legacy-panel");
    const css = require("fs").readFileSync(
      require("path").join(__dirname, "styles", "tailwind.css"),
      "utf8",
    );
    expect(css).toMatch(
      /\[data-ps-dropdown-panel\] > \.ps-legacy-panel \{[^}]*animation: ps-legacy-overlay-in/,
    );
    const reduce = css.match(
      /@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\}\s*\}/,
    );
    expect(reduce && reduce[1]).toMatch(
      /\[data-ps-dropdown-panel\] > \.ps-legacy-panel[\s\S]*animation: none/,
    );
  });

  test("legacy content renders outside the kit .ps-ui scope (lists, margins, antd controls keep their look)", async () => {
    render(
      <Dropdown
        trigger={["click"]}
        popupRender={() => (
          <ul style={{ paddingLeft: 18 }}>
            <li>Legacy bullet</li>
          </ul>
        )}
      >
        <button type="button">Legacy</button>
      </Dropdown>,
    );
    await mouseOpen("Legacy");
    const li = screen.getByText("Legacy bullet");
    expect(li.closest(".ps-ui")).toBeNull();
    expect(li.closest("[data-ps-legacy-portal]")).not.toBeNull();
  });
});

describe("viewport edge (antd autoAdjustOverflow): flips to the trigger's other edge", () => {
  // jsdom has no layout: place the trigger by hand and give overlays a width.
  const rect = (x, w) => ({ x, y: 10, left: x, right: x + w, top: 10, bottom: 42, width: w, height: 32, toJSON() {} });
  let rectSpy;
  let widthSpy;
  beforeEach(() => {
    const original = Element.prototype.getBoundingClientRect;
    rectSpy = jest.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function () {
      if (this.textContent === "Edge") return rect(window.innerWidth - 70, 60);
      if (this.textContent === "Middle") return rect(100, 60);
      return original.call(this);
    });
    widthSpy = jest.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(216);
  });
  afterEach(() => {
    rectSpy.mockRestore();
    widthSpy.mockRestore();
  });

  test("action menu by the right edge opens end-aligned; elsewhere start-aligned", async () => {
    render(
      <>
        <Dropdown trigger={["click"]} menu={{ items }}>
          <Button>Edge</Button>
        </Dropdown>
        <Dropdown trigger={["click"]} menu={{ items }}>
          <Button>Middle</Button>
        </Dropdown>
      </>,
    );
    await mouseOpen("Edge");
    expect(menuEl().getAttribute("data-align")).toBe("end");
    await act(async () => fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" }));
    await wait(50);
    await mouseOpen("Middle");
    expect(menuEl().getAttribute("data-align")).toBe("start");
  });

  test("custom panel by the right edge opens end-aligned", async () => {
    render(
      <Dropdown trigger={["click"]} popupRender={() => <div>panel body</div>}>
        <Button>Edge</Button>
      </Dropdown>,
    );
    await mouseOpen("Edge");
    expect(
      document.querySelector("[data-ps-dropdown-panel]").getAttribute("data-align"),
    ).toBe("end");
  });
});

test("trigger keeps its own class and gets ps-dropdown-trigger (antd's 12px ▾ icon rule)", () => {
  render(
    <>
      <Dropdown trigger={["click"]} menu={{ items }}>
        <Button className="me-1 gray-btn">Actions</Button>
      </Dropdown>
      <Dropdown trigger={["click"]} popupRender={() => <div />}>
        <Button className="transparent-bg">Columns</Button>
      </Dropdown>
    </>,
  );
  const actions = screen.getByRole("button", { name: "Actions" });
  expect(actions.className).toMatch(/\bme-1\b/);
  expect(actions.className).toMatch(/\bgray-btn\b/);
  expect(actions.className).toMatch(/\bps-dropdown-trigger\b/);
  expect(screen.getByRole("button", { name: "Columns" }).className).toMatch(
    /\btransparent-bg\b.*\bps-dropdown-trigger\b/,
  );
});
