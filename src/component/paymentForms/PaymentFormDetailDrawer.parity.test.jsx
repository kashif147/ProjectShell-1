/**
 * Phase 2f-3: the real payment form detail drawer on antd's Drawer (DRAWER_IMPL=antd) and on the
 * kit Drawer (default). Same assertions both ways: every close path reaches handleClose once, the
 * delete pop-confirm is nested inside the drawer, workflow actions call the same API once, Save
 * runs the same validation, loading keeps the footer, compose Save stays disabled until a member.
 */
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as api from "../../api/paymentFormApi";
import PaymentFormDetailDrawer from "./PaymentFormDetailDrawer";

jest.mock("antd/es/input/TextArea", () => require("antd/lib/input/TextArea"));
jest.mock("../../ui/form", () =>
  process.env.FORM_IMPL === "antd" ? { Form: require("antd").Form } : jest.requireActual("../../ui/form"),
);
jest.mock("../../ui/drawer", () =>
  process.env.DRAWER_IMPL === "antd" ? { Drawer: require("antd").Drawer } : jest.requireActual("../../ui/drawer"),
);
jest.mock("../../api/paymentFormApi");
jest.mock("../../ui/feedback", () => ({
  message: { success: jest.fn(), error: jest.fn(), warning: jest.fn(), info: jest.fn() },
}));
const mockState = { lookups: { branchOptions: [], workLocationOptions: [{ label: "x" }] }, countries: { countriesOptions: [] } };
const mockDispatch = () => {};
jest.mock("react-redux", () => ({ useDispatch: () => mockDispatch, useSelector: (fn) => fn(mockState) }));
jest.mock("../profile/MemberSearch", () => () => <input aria-label="Member search" />);

const ANTD = process.env.DRAWER_IMPL === "antd";
const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const button = (label) => screen.queryAllByRole("button").find((b) => b.textContent.trim() === label);
const escapeOn = (el) => fireEvent.keyDown(el, { key: "Escape", code: "Escape", keyCode: 27, which: 27 });
const dialogEl = () => document.querySelector(ANTD ? ".ant-drawer-content" : ".ps-drawer");
const closeEl = () => document.querySelector(ANTD ? ".ant-drawer-close" : ".ps-drawer__close");
const maskEl = () => document.querySelector(ANTD ? ".ant-drawer-mask" : ".ps-drawer-mask");
const footerLabels = () =>
  [...document.querySelectorAll(ANTD ? ".ant-drawer-footer button" : ".ps-drawer__footer button")].map((b) =>
    b.textContent.trim(),
  );

const draft = {
  _id: "f1",
  status: "draft",
  formType: "STANDING_ORDER",
  membershipNumber: "B1",
  standingOrder: {},
};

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
  window.scrollTo = () => {};
});
beforeEach(() => {
  jest.clearAllMocks();
  api.getPaymentForm.mockResolvedValue(draft);
});

const renderExisting = (props = {}) =>
  render(<PaymentFormDetailDrawer open formId="f1" onClose={jest.fn()} onUpdated={jest.fn()} {...props} />);

test("existing draft: workflow actions in the footer; close, Escape, mask and Cancel each reach onClose once", async () => {
  const onClose = jest.fn();
  renderExisting({ onClose });
  await wait(50);
  expect(api.getPaymentForm).toHaveBeenCalledWith("f1");
  expect(footerLabels()).toEqual(["Delete", "Cancel", "Save draft", "Mark submitted", "Verify", "Reject", "Approve"]);
  fireEvent.click(closeEl());
  expect(onClose).toHaveBeenCalledTimes(1);
  await act(async () => escapeOn(dialogEl()));
  expect(onClose).toHaveBeenCalledTimes(2);
  await act(async () => fireEvent.click(maskEl()));
  expect(onClose).toHaveBeenCalledTimes(3);
  await act(async () => fireEvent.click(button("Cancel")));
  expect(onClose).toHaveBeenCalledTimes(4);
});

