/**
 * Parity tests for Select: written against Ant Design 5.29 (rc-select 14.16) first, then run
 * unchanged against the kit Select (src/ui/select.jsx).
 *
 *   SELECT_IMPL=antd CI=true npx react-scripts test --watchAll=false src/ui/select.parity
 *   CI=true npx react-scripts test --watchAll=false src/ui/select.parity        (kit, default)
 *
 * Shapes are the ones used in the app (Phase 3d inventory): `options` and `<Select.Option>`
 * children, controlled / default values, values with no option, onChange / onSelect / onDeselect /
 * onClear / onSearch argument shapes, showSearch with the default filter, optionFilterProp,
 * filterOption / filterSort functions, async search (filterOption={false} + onSearch),
 * notFoundContent, allowClear, multiple / tags (+ tokenSeparators, maxTagCount), duplicate values
 * (MySelect uses the label as the value), keyboard, disabled (prop and Form), Form.Item status,
 * id / aria-* on the input, onFocus / onBlur, ref.focus().
 */
import React from "react";
import { act, fireEvent, render } from "@testing-library/react";

const IMPL = process.env.SELECT_IMPL === "antd" ? "antd" : "kit";
// Each implementation inside its own form container: antd's fields in antd's Form, the kit's in the
// kit Form (from 3h-5 the kit fields read only the kit's form contexts).
const { Form } = IMPL === "antd" ? require("antd") : require("./form");
const Select = IMPL === "antd" ? require("antd").Select : require("./select").Select;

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

// ---- implementation-specific DOM, behind one set of helpers ---------------------------------
const K = IMPL === "antd"
  ? {
      root: ".ant-select",
      control: ".ant-select-selector",
      input: "input",
      option: ".ant-select-item-option",
      optionActive: ".ant-select-item-option-active",
      optionSelected: ".ant-select-item-option-selected",
      value: ".ant-select-selection-item",
      placeholder: ".ant-select-selection-placeholder",
      tag: ".ant-select-selection-overflow-item:not(.ant-select-selection-overflow-item-suffix) .ant-select-selection-item",
      tagRemove: ".ant-select-selection-item-remove",
      clear: ".ant-select-clear",
      empty: ".ant-select-item-empty",
      openList: ".ant-select-dropdown:not(.ant-select-dropdown-hidden)",
    }
  : {
      root: ".ps-select",
      control: ".ps-select__control",
      input: "input",
      option: ".ps-select__option",
      optionActive: ".ps-select__option--active",
      optionSelected: ".ps-select__option--selected",
      value: ".ps-select__value",
      placeholder: ".ps-select__placeholder",
      tag: ".ps-select__tag",
      tagRemove: ".ps-select__tag-remove",
      clear: ".ps-select__clear",
      empty: ".ps-select__empty",
      openList: ".ps-select__popup",
    };

const q = (c, sel) => c.querySelector(sel);
const input = (c) => q(c, `${K.root} ${K.input}`);
const open = (c) => fireEvent.mouseDown(q(c, K.control));
const options = () => [...document.querySelectorAll(K.option)];
const optionTexts = () => options().map((o) => o.textContent);
const optionByText = (text) => options().find((o) => o.textContent === text);
const pick = (text) => {
  const o = optionByText(text);
  if (!o) throw new Error(`no option "${text}" in [${optionTexts().join(", ")}]`);
  fireEvent.click(o);
};
const isOpen = () => !!document.querySelector(K.openList);
const shownValue = (c) => q(c, K.value)?.textContent ?? null;
const shownPlaceholder = (c) => q(c, K.placeholder)?.textContent ?? null;
const tags = (c) => [...c.querySelectorAll(K.tag)].map((t) => t.textContent);
const type = (c, text) => fireEvent.change(input(c), { target: { value: text } });
const key = (c, k) => fireEvent.keyDown(input(c), { key: k, code: k, which: keyCodes[k], keyCode: keyCodes[k] });
const keyCodes = { ArrowDown: 40, ArrowUp: 38, Enter: 13, Escape: 27, Backspace: 8, Tab: 9 };
const clear = (c) => fireEvent.mouseDown(q(c, K.clear));

