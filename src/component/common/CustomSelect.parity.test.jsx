/**
 * Parity tests for CustomSelect's searchable / clearable branch (Phase 3d-2): written against the
 * antd-backed CustomSelect first, then run unchanged against the kit-backed one.
 *
 *   CI=true npx react-scripts test --watchAll=false src/component/common/CustomSelect.parity      (kit)
 *   CUSTOMSELECT_IMPL=antd CI=true npx react-scripts test ...CustomSelect.parity  (ui/select -> antd)
 *
 * CustomSelect's own contract is what is pinned: the synthetic {target:{name,value}} event, the
 * option object for isObjectValue, keys for isIDs, label values, sortOptions, the label filter,
 * clearing to "", display of raw / object values, the native fallback, focus state, aria wiring,
 * dependent option lists. The native <select> branch is covered in formFields.parity.test.jsx.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import CustomSelect from "./CustomSelect";

const IMPL = process.env.CUSTOMSELECT_IMPL === "antd" ? "antd" : "kit";
// After 3d-2 CustomSelect imports the kit Select; this puts antd's back under it.
// Unconditional: babel-jest hoists jest.mock only to the top of its own block, so a mock inside
// `if (...)` runs after the imports and never applies; the factory reads the switch instead.
jest.mock("../../ui/select", () => {
  if (process.env.CUSTOMSELECT_IMPL !== "antd") return jest.requireActual("../../ui/select");
  const { Select } = jest.requireActual("antd");
  return { __esModule: true, Select, default: Select };
});
// Which Select is really rendered (before 3d-2 CustomSelect imports antd directly).
const usesKit = () => !!document.querySelector(".ps-select");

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

const K = () =>
  usesKit()
    ? {
        control: ".ps-select__control",
        option: ".ps-select__option",
        value: ".ps-select__value",
        placeholder: ".ps-select__placeholder",
        clear: ".ps-select__clear",
        openList: ".ps-select__popup",
        root: ".ps-select",
      }
    : {
        control: ".ant-select-selector",
        option: ".ant-select-item-option",
        value: ".ant-select-selection-item",
        placeholder: ".ant-select-selection-placeholder",
        clear: ".ant-select-clear",
        openList: ".ant-select-dropdown:not(.ant-select-dropdown-hidden)",
        root: ".ant-select",
      };

const OPTIONS = [
  { key: "id-b", label: "bravo" },
  { key: "id-a", label: "Alpha" },
  { key: "id-c", label: "Charlie" },
];

const flush = () => act(async () => {});
const openList = async (c) => {
  await act(async () => fireEvent.mouseDown(c.querySelector(K().control)));
};
const openOptions = () => [...document.querySelectorAll(`${K().openList} ${K().option}`)];
const optionTexts = () => openOptions().map((o) => o.textContent);
const pick = async (text) => {
  const o = openOptions().find((el) => el.textContent === text);
  if (!o) throw new Error(`no option "${text}" in [${optionTexts().join(", ")}]`);
  await act(async () => fireEvent.click(o));
};
const clear = async (c) => {
  await act(async () => fireEvent.mouseDown(c.querySelector(K().clear)));
};
const shown = (c) => {
  const v = c.querySelector(K().value);
  if (v) return v.textContent;
  const p = c.querySelector(K().placeholder);
  return p ? `placeholder:${p.textContent}` : null;
};
const input = (c) => c.querySelector('input[role="combobox"]');
const isOpen = () => !!document.querySelector(K().openList);

// A parent that keeps the emitted value, as the app's forms do (setState from e.target.value).
function Host({ onEvent, initial = "", ...props }) {
  const [v, setV] = React.useState(initial);
  return (
    <CustomSelect
      label="Field"
      name="field"
      options={OPTIONS}
      {...props}
      value={v}
      onChange={(e) => {
        onEvent(e);
        setV(e.target.value);
      }}
    />
  );
}

describe(`CustomSelect parity (${IMPL})`, () => {
  test("the kit is under the searchable branch only when expected", () => {
    const { container } = render(<CustomSelect label="F" name="f" options={OPTIONS} value="" onChange={() => {}} showSearch />);
    // After 3d-2: the kit, unless CUSTOMSELECT_IMPL=antd puts antd back (the switch must apply).
    expect(container.querySelector(IMPL === "kit" ? ".ps-select" : ".ant-select")).not.toBeNull();
    expect(container.querySelector(IMPL === "kit" ? ".ant-select" : ".ps-select")).toBeNull();
  });

  test("pick sends exactly {target:{name, value: label}}, once", async () => {
    const events = [];
    const { container } = render(<Host onEvent={(e) => events.push(e)} showSearch />);
    await openList(container);
    await pick("Charlie");
    expect(events).toHaveLength(1);
    expect(events[0]).toEqual({ target: { name: "field", value: "Charlie" } });
    expect(shown(container)).toBe("Charlie");
    expect(isOpen()).toBe(false);
  });

  test("without a name the event's name is 'Select'", async () => {
    const events = [];
    const { container } = render(
      <CustomSelect label="F" options={OPTIONS} value="" onChange={(e) => events.push(e)} />,
    );
    await openList(container);
    await pick("Alpha");
    expect(events[0]).toEqual({ target: { name: "Select", value: "Alpha" } });
  });

  test("clearable without search still opens on click and picks (no typing)", async () => {
    const events = [];
    const { container } = render(<Host onEvent={(e) => events.push(e)} />);
    expect(input(container).readOnly).toBe(true);
    await openList(container);
    expect(optionTexts()).toEqual(["bravo", "Alpha", "Charlie"]);
    await pick("bravo");
    expect(events[0].target.value).toBe("bravo");
  });

  test("clear sends {target:{name, value:''}} once and shows the placeholder", async () => {
    const events = [];
    const { container } = render(<Host onEvent={(e) => events.push(e)} initial="Alpha" />);
    expect(shown(container)).toBe("Alpha");
    await clear(container);
    expect(events).toEqual([{ target: { name: "field", value: "" } }]);
    expect(shown(container)).toBe("placeholder:Select...");
  });

  test("picking the current value again sends nothing", async () => {
    const events = [];
    const { container } = render(<Host onEvent={(e) => events.push(e)} initial="Alpha" />);
    await openList(container);
    await pick("Alpha");
    expect(events).toEqual([]);
  });

  test("isIDs: the key is the value; the label is shown", async () => {
    const events = [];
    const { container } = render(<Host onEvent={(e) => events.push(e)} isIDs initial="id-a" />);
    expect(shown(container)).toBe("Alpha");
    await openList(container);
    await pick("Charlie");
    expect(events[0]).toEqual({ target: { name: "field", value: "id-c" } });
    expect(shown(container)).toBe("Charlie");
  });

  test("isIDs with numeric values and no keys: the number is sent", async () => {
    const events = [];
    const nums = [
      { value: 1, label: "One" },
      { value: 2, label: "Two" },
    ];
    const { container } = render(<Host onEvent={(e) => events.push(e)} isIDs options={nums} initial={1} />);
    expect(shown(container)).toBe("One");
    await openList(container);
    await pick("Two");
    expect(events[0].target.value).toBe(2);
  });

  test("isObjectValue: the prepared option object is sent, without a name; object values show their label", async () => {
    const events = [];
    function ObjHost() {
      const [v, setV] = React.useState({ label: "Alpha" });
      return (
        <CustomSelect
          label="Obj"
          name="obj"
          options={OPTIONS}
          value={v}
          isObjectValue
          onChange={(e) => {
            events.push(e);
            setV(e.target.value);
          }}
        />
      );
    }
    const { container } = render(<ObjHost />);
    expect(shown(container)).toBe("Alpha");
    await openList(container);
    await pick("Charlie");
    expect(events[0]).toEqual({
      target: { value: { key: "id-c", label: "Charlie", optionValue: "Charlie", optionKey: "id-c" } },
    });
    expect(shown(container)).toBe("Charlie");
    await clear(container);
    expect(events[1]).toEqual({ target: { name: "obj", value: "" } });
    expect(shown(container)).toBe("placeholder:Select...");
  });

  test("isObjectValue shows name, then value, when an object has no label", () => {
    const { container, rerender } = render(
      <CustomSelect label="O" name="o" options={OPTIONS} value={{ name: "Named" }} isObjectValue onChange={() => {}} />,
    );
    expect(shown(container)).toBe("Named");
    rerender(<CustomSelect label="O" name="o" options={OPTIONS} value={{ value: "Charlie" }} isObjectValue onChange={() => {}} />);
    expect(shown(container)).toBe("Charlie");
  });

  test("a value with no option is shown as is; '' and null show the placeholder", () => {
    const { container, rerender } = render(
      <CustomSelect label="F" name="f" options={OPTIONS} value="Legacy value" onChange={() => {}} placeholder="Pick" />,
    );
    expect(shown(container)).toBe("Legacy value");
    rerender(<CustomSelect label="F" name="f" options={OPTIONS} value="" onChange={() => {}} placeholder="Pick" />);
    expect(shown(container)).toBe("placeholder:Pick");
    rerender(<CustomSelect label="F" name="f" options={OPTIONS} value={null} onChange={() => {}} placeholder="Pick" />);
    expect(shown(container)).toBe("placeholder:Pick");
  });

  test("sortOptions sorts by label ignoring case; otherwise the given order", async () => {
    const { container, unmount } = render(<Host onEvent={() => {}} sortOptions />);
    await openList(container);
    expect(optionTexts()).toEqual(["Alpha", "bravo", "Charlie"]);
    unmount();
    const second = render(<Host onEvent={() => {}} />);
    await openList(second.container);
    expect(optionTexts()).toEqual(["bravo", "Alpha", "Charlie"]);
  });

  test("search filters on the label, ignoring case, not on keys", async () => {
    const { container } = render(<Host onEvent={() => {}} showSearch isIDs />);
    await openList(container);
    await act(async () => fireEvent.change(input(container), { target: { value: "AR" } }));
    expect(optionTexts()).toEqual(["Charlie"]);
    await act(async () => fireEvent.change(input(container), { target: { value: "id-" } }));
    expect(optionTexts()).toEqual([]);
    await act(async () => fireEvent.change(input(container), { target: { value: "" } }));
    expect(optionTexts()).toEqual(["bravo", "Alpha", "Charlie"]);
  });

  test("search then pick sends the label and clears the typed text", async () => {
    const events = [];
    const { container } = render(<Host onEvent={(e) => events.push(e)} showSearch />);
    await openList(container);
    await act(async () => fireEvent.change(input(container), { target: { value: "alp" } }));
    await pick("Alpha");
    expect(events).toEqual([{ target: { name: "field", value: "Alpha" } }]);
    expect(input(container).value).toBe("");
  });

  test("keyboard: ArrowDown opens, ArrowDown moves, Enter picks", async () => {
    const events = [];
    const { container } = render(<Host onEvent={(e) => events.push(e)} />);
    const el = input(container);
    await act(async () => el.focus());
    await act(async () => fireEvent.keyDown(el, { key: "ArrowDown", code: "ArrowDown", keyCode: 40, which: 40 }));
    expect(isOpen()).toBe(true);
    await act(async () => fireEvent.keyDown(el, { key: "ArrowDown", code: "ArrowDown", keyCode: 40, which: 40 }));
    await act(async () => fireEvent.keyDown(el, { key: "Enter", code: "Enter", keyCode: 13, which: 13 }));
    expect(events).toEqual([{ target: { name: "field", value: "Alpha" } }]);
  });

  test("focus and blur toggle the container's focused class", async () => {
    const { container } = render(<Host onEvent={() => {}} />);
    const box = container.querySelector(".my-input-container");
    expect(box.className).not.toMatch(/\bfocused\b/);
    await act(async () => fireEvent.focus(input(container)));
    expect(box.className).toMatch(/\bfocused\b/);
    await act(async () => fireEvent.blur(input(container)));
    expect(box.className).not.toMatch(/\bfocused\b/);
  });

  test("the label targets the combobox; error and required are wired to it", () => {
    render(
      <CustomSelect label="Region" id="region-id" name="region" options={OPTIONS} value="" onChange={() => {}} hasError errorMessage="Pick a region" required />,
    );
    const combo = screen.getByLabelText(/Region/);
    expect(combo.getAttribute("role")).toBe("combobox");
    expect(combo.id).toBe("region-id");
    expect(combo.getAttribute("aria-invalid")).toBe("true");
    expect(combo.getAttribute("aria-required")).toBe("true");
    const err = document.getElementById(combo.getAttribute("aria-describedby"));
    expect(err.textContent).toMatch(/Pick a region/);
  });

  test("id falls back to the name", () => {
    render(<CustomSelect label="Town" name="town" options={OPTIONS} value="" onChange={() => {}} />);
    expect(screen.getByLabelText(/Town/).id).toBe("town");
  });

  test("the root keeps CustomSelect's class; the list does not get its popup class (antd ignores a string classNames.popup)", async () => {
    const { container } = render(<Host onEvent={() => {}} />);
    expect(container.querySelector(`${K().root}.my-input-ant-select`)).not.toBeNull();
    await openList(container);
    expect(isOpen()).toBe(true);
    expect(document.querySelector(".my-input-ant-select-dropdown")).toBeNull();
  });

  test("allowClear and a value: a clear control exists; no value: none", async () => {
    const { container, rerender } = render(
      <CustomSelect label="F" name="f" options={OPTIONS} value="Alpha" onChange={() => {}} />,
    );
    expect(container.querySelector(K().clear)).not.toBeNull();
    rerender(<CustomSelect label="F" name="f" options={OPTIONS} value="" onChange={() => {}} />);
    await flush();
    expect(container.querySelector(K().clear)).toBeNull();
  });

  test("dependent field: new options and a reset value from the parent", async () => {
    const events = [];
    function Dependent() {
      const [county, setCounty] = React.useState("");
      const [town, setTown] = React.useState("");
      const towns = county === "Cork" ? [{ label: "Mallow" }, { label: "Cobh" }] : county === "Kerry" ? [{ label: "Tralee" }] : [];
      return (
        <>
          <div data-testid="county">
            <CustomSelect label="County" name="county" options={[{ label: "Cork" }, { label: "Kerry" }]} value={county}
              onChange={(e) => { setCounty(e.target.value); setTown(""); }} />
          </div>
          <div data-testid="town">
            <CustomSelect label="Town" name="town" options={towns} value={town}
              onChange={(e) => { events.push(e); setTown(e.target.value); }} />
          </div>
        </>
      );
    }
    render(<Dependent />);
    const county = screen.getByTestId("county");
    const town = screen.getByTestId("town");
    await openList(county);
    await pick("Cork");
    await openList(town);
    expect(optionTexts()).toEqual(["Mallow", "Cobh"]);
    await pick("Cobh");
    expect(shown(town)).toBe("Cobh");
    await openList(county);
    await pick("Kerry");
    expect(shown(town)).toBe("placeholder:Select...");
    await openList(town);
    expect(optionTexts()).toEqual(["Tralee"]);
    expect(events.map((e) => e.target.value)).toEqual(["Cobh"]);
  });

  test("disabled, even with allowClear, falls back to the native select", () => {
    render(<CustomSelect label="Locked" name="locked" options={OPTIONS} value="Alpha" onChange={() => {}} disabled showSearch={false} />);
    expect(screen.getByLabelText(/Locked/).tagName).toBe("SELECT");
  });

  test("disabled and searchable: the select is disabled and does not open", async () => {
    const { container } = render(
      <CustomSelect label="Locked" name="locked" options={OPTIONS} value="Alpha" onChange={() => {}} disabled showSearch />,
    );
    expect(input(container).disabled).toBe(true);
    await openList(container);
    expect(isOpen()).toBe(false);
    expect(container.querySelector(K().clear)).toBeNull();
  });
});
