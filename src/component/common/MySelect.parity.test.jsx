/**
 * Parity tests for MySelect (Phase 3d-3): written against the antd-backed MySelect first, then run
 * unchanged against the kit-backed one.
 *
 *   CI=true npx react-scripts test --watchAll=false src/component/common/MySelect.parity      (kit)
 *   MYSELECT_IMPL=antd CI=true npx react-scripts test ...MySelect.parity   (ui/select -> antd)
 *
 * MySelect's own contract is what is pinned: the label is the value, onChange(label, option),
 * options sorted by label with or without a search, the case-insensitive label search, a value or
 * defaultValue shown as given, duplicate labels, the empty list, disabled, the isMenu / isSimple /
 * width root styles, and the root onClick that stops clicks (on the box and on an option) from
 * reaching the host's own click handlers.
 *
 * The inline border / radius MySelect put on antd's wrapper (never visible there; on the kit it hid
 * the box's border) were removed with the swap: that assertion was dropped after the antd baseline run.
 */
import React from "react";
import { act, fireEvent, render } from "@testing-library/react";
import MySelect from "./MySelect";

const IMPL = process.env.MYSELECT_IMPL === "antd" ? "antd" : "kit";
// After 3d-3 MySelect imports the kit Select; this puts antd's back under it.
// Unconditional: babel-jest hoists jest.mock only to the top of its own block, so a mock inside
// `if (...)` runs after the imports and never applies; the factory reads the switch instead.
jest.mock("../../ui/select", () => {
  if (process.env.MYSELECT_IMPL !== "antd") return jest.requireActual("../../ui/select");
  const { Select } = jest.requireActual("antd");
  return { __esModule: true, Select, default: Select };
});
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
        root: ".ps-select",
        control: ".ps-select__control",
        input: ".ps-select__input",
        option: ".ps-select__option",
        value: ".ps-select__value",
        placeholder: ".ps-select__placeholder",
        openList: ".ps-select__popup",
        selected: "[aria-selected='true']",
      }
    : {
        root: ".ant-select",
        control: ".ant-select-selector",
        input: "input.ant-select-selection-search-input",
        option: ".ant-select-item-option",
        value: ".ant-select-selection-item",
        placeholder: ".ant-select-selection-placeholder",
        openList: ".ant-select-dropdown:not(.ant-select-dropdown-hidden)",
        selected: ".ant-select-item-option-selected",
      };

const OPTIONS = [
  { value: "v-b", label: "bravo" },
  { value: "v-a", label: "Alpha" },
  { value: "v-c", label: "Charlie" },
];

const flush = () => act(async () => {});
const openList = async (c) => {
  await act(async () => fireEvent.mouseDown(c.querySelector(K().control)));
};
const openOptions = () => [...document.querySelectorAll(`${K().openList} ${K().option}`)];
const optionTexts = () => openOptions().map((o) => o.textContent);
const pick = async (text, nth = 0) => {
  const o = openOptions().filter((el) => el.textContent === text)[nth];
  if (!o) throw new Error(`no option "${text}" in [${optionTexts().join(", ")}]`);
  await act(async () => fireEvent.click(o));
};
const shown = (c) => {
  const v = c.querySelector(K().value);
  if (v) return v.textContent;
  const p = c.querySelector(K().placeholder);
  return p ? `[placeholder] ${p.textContent}` : "";
};
const type = async (c, text) => {
  await act(async () => fireEvent.change(c.querySelector(K().input), { target: { value: text } }));
};
// the option data handed to onChange, reduced to the fields MySelect builds
const optionShape = (o) => o && { key: o.key, value: o.value, children: o.children };

