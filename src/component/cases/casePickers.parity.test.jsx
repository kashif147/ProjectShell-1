/**
 * Phase 3d-5 (case pickers): written against antd's Select first (develop, before the swap), then
 * run unchanged on the kit Select, and on antd again through ui/select after the swap:
 *
 *   CASEPICKER_IMPL=antd CI=true npx react-scripts test --watchAll=false casePickers.parity  (ui/select -> antd)
 *   CI=true npx react-scripts test --watchAll=false casePickers.parity                        (kit, default)
 *
 * GroupPicker (async group search: the search sent on focus and on typing, debounced; options as
 * the server returns them; the picked group passed with its data; the create form's Dynamic
 * criteria as tags with "," separators), LinkedCasesPicker (no search for empty text; the case
 * itself and cases already linked left out; onAdd with the id; what the box shows after a pick
 * when the options are cleared) and IrFields' Issue Designation (search on focus and typing, the
 * saved label, the label kept when a new search no longer lists the value, clear). The APIs are
 * mocked; nothing is sent anywhere.
 */
import React, { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import GroupPicker from "./GroupPicker";
import LinkedCasesPicker from "./LinkedCasesPicker";
import IrFields from "./IrFields";
import { fetchGroups, fetchGroupById, fetchGroupMembers, createGroup } from "../../services/groupsApi";
import { fetchIssueById, searchIssues, searchIssueDesignations } from "../../services/issuesApi";

const IMPL = process.env.CASEPICKER_IMPL === "antd" ? "antd" : "kit";
// After 3d-5 these pickers import the kit Select; this puts antd's back under them.
// Unconditional: babel-jest hoists jest.mock only to the top of its own block, so a mock inside
// `if (...)` runs after the imports and never applies; the factory reads the switch instead.
jest.mock("../../ui/select", () => {
  if (process.env.CASEPICKER_IMPL !== "antd") return jest.requireActual("../../ui/select");
  const { Select } = jest.requireActual("antd");
  return { __esModule: true, Select, default: Select };
});

jest.mock("../../ui/feedback", () => ({ message: { error: jest.fn(), success: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("../../services/groupsApi", () => ({
  fetchGroups: jest.fn(),
  fetchGroupById: jest.fn(),
  fetchGroupMembers: jest.fn(),
  createGroup: jest.fn(),
}));
jest.mock("../../services/issuesApi", () => ({
  fetchIssueById: jest.fn(),
  searchIssues: jest.fn(),
  searchIssueDesignations: jest.fn(),
}));
jest.mock("../../hooks/useTeamUsers", () => ({
  useTeamUserOptions: () => ({ options: [], loading: false }),
  withSelectedUserOption: (options) => options,
}));
// MyInput (group name / description) reads the countries list from the store
jest.mock("react-redux", () => ({
  useSelector: (fn) => fn({ countries: { countriesData: [], loadingC: false } }),
  useDispatch: () => jest.fn(),
}));
jest.mock("../profile/MemberSearch", () => () => <div data-testid="member-search" />);

const GROUPS = [
  { _id: "G1", name: "Ward A", membershipMode: "STATIC" },
  { _id: "G2", name: "Region South", membershipMode: "DYNAMIC" },
];
const CASES = [
  { _id: "I1", caseTitle: "This case", internalReferenceNumber: "IR-1" },
  { _id: "I2", caseTitle: "Overtime claim", internalReferenceNumber: "IR-2" },
  { _id: "I3", caseTitle: "Grading appeal", internalReferenceNumber: "IR-3" },
  { _id: "I4", caseTitle: "Linked already", internalReferenceNumber: "IR-4" },
];
const DESIGNATIONS = [
  { id: "D1", displayName: "Grievance" },
  { id: "D2", displayName: "Disciplinary" },
  { id: "D3", code: "GRD" },
];

beforeAll(() => {
  if (!window.matchMedia) {
    window.matchMedia = (query) => ({
      matches: false, media: query, onchange: null,
      addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    });
  }
});
beforeEach(() => {
  jest.useFakeTimers();
  // plain implementations (CRA's resetMocks clears them before each test)
  fetchGroups.mockImplementation(({ search }) =>
    Promise.resolve({ groups: GROUPS.filter((g) => g.name.toLowerCase().includes((search || "").toLowerCase())) }),
  );
  createGroup.mockImplementation((payload) => Promise.resolve({ _id: "G9", ...payload }));
  fetchGroupById.mockImplementation((id) => Promise.resolve(GROUPS.find((g) => g._id === id) || null));
  fetchGroupMembers.mockImplementation(() => Promise.resolve({ total: 3 }));
  fetchIssueById.mockImplementation((id) => Promise.resolve(CASES.find((c) => c._id === id) || null));
  searchIssues.mockImplementation((q) => Promise.resolve(CASES.filter((c) => c.caseTitle.toLowerCase().includes(q.toLowerCase()) || q === "IR")));
  searchIssueDesignations.mockImplementation((q) =>
    Promise.resolve(DESIGNATIONS.filter((d) => (d.displayName || d.code).toLowerCase().includes((q || "").toLowerCase()))),
  );
});
afterEach(() => {
  current = null;
  act(() => jest.runOnlyPendingTimers());
  jest.useRealTimers();
  document.body.innerHTML = "";
});

// ---- the select's DOM, antd or kit -------------------------------------------------------------
// The selector set follows the select under test (IrFields also holds a kit CustomSelect).
let current = null;
const usesKit = () => (current ? current.classList.contains("ps-select") : !!document.querySelector(".ps-select"));
const use = (root) => {
  current = root;
  return root;
};
const K = () =>
  usesKit()
    ? { root: ".ps-select", control: ".ps-select__control", input: ".ps-select__input", option: ".ps-select__popup .ps-select__option", value: ".ps-select__value", placeholder: ".ps-select__placeholder", openList: ".ps-select__popup", tag: ".ps-select__tag-text", tagRemove: ".ps-select__tag-remove", clear: ".ps-select__clear" }
    : { root: ".ant-select", control: ".ant-select-selector", input: ".ant-select-selection-search-input", option: ".ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option", value: ".ant-select-selection-item", placeholder: ".ant-select-selection-placeholder", openList: ".ant-select-dropdown:not(.ant-select-dropdown-hidden)", tag: ".ant-select-selection-item-content", tagRemove: ".ant-select-selection-item-remove", clear: ".ant-select-clear" };
// let the debounce (300ms) and the mocked request settle
const settle = async (ms = 350) => {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
  await act(async () => {
    await Promise.resolve();
  });
  await act(async () => {
    jest.advanceTimersByTime(50);
  });
};
const selects = () => [...document.querySelectorAll(K().root)].filter((e) => !e.closest(K().openList));
const inputOf = (root) => use(root).querySelector(K().input);
const shown = (root) => {
  use(root);
  const v = root.querySelector(K().value);
  if (v && v.getBoundingClientRect && getComputedStyle(v).visibility !== "hidden") return v.textContent;
  return (root.querySelector(K().placeholder) || {}).textContent ?? null;
};
const optionTexts = () => [...document.querySelectorAll(K().option)].map((o) => o.textContent);
const isOpen = () => !!document.querySelector(K().openList);
const pick = async (text) => {
  const o = [...document.querySelectorAll(K().option)].find((x) => x.textContent === text);
  if (!o) throw new Error(`no option "${text}" in [${optionTexts().join(", ")}]`);
  fireEvent.click(o);
  await settle(50);
};
const focusAndOpen = async (root) => {
  use(root);
  fireEvent.focus(inputOf(root));
  fireEvent.mouseDown(root.querySelector(K().control));
  await settle();
};
const typeIn = async (root, text) => {
  fireEvent.change(inputOf(root), { target: { value: text } });
  await settle();
};
const tagTexts = (root) => [...root.querySelectorAll(K().tag)].map((t) => t.textContent);

// ---- GroupPicker -------------------------------------------------------------------------------
function GroupHost({ onChange }) {
  const [value, setValue] = useState(null);
  return (
    <GroupPicker
      value={value}
      onChange={(id, group) => {
        onChange(id, group);
        setValue(id);
      }}
    />
  );
}

describe(`GroupPicker (${IMPL})`, () => {
  test("focus searches with no text; typing searches (debounced); options as returned; a pick passes the group", async () => {
    const onChange = jest.fn();
    render(<GroupHost onChange={onChange} />);
    const box = selects()[0];
    // the switch is applied: the implementation under test renders
    expect(box.classList.contains(IMPL === "kit" ? "ps-select" : "ant-select")).toBe(true);
    expect(shown(box)).toBe("Search group by name...");
    await focusAndOpen(box);
    expect(fetchGroups.mock.calls.map(([a]) => a.search)).toEqual([""]);
    expect(optionTexts()).toEqual(["Ward A (Static)", "Region South (Dynamic)"]);
    fireEvent.change(inputOf(box), { target: { value: "r" } });
    fireEvent.change(inputOf(box), { target: { value: "re" } });
    await settle();
    // one request for the last text (300ms debounce)
    expect(fetchGroups.mock.calls.map(([a]) => a.search)).toEqual(["", "re"]);
    expect(optionTexts()).toEqual(["Region South (Dynamic)"]);
    await pick("Region South (Dynamic)");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0]).toBe("G2");
    expect(onChange.mock.calls[0][1]).toEqual(GROUPS[1]);
    // the picked group shows as a tag; the search box is gone
    expect(screen.getByText("Region South (Dynamic)")).toBeInTheDocument();
    expect(selects()).toHaveLength(0);
  });

  test("no match: the list shows nothing (notFoundContent null)", async () => {
    render(<GroupHost onChange={jest.fn()} />);
    const box = selects()[0];
    await focusAndOpen(box);
    await typeIn(box, "zz");
    expect(optionTexts()).toEqual([]);
    expect(isOpen()).toBe(LIST_SHOWN_WHEN_EMPTY_AND_NULL);
  });

  test("create form, Dynamic: criteria are tags (typed + Enter, ',' separated), removable; Save Group sends them", async () => {
    const onChange = jest.fn();
    render(<GroupHost onChange={onChange} />);
    fireEvent.click(screen.getByText("Create new group"));
    fireEvent.change(document.querySelector('input[name="groupName"]'), { target: { value: "South wards" } });
    fireEvent.click(screen.getByText("Dynamic (criteria, resolved live)"));
    await settle(50);
    // 6 criteria selects follow the (still empty) group search
    const criteria = selects().slice(1);
    expect(criteria).toHaveLength(6);
    expect(criteria.map((c) => shown(c))).toEqual([
      "Add work location(s)...", "Add section(s)...", "Add grade(s)...", "Add branch(s)...", "Add region(s)...", "Add membership category(s)...",
    ]);
    const work = criteria[0];
    fireEvent.change(inputOf(work), { target: { value: "Ward 1,Ward 2," } });
    await settle(50);
    expect(tagTexts(selects()[1])).toEqual(["Ward 1", "Ward 2"]);
    fireEvent.change(inputOf(selects()[1]), { target: { value: "Ward 3" } });
    await settle(50);
    fireEvent.keyDown(inputOf(selects()[1]), { key: "Enter", code: "Enter", keyCode: 13, which: 13 });
    await settle(50);
    expect(tagTexts(selects()[1])).toEqual(["Ward 1", "Ward 2", "Ward 3"]);
    // remove "Ward 2"
    fireEvent.click(selects()[1].querySelectorAll(K().tagRemove)[1]);
    await settle(50);
    expect(tagTexts(selects()[1])).toEqual(["Ward 1", "Ward 3"]);
    fireEvent.click(screen.getByText("Save Group"));
    await settle(50);
    expect(createGroup).toHaveBeenCalledTimes(1);
    expect(createGroup.mock.calls[0][0]).toEqual({
      name: "South wards",
      description: null,
      membershipMode: "DYNAMIC",
      staticMemberIds: [],
      criteria: { workLocation: ["Ward 1", "Ward 3"], section: [], grade: [], branch: [], region: [], membershipCategory: [] },
    });
    expect(onChange.mock.calls[0][0]).toBe("G9");
  });
});

// ---- LinkedCasesPicker -------------------------------------------------------------------------
describe(`LinkedCasesPicker (${IMPL})`, () => {
  const renderIt = (props = {}) => {
    const onAdd = jest.fn();
    render(
      <MemoryRouter>
        <LinkedCasesPicker issueId="I1" linkedIssueIds={[]} onAdd={onAdd} onRemove={jest.fn()} {...props} />
      </MemoryRouter>,
    );
    return onAdd;
  };

  test("no search for empty text; the case itself and linked cases left out; a pick calls onAdd", async () => {
    const onAdd = renderIt({ linkedIssueIds: ["I4"] });
    const box = selects()[0];
    expect(shown(box)).toBe("Search case by reference or title...");
    await focusAndOpen(box);
    expect(searchIssues).not.toHaveBeenCalled();
    await typeIn(box, "IR");
    expect(searchIssues.mock.calls).toEqual([["IR"]]);
    expect(optionTexts()).toEqual(["Overtime claim (IR-2)", "Grading appeal (IR-3)"]);
    await pick("Grading appeal (IR-3)");
    expect(onAdd.mock.calls).toEqual([["I3"]]);
    // the options are cleared after a pick; what the box shows then
    expect(shown(selects()[0])).toBe(LINKED_BOX_AFTER_PICK);
  });

  test("clearing the text empties the options without a search", async () => {
    renderIt();
    const box = selects()[0];
    await focusAndOpen(box);
    await typeIn(box, "over");
    expect(optionTexts()).toEqual(["Overtime claim (IR-2)"]);
    await typeIn(box, "");
    expect(searchIssues.mock.calls).toEqual([["over"]]);
    expect(optionTexts()).toEqual([]);
  });
});

// ---- IrFields: Issue Designation ---------------------------------------------------------------
describe(`IrFields Issue Designation (${IMPL})`, () => {
  function IrHost({ initial, onField }) {
    const [values, setValues] = useState(initial);
    return (
      <IrFields
        values={values}
        onChange={(field, value) => {
          onField(field, value);
          setValues((v) => ({ ...v, [field]: value }));
        }}
        caseTypeOptions={[{ value: "INDV", label: "Individual" }]}
      />
    );
  }
  const designation = () =>
    [...document.querySelectorAll(".my-input-wrapper")].find((w) => /Issue Designation/.test(w.querySelector("label")?.textContent || "")).querySelector(".ps-select, .ant-select");

  test("saved label shown; focus searches all; typing searches; a pick sets the id and label; the label stays when a search no longer lists it", async () => {
    const onField = jest.fn();
    render(<IrHost initial={{ caseType: "INDV", issueDesignation: "D1", issueDesignationLabel: "Grievance" }} onField={onField} />);
    expect(shown(designation())).toBe("Grievance");
    await focusAndOpen(designation());
    expect(searchIssueDesignations.mock.calls).toEqual([[""]]);
    expect(optionTexts()).toEqual(["Grievance", "Disciplinary", "GRD"]);
    await typeIn(designation(), "dis");
    expect(searchIssueDesignations.mock.calls).toEqual([[""], ["dis"]]);
    expect(optionTexts()).toEqual(["Disciplinary"]);
    await pick("Disciplinary");
    expect(onField.mock.calls).toEqual([
      ["issueDesignation", "D2"],
      ["issueDesignationLabel", "Disciplinary"],
    ]);
    expect(shown(designation())).toBe("Disciplinary");
    // a new search that does not list D2: the box keeps its label
    await focusAndOpen(designation());
    await typeIn(designation(), "gri");
    expect(optionTexts()).toEqual(["Grievance"]);
    fireEvent.keyDown(inputOf(designation()), { key: "Escape", code: "Escape", keyCode: 27, which: 27 });
    fireEvent.keyDown(inputOf(designation()), { key: "Escape", code: "Escape", keyCode: 27, which: 27 });
    fireEvent.blur(inputOf(designation()));
    await settle(50);
    expect(shown(designation())).toBe("Disciplinary");
  });

  test("clear: id and label set to null (onChange, then onClear)", async () => {
    const onField = jest.fn();
    render(<IrHost initial={{ caseType: "INDV", issueDesignation: "D1", issueDesignationLabel: "Grievance" }} onField={onField} />);
    fireEvent.mouseEnter(use(designation()));
    fireEvent.mouseDown(designation().querySelector(K().clear));
    await settle(50);
    expect(onField.mock.calls).toEqual(CLEAR_CALLS);
    expect(shown(designation())).toBe("Search issue designation...");
  });
});

// ---- behaviour pinned from antd 5.29 (first run on develop, antd) ------------------------------
// an async select with no options and notFoundContent null: antd shows no list
const LIST_SHOWN_WHEN_EMPTY_AND_NULL = false;
// LinkedCasesPicker (value={undefined}: uncontrolled) after a pick, options cleared: the picked label
const LINKED_BOX_AFTER_PICK = "Grading appeal (IR-3)";
// IrFields clear: onChange(undefined) sets both null, then onClear sets both null again
const CLEAR_CALLS = [
  ["issueDesignation", null],
  ["issueDesignationLabel", null],
  ["issueDesignation", null],
  ["issueDesignationLabel", null],
];
