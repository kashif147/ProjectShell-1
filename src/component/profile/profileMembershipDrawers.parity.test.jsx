/**
 * Phase 2f-4 (profile and membership): the real drawers on antd's Drawer (DRAWER_IMPL=antd) and on
 * the kit Drawer (default). Same assertions both ways: titles, actions calling the same handlers,
 * × / Escape / footer Cancel reaching the same close handler.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import axios from "axios";
import MemberProfileDrawer from "./MemberProfileDrawer";
import SubscriptionHistoryDetail from "../common/SubscriptionHistoryDetail";
import TransferRequests from "../TransferRequests";
import CancellationDrawer from "../cancallation/CancellationDrawer";
import CancallationDrawer from "../common/cancallation/CancallationDrawer";
import MyAlert from "../common/MyAlert";

jest.mock("antd/es/input/TextArea", () => require("antd/lib/input/TextArea"));
jest.mock("antd/es/checkbox/Checkbox", () => require("antd/lib/checkbox/Checkbox"));
jest.mock("../../ui/drawer", () =>
  process.env.DRAWER_IMPL === "antd" ? { Drawer: require("antd").Drawer } : jest.requireActual("../../ui/drawer"),
);
jest.mock("axios");
jest.mock("../common/MyAlert", () => jest.fn());
jest.mock("../common/AppTabs", () => () => <div>Profile tabs</div>);
jest.mock("../../features/profiles/TransferRequest", () => ({ getTransferRequest: () => ({ type: "noop" }) }));
jest.mock("../../context/CampaignDetailsProvider", () => ({
  useReminders: () => ({ cancallationbyId: { title: "Cancellation batch A", members: [] }, getCancellationById: () => {} }),
}));
const mockState = {
  lookups: {},
  countries: { countriesData: [], loadingC: false },
  filterTransfer: {
    filteredData: {
      _id: "t1",
      profileId: { personalInfo: { forename: "Ann", surname: "Lee" }, membershipNumber: "B9" },
    },
  },
};
const mockDispatch = jest.fn();
jest.mock("react-redux", () => ({ useDispatch: () => mockDispatch, useSelector: (fn) => fn(mockState) }));

const ANTD = process.env.DRAWER_IMPL === "antd";
const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const button = (label) => screen.queryAllByRole("button").find((b) => b.textContent.trim() === label);
const escapeOn = (el) => fireEvent.keyDown(el, { key: "Escape", code: "Escape", keyCode: 27, which: 27 });
const dialogEl = () => document.querySelector(ANTD ? ".ant-drawer-content" : ".ps-drawer");
const closeEl = () => document.querySelector(ANTD ? ".ant-drawer-close" : ".ps-drawer__close");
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
beforeEach(() => {
  jest.clearAllMocks();
  axios.get.mockResolvedValue({ data: { data: [] } });
});

async function expectCloses(onClose, { cancel = true } = {}) {
  fireEvent.click(closeEl());
  expect(onClose).toHaveBeenCalledTimes(1);
  await act(async () => escapeOn(dialogEl()));
  expect(onClose).toHaveBeenCalledTimes(2);
  if (cancel) {
    await act(async () => fireEvent.click(button("Cancel")));
    expect(onClose).toHaveBeenCalledTimes(3);
  }
}

test("Member profile drawer: title, profile tabs inside, no footer; × and Escape close", async () => {
  const onClose = jest.fn();
  render(<MemberProfileDrawer open onClose={onClose} profileId="p1" memberName="Ann Lee" />);
  await wait(50);
  expect(screen.getByText("Member — Ann Lee")).toBeTruthy();
  expect(await screen.findByText("Profile tabs")).toBeTruthy();
  expect(footerLabels()).toEqual([]);
  await expectCloses(onClose, { cancel: false });
});

test("Subscription Details: title, no footer; × and Escape close", async () => {
  const onClose = jest.fn();
  render(<SubscriptionHistoryDetail open onClose={onClose} subscription={{ _id: "s1", membershipCategory: "General" }} />);
  await wait(50);
  expect(screen.getByText("Subscription Details")).toBeTruthy();
  expect(footerLabels()).toEqual([]);
  await expectCloses(onClose, { cancel: false });
});

test("Transfer request: Approve sends the same request, then closes; Cancel / × / Escape close", async () => {
  axios.put.mockResolvedValue({ data: {} });
  // It keeps its own open state, so each close path gets a fresh drawer.
  for (const close of [() => fireEvent.click(closeEl()), () => escapeOn(dialogEl()), () => fireEvent.click(button("Cancel"))]) {
    const onCloseOne = jest.fn();
    const { unmount } = render(<TransferRequests open onClose={onCloseOne} />);
    await wait(50);
    expect(screen.getByText(/Transfer Request & History - Ann/)).toBeTruthy();
    expect(footerLabels()).toEqual(["Cancel", "Approve"]);
    await act(async () => close());
    expect(onCloseOne).toHaveBeenCalledTimes(1);
    unmount();
  }
  const onClose = jest.fn();
  render(<TransferRequests open onClose={onClose} />);
  await wait(50);
  await act(async () => fireEvent.click(button("Approve")));
  await wait(10);
  expect(axios.put).toHaveBeenCalledWith(
    expect.stringContaining("/transfer-request/"),
    expect.objectContaining({ action: "APPROVE" }),
    expect.any(Object),
  );
  expect(MyAlert).toHaveBeenCalledWith("success", "Transfer Request Approved", expect.any(String));
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("Cancellation (campaign card): Trigger Batch moves as it is (no handler); Cancel / × / Escape close", async () => {
  const onClose = jest.fn();
  render(<CancellationDrawer open onClose={onClose} />);
  await wait(50);
  expect(screen.getAllByText("Cancellation batch A").length).toBeGreaterThan(0);
  expect(footerLabels()).toEqual(["Cancel", "Trigger Batch"]);
  fireEvent.click(button("Trigger Batch"));
  expect(onClose).not.toHaveBeenCalled();
  await expectCloses(onClose);
});

test("Cancellation (table): Process Batch moves as it is (no handler); Cancel / × / Escape close", async () => {
  const onClose = jest.fn();
  render(<CancallationDrawer isOpen onClose={onClose} />);
  await wait(50);
  expect(screen.getAllByText("Cancellation").length).toBeGreaterThan(0);
  expect(footerLabels()).toEqual(["Cancel", "Process Batch"]);
  fireEvent.click(button("Process Batch"));
  expect(onClose).not.toHaveBeenCalled();
  await expectCloses(onClose);
});
