/**
 * Phase 2f-5 (duplicates and merge): the real drawers on antd's Drawer (DRAWER_IMPL=antd) and on
 * the kit Drawer (default). Merges are covered here, never run on DEV: the same payload reaches
 * onConfirm, Confirm stays disabled until reviewed, loading / disabled states hold, and
 * × / Escape / footer Cancel reach the same close handler.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import axios from "axios";
import DuplicateProfileMergeDrawer from "./DuplicateProfileMergeDrawer";
import MergeConfirmation from "../profile/MergeConfirmation";
import DuplicateMembers from "../profile/DuplicateMembers";

jest.mock("antd/es/checkbox/Checkbox", () => require("antd/lib/checkbox/Checkbox"));
jest.mock("../../ui/drawer", () =>
  process.env.DRAWER_IMPL === "antd" ? { Drawer: require("antd").Drawer } : jest.requireActual("../../ui/drawer"),
);
jest.mock("axios");
jest.mock("../../ui/feedback", () => ({ message: { error: jest.fn(), success: jest.fn() } }));
jest.mock("react-redux", () => ({
  useDispatch: () => jest.fn(),
  useSelector: (fn) => fn({ lookups: { membershipCategoryOptions: [] } }),
}));
const mockMergeHandler = jest.fn();
jest.mock("../profile/MergeAndReview", () => {
  const ReactActual = jest.requireActual("react");
  return ({ onMergeClick }) => {
    ReactActual.useEffect(() => {
      onMergeClick(mockMergeHandler);
    }, [onMergeClick]);
    return <div>Merge and review content</div>;
  };
});
// Renders each column of the first row, so the row's Merge button is there to press.
jest.mock("../common/MyTable", () => ({ columns, dataSource }) => (
  <div>
    {(columns || []).map((c, i) => (
      <div key={i}>{c.render ? c.render(dataSource?.[0]?.[c.dataIndex], dataSource?.[0], 0) : null}</div>
    ))}
  </div>
));

const ANTD = process.env.DRAWER_IMPL === "antd";
const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const button = (label) => screen.queryAllByRole("button").find((b) => b.textContent.trim() === label);
const escapeOn = (el) => fireEvent.keyDown(el, { key: "Escape", code: "Escape", keyCode: 27, which: 27 });
const dialogEl = () => [...document.querySelectorAll(ANTD ? ".ant-drawer-content" : ".ps-drawer")].pop();
const closeEl = () => [...document.querySelectorAll(ANTD ? ".ant-drawer-close" : ".ps-drawer__close")].pop();
const isOpen = () =>
  ANTD
    ? !!document.querySelector(".ant-drawer-open")
    : [...document.querySelectorAll("[data-ps-drawer]")].some((r) => r.getAttribute("data-state") === "open");
const footerLabels = () =>
  [...document.querySelectorAll(ANTD ? ".ant-drawer-footer button" : ".ps-drawer__footer button")].map((b) =>
    b.textContent.trim(),
  );

beforeAll(() => {
  window.matchMedia =
    window.matchMedia ||
    ((query) => ({
      matches: false,
      media: query,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
    }));
});
beforeEach(() => jest.clearAllMocks());

const FIELDS = [
  { path: "personalInfo.forename", label: "Forename", sectionLabel: "Personal", applicationValue: "Ann", profileValue: "Anne", defaultSource: "APPLICATION", hasConflict: true },
  { path: "contactInfo.mobile", label: "Mobile", sectionLabel: "Personal", applicationValue: "087", profileValue: "086", defaultSource: "PROFILE", hasConflict: true },
];

async function closesThreeWays(onClose) {
  fireEvent.click(closeEl());
  expect(onClose).toHaveBeenCalledTimes(1);
  await act(async () => escapeOn(dialogEl()));
  expect(onClose).toHaveBeenCalledTimes(2);
  await act(async () => fireEvent.click(button("Cancel")));
  expect(onClose).toHaveBeenCalledTimes(3);
}

describe("Merge Profile drawer (DuplicateProfileMergeDrawer)", () => {
  test("application mode: Merge passes the chosen values, after a changed choice", async () => {
    axios.get.mockResolvedValue({ data: { data: { fields: FIELDS } } });
    const onConfirm = jest.fn();
    render(
      <DuplicateProfileMergeDrawer open onClose={jest.fn()} applicationId="a1" profileId="p1" onConfirm={onConfirm} />,
    );
    await wait(20);
    expect(axios.get).toHaveBeenCalledWith(
      expect.stringContaining("/applications/a1/duplicate-merge-compare/p1"),
      expect.any(Object),
    );
    expect(screen.getByText("Merge Profile")).toBeTruthy();
    expect(footerLabels()).toEqual(["Cancel", "Merge"]);
    // Keep the profile's forename instead of the application's.
    const checkboxes = screen.getAllByRole("checkbox");
    await act(async () => fireEvent.click(checkboxes[1]));
    await act(async () => fireEvent.click(button("Merge")));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledWith({ "personalInfo.forename": "PROFILE", "contactInfo.mobile": "PROFILE" });
  });

  test("profile mode: Merge passes choices with master and absorbed profiles", async () => {
    axios.get.mockResolvedValue({ data: { data: { fields: FIELDS } } });
    const onConfirm = jest.fn();
    render(
      <DuplicateProfileMergeDrawer
        open
        mode="profile"
        onClose={jest.fn()}
        sourceProfileId="s1"
        targetProfileId="t1"
        onConfirm={onConfirm}
      />,
    );
    await wait(20);
    expect(axios.get).toHaveBeenCalledWith(expect.stringContaining("/profile/s1/duplicate-merge-compare/t1"), expect.any(Object));
    await act(async () => fireEvent.click(button("Merge")));
    expect(onConfirm).toHaveBeenCalledWith({
      mergeFieldChoices: { "personalInfo.forename": "APPLICATION", "contactInfo.mobile": "PROFILE" },
      masterProfileId: "s1",
      absorbedProfileId: "t1",
    });
  });

  test("Merge is disabled with no fields and shows loading while confirming", async () => {
    axios.get.mockResolvedValue({ data: { data: { fields: [] } } });
    const onConfirm = jest.fn();
    const { rerender } = render(
      <DuplicateProfileMergeDrawer open onClose={jest.fn()} applicationId="a1" profileId="p1" onConfirm={onConfirm} />,
    );
    await wait(20);
    expect(button("Merge").disabled).toBe(true);
    fireEvent.click(button("Merge"));
    expect(onConfirm).not.toHaveBeenCalled();
    axios.get.mockResolvedValue({ data: { data: { fields: FIELDS } } });
    rerender(
      <DuplicateProfileMergeDrawer open confirming onClose={jest.fn()} applicationId="a2" profileId="p1" onConfirm={onConfirm} />,
    );
    await wait(20);
    const merge = screen.queryAllByRole("button").find((b) => /Merge$/.test(b.textContent.trim()));
    expect(merge.className).toMatch(/ant-btn-loading/);
  });

  test("× / Escape / Cancel close; nothing is merged", async () => {
    axios.get.mockResolvedValue({ data: { data: { fields: FIELDS } } });
    const onClose = jest.fn();
    const onConfirm = jest.fn();
    render(<DuplicateProfileMergeDrawer open onClose={onClose} applicationId="a1" profileId="p1" onConfirm={onConfirm} />);
    await wait(20);
    await closesThreeWays(onClose);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});

describe("Confirm Member Record Merge (MergeConfirmation)", () => {
  test("Confirm stays disabled until reviewed, then confirms once", async () => {
    const onConfirm = jest.fn();
    render(<MergeConfirmation open onClose={jest.fn()} onConfirm={onConfirm} />);
    await wait(10);
    expect(screen.getByText("Confirm Member Record Merge")).toBeTruthy();
    // Kit-only: the warning is the kit subtitle (antd has no subtitle; it was part of the custom title node).
    if (!ANTD) expect(screen.getByText(/This action is permanent/)).toBeTruthy();
    expect(footerLabels()).toEqual(["Cancel", "Confirm merge"]);
    expect(button("Confirm merge").disabled).toBe(true);
    fireEvent.click(button("Confirm merge"));
    expect(onConfirm).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole("checkbox")));
    expect(button("Confirm merge").disabled).toBe(false);
    await act(async () => fireEvent.click(button("Confirm merge")));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    // The review tick is cleared after confirming.
    expect(button("Confirm merge").disabled).toBe(true);
  });

  test("× / Escape / Cancel close and clear the review tick", async () => {
    const onClose = jest.fn();
    render(<MergeConfirmation open onClose={onClose} onConfirm={jest.fn()} />);
    await wait(10);
    await act(async () => fireEvent.click(screen.getByRole("checkbox")));
    await closesThreeWays(onClose);
    expect(button("Confirm merge").disabled).toBe(true);
  });
});

describe("Merge & Review drawer (DuplicateMembers, not mounted)", () => {
  test("Merge Profiles calls the review's merge handler; Cancel / × / Escape close", async () => {
    render(<DuplicateMembers />);
    await wait(10);
    const openRow = () =>
      act(async () => fireEvent.click(screen.queryAllByRole("button").find((b) => /Merge/i.test(b.textContent))));
    expect(isOpen()).toBe(false);
    await openRow();
    await wait(10);
    expect(isOpen()).toBe(true);
    expect(screen.getByText("Merge and review content")).toBeTruthy();
    expect(footerLabels()).toEqual(["Cancel", "Merge Profiles"]);
    await act(async () => fireEvent.click(button("Merge Profiles")));
    expect(mockMergeHandler).toHaveBeenCalledTimes(1);
    for (const close of [() => fireEvent.click(button("Cancel")), () => fireEvent.click(closeEl()), () => escapeOn(dialogEl())]) {
      await act(async () => close());
      await wait(10);
      expect(isOpen()).toBe(false);
      await openRow();
      await wait(10);
      expect(isOpen()).toBe(true);
    }
  });
});
