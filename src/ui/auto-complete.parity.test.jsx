/**
 * Parity tests for AutoComplete: written against Ant Design 5.29 (rc-select 14.16, "combobox"
 * mode) first, then run unchanged against the kit AutoComplete (src/ui/auto-complete.jsx).
 *
 *   AUTOCOMPLETE_IMPL=antd CI=true npx react-scripts test --watchAll=false src/ui/auto-complete.parity
 *   CI=true npx react-scripts test --watchAll=false src/ui/auto-complete.parity      (kit, default)
 *
 * The shape is MemberSearch's (the only user): a custom input child (antd-API Input with prefix,
 * suffix and its own onKeyDown), `options` [{ value, label, ...extra }], filterOption={false},
 * notFoundContent={null}, defaultActiveFirstOption={false}, backfill={false}; controlled and
 * uncontrolled value. Pinned: onChange / onSelect arguments and order, when the list opens and
 * closes, keys (and which keys a child that stops propagation keeps from the list), Escape inside
 * a container, clicks on a control inside an option, focus.
 */
import React from "react";
import { act, fireEvent, render } from "@testing-library/react";

const IMPL = process.env.AUTOCOMPLETE_IMPL === "antd" ? "antd" : "kit";
const ANTD = IMPL === "antd";
const AutoComplete = ANTD ? require("antd").AutoComplete : require("./auto-complete").AutoComplete;
const Input = ANTD ? require("antd").Input : require("./input").Input;

beforeAll(() => {
  if (!window.matchMedia) {
    window.matchMedia = (query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    });
  }
});

const K = ANTD
  ? { option: ".ant-select-item-option", active: ".ant-select-item-option-active", openList: ".ant-select-dropdown:not(.ant-select-dropdown-hidden)" }
  : { option: ".ps-autocomplete__option", active: ".ps-select__option--active", openList: ".ps-autocomplete__popup" };

const keyCodes = { ArrowDown: 40, ArrowUp: 38, Enter: 13, Escape: 27, Tab: 9 };
const input = (c) => c.querySelector("input");
const options = () => [...document.querySelectorAll(K.option)];
const optionTexts = () => options().map((o) => o.textContent);
const activeText = () => document.querySelector(K.active)?.textContent ?? null;
const isOpen = () => !!document.querySelector(K.openList) && options().length > 0;
const type = (c, text) => fireEvent.change(input(c), { target: { value: text } });
const key = (c, k) => fireEvent.keyDown(input(c), { key: k, code: k, which: keyCodes[k], keyCode: keyCodes[k] });
const pick = (text) => {
  const o = options().find((x) => x.textContent === text);
  if (!o) throw new Error(`no option "${text}" in [${optionTexts().join(", ")}]`);
  fireEvent.click(o);
};

const OPTS = [
  { value: "v-ann", label: "Ann Example", memberId: "m1" },
  { value: "v-bob", label: "Bob Example", memberId: "m2" },
  { value: "v-cat", label: "Cat Example", memberId: "m3" },
];

function Host({ log, controlled = true, initial = "", opts = OPTS, childKeyDown, onOuterKeyDown }) {
  const [value, setValue] = React.useState(initial);
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div data-testid="outer" onKeyDown={onOuterKeyDown}>
      <AutoComplete
        style={{ width: "100%" }}
        options={opts}
        value={controlled ? value : undefined}
        onChange={(v, option) => {
          log.push(["change", v, option && option.memberId]);
          if (controlled) setValue(v);
        }}
        onSelect={(v, option) => log.push(["select", v, option && option.memberId])}
        filterOption={false}
        notFoundContent={null}
        defaultActiveFirstOption={false}
        backfill={false}
        popupMatchSelectWidth={false}
      >
        <Input placeholder="Search" onKeyDown={childKeyDown} prefix={<span>P</span>} />
      </AutoComplete>
    </div>
  );
}

const flush = (ms = 0) => act(() => new Promise((r) => setTimeout(r, ms)));
const leave = async (c) => {
  fireEvent.blur(input(c));
  await flush(50); // antd closes the list just after the blur
};

