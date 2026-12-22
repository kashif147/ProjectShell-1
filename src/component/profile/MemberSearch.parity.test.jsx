/**
 * Phase 3f (Member Search): MemberSearch itself (no mock of it), run once against antd's
 * AutoComplete + Input (AUTOCOMPLETE_IMPL=antd swaps ui/auto-complete and ui/input back to antd)
 * and once against the kit (default). Same assertions both ways.
 *
 * Pinned (owner, 2026-12-22: preserve search criteria, tenant scoping, permission behaviour,
 * selected member identifiers, dependent fields and API requests):
 * - The request: GET {profile service}/profile/search?q=<trimmed text, not encoded> with only the
 *   stored token as Bearer (tenant scoping and permissions are the token's, server side), 300ms
 *   after the last keystroke, never under 2 characters, and not for the text a selection shows.
 *   A late answer to an older search is dropped.
 * - Results: an exact membership number shows only that member; otherwise membership numbers that
 *   start with the text first, then by number.
 * - A pick, per onSelectBehavior: "callback" calls onSelectCallback(memberData, parsed) with the
 *   option's JSON round-trip (identifiers as returned), shows "Name (number)", loads the member's
 *   active subscription; "none" shows it and loads the subscription; "navigate" (top bar) asks the
 *   unsaved-changes guard, then loads the profile search and subscription and opens /Details for
 *   the member's _id (refused guard: nothing happens); a controlled host receives the shown text
 *   and never the option's JSON.
 * - Keys: Enter picks the first result (as antd: an option moved to with the arrows is not the one
 *   picked); Escape clears the text and calls onClear.
 * - The clear button clears and calls onClear; the no-match row offers Add Member, which hands the
 *   text to onAddMember and clears without onClear; disabled (prop) disables the field.
 *
 * Fixtures are fictional.
 */
import React from "react";
import { act, fireEvent, render } from "@testing-library/react";
import axios from "axios";
import MemberSearch from "./MemberSearch";

// Unconditional mocks that read the switch in their factories (a jest.mock inside `if` is never applied).
jest.mock("../../ui/auto-complete", () => {
  if (process.env.AUTOCOMPLETE_IMPL !== "antd") return jest.requireActual("../../ui/auto-complete");
  const { AutoComplete } = jest.requireActual("antd");
  return { __esModule: true, AutoComplete, default: AutoComplete };
});
jest.mock("../../ui/input", () => {
  if (process.env.AUTOCOMPLETE_IMPL !== "antd") return jest.requireActual("../../ui/input");
  const { Input } = jest.requireActual("antd");
  return { __esModule: true, Input, default: Input };
});
jest.mock("axios");
jest.mock("../../ui/feedback", () => ({
  message: { success: jest.fn(), error: jest.fn(), warning: jest.fn(), info: jest.fn() },
}));
const mockDispatched = [];
jest.mock("react-redux", () => ({
  useDispatch: () => (action) => {
    mockDispatched.push(action);
    return { unwrap: () => Promise.resolve({}) };
  },
}));
jest.mock("../../features/profiles/SearchProfile", () => ({
  searchProfiles: (term) => ({ type: "searchProfiles", term }),
}));
jest.mock("../../features/subscription/profileSubscriptionSlice", () => ({
  getSubscriptionByProfileId: (args) => ({ type: "getSubscriptionByProfileId", args }),
  profileDetailActiveSubscriptionArgs: { isCurrent: "true", subscriptionStatus: "Active", fallbackAllIfEmpty: true },
}));
const mockNavigate = jest.fn();
jest.mock("react-router-dom", () => ({ useNavigate: () => mockNavigate }));
let mockGuardAnswer = true;
const mockGuard = jest.fn();
const mockAllowNext = jest.fn();
jest.mock("../../context/UnsavedFormContext", () => ({
  useConfirmUnsavedLeave: () => mockGuard,
  useAllowNextNavigationAfterConfirm: () => mockAllowNext,
}));

const IMPL = process.env.AUTOCOMPLETE_IMPL === "antd" ? "antd" : "kit";
const ANTD = IMPL === "antd";
const OPTION = ANTD
  ? ".ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option"
  : ".ps-autocomplete__option";
const BASE = "https://profile.example.test/api";
const TOKEN = "test-token-not-real";

const member = (id, no, forename, surname, extra = {}) => ({
  _id: id,
  membershipNumber: no,
  personalInfo: { title: "Mx", forename, surname },
  contactInfo: { personalEmail: `${forename.toLowerCase()}@example.com`, mobileNumber: "", fullAddress: "1 Example Road" },
  additionalInformation: { membershipStatus: "Active" },
  professionalDetails: { grade: "Grade A" },
  ...extra,
});
const ANN = member("p-ann", "EX102", "Ann", "Example", { memberId: "M-ann" });
const BOB = member("p-bob", "EX10", "Bob", "Sample");
const CAT = member("p-cat", "ZZ100", "Cat", "Test");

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
  process.env.REACT_APP_PROFILE_SERVICE_URL = BASE;
});

