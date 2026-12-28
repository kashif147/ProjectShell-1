/**
 * Phase 2f-2 (finance and batches): the real drawers on antd's Drawer (DRAWER_IMPL=antd) and on the
 * kit Drawer (default). Same assertions both ways: same title, same actions calling the same
 * handlers, close / Escape / footer Cancel reach the same close handler. Only placement changes
 * (actions were in the header `extra` or title, now in the footer).
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import axios from "axios";
import { ExcelContext } from "../../context/ExcelContext";
import ManualPaymentEntry from "./ManualPaymentEntryDrawer";
import TrigerBatchMemberDrawer from "./TrigerBatchMemberDrawer";
import TrigerReminderDrawer from "../reminders/TrigerReminderDrawer";
import BatchDrawer from "../reminders/BatchDrawer";
import CornMarketDrawer from "../cornmarket/CornMarketDrawer";
import SimpleBatch from "../../pages/membership/SimpleBatch";
import MyAlert from "../common/MyAlert";

jest.mock("antd/es/checkbox/Checkbox", () => require("antd/lib/checkbox/Checkbox"));
jest.mock("antd/es/input/TextArea", () => require("antd/lib/input/TextArea"));
jest.mock("../../ui/drawer", () =>
  process.env.DRAWER_IMPL === "antd" ? { Drawer: require("antd").Drawer } : jest.requireActual("../../ui/drawer"),
);
jest.mock("axios");
// 3h-3: the form container on antd's Form (FORM_IMPL=antd) or the kit Form (default)
jest.mock("../../ui/form", () =>
  process.env.FORM_IMPL === "antd" ? { Form: require("antd").Form } : jest.requireActual("../../ui/form"),
);
jest.mock("../common/MyAlert", () => jest.fn());
jest.mock("../../ui/feedback", () => ({ message: { success: jest.fn(), error: jest.fn(), warning: jest.fn() } }));
jest.mock("../../context/TableColumnsContext ", () => ({ useTableColumns: () => ({ ProfileDetails: [] }) }));
// "Pick member" selects a fictional member (Manual Payment Entry requires one since the P1 fix)
jest.mock("../profile/MemberSearch", () => ({ onSelectCallback }) => (
  <>
    <input aria-label="Member search" />
    {onSelectCallback && (
      <button
        type="button"
        onClick={() => onSelectCallback({ _id: "p1", membershipNumber: "B00099", personalInfo: { forename: "Alex", surname: "Example" } })}
      >
        Pick member
      </button>
    )}
  </>
));
const mockState = { countries: { countriesData: [], loadingC: false } };
const mockDispatch = () => {};
jest.mock("react-redux", () => ({ useDispatch: () => mockDispatch, useSelector: (fn) => fn(mockState) }));
jest.mock("react-router-dom", () => ({ useLocation: () => ({ pathname: "/NewGraduate" }), useNavigate: () => jest.fn() }));

const ANTD = process.env.DRAWER_IMPL === "antd";
const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const button = (label) => screen.queryAllByRole("button").find((b) => b.textContent.trim() === label);
const escapeOn = (el) => fireEvent.keyDown(el, { key: "Escape", code: "Escape", keyCode: 27, which: 27 });
const closeButton = () =>
  document.querySelector(ANTD ? ".ant-drawer-close" : ".ps-drawer__close");
const dialog = () => document.querySelector(ANTD ? ".ant-drawer-content" : ".ps-drawer");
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
afterEach(() => jest.clearAllMocks());

const withExcel = (ui) => (
  <ExcelContext.Provider value={{ batchTotals: {}, excelData: [] }}>{ui}</ExcelContext.Provider>
);

// close button, Escape and footer Cancel each call the close handler once
async function expectCloses(onClose) {
  fireEvent.click(closeButton());
  expect(onClose).toHaveBeenCalledTimes(1);
  await act(async () => escapeOn(dialog()));
  expect(onClose).toHaveBeenCalledTimes(2);
  await act(async () => fireEvent.click(button("Cancel")));
  expect(onClose).toHaveBeenCalledTimes(3);
}

describe.each([
  ["Reminders", TrigerReminderDrawer, "Run"],
  ["Batch Members", TrigerBatchMemberDrawer, "Save"],
  ["Corn Market", CornMarketDrawer, "Process Batch"],
])("%s drawer", (title, Component, primary) => {
  test("title, footer Cancel + primary (unchanged, no handler), every close path calls onClose", async () => {
    const onClose = jest.fn();
    render(withExcel(<Component isOpen onClose={onClose} />));
    await wait(50);
    expect(screen.getAllByText(title).length).toBeGreaterThan(0);
    expect(footerLabels()).toEqual(["Cancel", primary]);
    fireEvent.click(button(primary));
    expect(onClose).not.toHaveBeenCalled();
    await expectCloses(onClose);
  });
});

describe("Batch Management drawer", () => {
  test("Trigger Batch keeps its disabled state; Cancel and close call onClose", async () => {
    const onClose = jest.fn();
    render(<BatchDrawer open onClose={onClose} isDisable />);
    await wait(50);
    expect(screen.getByText("Batch Management")).toBeTruthy();
    expect(footerLabels()).toEqual(["Cancel", "Trigger Batch"]);
    expect(button("Trigger Batch").disabled).toBe(true);
    await expectCloses(onClose);
  });
});

describe("Create batch drawer (SimpleBatch)", () => {
  test("Create runs the same validation (no request with an empty form); close paths call onClose", async () => {
    const onClose = jest.fn();
    const onSubmit = jest.fn();
    render(<SimpleBatch open onClose={onClose} onSubmit={onSubmit} />);
    await wait(50);
    expect(screen.getByText(/Create .* Batch/)).toBeTruthy();
    expect(footerLabels()).toEqual(["Cancel", "Create"]);
    await act(async () => fireEvent.click(button("Create")));
    expect(MyAlert).toHaveBeenCalledWith("error", "Validation Error", expect.any(String));
    expect(axios.post).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
    await expectCloses(onClose);
  });
});

describe("Manual Payment Entry drawer", () => {
  test("Submit posts to the batch and shows loading; Cancel and close run handleClose (onClose)", async () => {
    let resolvePost;
    axios.post.mockImplementation(() => new Promise((r) => (resolvePost = r)));
    const onClose = jest.fn();
    const onSuccess = jest.fn();
    render(
      withExcel(
        <ManualPaymentEntry open onClose={onClose} onSuccess={onSuccess} batchId="b1" batchSummryData={{ batchRef: "R1" }} />,
      ),
    );
    await wait(50);
    expect(screen.getByText("Manual Payment Entry")).toBeTruthy();
    expect(footerLabels()).toEqual(["Cancel", "Submit"]);
    // P0 fix (2026-12-28): no request without an amount above zero (before, Submit posted even
    // when empty); with one, the body carries amountCents
    await act(async () => fireEvent.click(button("Submit")));
    expect(axios.post).not.toHaveBeenCalled();
    const current = [...document.querySelectorAll("label")].find((l) => l.textContent.trim().startsWith("Current"));
    fireEvent.change(current.closest(".ps-field, .my-input-wrapper").querySelector("input"), { target: { value: "15.15" } });
    await wait(20);
    // P1 fix (2026-12-28): an amount without a picked member sends nothing either
    await act(async () => fireEvent.click(button("Submit")));
    expect(axios.post).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(button("Pick member")));
    await act(async () => fireEvent.click(button("Submit")));
    expect(axios.post).toHaveBeenCalledWith(
      expect.stringContaining("/batch-details/add-profile/b1"),
      expect.objectContaining({ membershipNumber: "B00099", badgeReferenceNumber: "R1", amountCents: 1515 }),
      expect.any(Object),
    );
    expect(button("Submit").className).toMatch(/ant-btn-loading/);
    await act(async () => resolvePost({ data: {} }));
    await wait(10);
    expect(onSuccess).toHaveBeenCalled();
    onClose.mockClear();
    await expectCloses(onClose);
  });
});
