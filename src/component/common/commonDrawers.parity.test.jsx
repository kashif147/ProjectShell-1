/**
 * Phase 2f-9 (common drawers): the real drawers on antd's Drawer (DRAWER_IMPL=antd) and on the kit
 * Drawer (default). Officer assignment is covered here and never run on DEV (Assign / Unassign
 * write): one confirm, then the same callback with the same user and selection; Cancel / × / Escape
 * close without asking. Report Settings: the export / refresh actions still reach the report's
 * handlers and the drawer closes by × and Escape.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import ContactDrawer from "./ContactDrawer";
import ReportViewer from "./ReportViewer";
import MyConfirm from "./MyConfirm";

jest.mock("antd/es/checkbox/Checkbox", () => require("antd/lib/checkbox/Checkbox"));
jest.mock("../../ui/drawer", () =>
  process.env.DRAWER_IMPL === "antd" ? { Drawer: require("antd").Drawer } : jest.requireActual("../../ui/drawer"),
);
jest.mock("./MyConfirm", () => jest.fn());
// Export libraries are not under test (the report's own handlers are passed in).
jest.mock("jspdf", () => jest.fn());
jest.mock("jspdf-autotable", () => ({}));
jest.mock("xlsx", () => ({ utils: {}, writeFile: jest.fn() }));
jest.mock("../../ui/feedback", () => ({ message: { error: jest.fn(), success: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
const mockFetchCatalogRoles = jest.fn();
const mockFetchUsersByRoleId = jest.fn();
jest.mock("../../services/roleUsersService", () => ({
  fetchCatalogRoles: (...a) => mockFetchCatalogRoles(...a),
  fetchUsersByRoleId: (...a) => mockFetchUsersByRoleId(...a),
}));
jest.mock("../../utils/officerRoles", () => ({ resolveOfficerRoleIdForDrawer: () => "role-iro" }));
const mockLookups = {
  selectedWorkLocations: [{ _id: "wl1", lookupname: "St James's Hospital" }],
};
jest.mock("react-redux", () => ({
  useDispatch: () => jest.fn(),
  useSelector: (fn) => fn({ lookups: mockLookups }),
}));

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
const USERS = [
  { _id: "u1", userFirstName: "Ann", userLastName: "Lee", userEmail: "ann@example.test" },
  { _id: "u2", userFirstName: "Bob", userLastName: "Ray", userEmail: "bob@example.test" },
];
beforeEach(() => {
  mockFetchCatalogRoles.mockResolvedValue([{ _id: "role-iro" }]);
  mockFetchUsersByRoleId.mockResolvedValue(USERS);
});

describe(`common drawers (${ANTD ? "antd" : "kit"} Drawer)`, () => {
  test("Officer assignment: one confirm, then onAssign with the chosen user and the selected locations", async () => {
    const onAssign = jest.fn();
    const onClose = jest.fn();
    render(<ContactDrawer open onClose={onClose} onAssign={onAssign} />);
    await wait(0);
    expect(mockFetchUsersByRoleId).toHaveBeenCalledWith("role-iro", null);
    if (!ANTD) {
      expect(footerLabels()).toEqual(["Cancel", "Unassign"]);
      expect(dialogEl().style.width).toBe("880px");
    }
    fireEvent.click(screen.getByText("Bob").closest("tr").querySelector("input[type=checkbox]"));
    expect(button("Assign")).toBeDefined();
    fireEvent.click(button("Assign"));
    expect(MyConfirm).toHaveBeenCalledTimes(1);
    expect(MyConfirm.mock.calls[0][0]).toMatchObject({ title: "Assign IRO" });
    expect(onAssign).not.toHaveBeenCalled();
    MyConfirm.mock.calls[0][0].onConfirm();
    expect(onAssign).toHaveBeenCalledWith(USERS[1], mockLookups.selectedWorkLocations);
    expect(onClose).not.toHaveBeenCalled();
  });

  test("Officer assignment: Unassign asks first and passes the selection; ×, Escape and Cancel close without asking", async () => {
    const onUnassign = jest.fn();
    const onClose = jest.fn();
    render(<ContactDrawer open onClose={onClose} onUnassign={onUnassign} type="Branch" />);
    await wait(0);
    fireEvent.click(button("Unassign"));
    expect(MyConfirm).toHaveBeenCalledTimes(1);
    expect(MyConfirm.mock.calls[0][0]).toMatchObject({ title: "Unassign Branch Manager" });
    MyConfirm.mock.calls[0][0].onConfirm();
    expect(onUnassign).toHaveBeenCalledWith(mockLookups.selectedWorkLocations);

    fireEvent.click(closeEl());
    expect(onClose).toHaveBeenCalledTimes(1);
    await act(async () => escapeOn(dialogEl()));
    expect(onClose).toHaveBeenCalledTimes(2);
    fireEvent.click(button("Cancel"));
    expect(onClose).toHaveBeenCalledTimes(3);
    expect(MyConfirm).toHaveBeenCalledTimes(1);
  });

  test("Report Settings: opens from the settings button, actions reach the report, × and Escape close", async () => {
    const onRefresh = jest.fn();
    const onExportPDF = jest.fn();
    render(<ReportViewer title="Cancelled members" onRefresh={onRefresh} onExportPDF={onExportPDF} />);
    expect(isOpen()).toBe(false);
    fireEvent.click(document.querySelector(".anticon-setting").closest("button"));
    await wait(0);
    expect(isOpen()).toBe(true);
    expect(screen.getByText("Report Settings")).toBeInTheDocument();
    if (!ANTD) expect(dialogEl().style.width).toBe("480px");
    await act(async () => {
      fireEvent.click(button("Refresh Data"));
    });
    expect(onRefresh).toHaveBeenCalledTimes(1);
    await act(async () => {
      fireEvent.click(button("Export as PDF"));
    });
    expect(onExportPDF).toHaveBeenCalledTimes(1);
    fireEvent.click(closeEl());
    await wait(350);
    expect(isOpen()).toBe(false);
    fireEvent.click(document.querySelector(".anticon-setting").closest("button"));
    await wait(0);
    expect(isOpen()).toBe(true);
    await act(async () => escapeOn(dialogEl()));
    await wait(350);
    expect(isOpen()).toBe(false);
  });
});