let results;
beforeEach(() => {
  localStorage.setItem("token", TOKEN);
  results = [ANN, BOB, CAT];
  axios.get.mockReset();
  axios.get.mockImplementation(() => Promise.resolve({ data: { data: { results } } }));
  mockDispatched.length = 0;
  mockNavigate.mockReset();
  // CRA's jest config resets mock implementations before each test.
  mockGuard.mockReset();
  mockGuard.mockImplementation(() => Promise.resolve(mockGuardAnswer));
  mockAllowNext.mockClear();
  mockGuardAnswer = true;
  jest.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  console.log.mockRestore();
  document.body.innerHTML = "";
});

const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const field = (c) => c.querySelector("input");
const type = (c, text) => fireEvent.change(field(c), { target: { value: text } });
const key = (c, k, code) => fireEvent.keyDown(field(c), { key: k, code: k, which: code, keyCode: code });
const options = () => [...document.querySelectorAll(OPTION)];
const optionTexts = () => options().map((o) => o.textContent);
const searchUrls = () => axios.get.mock.calls.map((c) => c[0]);
const search = async (c, text) => {
  act(() => field(c).focus());
  type(c, text);
  await wait(400);
};

function Controlled({ log, ...props }) {
  const [value, setValue] = React.useState("");
  return (
    <MemberSearch
      {...props}
      value={value}
      onChange={(v) => {
        log.push(v);
        setValue(v);
      }}
    />
  );
}

