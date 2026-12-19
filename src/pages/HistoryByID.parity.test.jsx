/**
 * Functional parity for the audit history filters (Phase 3d-6b): the resource type Select and the
 * attribute / user multi-selects (maxTagCount="responsive"), run once against antd's Select
 * (HISTORY_IMPL=antd) and once against the kit Select (default). Same assertions both ways:
 * options built from the audit items, mouse / keyboard / search picks filter the rows, clear and
 * Backspace remove values, a resource type change reloads and clears the attribute filter.
 * jsdom has no layout, so how many tags fit on the line is checked in the browser harness.
 */
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import HistoryByID from "./HistoryByID";
import { fetchMemberAuditHistory, fetchCrmUsersForActorLookup } from "../services/auditApi";

// The mock is unconditional and reads the switch in its factory (a jest.mock inside `if` is never
// applied).
jest.mock("../ui/select", () => {
  if (process.env.HISTORY_IMPL !== "antd") return jest.requireActual("../ui/select");
  const { Select } = jest.requireActual("antd");
  return { __esModule: true, Select, default: Select };
});
const SELECT_IMPL = process.env.HISTORY_IMPL === "antd" ? "antd" : "kit";

jest.mock("../services/auditApi", () => ({
  fetchMemberAuditHistory: jest.fn(),
  fetchCrmUsersForActorLookup: jest.fn(),
}));
// The grid itself is not under test: one line per row, "attribute|user".
jest.mock("../component/common/MyTable", () => ({ dataSource }) => (
  <ul data-testid="rows">
    {dataSource.map((r) => (
      <li key={r.key}>{`${r.attribute}|${r.user}`}</li>
    ))}
  </ul>
));

// Fictional audit items, all within the default 72-hour range.
const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
const ITEMS = [
  { auditLogId: "A1", field: "forename", oldValue: "Ann", newValue: "Anne", actorDisplayName: "Ann Example", occurredAt: ago(5), resourceType: "profile" },
  { auditLogId: "A2", field: "surname", oldValue: "Smyth", newValue: "Smith", actorDisplayName: "Bob Sample", occurredAt: ago(10), resourceType: "profile" },
  { auditLogId: "A3", field: "mobileNumber", oldValue: "0870000000", newValue: "0871111111", actorDisplayName: "Cara Test", occurredAt: ago(15), resourceType: "profile" },
  { auditLogId: "A4", field: "eircode", oldValue: "D01 X000", newValue: "D02 Y000", actorDisplayName: "Bob Sample", occurredAt: ago(20), resourceType: "profile" },
  { auditLogId: "A5", field: "gender", oldValue: "Female", newValue: "Other", actorDisplayName: "Ann Example", occurredAt: ago(25), resourceType: "profile" },
];
const ALL_ROWS = [
  "Forename(s)|Ann Example",
  "Surname|Bob Sample",
  "Mobile Number|Cara Test",
  "Eircode/Postcode|Bob Sample",
  "Gender|Ann Example",
];

const SEL = {
  root: SELECT_IMPL === "kit" ? ".ps-select" : ".ant-select",
  control: SELECT_IMPL === "kit" ? ".ps-select__control" : ".ant-select-selector",
  option: SELECT_IMPL === "kit" ? ".ps-select__option" : ".ant-select-item-option",
  selectedOption: SELECT_IMPL === "kit" ? ".ps-select__option--selected" : ".ant-select-item-option-selected",
  clear: SELECT_IMPL === "kit" ? ".ps-select__clear" : ".ant-select-clear",
};
const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const selects = () => [...document.querySelectorAll(SEL.root)].filter((el) => !el.parentElement.closest(SEL.root));
const rows = () => [...screen.getByTestId("rows").querySelectorAll("li")].map((li) => li.textContent);
const visibleOptions = () =>
  [...document.querySelectorAll(SEL.option)]
    .filter((o) => !o.closest(".ant-select-dropdown-hidden"))
    .map((o) => o.textContent.trim());
const selectedOptions = () =>
  [...document.querySelectorAll(SEL.selectedOption)]
    .filter((o) => !o.closest(".ant-select-dropdown-hidden"))
    .map((o) => o.textContent.trim());
const input = (el) => el.querySelector("input");
const open = async (el) => {
  await act(async () => fireEvent.mouseDown(el.querySelector(SEL.control)));
  await wait(50);
};
const pick = async (text) => {
  const o = [...document.querySelectorAll(SEL.option)].find(
    (x) => x.textContent.trim() === text && !x.closest(".ant-select-dropdown-hidden"),
  );
  await act(async () => fireEvent.click(o));
  await wait(50);
};
// a whole key press, down and up (antd ignores a second Enter until the first is released)
const key = (el, k, code) =>
  act(() => {
    const init = { key: k, code: k, keyCode: code, which: code };
    fireEvent.keyDown(input(el), init);
    fireEvent.keyUp(input(el), init);
  });
const close = async (el) => {
  await key(el, "Escape", 27);
  await wait(300);
};

beforeEach(() => {
  fetchMemberAuditHistory.mockImplementation(() => Promise.resolve({ items: ITEMS, total: ITEMS.length }));
  fetchCrmUsersForActorLookup.mockImplementation(() => Promise.resolve([]));
});
afterEach(() => {
  document.body.innerHTML = "";
});