test("Approve calls the API once while saving (repeat click ignored), then onUpdated", async () => {
  let resolveApprove;
  api.approvePaymentForm.mockImplementation(() => new Promise((r) => (resolveApprove = r)));
  const onUpdated = jest.fn();
  renderExisting({ onUpdated });
  await wait(50);
  await act(async () => fireEvent.click(button("Approve")));
  await act(async () => fireEvent.click(button("Approve")));
  expect(api.approvePaymentForm).toHaveBeenCalledTimes(1);
  expect(api.approvePaymentForm).toHaveBeenCalledWith("f1");
  await act(async () => resolveApprove({ ...draft, status: "approved" }));
  await wait(10);
  expect(onUpdated).toHaveBeenCalledTimes(1);
});

test("Save draft runs the same validation: a required field missing, no update request", async () => {
  renderExisting();
  await wait(50);
  await act(async () => fireEvent.click(button("Save draft")));
  await wait(50);
  expect(api.updatePaymentForm).not.toHaveBeenCalled();
  expect(screen.getAllByText("Start date is required").length).toBeGreaterThan(0);
});

test("Delete pop-confirm sits inside the drawer: Escape closes only it; Delete deletes, then closes", async () => {
  api.deletePaymentForm.mockResolvedValue({});
  const onClose = jest.fn();
  const onUpdated = jest.fn();
  renderExisting({ onClose, onUpdated });
  await wait(50);
  await act(async () => fireEvent.click(button("Delete")));
  await wait(50);
  expect(screen.getByText("Delete this payment form?")).toBeTruthy();
  const confirm = screen.getByText("Delete this payment form?");
  await act(async () => escapeOn(confirm));
  await wait(300);
  expect(screen.queryByText("Delete this payment form?")).toBeNull();
  expect(onClose).not.toHaveBeenCalled();
  expect(dialogEl()).toBeTruthy();
  await act(async () => fireEvent.click(button("Delete")));
  await wait(50);
  const confirmBox = screen.getByText("Delete this payment form?").closest("[data-ps-popconfirm]");
  const confirmDelete = [...confirmBox.querySelectorAll("button")].find((b) => b.textContent.trim() === "Delete");
  await act(async () => fireEvent.click(confirmDelete));
  await wait(50);
  expect(api.deletePaymentForm).toHaveBeenCalledWith("f1");
  expect(onUpdated).toHaveBeenCalledTimes(1);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("while the form loads the footer (Cancel) stays available", async () => {
  api.getPaymentForm.mockImplementation(() => new Promise(() => {}));
  const onClose = jest.fn();
  renderExisting({ onClose });
  await wait(50);
  expect(button("Cancel")).toBeTruthy();
  await act(async () => fireEvent.click(button("Cancel")));
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("new form (compose): Save disabled until a member is chosen; Cancel closes", async () => {
  const onClose = jest.fn();
  render(<PaymentFormDetailDrawer open createMode createFormType="STANDING_ORDER" onClose={onClose} />);
  await wait(50);
  expect(footerLabels()).toEqual(["Cancel", "Save"]);
  expect(button("Save").disabled).toBe(true);
  await act(async () => fireEvent.click(button("Cancel")));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(api.createPaymentForm).not.toHaveBeenCalled();
});

test("kit only: title in the header, Delete at the footer's left, Cancel first on the right", async () => {
  if (ANTD) return;
  renderExisting();
  await wait(50);
  expect(document.querySelector(".ps-drawer__title").textContent).toBeTruthy();
  expect(document.querySelector(".ps-drawer__subtitle").textContent).toContain("B1");
  const danger = document.querySelector(".ps-drawer__footer .payment-form-drawer__footer-danger");
  expect(danger && danger.textContent.trim()).toBe("Delete");
  await waitFor(() => expect(document.querySelector(".ps-drawer").style.width).toBe("880px"));
});