describe(`MemberSearch parity (${IMPL})`, () => {
  test("the search request: trimmed, not encoded, Bearer token only, after 300ms, 2+ characters", async () => {
    const { container } = render(<MemberSearch onSelectBehavior="callback" />);
    act(() => field(container).focus());
    type(container, "a");
    await wait(400);
    expect(axios.get).not.toHaveBeenCalled();
    type(container, " ex 1&b ");
    await wait(200);
    expect(axios.get).not.toHaveBeenCalled();
    await wait(200);
    expect(axios.get).toHaveBeenCalledTimes(1);
    expect(axios.get.mock.calls[0]).toEqual([`${BASE}/profile/search?q=ex 1&b`, { headers: { Authorization: `Bearer ${TOKEN}` } }]);
  });

  test("only the last text is searched; a late answer to an older search is dropped", async () => {
    let resolveFirst;
    axios.get.mockImplementationOnce(() => new Promise((r) => (resolveFirst = r)));
    const { container } = render(<MemberSearch onSelectBehavior="callback" />);
    await search(container, "ex");
    results = [CAT];
    type(container, "zz");
    await wait(400);
    await act(async () => resolveFirst({ data: { data: { results: [ANN, BOB] } } }));
    await wait(10);
    expect(searchUrls()).toEqual([`${BASE}/profile/search?q=ex`, `${BASE}/profile/search?q=zz`]);
    expect(optionTexts().map((t) => t.split("•")[0].trim())).toEqual(["Mx Cat Test"]);
  });

  test("ranking: membership numbers starting with the text first, then by number; an exact number alone", async () => {
    const { container } = render(<MemberSearch onSelectBehavior="callback" />);
    await search(container, "ex1");
    expect(optionTexts().map((t) => t.split("•")[1].trim())).toEqual(["EX10", "EX102", "ZZ100"]);
    type(container, "ex10");
    await wait(400);
    expect(optionTexts().map((t) => t.split("•")[1].trim())).toEqual(["EX10"]);
  });

  test("callback: onSelectCallback gets the member as returned, the field shows Name (number), the subscription loads", async () => {
    const calls = [];
    const onSelectCallback = jest.fn((m, parsed) => calls.push([m, parsed]));
    const { container } = render(<MemberSearch onSelectBehavior="callback" onSelectCallback={onSelectCallback} />);
    await search(container, "ex");
    const requests = axios.get.mock.calls.length;
    fireEvent.click(options()[1]);
    await wait(400);
    expect(onSelectCallback).toHaveBeenCalledTimes(1);
    const [m, parsed] = calls[0];
    expect(m).toEqual(ANN);
    expect(m).not.toBe(ANN); // the option's JSON round-trip, not the live object
    expect(parsed).toEqual({ displayValue: "Ann Example", membershipNumber: "EX102", searchTerm: "ex", memberData: ANN });
    expect(field(container).value).toBe("Ann Example (EX102)");
    expect(mockDispatched).toEqual([
      { type: "getSubscriptionByProfileId", args: { profileId: "p-ann", isCurrent: "true", subscriptionStatus: "Active", fallbackAllIfEmpty: true } },
    ]);
    expect(axios.get.mock.calls.length).toBe(requests); // the shown text is not searched
    expect(options()).toEqual([]);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test("controlled host: receives the typed text and the shown text, never the option's JSON", async () => {
    const log = [];
    const { container } = render(<Controlled log={log} onSelectBehavior="callback" onSelectCallback={() => {}} />);
    await search(container, "ex");
    fireEvent.click(options()[0]);
    await wait(400);
    expect(log).toEqual(["ex", "Bob Sample (EX10)"]);
    expect(field(container).value).toBe("Bob Sample (EX10)");
    expect(axios.get).toHaveBeenCalledTimes(1);
  });

  test("none: shows the member and loads the subscription, no callback, no navigation", async () => {
    const { container } = render(<MemberSearch onSelectBehavior="none" />);
    await search(container, "ex");
    fireEvent.click(options()[2]);
    await wait(400);
    expect(field(container).value).toBe("Cat Test (ZZ100)");
    expect(mockDispatched.map((a) => a.type)).toEqual(["getSubscriptionByProfileId"]);
    expect(mockDispatched[0].args.profileId).toBe("p-cat");
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test("navigate (top bar): guard, profile search + subscription, then /Details for the member", async () => {
    const { container } = render(<MemberSearch headerStyle showStatus={false} />);
    await search(container, "ex");
    fireEvent.click(options()[1]);
    await wait(400);
    expect(mockGuard).toHaveBeenCalledTimes(1);
    expect(mockDispatched).toEqual([
      { type: "searchProfiles", term: "ex" },
      { type: "getSubscriptionByProfileId", args: { profileId: "p-ann", isCurrent: "true", subscriptionStatus: "Active", fallbackAllIfEmpty: true } },
    ]);
    expect(mockAllowNext).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    const [arg] = mockNavigate.mock.calls[0];
    expect(arg.pathname).toBe("/Details");
    expect(arg.search).toContain("p-ann");
    expect(arg.state).toEqual({ name: "Ann Example", code: "EX102", search: "Profile", memberData: ANN, searchTerm: "ex" });
    expect(field(container).value).toBe("");
  });

  test("navigate refused by the unsaved-changes guard: nothing loaded, no navigation", async () => {
    mockGuardAnswer = false;
    const { container } = render(<MemberSearch headerStyle showStatus={false} />);
    await search(container, "ex");
    fireEvent.click(options()[0]);
    await wait(400);
    expect(mockGuard).toHaveBeenCalledTimes(1);
    expect(mockDispatched).toEqual([]);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test("Enter picks the first result, also after moving down with the arrows (as antd)", async () => {
    const onSelectCallback = jest.fn();
    const { container } = render(<MemberSearch onSelectBehavior="callback" onSelectCallback={onSelectCallback} />);
    await search(container, "ex");
    key(container, "ArrowDown", 40);
    key(container, "ArrowDown", 40);
    await wait(20);
    key(container, "Enter", 13);
    await wait(400);
    expect(onSelectCallback).toHaveBeenCalledTimes(1);
    expect(onSelectCallback.mock.calls[0][0]._id).toBe("p-bob");
    expect(field(container).value).toBe("Bob Sample (EX10)");
  });

  test("Escape clears the text and calls onClear; so does the clear button", async () => {
    const onClear = jest.fn();
    const { container } = render(<MemberSearch onSelectBehavior="callback" onClear={onClear} />);
    await search(container, "ex");
    key(container, "Escape", 27);
    await wait(20);
    expect(field(container).value).toBe("");
    expect(onClear).toHaveBeenCalledTimes(1);
    await search(container, "zz");
    const clearButton = [...container.querySelectorAll("button")].find((b) => b.textContent === "×");
    fireEvent.click(clearButton);
    await wait(20);
    expect(field(container).value).toBe("");
    expect(onClear).toHaveBeenCalledTimes(2);
  });

  test("no match: Add Member hands over the text and clears without onClear", async () => {
    results = [];
    const onAddMember = jest.fn();
    const onClear = jest.fn();
    const { container } = render(
      <MemberSearch onSelectBehavior="callback" onAddMember={onAddMember} addMemberLabel="Add as new attendee" onClear={onClear} />,
    );
    await search(container, "Nobody Here");
    expect(container.textContent).toContain('No member found for "Nobody Here"');
    const inList = [...document.querySelectorAll(`${OPTION} button`)].find((b) => b.textContent.includes("Add as new attendee"));
    expect(inList).toBeTruthy();
    fireEvent.click(inList);
    await wait(20);
    expect(onAddMember).toHaveBeenCalledWith("Nobody Here");
    expect(onClear).not.toHaveBeenCalled();
    expect(field(container).value).toBe("");
  });

  test("disable prop disables the field; placeholder per layout", async () => {
    const { container, rerender } = render(<MemberSearch disable />);
    expect(field(container).disabled).toBe(true);
    expect(field(container).placeholder).toBe("Search by name, email, membership number...");
    rerender(<MemberSearch headerStyle />);
    expect(field(container).disabled).toBe(false);
    expect(field(container).placeholder).toBe("Search by name, email, or membership number...");
    rerender(<MemberSearch compactOptions />);
    expect(field(container).placeholder).toBe("Search member...");
  });

  test("status line: Found N member(s) when showStatus", async () => {
    const { container } = render(<MemberSearch onSelectBehavior="callback" />);
    await search(container, "ex");
    expect(container.textContent).toContain('Found 3 member(s) for "ex"');
  });
});