// timers: antd closes / filters with small delays
beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  act(() => jest.runOnlyPendingTimers());
  jest.useRealTimers();
  document.body.innerHTML = "";
});
const flush = () => act(() => jest.runAllTimers());

const OPTS = [
  { value: "dub", label: "Dublin", code: "D1" },
  { value: "cor", label: "Cork", code: "C1" },
  { value: "gal", label: "Galway", disabled: true },
  { value: "lim", label: "Limerick" },
];

describe(`Select (${IMPL})`, () => {
  test("options: placeholder, open on mouse down, pick -> onChange(value, option data incl. extra fields)", () => {
    const onChange = jest.fn();
    const onSelect = jest.fn();
    const { container } = render(
      <Select placeholder="Select city" options={OPTS} onChange={onChange} onSelect={onSelect} style={{ width: 200 }} />,
    );
    expect(shownPlaceholder(container)).toBe("Select city");
    open(container);
    flush();
    expect(isOpen()).toBe(true);
    expect(optionTexts()).toEqual(["Dublin", "Cork", "Galway", "Limerick"]);
    pick("Cork");
    flush();
    expect(onChange).toHaveBeenCalledTimes(1);
    const [v, opt] = onChange.mock.calls[0];
    expect(v).toBe("cor");
    expect(opt).toEqual(expect.objectContaining({ value: "cor", label: "Cork", code: "C1" }));
    expect(onSelect).toHaveBeenCalledWith("cor", expect.objectContaining({ value: "cor", label: "Cork" }));
    // uncontrolled: shows the pick; single select closes after a pick
    expect(shownValue(container)).toBe("Cork");
    expect(isOpen()).toBe(false);
  });

  test("disabled option cannot be picked", () => {
    const onChange = jest.fn();
    const { container } = render(<Select options={OPTS} onChange={onChange} />);
    open(container);
    flush();
    pick("Galway");
    flush();
    expect(onChange).not.toHaveBeenCalled();
  });

  test("controlled value: follows the prop, not the pick; unknown value shows the raw value", () => {
    const onChange = jest.fn();
    const { container, rerender } = render(<Select value="dub" options={OPTS} onChange={onChange} />);
    expect(shownValue(container)).toBe("Dublin");
    open(container);
    flush();
    pick("Cork");
    flush();
    expect(onChange).toHaveBeenCalledWith("cor", expect.anything());
    expect(shownValue(container)).toBe("Dublin");
    rerender(<Select value="xyz" options={OPTS} onChange={onChange} />);
    expect(shownValue(container)).toBe("xyz");
    rerender(<Select value={undefined} placeholder="P" options={OPTS} onChange={onChange} />);
    expect(shownValue(container)).toBe(null);
    expect(shownPlaceholder(container)).toBe("P");
  });

  test("null value: shown as [pinned below]", () => {
    const { container } = render(<Select value={null} placeholder="P" options={OPTS} />);
    expect([shownValue(container), shownPlaceholder(container)]).toEqual(NULL_VALUE_SHOWS);
  });

  test("numeric values compare strictly; defaultValue (uncontrolled)", () => {
    const onChange = jest.fn();
    const { container } = render(
      <Select defaultValue={2} options={[{ value: 1, label: "One" }, { value: 2, label: "Two" }]} onChange={onChange} />,
    );
    expect(shownValue(container)).toBe("Two");
    open(container);
    flush();
    pick("One");
    flush();
    expect(onChange.mock.calls[0][0]).toBe(1);
    expect(shownValue(container)).toBe("One");
  });

  test("children <Select.Option>: option arg has key / value / children (MySelect shape)", () => {
    const onChange = jest.fn();
    const { container } = render(
      <Select onChange={onChange}>
        <Select.Option key="k1" value="Dublin">Dublin</Select.Option>
        <Select.Option key="k2" value="Cork">Cork</Select.Option>
      </Select>,
    );
    open(container);
    flush();
    expect(optionTexts()).toEqual(["Dublin", "Cork"]);
    pick("Cork");
    flush();
    const [v, opt] = onChange.mock.calls[0];
    expect(v).toBe("Cork");
    expect(opt).toEqual(expect.objectContaining({ key: "k2", value: "Cork", children: "Cork" }));
  });

  test("allowClear: clear -> onChange(undefined, undefined) and onClear(); placeholder back", () => {
    const onChange = jest.fn();
    const onClear = jest.fn();
    const { container } = render(
      <Select allowClear defaultValue="dub" placeholder="P" options={OPTS} onChange={onChange} onClear={onClear} />,
    );
    expect(q(container, K.clear)).not.toBeNull();
    clear(container);
    flush();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0]).toEqual(CLEAR_SINGLE_ARGS);
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(shownPlaceholder(container)).toBe("P");
  });

  test("no clear button without allowClear, or when there is no value, or when disabled", () => {
    const a = render(<Select defaultValue="dub" options={OPTS} />);
    expect(q(a.container, K.clear)).toBeNull();
    const b = render(<Select allowClear options={OPTS} />);
    expect(q(b.container, K.clear)).toBeNull();
    const c = render(<Select allowClear disabled defaultValue="dub" options={OPTS} />);
    expect(q(c.container, K.clear)).toBeNull();
  });

  test("showSearch default filter: optionFilterProp default [pinned], case-insensitive substring", () => {
    const { container } = render(<Select showSearch options={OPTS} />);
    open(container);
    flush();
    type(container, "or"); // in label "Cork"; in no value
    flush();
    expect(optionTexts()).toEqual(DEFAULT_FILTER_OR);
    type(container, "LIM"); // value "lim", label "Limerick"
    flush();
    expect(optionTexts()).toEqual(["Limerick"]);
  });

  test("default filter: which field it matches (label-only and value-only text)", () => {
    const a = render(<Select showSearch options={OPTS} />);
    open(a.container);
    flush();
    type(a.container, "ublin"); // label "Dublin" only
    flush();
    const labelOnly = optionTexts();
    type(a.container, "D1"); // the extra field `code` only
    flush();
    const extraField = optionTexts();
    a.unmount();
    document.body.innerHTML = "";
    const b = render(
      <Select showSearch>
        <Select.Option value="v-alpha">Dublin</Select.Option>
        <Select.Option value="v-beta">Cork</Select.Option>
      </Select>,
    );
    open(b.container);
    flush();
    type(b.container, "alpha"); // value only
    flush();
    const childValueOnly = optionTexts();
    type(b.container, "ork"); // children only
    flush();
    const childTextOnly = optionTexts();
    expect({ labelOnly, extraField, childValueOnly, childTextOnly }).toEqual(DEFAULT_FILTER_FIELDS);
  });

  test("optionFilterProp='label' and 'children'", () => {
    const a = render(<Select showSearch optionFilterProp="label" options={OPTS} />);
    open(a.container);
    flush();
    type(a.container, "ork");
    flush();
    expect(optionTexts()).toEqual(["Cork"]);
    a.unmount();
    document.body.innerHTML = "";
    const b = render(
      <Select showSearch optionFilterProp="children">
        <Select.Option value="1">Dublin</Select.Option>
        <Select.Option value="2">Cork</Select.Option>
      </Select>,
    );
    open(b.container);
    flush();
    type(b.container, "ubl");
    flush();
    expect(optionTexts()).toEqual(["Dublin"]);
  });

  test("filterOption fn gets (input, option) and filterSort orders (MySelect shape)", () => {
    const filterOption = jest.fn((inputValue, option) =>
      option?.children?.toLowerCase().includes(inputValue.toLowerCase()),
    );
    const { container } = render(
      <Select
        showSearch
        filterOption={filterOption}
        filterSort={(a, b) => (a.children ?? "").toLowerCase().localeCompare((b.children ?? "").toLowerCase())}
      >
        <Select.Option key="1" value="Lim">Limerick</Select.Option>
        <Select.Option key="2" value="Kil">Kilkenny</Select.Option>
        <Select.Option key="3" value="Dub">Dublin</Select.Option>
      </Select>,
    );
    open(container);
    flush();
    // filterSort applies [pinned: with or without a search]
    expect(optionTexts()).toEqual(SORT_WITHOUT_SEARCH);
    type(container, "k");
    flush();
    expect(optionTexts()).toEqual(["Kilkenny", "Limerick"]);
    const [inputArg, optArg] = filterOption.mock.calls[filterOption.mock.calls.length - 1];
    expect(inputArg).toBe("k");
    expect(optArg).toEqual(expect.objectContaining({ value: expect.any(String), children: expect.any(String) }));
  });

  test("filterOption fn for options-shaped data gets the option data", () => {
    const filterOption = jest.fn((inputValue, option) =>
      String(option?.label ?? "").toLowerCase().includes(String(inputValue).toLowerCase()),
    );
    const { container } = render(<Select showSearch filterOption={filterOption} options={OPTS} />);
    open(container);
    flush();
    type(container, "co");
    flush();
    expect(optionTexts()).toEqual(["Cork"]);
    expect(filterOption).toHaveBeenCalledWith("co", expect.objectContaining({ value: "dub", label: "Dublin", code: "D1" }));
  });

  test("async search: filterOption={false} + onSearch sequence (type, pick, blur)", () => {
    const onSearch = jest.fn();
    const onChange = jest.fn();
    const { container } = render(
      <Select showSearch filterOption={false} onSearch={onSearch} onChange={onChange} options={OPTS} notFoundContent="Nothing" />,
    );
    open(container);
    flush();
    expect(onSearch).not.toHaveBeenCalled();
    type(container, "x");
    flush();
    type(container, "xy");
    flush();
    // filterOption={false}: every option stays
    expect(optionTexts()).toEqual(["Dublin", "Cork", "Galway", "Limerick"]);
    pick("Cork");
    flush();
    expect(onChange).toHaveBeenCalledWith("cor", expect.anything());
    fireEvent.blur(input(container));
    flush();
    expect(onSearch.mock.calls.map((c) => c[0])).toEqual(ON_SEARCH_SEQUENCE);
    // search text cleared after the pick
    expect(input(container).value).toBe("");
  });

  test("async search: blur without picking", () => {
    const onSearch = jest.fn();
    const { container } = render(<Select showSearch filterOption={false} onSearch={onSearch} options={OPTS} />);
    open(container);
    flush();
    type(container, "ab");
    flush();
    fireEvent.blur(input(container));
    flush();
    expect(onSearch.mock.calls.map((c) => c[0])).toEqual(ON_SEARCH_BLUR_SEQUENCE);
  });

  test("notFoundContent: shown when nothing matches; custom content", () => {
    const { container } = render(<Select showSearch options={OPTS} notFoundContent="No matches" />);
    open(container);
    flush();
    type(container, "zzz");
    flush();
    expect(optionTexts()).toEqual([]);
    expect(document.querySelector(K.empty)?.textContent).toBe("No matches");
  });

  test("multiple: picks accumulate, list stays open, onChange(values, options); deselect by clicking again", () => {
    const onChange = jest.fn();
    const onDeselect = jest.fn();
    const { container } = render(<Select mode="multiple" options={OPTS} onChange={onChange} onDeselect={onDeselect} />);
    open(container);
    flush();
    pick("Dublin");
    flush();
    pick("Limerick");
    flush();
    expect(isOpen()).toBe(true);
    expect(onChange.mock.calls[1][0]).toEqual(["dub", "lim"]);
    expect(onChange.mock.calls[1][1].map((o) => o.label)).toEqual(["Dublin", "Limerick"]);
    expect(tags(container)).toEqual(["Dublin", "Limerick"]);
    pick("Dublin");
    flush();
    expect(onDeselect).toHaveBeenCalledWith("dub", expect.objectContaining({ value: "dub" }));
    expect(onChange.mock.calls[2][0]).toEqual(["lim"]);
  });

  test("multiple: tag remove button and Backspace on an empty search remove values", () => {
    const onChange = jest.fn();
    const { container } = render(
      <Select mode="multiple" defaultValue={["dub", "cor", "lim"]} options={OPTS} onChange={onChange} />,
    );
    expect(tags(container)).toEqual(["Dublin", "Cork", "Limerick"]);
    const removeCork = container.querySelectorAll(K.tagRemove)[1];
    fireEvent.click(removeCork);
    flush();
    expect(onChange.mock.calls[0][0]).toEqual(["dub", "lim"]);
    key(container, "Backspace");
    flush();
    expect(onChange.mock.calls[1][0]).toEqual(["dub"]);
  });

  test("multiple: onDeselect on tag remove, Backspace and clear [pinned]", () => {
    const onDeselect = jest.fn();
    const { container } = render(
      <Select mode="multiple" allowClear defaultValue={["dub", "cor", "lim"]} options={OPTS} onDeselect={onDeselect} />,
    );
    fireEvent.click(container.querySelectorAll(K.tagRemove)[0]);
    flush();
    key(container, "Backspace");
    flush();
    clear(container);
    flush();
    expect(onDeselect.mock.calls.map((c) => c[0])).toEqual(DESELECT_SEQUENCE);
  });

  test("tags / multiple: leaving the field with search text [pinned]", () => {
    const onChange = jest.fn();
    const onSearch = jest.fn();
    const a = render(<Select mode="tags" options={OPTS} onChange={onChange} onSearch={onSearch} />);
    open(a.container);
    flush();
    type(a.container, "Bray");
    flush();
    fireEvent.blur(input(a.container));
    flush();
    const tagsBlur = { values: onChange.mock.calls.map((c) => c[0]), search: onSearch.mock.calls.map((c) => c[0]) };
    a.unmount();
    document.body.innerHTML = "";
    onChange.mockClear();
    onSearch.mockClear();
    const b = render(<Select mode="multiple" options={OPTS} onChange={onChange} onSearch={onSearch} />);
    open(b.container);
    flush();
    type(b.container, "Co");
    flush();
    fireEvent.blur(input(b.container));
    flush();
    const multipleBlur = { values: onChange.mock.calls.map((c) => c[0]), search: onSearch.mock.calls.map((c) => c[0]) };
    expect({ tagsBlur, multipleBlur }).toEqual(BLUR_WITH_TEXT);
  });

  test("multiple: picking an option clears the search text [pinned onSearch]", () => {
    const onSearch = jest.fn();
    const { container } = render(<Select mode="multiple" options={OPTS} onSearch={onSearch} />);
    open(container);
    flush();
    type(container, "li");
    flush();
    pick("Limerick");
    flush();
    expect({ search: onSearch.mock.calls.map((c) => c[0]), text: input(container).value, open: isOpen() }).toEqual(MULTI_PICK_SEARCH);
  });

  test("multiple: clear -> onChange([], [])", () => {
    const onChange = jest.fn();
    const { container } = render(<Select mode="multiple" allowClear defaultValue={["dub"]} options={OPTS} onChange={onChange} />);
    clear(container);
    flush();
    expect(onChange.mock.calls[0]).toEqual([[], []]);
  });

  test("multiple: maxTagCount shows a '+ N ...' tag", () => {
    const { container } = render(
      <Select mode="multiple" maxTagCount={1} value={["dub", "cor", "lim"]} options={OPTS} />,
    );
    expect(tags(container)).toEqual(MAX_TAG_TAGS);
  });

  test("tags: Enter creates a tag from the search text; the new option arg is [pinned]", () => {
    const onChange = jest.fn();
    const { container } = render(<Select mode="tags" options={OPTS} onChange={onChange} />);
    open(container);
    flush();
    type(container, "Sligo");
    flush();
    key(container, "Enter");
    flush();
    expect(onChange.mock.calls[0][0]).toEqual(["Sligo"]);
    expect(onChange.mock.calls[0][1]).toEqual(TAG_NEW_OPTION_ARG);
    expect(tags(container)).toEqual(["Sligo"]);
  });

  test("tags: tokenSeparators split typed text into tags", () => {
    const onChange = jest.fn();
    const { container } = render(<Select mode="tags" tokenSeparators={[","]} onChange={onChange} />);
    open(container);
    flush();
    type(container, "Ennis,Tralee,");
    flush();
    expect(onChange.mock.calls[onChange.mock.calls.length - 1][0]).toEqual(["Ennis", "Tralee"]);
  });

  test("duplicate values (value = label, MySelect): [pinned] which option is passed", () => {
    const onChange = jest.fn();
    const { container } = render(
      <Select onChange={onChange}>
        <Select.Option key="a" value="Same">Same</Select.Option>
        <Select.Option key="b" value="Same">Same</Select.Option>
        <Select.Option key="c" value="Other">Other</Select.Option>
      </Select>,
    );
    open(container);
    flush();
    expect(optionTexts()).toEqual(["Same", "Same", "Other"]);
    fireEvent.click(options()[1]);
    flush();
    expect(onChange.mock.calls[0][0]).toBe("Same");
    expect(onChange.mock.calls[0][1].key).toBe(DUPLICATE_PICK_KEY);
  });

  test("duplicate values with different labels (Role Management tenants): [pinned] the label shown", () => {
    const DUP = [{ value: "t1", label: "Main Organization" }, { value: "t1", label: "Audit Department" }, { value: "t2", label: "Other" }];
    const { container, rerender } = render(<Select value="t1" options={DUP} />);
    expect(shownValue(container)).toBe(DUPLICATE_LABEL_SHOWN);
    // a pick of the first of the two (uncontrolled): antd passes and shows the last of them
    const onChange = jest.fn();
    const onSelect = jest.fn();
    rerender(<Select key="u" options={DUP} onChange={onChange} onSelect={onSelect} />);
    open(container);
    flush();
    fireEvent.click(options()[0]);
    flush();
    expect(onChange.mock.calls[0][0]).toBe("t1");
    expect(onChange.mock.calls[0][1].label).toBe(DUPLICATE_LABEL_SHOWN);
    expect(onSelect.mock.calls[0][1].label).toBe(DUPLICATE_LABEL_SHOWN);
    expect(shownValue(container)).toBe(DUPLICATE_LABEL_SHOWN);
  });

  test("action menu (correspondence / roster): value={null}, empty Select.Option children: [pinned]", () => {
    const onChange = jest.fn();
    const { container } = render(
      <Select onChange={onChange} value={null} dropdownStyle={{ width: "10%" }} className="custom-select">
        {["New Email", "New Call", "New Letter"].map((v) => (
          <Select.Option key={v} value={v}></Select.Option>
        ))}
      </Select>,
    );
    expect(shownValue(container)).toBe(null);
    open(container);
    flush();
    expect(optionTexts()).toEqual(ACTION_MENU.options);
    pick("New Call");
    flush();
    expect(onChange.mock.calls.map((c) => c[0])).toEqual(["New Call"]);
    expect(isOpen()).toBe(false);
    expect(shownValue(container)).toBe(ACTION_MENU.shownAfterPick);
    // the same option again: onChange again (the value stays null)
    open(container);
    flush();
    pick("New Call");
    flush();
    expect(onChange.mock.calls.map((c) => c[0])).toEqual(["New Call", "New Call"]);
    expect(container.querySelector(K.root).classList.contains("custom-select")).toBe(true);
  });

  test("uncontrolled defaultValue without onChange (DuplicateMembers sort): the pick is shown", () => {
    const { container } = render(
      <Select defaultValue="Date Flagged" options={[{ value: "date", label: "Date Flagged" }, { value: "name", label: "Name" }]} />,
    );
    expect(shownValue(container)).toBe(DEFAULT_VALUE_NOT_AN_OPTION);
    open(container);
    flush();
    pick("Name");
    flush();
    expect(shownValue(container)).toBe("Name");
  });

  test("uncontrolled defaultValue with Option children and onChange (roster AddNew)", () => {
    const onChange = jest.fn();
    const { container } = render(
      <Select defaultValue="One-time" onChange={(v) => onChange(v)}>
        <Select.Option value="One-time">One-time</Select.Option>
        <Select.Option value="Recurring">Recurring</Select.Option>
      </Select>,
    );
    expect(shownValue(container)).toBe("One-time");
    open(container);
    flush();
    pick("Recurring");
    flush();
    expect(onChange.mock.calls).toEqual([["Recurring"]]);
    expect(shownValue(container)).toBe("Recurring");
  });

  test("async options replaced after a pick (case pickers): [pinned] the label shown", () => {
    // controlled: the value's option leaves the list (a new search), then a value never listed
    const A = [{ value: "a", label: "Alpha" }];
    const B = [{ value: "b", label: "Beta" }];
    const { container, rerender } = render(<Select value="a" options={A} />);
    expect(shownValue(container)).toBe("Alpha");
    rerender(<Select value="a" options={B} />);
    expect(shownValue(container)).toBe(LABEL_AFTER_OPTIONS_REPLACED.controlled);
    rerender(<Select value="c" options={B} />);
    expect(shownValue(container)).toBe("c");
  });

  test("value={undefined} with a pick, then the options cleared (LinkedCasesPicker): [pinned]", () => {
    const onChange = jest.fn();
    const A = [{ value: "a", label: "Alpha" }];
    const { container, rerender } = render(<Select showSearch value={undefined} filterOption={false} options={A} onChange={onChange} />);
    open(container);
    flush();
    pick("Alpha");
    flush();
    expect(onChange.mock.calls[0][0]).toBe("a");
    rerender(<Select showSearch value={undefined} filterOption={false} options={[]} onChange={onChange} />);
    flush();
    expect(shownValue(container)).toBe(LABEL_AFTER_OPTIONS_REPLACED.uncontrolled);
  });

  test("options cleared in the same update as the pick (LinkedCasesPicker's onChange): [pinned]", () => {
    function Host() {
      const [opts, setOpts] = React.useState([{ value: "a", label: "Alpha" }]);
      return <Select showSearch value={undefined} filterOption={false} options={opts} onChange={() => setOpts([])} />;
    }
    const { container } = render(<Host />);
    open(container);
    flush();
    pick("Alpha");
    flush();
    expect(shownValue(container)).toBe(LABEL_AFTER_OPTIONS_REPLACED.uncontrolled);
  });

  test("keyboard: ArrowDown opens, arrows move (skip disabled), Enter picks, Escape closes", () => {
    const onChange = jest.fn();
    const { container } = render(<Select options={OPTS} onChange={onChange} />);
    fireEvent.focus(input(container));
    key(container, "ArrowDown");
    flush();
    expect(isOpen()).toBe(true);
    key(container, "ArrowDown"); // Dublin -> Cork
    key(container, "ArrowDown"); // Cork -> (Galway disabled) -> Limerick
    flush();
    expect(document.querySelector(K.optionActive)?.textContent).toBe("Limerick");
    key(container, "Enter");
    flush();
    expect(onChange.mock.calls[0][0]).toBe("lim");
    expect(isOpen()).toBe(false);
    key(container, "ArrowDown");
    flush();
    expect(isOpen()).toBe(true);
    // the open list starts on the selected option
    expect(document.querySelector(K.optionActive)?.textContent).toBe("Limerick");
    key(container, "Escape");
    flush();
    expect(isOpen()).toBe(false);
  });

  test("disabled: does not open", () => {
    const { container } = render(<Select disabled options={OPTS} />);
    open(container);
    flush();
    expect(isOpen()).toBe(false);
    expect(input(container).disabled).toBe(true);
  });

  test("Form disabled and Form.Item validation status reach the Select", async () => {
    const a = render(
      <Form disabled>
        <Form.Item name="city">
          <Select options={OPTS} />
        </Form.Item>
      </Form>,
    );
    expect(input(a.container).disabled).toBe(true);
    a.unmount();
    const b = render(
      <Form>
        <Form.Item name="city" validateStatus="error" help="Required">
          <Select options={OPTS} />
        </Form.Item>
      </Form>,
    );
    expect(/status-error|--error/.test(q(b.container, K.root).className)).toBe(true);
  });

  test("Form.Item name: value / onChange wired by the form", async () => {
    let form;
    const Wrapper = () => {
      [form] = Form.useForm();
      return (
        <Form form={form} initialValues={{ city: "cor" }}>
          <Form.Item name="city">
            <Select options={OPTS} />
          </Form.Item>
        </Form>
      );
    };
    const { container } = render(<Wrapper />);
    expect(shownValue(container)).toBe("Cork");
    open(container);
    flush();
    pick("Limerick");
    flush();
    expect(form.getFieldValue("city")).toBe("lim");
  });

  test("id and aria-* go on the input; onFocus / onBlur fire", () => {
    const onFocus = jest.fn();
    const onBlur = jest.fn();
    const { container } = render(
      <Select id="city-select" aria-label="City" aria-describedby="city-err" options={OPTS} onFocus={onFocus} onBlur={onBlur} />,
    );
    const el = input(container);
    expect(el.id).toBe("city-select");
    expect(el.getAttribute("aria-label")).toBe("City");
    expect(el.getAttribute("aria-describedby")).toBe("city-err");
    fireEvent.focus(el);
    fireEvent.blur(el);
    flush();
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  test("ref.focus() focuses the input", () => {
    const ref = React.createRef();
    const { container } = render(<Select ref={ref} options={OPTS} />);
    act(() => ref.current.focus());
    expect(document.activeElement).toBe(input(container));
  });

  test("popup class: classNames.popup.root or popupClassName; a string classNames.popup is ignored", () => {
    const listHas = (cls) => !!document.querySelector(`${K.openList}.${cls}, .${cls} ${K.option}, ${K.openList} .${cls}`);
    const a = render(<Select options={OPTS} classNames={{ popup: "as-string" }} />);
    act(() => open(a.container));
    flush();
    expect(isOpen()).toBe(true);
    expect(document.querySelector(".as-string")).toBeNull();
    a.unmount();
    document.body.innerHTML = "";
    const b = render(<Select options={OPTS} classNames={{ popup: { root: "as-root" } }} />);
    act(() => open(b.container));
    flush();
    expect(listHas("as-root")).toBe(true);
    b.unmount();
    document.body.innerHTML = "";
    const c = render(<Select options={OPTS} popupClassName="as-prop" />);
    act(() => open(c.container));
    flush();
    expect(listHas("as-prop")).toBe(true);
  });

  test("className and style land on the root", () => {
    const { container } = render(<Select className="summary-input" style={{ width: 180 }} options={OPTS} />);
    const root = q(container, K.root);
    expect(root.classList.contains("summary-input")).toBe(true);
    expect(root.style.width).toBe("180px");
  });
});

