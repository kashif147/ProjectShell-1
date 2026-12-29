/**
 * Phase 2e: real modal call sites, run once on antd's Modal (MODAL_IMPL=antd) and once on the
 * kit Modal (default). Same assertions both ways: the swap must not change what each site does.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import axios from "axios";
import DisconnectEntraDialog from "../tenant/auth/DisconnectEntraDialog";
import UndoCancellationModal from "./UndoCancellationModal";
import IdleModal from "./IdleModal";
import MyAlert from "./MyAlert";
import { redirectToMicrosoftLogout } from "../../utils/microsoftLogout";

jest.mock("../../ui/modal", () =>
  process.env.MODAL_IMPL === "antd" ? { Modal: require("antd").Modal } : jest.requireActual("../../ui/modal"),
);
jest.mock("axios");
jest.mock("./MyAlert", () => jest.fn());
jest.mock("../../config/serviceUrls", () => ({ getSubscriptionServiceBaseUrl: () => "https://sub.test/api" }));
// CustomSelect is not under test here: a plain select with the same onChange contract.
jest.mock("./CustomSelect", () => ({ label, options, value, onChange }) => (
  <label>
    {label}
    <select aria-label={label} value={value} onChange={onChange}>
      <option value="">-</option>
      {options.map((o) => (
        <option key={o.key} value={o.key}>
          {o.label}
        </option>
      ))}
    </select>
  </label>
));
jest.mock("../../utils/microsoftLogout", () => ({ redirectToMicrosoftLogout: jest.fn() }));
jest.mock("../../utils/tenantStorage", () => ({ clearTenantStorage: jest.fn() }));
const idle = {};
jest.mock("react-idle-timer", () => ({
  useIdleTimer: (opts) => {
    idle.opts = opts;
    idle.activate = idle.activate || jest.fn();
    return { getRemainingTime: () => 0, activate: idle.activate };
  },
}));

const ANTD = process.env.MODAL_IMPL === "antd";
const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const dialogEl = () => document.querySelector('[role="dialog"]');
const wrapEl = () => document.querySelector(ANTD ? ".ant-modal-wrap" : ".ps-modal-wrap");
const button = (label) => screen.getAllByRole("button").find((b) => b.textContent.trim() === label);
const escape = () => fireEvent.keyDown(dialogEl(), { key: "Escape", code: "Escape", keyCode: 27, which: 27 });
const maskClick = () => {
  const w = wrapEl();
  fireEvent.mouseDown(w);
  fireEvent.mouseUp(w);
  fireEvent.click(w);
};

beforeAll(() => {
  if (!window.matchMedia)
    window.matchMedia = () => ({
      matches: false,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
    });
});
beforeEach(() => jest.clearAllMocks());

describe(`modal call sites on ${ANTD ? "antd" : "the kit"}`, () => {
  test("DisconnectEntraDialog: Cancel / close / Escape / mask cancel; the destructive button confirms", async () => {
    const onCancel = jest.fn();
    const onConfirm = jest.fn();
    render(<DisconnectEntraDialog open busy={false} onCancel={onCancel} onConfirm={onConfirm} />);
    await wait(50);
    expect(screen.getByText("Disconnect Microsoft Entra?")).toBeTruthy();
    await act(async () => fireEvent.click(button("Cancel")));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /close/i })));
    await act(async () => escape());
    await act(async () => maskClick());
    expect(onCancel).toHaveBeenCalledTimes(4);
    await act(async () => fireEvent.click(button("Disconnect Microsoft Entra")));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  test("DisconnectEntraDialog while busy: no close button, Escape and mask do nothing, Cancel disabled", async () => {
    const onCancel = jest.fn();
    const onConfirm = jest.fn();
    render(<DisconnectEntraDialog open busy onCancel={onCancel} onConfirm={onConfirm} />);
    await wait(50);
    expect(screen.queryByRole("button", { name: /close/i })).toBeNull();
    await act(async () => escape());
    await act(async () => maskClick());
    expect(button("Cancel").disabled).toBe(true);
    expect(onCancel).not.toHaveBeenCalled();
    expect(dialogEl()).toBeTruthy();
  });

  test("UndoCancellationModal: submit disabled until a reason; sends the same request; closes on success", async () => {
    const onClose = jest.fn();
    const onSuccess = jest.fn();
    axios.put.mockResolvedValue({ data: {} });
    render(<UndoCancellationModal visible subscriptionId=" sub1 " onClose={onClose} onSuccess={onSuccess} />);
    await wait(50);
    expect(screen.getByText("Undo Cancellation", { selector: ANTD ? ".ant-modal-title" : ".ps-modal__title" })).toBeTruthy();
    expect(button("Undo Cancellation").disabled).toBe(true);
    await act(async () =>
      fireEvent.change(screen.getByLabelText("Reason for Undoing Cancellation"), { target: { value: "rejoin" } }),
    );
    expect(button("Undo Cancellation").disabled).toBe(false);
    await act(async () => fireEvent.click(button("Undo Cancellation")));
    await wait(0);
    expect(axios.put).toHaveBeenCalledTimes(1);
    expect(axios.put.mock.calls[0][0]).toBe("https://sub.test/api/subscriptions/sub1/undo-resign");
    expect(axios.put.mock.calls[0][1]).toEqual({ reason: "rejoin" });
    expect(MyAlert).toHaveBeenCalledWith("success", "Membership cancellation has been undone.");
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("UndoCancellationModal: a failed request reports and stays open; Cancel / Escape close", async () => {
    const onClose = jest.fn();
    axios.put.mockRejectedValue({ response: { data: { message: "nope" } } });
    render(<UndoCancellationModal visible subscriptionId="s2" onClose={onClose} />);
    await wait(50);
    await act(async () =>
      fireEvent.change(screen.getByLabelText("Reason for Undoing Cancellation"), { target: { value: "other" } }),
    );
    await act(async () => fireEvent.click(button("Undo Cancellation")));
    await wait(0);
    expect(MyAlert).toHaveBeenCalledWith("error", "Failed to undo cancellation: nope");
    expect(onClose).not.toHaveBeenCalled();
    expect(button("Undo Cancellation").disabled).toBe(false);
    await act(async () => fireEvent.click(button("Cancel")));
    await act(async () => escape());
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  test("IdleModal: hidden until the prompt; no close button; Escape / mask keep it; Continue reactivates", async () => {
    render(<IdleModal />);
    expect(idle.opts.timeout).toBe(12 * 60 * 60 * 1000);
    expect(idle.opts.promptBeforeIdle).toBe(10 * 60 * 1000);
    expect(screen.queryByText("You have been inactive")).toBeNull();
    await act(async () => idle.opts.onPrompt());
    await wait(50);
    expect(screen.getByText("You have been inactive")).toBeTruthy();
    expect(screen.getByText("10 min 0 sec")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /close/i })).toBeNull();
    await act(async () => escape());
    await act(async () => maskClick());
    expect(screen.getByText("You have been inactive")).toBeTruthy();
    await act(async () => fireEvent.click(button("Continue")));
    await wait(400);
    expect(idle.activate).toHaveBeenCalledTimes(1);
    expect(redirectToMicrosoftLogout).not.toHaveBeenCalled();
  });

  test("IdleModal: Logout clears the session and redirects to Microsoft logout", async () => {
    localStorage.setItem("token", "t");
    render(<IdleModal />);
    await act(async () => idle.opts.onPrompt());
    await wait(50);
    await act(async () => fireEvent.click(button("Logout")));
    expect(localStorage.getItem("token")).toBeNull();
    expect(redirectToMicrosoftLogout).toHaveBeenCalledTimes(1);
  });
});