describe(`MySelect parity (${IMPL})`, () => {
  test("the switch is applied: MySelect renders the implementation under test", () => {
    const { container } = render(<MySelect options={OPTIONS} />);
    expect(container.querySelector(IMPL === "kit" ? ".ps-select" : ".ant-select")).not.toBeNull();
    expect(container.querySelector(IMPL === "kit" ? ".ant-select" : ".ps-select")).toBeNull();
  });

  test("options are listed sorted by label, case-insensitive, without a search", async () => {
    const { container } = render(<MySelect placeholder="Choose" options={OPTIONS} />);
    expect(shown(container)).toBe("[placeholder] Choose");
    await openList(container);
    expect(optionTexts()).toEqual(["Alpha", "bravo", "Charlie"]);
  });

  test("a pick sends onChange(label, option) once; the option carries key / value / children", async () => {
    const onChange = jest.fn();
    const { container } = render(<MySelect options={OPTIONS} onChange={onChange} />);
    await openList(container);
    await pick("bravo");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0]).toBe("bravo");
    expect(optionShape(onChange.mock.calls[0][1])).toEqual({ key: "v-b", value: "bravo", children: "bravo" });
  });

  test("controlled value is the label; a value matching no label is shown as given", async () => {
    const { container, rerender } = render(<MySelect options={OPTIONS} value="Charlie" />);
    expect(shown(container)).toBe("Charlie");
    await openList(container);
    expect([...document.querySelectorAll(`${K().openList} ${K().selected}`)].map((o) => o.textContent)).toEqual([
      "Charlie",
    ]);
    rerender(<MySelect options={OPTIONS} value="v-c" />);
    expect(shown(container)).toBe("v-c");
  });

  test("defaultValue is shown and a pick replaces it (uncontrolled)", async () => {
    const onChange = jest.fn();
    const { container } = render(<MySelect options={OPTIONS} defaultValue="Alpha" onChange={onChange} />);
    expect(shown(container)).toBe("Alpha");
    await openList(container);
    await pick("Charlie");
    expect(shown(container)).toBe("Charlie");
    expect(onChange.mock.calls[0][0]).toBe("Charlie");
  });

  test("search matches the label case-insensitively, results stay sorted, a pick sends the label", async () => {
    const onChange = jest.fn();
    const opts = [...OPTIONS, { value: "v-d", label: "albatross" }];
    const { container } = render(<MySelect options={opts} onChange={onChange} />);
    await openList(container);
    await type(container, "AL");
    expect(optionTexts()).toEqual(["albatross", "Alpha"]);
    await type(container, "v-a");
    expect(optionTexts()).toEqual([]);
    await type(container, "har");
    await pick("Charlie");
    expect(onChange.mock.calls[0][0]).toBe("Charlie");
  });

  test("keyboard: ArrowDown + Enter picks the next option", async () => {
    const onChange = jest.fn();
    const { container } = render(<MySelect options={OPTIONS} onChange={onChange} />);
    await openList(container);
    const input = container.querySelector(K().input);
    await act(async () => fireEvent.keyDown(input, { key: "ArrowDown", keyCode: 40, which: 40 }));
    await act(async () => fireEvent.keyDown(input, { key: "Enter", keyCode: 13, which: 13 }));
    await flush();
    expect(onChange.mock.calls[0][0]).toBe("bravo");
  });

  test("duplicate labels: both rows listed; a pick sends that row's key", async () => {
    const onChange = jest.fn();
    const opts = [
      { value: "k1", label: "Same" },
      { value: "k2", label: "Same" },
      { value: "k3", label: "Other" },
    ];
    const { container } = render(<MySelect options={opts} onChange={onChange} />);
    await openList(container);
    expect(optionTexts()).toEqual(["Other", "Same", "Same"]);
    await pick("Same", 1);
    expect(onChange.mock.calls[0][0]).toBe("Same");
    expect(onChange.mock.calls[0][1].key).toBe("k2");
  });

  test("no options (the isSimple placeholders): the list opens on an empty state with no rows", async () => {
    const { container } = render(<MySelect isSimple={true} />);
    await openList(container);
    expect(openOptions()).toHaveLength(0);
    const list = document.querySelector(K().openList);
    expect(list).not.toBeNull();
    expect(list.textContent).toMatch(/No data/);
  });

  test("disabled: does not open", async () => {
    const { container } = render(<MySelect options={OPTIONS} disabled />);
    await openList(container);
    expect(document.querySelector(K().openList)).toBeNull();
  });

  test("root class and width: isMenu adds class d and width 100%; isSimple / width set the width", () => {
    const { container, rerender } = render(<MySelect options={OPTIONS} isMenu={true} />);
    const root = () => container.querySelector(K().root);
    expect(root().classList.contains("d")).toBe(true);
    expect(root().style.width).toBe("100%");
    rerender(<MySelect options={OPTIONS} isSimple={true} />);
    expect(root().classList.contains("d")).toBe(false);
    expect(root().style.width).toBe("100%");
    rerender(<MySelect options={OPTIONS} width="240px" />);
    expect(root().style.width).toBe("240px");
    rerender(<MySelect options={OPTIONS} />);
    expect(root().style.width).toBe("");
  });

  test("clicks on the box and on an option do not reach the host's onClick", async () => {
    const hostClick = jest.fn();
    const onChange = jest.fn();
    const { container } = render(
      // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
      <div onClick={hostClick}>
        <MySelect options={OPTIONS} onChange={onChange} />
      </div>,
    );
    await act(async () => fireEvent.click(container.querySelector(K().control)));
    await openList(container);
    await pick("Alpha");
    expect(onChange.mock.calls[0][0]).toBe("Alpha");
    expect(hostClick).not.toHaveBeenCalled();
  });

  // MyDeatails' Division -> District -> Station chain (DEV has no region data, 2026-12-18): options
  // are { key, label } with no value, and each pick's label is what loads the next list.
  test("dependent lists: a { key, label } pick's label fills the next MySelect, which then picks", async () => {
    const DISTRICTS = { North: [{ key: "d1", label: "Ballymun" }, { key: "d2", label: "Artane" }] };
    const STATIONS = { Artane: [{ key: "s1", label: "Coolock" }, { key: "s2", label: "Raheny" }] };
    const seen = [];
    function Chain() {
      const [districts, setDistricts] = React.useState([]);
      const [stations, setStations] = React.useState([]);
      return (
        <>
          <div data-testid="division">
            <MySelect isSimple options={[{ key: "v1", label: "North" }, { key: "v2", label: "South" }]} onChange={(l) => { seen.push(["division", l]); setDistricts(DISTRICTS[l] || []); }} />
          </div>
          <div data-testid="district">
            <MySelect isSimple options={districts} onChange={(l) => { seen.push(["district", l]); setStations(STATIONS[l] || []); }} />
          </div>
          <div data-testid="station">
            <MySelect isSimple options={stations} onChange={(l) => seen.push(["station", l])} />
          </div>
        </>
      );
    }
    const { getByTestId } = render(<Chain />);
    const box = (id) => getByTestId(id);
    await openList(box("district"));
    expect(optionTexts()).toEqual([]);
    await openList(box("division"));
    await pick("North");
    await flush();
    await openList(box("district"));
    expect(optionTexts()).toEqual(["Artane", "Ballymun"]);
    await pick("Artane");
    await flush();
    await openList(box("station"));
    expect(optionTexts()).toEqual(["Coolock", "Raheny"]);
    await pick("Raheny");
    expect(seen).toEqual([["division", "North"], ["district", "Artane"], ["station", "Raheny"]]);
    expect([shown(box("division")), shown(box("district")), shown(box("station"))]).toEqual(["North", "Artane", "Raheny"]);
  });
});