// ---- behaviour pinned from antd 5.29 / rc-select 14.16 (first run with SELECT_IMPL=antd) -----
const NULL_VALUE_SHOWS = [null, "P"];
const CLEAR_SINGLE_ARGS = [undefined, undefined];
const DEFAULT_FILTER_OR = ["Cork"];
const SORT_WITHOUT_SEARCH = ["Dublin", "Kilkenny", "Limerick"];
const ON_SEARCH_SEQUENCE = ["x", "xy"];
const ON_SEARCH_BLUR_SEQUENCE = ["ab", ""]; // blur with search text left: onSearch("") (none after a pick)
const MAX_TAG_TAGS = ["Dublin", "+ 2 ..."];
const TAG_NEW_OPTION_ARG = [{}];
const DUPLICATE_PICK_KEY = "b";
// a value whose option has left the list: what the box shows (rc-select keeps a label cache)
const LABEL_AFTER_OPTIONS_REPLACED = { controlled: "Alpha", uncontrolled: "Alpha" };
// two options with one value: antd shows the label of the last of them (its value map keeps the last)
const DUPLICATE_LABEL_SHOWN = "Audit Department";
// antd 5 default optionFilterProp is "value": label / children / other fields are not searched.
const DEFAULT_FILTER_FIELDS = { labelOnly: [], extraField: [], childValueOnly: ["Dublin"], childTextOnly: [] };
// tag remove and Backspace call onDeselect; clear does not
const DESELECT_SEQUENCE = ["dub", "lim"];
// tags: leaving with text creates the tag; multiple: drops the text; neither calls onSearch("")
const BLUR_WITH_TEXT = {
  tagsBlur: { values: [["Bray"]], search: ["Bray"] },
  multipleBlur: { values: [], search: ["Co"] },
};
// a pick clears the text without calling onSearch(""); the list stays open
const MULTI_PICK_SEARCH = { search: ["li"], text: "", open: true };
// action menu: options listed by their value (empty children); the box stays empty after a pick
const ACTION_MENU = { options: ["New Email", "New Call", "New Letter"], shownAfterPick: null };
// defaultValue matching an option's label, not its value: shown as given
const DEFAULT_VALUE_NOT_AN_OPTION = "Date Flagged";