// Stable id arrays, as the real call site (AppTabs) passes memoised ones: HistoryByID reloads, and
// clears its attribute filter, whenever these change identity.
const SUBSCRIPTION_IDS = ["S1"];
const APPLICATION_IDS = ["AP1"];
const renderPage = async () => {
  render(<HistoryByID profileId="P1" membershipNumber="M1" subscriptionIds={SUBSCRIPTION_IDS} applicationIds={APPLICATION_IDS} />);
  await waitFor(() => expect(rows()).toHaveLength(5));
  const [type, attribute, user] = selects();
  return { type, attribute, user };
};

test("filters render on the implementation under test, with their placeholders and all rows", async () => {
  const { type, attribute, user } = await renderPage();
  expect(selects()).toHaveLength(3);
  [type, attribute, user].forEach((el) => expect(el).not.toBeNull());
  expect(type.textContent).toContain("All types");
  expect(attribute.textContent).toContain("Filter by attribute");
  expect(user.textContent).toContain("Filter by user");
  expect(rows()).toEqual(ALL_ROWS);
});

test("attribute options come from the items, sorted by label; picks filter the rows and stay selected", async () => {
  const { attribute } = await renderPage();
  await open(attribute);
  expect(visibleOptions()).toEqual(["Eircode/Postcode", "Forename(s)", "Gender", "Mobile Number", "Surname"]);
  await pick("Surname");
  await pick("Gender");
  expect(rows()).toEqual(["Surname|Bob Sample", "Gender|Ann Example"]);
  // the list stays open on a multiple select, with both picks marked
  expect(selectedOptions()).toEqual(["Gender", "Surname"]);
  // picking a selected option again removes it
  await pick("Surname");
  expect(rows()).toEqual(["Gender|Ann Example"]);
  await close(attribute);
});

test("search by label, keyboard pick, Backspace removes the last value, clear restores every row", async () => {
  const { attribute } = await renderPage();
  await open(attribute);
  await act(async () => fireEvent.change(input(attribute), { target: { value: "mob" } }));
  await wait(50);
  expect(visibleOptions()).toEqual(["Mobile Number"]);
  await key(attribute, "Enter", 13);
  await wait(50);
  expect(rows()).toEqual(["Mobile Number|Cara Test"]);
  // the search text is cleared after the pick, as in antd
  expect(input(attribute).value).toBe("");
  await act(async () => fireEvent.change(input(attribute), { target: { value: "sur" } }));
  await wait(50);
  await key(attribute, "Enter", 13);
  await wait(50);
  expect(rows()).toEqual(["Surname|Bob Sample", "Mobile Number|Cara Test"]);
  // antd ignores Backspace for 250ms after a key pressed with search text (its clear lock)
  await wait(300);
  await key(attribute, "Backspace", 8);
  await wait(50);
  expect(rows()).toEqual(["Mobile Number|Cara Test"]);
  await close(attribute);
  const clear = attribute.querySelector(SEL.clear);
  expect(clear).not.toBeNull();
  await act(async () => {
    fireEvent.mouseDown(clear);
    fireEvent.click(clear);
  });
  await wait(50);
  expect(rows()).toEqual(ALL_ROWS);
});

test("user filter lists each actor once and filters the rows; combined with the attribute filter", async () => {
  const { attribute, user } = await renderPage();
  await open(user);
  expect(visibleOptions()).toEqual(["Ann Example", "Bob Sample", "Cara Test"]);
  await pick("Bob Sample");
  expect(rows()).toEqual(["Surname|Bob Sample", "Eircode/Postcode|Bob Sample"]);
  await close(user);
  await open(attribute);
  await pick("Eircode/Postcode");
  expect(rows()).toEqual(["Eircode/Postcode|Bob Sample"]);
  await close(attribute);
});

test("resource type change reloads with the type and clears the attribute filter", async () => {
  const { type, attribute } = await renderPage();
  await open(attribute);
  await pick("Gender");
  await close(attribute);
  expect(rows()).toEqual(["Gender|Ann Example"]);
  const calls = fetchMemberAuditHistory.mock.calls.length;
  await open(type);
  expect(visibleOptions()).toEqual(["All types", "Profile", "Subscription", "Application", "Finance"]);
  await pick("Profile");
  await waitFor(() => expect(fetchMemberAuditHistory.mock.calls.length).toBeGreaterThan(calls));
  expect(fetchMemberAuditHistory.mock.calls.at(-1)[0]).toEqual(expect.objectContaining({ profileId: "P1", resourceType: "profile" }));
  await waitFor(() => expect(rows()).toEqual(ALL_ROWS));
  expect(type.textContent).toContain("Profile");
});

test("no options: the multi-selects are disabled", async () => {
  fetchMemberAuditHistory.mockImplementation(() => Promise.resolve({ items: [], total: 0 }));
  render(<HistoryByID profileId="P1" subscriptionIds={SUBSCRIPTION_IDS} applicationIds={APPLICATION_IDS} />);
  await wait(100);
  const [, attribute, user] = selects();
  expect(input(attribute).disabled).toBe(true);
  expect(input(user).disabled).toBe(true);
});
