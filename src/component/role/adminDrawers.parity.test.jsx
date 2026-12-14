/**
 * Phase 2f-7 (roles, users, permissions): the real drawers on antd's Drawer (DRAWER_IMPL=antd) and
 * on the kit Drawer (default). Role, permission and role-assignment saves are covered here and never
 * run on DEV: validation blocks empty forms, the same request goes out once with the same payload,
 * a failed save keeps the drawer open, and ×, Escape and Cancel / Close reach the same close handler.
 * `component/role/RolePermissions.jsx` (not mounted) is not rendered: it reads an undefined
 * `permissions` variable and throws on render, before and after this change.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import axios from "axios";
import RoleForm from "./RoleForm";
import PermissionForm from "../../pages/permission-management/components/PermissionForm";
import RolePermissions from "../../pages/role-management/components/RolePermissions";
import UserRoleAssignment from "../user/UserRoleAssignment";
import UserDetails from "../../pages/user-management/components/UserDetails";
import UnmountedUserDetails from "../user/UserDetails";
import { insertDataFtn, updateFtn } from "../../utils/Utilities";
import MyAlert from "../common/MyAlert";
import { assignRolesToUser } from "../../features/UserSlice";

jest.mock("antd/es/checkbox/Checkbox", () => require("antd/lib/checkbox/Checkbox"));
// Phase 3b-3a: UserRoleAssignment's Checkbox, antd (CHOICE_IMPL=antd) or the kit (default).
jest.mock("../../ui/checkbox", () =>
  process.env.CHOICE_IMPL === "antd"
    ? { Checkbox: require("antd").Checkbox }
    : jest.requireActual("../../ui/checkbox"),
);
jest.mock("../../ui/drawer", () =>
  process.env.DRAWER_IMPL === "antd" ? { Drawer: require("antd").Drawer } : jest.requireActual("../../ui/drawer"),
);
jest.mock("axios");
jest.mock("../../ui/feedback", () => ({ message: { error: jest.fn(), success: jest.fn(), info: jest.fn() } }));
jest.mock("../../utils/Utilities", () => {
  const insert = jest.fn();
  return { __esModule: true, default: insert, insertDataFtn: insert, updateFtn: jest.fn() };
});
jest.mock("../common/MyAlert", () => jest.fn());
jest.mock("../../features/RoleSlice", () => ({ getAllRoles: jest.fn(() => ({ type: "roles/getAll" })) }));
jest.mock("../../features/PermissionSlice", () => ({
  getAllPermissions: jest.fn(() => ({ type: "permissions/getAll" })),
  setSearchQuery: jest.fn((q) => ({ type: "permissions/search", payload: q })),
}));
jest.mock("../../features/UserSlice", () => ({ assignRolesToUser: jest.fn() }));
const mockHasPermission = jest.fn();
jest.mock("../../context/AuthorizationContext", () => ({
  useAuthorization: () => ({ hasPermission: mockHasPermission, permissionDefinitions: [] }),
}));
const mockDispatch = jest.fn();
const mockState = {
  countries: { countriesData: [], loadingC: false },
  permissions: {
    permissions: [
      { _id: "p1", name: "Read users", code: "USER_READ", category: "USER" },
      { _id: "p2", name: "Write users", code: "USER_WRITE", category: "USER" },
    ],
    permissionsLoading: false,
    searchQuery: "",
  },
  roles: {
    roles: [
      { _id: "r1", name: "Officer", description: "CRM officer", category: "CRM_OFFICERS", permissions: [] },
      { _id: "r2", name: "Manager", description: "CRM manager", category: "CRM_OFFICERS", permissions: [] },
    ],
  },
};
jest.mock("react-redux", () => ({
  useDispatch: () => mockDispatch,
  useSelector: (fn) => fn(mockState),
}));

const ANTD = process.env.DRAWER_IMPL === "antd";
const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const button = (label) => screen.queryAllByRole("button").find((b) => b.textContent.trim() === label);
const escapeOn = (el) => fireEvent.keyDown(el, { key: "Escape", code: "Escape", keyCode: 27, which: 27 });
const dialogEl = () => [...document.querySelectorAll(ANTD ? ".ant-drawer-content" : ".ps-drawer")].pop();
const closeEl = () => [...document.querySelectorAll(ANTD ? ".ant-drawer-close" : ".ps-drawer__close")].pop();
const footerLabels = () =>
  [...document.querySelectorAll(ANTD ? ".ant-drawer-footer button" : ".ps-drawer__footer button")].map((b) =>
    b.textContent.trim(),
  );
const panelWidth = () => (ANTD ? null : dialogEl().style.width);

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
  mockHasPermission.mockReturnValue(true);
  mockDispatch.mockImplementation((action) => action);
  axios.put.mockResolvedValue({ status: 200 });
});

// ×, Escape and the named footer button each call onClose once; nothing is sent.
async function closesThreeWays(onClose, footerLabel, sent) {
  fireEvent.click(closeEl());
  expect(onClose).toHaveBeenCalledTimes(1);
  await act(async () => escapeOn(dialogEl()));
  expect(onClose).toHaveBeenCalledTimes(2);
  fireEvent.click(button(footerLabel));
  expect(onClose).toHaveBeenCalledTimes(3);
  sent.forEach((fn) => expect(fn).not.toHaveBeenCalled());
}

describe(`roles, users and permissions drawers (${ANTD ? "antd" : "kit"} Drawer)`, () => {
  test("Role form: empty Create sends nothing; edit sends only the changed field once", async () => {
    const onClose = jest.fn();
    const { unmount } = render(<RoleForm isEdit={false} onClose={onClose} />);
    if (!ANTD) {
      expect(footerLabels()).toEqual(["Cancel", "Create"]);
      expect(panelWidth()).toBe("480px");
    }
    fireEvent.click(button("Create"));
    await wait(0);
    expect(insertDataFtn).not.toHaveBeenCalled();
    unmount();

    const role = { _id: "role-1", name: "Officer", code: "OFF", description: "Officer role", tenantId: "t1", level: 2 };
    render(<RoleForm isEdit onClose={onClose} role={role} />);
    fireEvent.click(button("Update"));
    await wait(0);
    expect(updateFtn).not.toHaveBeenCalled(); // no changes detected
    fireEvent.change(screen.getByPlaceholderText("Enter role name"), { target: { value: "Senior officer" } });
    fireEvent.click(button("Update"));
    await wait(0);
    expect(updateFtn).toHaveBeenCalledTimes(1);
    expect(updateFtn.mock.calls[0][1]).toBe("/roles/role-1");
    expect(updateFtn.mock.calls[0][2]).toEqual({ name: "Senior officer" });
    expect(onClose).not.toHaveBeenCalled();
    act(() => updateFtn.mock.calls[0][3]());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("Role form: ×, Escape and Cancel close without saving", async () => {
    const onClose = jest.fn();
    render(<RoleForm isEdit={false} onClose={onClose} />);
    await closesThreeWays(onClose, "Cancel", [insertDataFtn, updateFtn]);
  });

  test("Permission form: required fields block Create; Update sends the cleaned values once", async () => {
    const onSubmit = jest.fn(() => Promise.resolve());
    const onClose = jest.fn();
    const { unmount } = render(<PermissionForm onClose={onClose} onSubmit={onSubmit} />);
    if (!ANTD) {
      expect(footerLabels()).toEqual(["Cancel", "Create"]);
      expect(panelWidth()).toBe("480px");
    }
    await act(async () => {
      fireEvent.click(button("Create"));
    });
    await wait(50);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(MyAlert).toHaveBeenCalledWith("warning", "Missing Information", "Please fill in all required fields");
    unmount();

    const permission = {
      name: "Read users",
      code: "USER_READ",
      description: "Read user records",
      resource: "user",
      action: "read",
      category: "USER",
      level: 3,
      isActive: true,
    };
    render(<PermissionForm permission={permission} onClose={onClose} onSubmit={onSubmit} />);
    await wait(0);
    await act(async () => {
      fireEvent.click(button("Update"));
    });
    await wait(50);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ name: "Read users", code: "USER_READ", level: 3, isActive: true });
    await closesThreeWays(onClose, "Cancel", []);
  });

  test("Role permissions: Save sends the selected codes once and closes", async () => {
    const onClose = jest.fn();
    render(<RolePermissions role={{ _id: "role-1", name: "Officer", permissions: ["p1"] }} onClose={onClose} />);
    await wait(0);
    if (!ANTD) {
      expect(footerLabels()).toEqual(["Cancel", "Save Permissions"]);
      expect(panelWidth()).toBe("70%");
    }
    const row = screen.getByText("Write users").closest("tr");
    fireEvent.click(row.querySelector("input[type=checkbox]"));
    await act(async () => {
      fireEvent.click(button("Save Permissions"));
    });
    await wait(0);
    expect(axios.put).toHaveBeenCalledTimes(1);
    expect(axios.put.mock.calls[0][0]).toMatch(/\/roles\/role-1\/permissions$/);
    expect(axios.put.mock.calls[0][1].permissions.sort()).toEqual(["USER_READ", "USER_WRITE"]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("Role permissions: without assign permission only Close shows; ×, Escape and Close close without saving", async () => {
    mockHasPermission.mockReturnValue(false);
    const onClose = jest.fn();
    render(<RolePermissions role={{ _id: "role-1", name: "Officer", permissions: [] }} onClose={onClose} />);
    await wait(0);
    expect(button("Save Permissions")).toBeUndefined();
    if (!ANTD) expect(footerLabels()).toEqual(["Close"]);
    await closesThreeWays(onClose, "Close", [axios.put]);
  });

  test("Assign roles: Save sends the user's roles plus the ticked one once; a failure keeps it open", async () => {
    assignRolesToUser.mockImplementation((args) => ({ type: "users/assign", args }));
    mockDispatch.mockImplementation((action) =>
      action?.type === "users/assign" ? { unwrap: () => Promise.resolve() } : action,
    );
    const onClose = jest.fn();
    const user = { _id: "u1", userFullName: "Ann Lee", userFirstName: "Ann", userLastName: "Lee", roles: [{ _id: "r1" }] };
    const { unmount } = render(<UserRoleAssignment user={user} onClose={onClose} />);
    if (!ANTD) {
      expect(footerLabels()).toEqual(["Cancel", "Save Roles"]);
      expect(panelWidth()).toBe("880px");
    }
    fireEvent.click(screen.getByText("Manager").closest("label").querySelector("input"));
    await act(async () => {
      fireEvent.click(button("Save Roles"));
    });
    await wait(0);
    expect(assignRolesToUser).toHaveBeenCalledTimes(1);
    expect(assignRolesToUser).toHaveBeenCalledWith({ userId: "u1", roleIds: ["r1", "r2"] });
    expect(MyAlert).toHaveBeenCalledWith("success", "Roles Updated", "Roles have been updated successfully.");
    expect(onClose).toHaveBeenCalledTimes(1);
    unmount();

    jest.clearAllMocks();
    mockDispatch.mockImplementation((action) =>
      action?.type === "users/assign" ? { unwrap: () => Promise.reject(new Error("denied")) } : action,
    );
    render(<UserRoleAssignment user={user} onClose={onClose} />);
    await act(async () => {
      fireEvent.click(button("Save Roles"));
    });
    await wait(0);
    expect(MyAlert).toHaveBeenCalledWith("error", "Update Failed", "denied");
    expect(onClose).not.toHaveBeenCalled();
    await closesThreeWays(onClose, "Cancel", []);
    expect(assignRolesToUser).toHaveBeenCalledTimes(1);
  });

  test.each([
    ["mounted", UserDetails],
    ["not mounted", UnmountedUserDetails],
  ])("User details (%s): shows the user; ×, Escape and Close close", async (_label, Component) => {
    const onClose = jest.fn();
    const user = {
      userFullName: "Ann Lee",
      userFirstName: "Ann",
      userLastName: "Lee",
      userEmail: "ann@example.test",
      userType: "CRM",
      isActive: true,
      roles: [],
    };
    render(<Component user={user} onClose={onClose} />);
    expect(screen.getAllByText(/Ann Lee/).length).toBeGreaterThan(0);
    if (!ANTD) {
      expect(footerLabels()).toEqual(["Close"]);
      expect(panelWidth()).toBe("880px");
    }
    await closesThreeWays(onClose, "Close", []);
  });
});