afterEach(() => {
  document.body.innerHTML = "";
});

describe(`AutoComplete parity (${IMPL})`, () => {
  test("typing calls onChange with the text and opens the list", async () => {
    const log = [];
    const { container } = render(<Host log={log} />);
    expect(isOpen()).toBe(false);
    type(container, "a");
    type(container, "ab");
    await flush();
    expect(log).toEqual([
      ["change", "a", undefined],
      ["change", "ab", undefined],
    ]);
    expect(input(container).value).toBe("ab");
    expect(isOpen()).toBe(true);
    expect(optionTexts()).toEqual(["Ann Example", "Bob Example", "Cat Example"]);
  });

  test("an option click calls onChange(value, option) then onSelect(value, option) and closes", async () => {
    const log = [];
    const { container } = render(<Host log={log} />);
    type(container, "ex");
    await flush();
    log.length = 0;
    pick("Bob Example");
    await flush();
    expect(log).toEqual([
      ["change", "v-bob", "m2"],
      ["select", "v-bob", "m2"],
    ]);
    expect(input(container).value).toBe("v-bob");
    expect(isOpen()).toBe(false);
  });

  test("uncontrolled: the picked value becomes the text", async () => {
    const log = [];
    const { container } = render(<Host log={log} controlled={false} />);
    type(container, "ex");
    await flush();
    pick("Cat Example");
    await flush();
    expect(input(container).value).toBe("v-cat");
  });

  test("leaving the field keeps the text and closes the list; mouse down reopens it", async () => {
    const log = [];
    const { container } = render(<Host log={log} />);
    input(container).focus();
    type(container, "ex");
    await flush();
    expect(isOpen()).toBe(true);
    await leave(container);
    expect(isOpen()).toBe(false);
    expect(input(container).value).toBe("ex");
    log.length = 0;
    fireEvent.mouseDown(input(container));
    await flush();
    expect(isOpen()).toBe(true);
    expect(log).toEqual([]);
  });

  test("no option is active at first; ArrowDown moves; Enter picks the active option", async () => {
    const log = [];
    const { container } = render(<Host log={log} />);
    type(container, "ex");
    await flush();
    expect(activeText()).toBe(null);
    key(container, "ArrowDown");
    await flush();
    expect(activeText()).toBe("Ann Example");
    key(container, "ArrowDown");
    await flush();
    expect(activeText()).toBe("Bob Example");
    log.length = 0;
    key(container, "Enter");
    await flush();
    expect(log).toEqual([
      ["change", "v-bob", "m2"],
      ["select", "v-bob", "m2"],
    ]);
    expect(isOpen()).toBe(false);
  });

  test("ArrowUp from none goes to the option before the last (rc-select); moving wraps", async () => {
    const log = [];
    const { container } = render(<Host log={log} />);
    type(container, "ex");
    await flush();
    key(container, "ArrowUp");
    await flush();
    expect(activeText()).toBe("Bob Example");
    key(container, "ArrowUp");
    key(container, "ArrowUp");
    await flush();
    expect(activeText()).toBe("Cat Example");
    key(container, "ArrowDown");
    await flush();
    expect(activeText()).toBe("Ann Example");
  });

  test("Enter with no active option closes the list without a pick", async () => {
    const log = [];
    const { container } = render(<Host log={log} />);
    type(container, "ex");
    await flush();
    log.length = 0;
    key(container, "Enter");
    await flush();
    expect(log).toEqual([]);
    expect(isOpen()).toBe(false);
  });

  test("the child's onKeyDown runs first; a key it stops never reaches the list", async () => {
    const log = [];
    const childKeyDown = (e) => {
      log.push(["child", e.key]);
      if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const { container } = render(<Host log={log} childKeyDown={childKeyDown} />);
    type(container, "ex");
    await flush();
    key(container, "ArrowDown");
    key(container, "ArrowDown");
    await flush();
    log.length = 0;
    key(container, "Enter");
    await flush();
    expect(log).toEqual([["child", "Enter"]]);
    expect(isOpen()).toBe(true);
    expect(activeText()).toBe("Bob Example");
  });

  test("Escape closes an open list and stops there; with the list closed it bubbles on", async () => {
    const log = [];
    const outer = [];
    const { container } = render(<Host log={log} onOuterKeyDown={(e) => outer.push(e.key)} />);
    type(container, "ex");
    await flush();
    key(container, "Escape");
    await flush();
    expect(isOpen()).toBe(false);
    expect(outer).toEqual([]);
    expect(input(container).value).toBe("ex");
    key(container, "Escape");
    await flush();
    expect(outer).toEqual(["Escape"]);
  });

  test("most keys in the field reopen the list, even one the field's own handler stops; Tab does not", async () => {
    const log = [];
    const childKeyDown = (e) => {
      if (e.key === "Enter") e.stopPropagation();
    };
    const { container } = render(<Host log={log} childKeyDown={childKeyDown} />);
    const reopenWith = async (k, code) => {
      act(() => input(container).focus());
      type(container, "ex");
      await flush();
      await leave(container);
      act(() => input(container).focus());
      fireEvent.focus(input(container));
      fireEvent.keyDown(input(container), { key: k, code: k, which: code, keyCode: code });
      await flush(50);
      return isOpen();
    };
    expect(await reopenWith("ArrowLeft", 37)).toBe(true);
    expect(await reopenWith("ArrowDown", 40)).toBe(true);
    expect(activeText()).toBe(null);
    expect(await reopenWith("Enter", 13)).toBe(true);
    expect(await reopenWith("Tab", 9)).toBe(false);
    expect(await reopenWith("Shift", 16)).toBe(false);
    expect(log.filter((l) => l[0] === "select")).toEqual([]);
  });

  test("no options and notFoundContent null: no list, and Escape goes on to the container", async () => {
    const log = [];
    const outer = [];
    const { container } = render(<Host log={log} opts={[]} onOuterKeyDown={(e) => outer.push(e.key)} />);
    act(() => input(container).focus());
    type(container, "zz");
    await flush();
    expect(document.querySelector(K.openList) && options().length).toBeFalsy();
    expect(input(container).getAttribute("aria-expanded")).toBe("false");
    key(container, "Escape");
    await flush();
    expect(outer).toEqual(["Escape"]);
  });

  test("a disabled option is not picked; options keep their order and labels", async () => {
    const log = [];
    const opts = [{ value: "d", label: "Disabled", disabled: true }, ...OPTS];
    const { container } = render(<Host log={log} opts={opts} />);
    type(container, "ex");
    await flush();
    log.length = 0;
    pick("Disabled");
    await flush();
    expect(log).toEqual([]);
    expect(input(container).value).toBe("ex");
  });

  test("a click a control inside the option stops does not pick; the option row does", async () => {
    const log = [];
    const clicks = [];
    const opts = [
      {
        value: "__no_match__",
        label: (
          <div>
            No member found
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                clicks.push("add");
              }}
            >
              Add
            </button>
          </div>
        ),
        disabled: false,
      },
    ];
    const { container } = render(<Host log={log} opts={opts} />);
    type(container, "zz");
    await flush();
    log.length = 0;
    fireEvent.click(document.querySelector(`${K.option} button`));
    await flush();
    expect(clicks).toEqual(["add"]);
    expect(log).toEqual([]);
    pick("No member foundAdd");
    await flush();
    expect(log).toEqual([
      ["change", "__no_match__", undefined],
      ["select", "__no_match__", undefined],
    ]);
    expect(input(container).value).toBe("__no_match__");
  });

  test("the field is a combobox with autoComplete off; prefix and placeholder kept", async () => {
    const log = [];
    const { container } = render(<Host log={log} />);
    const el = input(container);
    expect(el.getAttribute("role")).toBe("combobox");
    expect(el.getAttribute("autocomplete")).toBe("off");
    expect(el.getAttribute("placeholder")).toBe("Search");
    expect(el.getAttribute("aria-expanded")).toBe("false");
    expect(container.textContent).toContain("P");
    type(container, "ex");
    await flush();
    expect(el.getAttribute("aria-expanded")).toBe("true");
  });
});
