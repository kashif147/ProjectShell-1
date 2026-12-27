/**
 * Phase 3d-4 (admin selects): written against antd's Select first (develop, before the swap), then
 * run unchanged on the kit Select, and on antd again through ui/select after the swap:
 *
 *   ADMINSELECT_IMPL=antd CI=true npx react-scripts test --watchAll=false adminSelects.parity  (ui/select -> antd)
 *   CI=true npx react-scripts test --watchAll=false adminSelects.parity                        (kit, default)
 *
 * The screens: the permission form (Action and Category in antd Form.Items: required rules, the
 * values shown on edit and the submitted payload), the filter selects of Permission, Role and User
 * Management (the value shown from the store, the options listed, the value each pick dispatches;
 * User Management's User Type passes the option's label), and the default role of Entra
 * provisioning (options, the unavailable saved role, disabled while loading, the saved fields).
 * Nothing here is sent anywhere: the network, slices and alerts are mocked.
 */
import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import PermissionForm from "../../pages/permission-management/components/PermissionForm";
import PermissionManagement from "../../pages/permission-management/components/PermissionManagement";
import RoleManagement from "../../pages/role-management/components/RoleManagement";
import UserManagement from "../../pages/user-management/components/UserManagement";
import ProvisioningSettings from "../tenant/auth/ProvisioningSettings";

const IMPL = process.env.ADMINSELECT_IMPL === "antd" ? "antd" : "kit";
// After 3d-4 these screens import the kit Select; this puts antd's back under them.
// Unconditional: babel-jest hoists jest.mock only to the top of its own block, so a mock inside
// `if (...)` runs after the imports and never applies; the factory reads the switch instead.
jest.mock("../../ui/select", () => {
  if (process.env.ADMINSELECT_IMPL !== "antd") return jest.requireActual("../../ui/select");
  const { Select } = jest.requireActual("antd");
  return { __esModule: true, Select, default: Select };
});

jest.mock("axios");
jest.mock("../../ui/feedback", () => ({ message: { error: jest.fn(), success: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("../common/MyAlert", () => jest.fn());
jest.mock("../common/MyTable", () => () => <div data-testid="table" />);
jest.mock("../../utils/Utilities", () => {
  const fn = jest.fn();
  return { __esModule: true, default: fn, insertDataFtn: fn, updateFtn: jest.fn(), deleteFtn: jest.fn() };
});
jest.mock("../../features/PermissionSlice", () => {
  // plain functions: CRA's resetMocks would clear a jest.fn's implementation before each test
  const a = (type) => (payload) => ({ type, payload });
  return {
    __esModule: true,
    default: (s = {}) => s,
    getAllPermissions: a("permissions/getAll"),
    deletePermission: a("permissions/delete"),
    addPermission: a("permissions/add"),
    updatePermission: a("permissions/update"),
    setSearchQuery: a("permissions/search"),
    setSelectedCategory: a("permissions/category"),
    setSelectedAction: a("permissions/action"),
  };
});
jest.mock("../../features/RoleSlice", () => {
  // plain functions: CRA's resetMocks would clear a jest.fn's implementation before each test
  const a = (type) => (payload) => ({ type, payload });
  return {
    __esModule: true,
    default: (s = {}) => s,
    getAllRoles: a("roles/getAll"),
    deleteRole: a("roles/delete"),
    addRole: a("roles/add"),
    updateRole: a("roles/update"),
    setSearchQuery: a("roles/search"),
    setSelectedTenant: a("roles/tenant"),
    setSelectedStatus: a("roles/status"),
    setSelectedCategory: a("roles/category"),
  };
});
jest.mock("../../features/UserSlice", () => {
  // plain functions: CRA's resetMocks would clear a jest.fn's implementation before each test
  const a = (type) => (payload) => ({ type, payload });
  return {
    __esModule: true,
    default: (s = {}) => s,
    getAllUsers: a("users/getAll"),
    updateUserStatus: a("users/status-update"),
    assignRolesToUser: a("users/assign"),
    setSearchQuery: a("users/search"),
    setSelectedTenant: a("users/tenant"),
    setSelectedUserType: a("users/type"),
    setSelectedStatus: a("users/status"),
    setSelectedRole: a("users/role"),
  };
});
jest.mock("../../context/AuthorizationContext", () => ({
  useAuthorization: () => ({
    hasPermission: () => true,
    permissionDefinitions: [
      { key: "p1", name: "Read users", code: "USER_READ", action: "read", category: "USER" },
      { key: "p2", name: "Write users", code: "USER_WRITE", action: "write", category: "USER" },
      { key: "p3", name: "Delete roles", code: "ROLE_DELETE", action: "delete", category: "ROLE" },
    ],
  }),
}));
const mockDispatch = jest.fn((a) => a);
const mockState = {
  countries: { countriesData: [], loadingC: false },
  permissions: { permissions: [], permissionsLoading: false, error: null, searchQuery: "", selectedCategory: "USER", selectedAction: "all" },
  roles: { roles: [], rolesLoading: false, error: null, searchQuery: "", selectedTenant: "all", selectedStatus: "active", selectedCategory: undefined },
  users: { users: [], usersLoading: false, error: null, searchQuery: "", selectedTenant: "all", selectedUserType: "all", selectedStatus: "all", selectedRole: "all" },
  roleById: { role: null, loading: false },
};
jest.mock("react-redux", () => ({
  useDispatch: () => mockDispatch,
  useSelector: (fn) => fn(mockState),
}));
const mockRoleOptions = { current: {} };
jest.mock("../../hooks/useDefaultRoleOptions", () => () => mockRoleOptions.current);

beforeAll(() => {
  if (!window.matchMedia) {
    window.matchMedia = (query) => ({
      matches: false, media: query, onchange: null,
      addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    });
  }
});
beforeEach(() => mockDispatch.mockClear());
afterEach(() => {
  document.body.innerHTML = "";
});

// ---- the select's DOM, antd or kit -------------------------------------------------------------
const usesKit = () => !!document.querySelector(".ps-select");
const K = () =>
  usesKit()
    ? { root: ".ps-select", control: ".ps-select__control", option: ".ps-select__popup .ps-select__option", value: ".ps-select__value", placeholder: ".ps-select__placeholder", openList: ".ps-select__popup", disabled: "ps-select--disabled" }
    : { root: ".ant-select", control: ".ant-select-selector", option: ".ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option", value: ".ant-select-selection-item", placeholder: ".ant-select-selection-placeholder", openList: ".ant-select-dropdown:not(.ant-select-dropdown-hidden)", disabled: "ant-select-disabled" };
const wait = (ms = 0) => act(() => new Promise((r) => setTimeout(r, ms)));
const selects = () => [...document.querySelectorAll(K().root)].filter((e) => !e.closest(K().openList));
const shown = (root) => (root.querySelector(K().value) || root.querySelector(K().placeholder) || {}).textContent ?? null;
const openSelect = async (root) => {
  fireEvent.mouseDown(root.querySelector(K().control));
  await wait(50);
};
const optionTexts = () => [...document.querySelectorAll(K().option)].map((o) => o.textContent);
const pick = async (text) => {
  const o = [...document.querySelectorAll(K().option)].find((x) => x.textContent === text);
  if (!o) throw new Error(`no option "${text}" in [${optionTexts().join(", ")}]`);
  fireEvent.click(o);
  await wait(50);
};
// a filter select by the label text in front of it (`.filter-item > label`)
const filter = (label) => {
  const item = [...document.querySelectorAll(".filter-item")].find((f) => f.querySelector("label")?.textContent === label);
  return item.querySelector(K().root);
};
const dispatched = (type) => mockDispatch.mock.calls.map(([a]) => a).filter((a) => a && a.type === type).map((a) => a.payload);
const button = (label) => screen.queryAllByRole("button").find((b) => b.textContent.trim() === label);

// ---- permission form ---------------------------------------------------------------------------
describe(`Permission form selects (${IMPL})`, () => {
  const formSelect = (label) => {
    const item = [...document.querySelectorAll(".ant-form-item, .ps-form-item")].find((f) => f.querySelector("label")?.textContent === label);
    return item.querySelector(K().root);
  };
  const fill = (placeholder, value) => fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });

  test("new: placeholders and options; required rules; Create sends the picked values", async () => {
    const onSubmit = jest.fn(() => Promise.resolve());
    render(<PermissionForm permission={null} onClose={jest.fn()} onSubmit={onSubmit} />);
    await wait();
    expect(shown(formSelect("Action"))).toBe("Select action");
    expect(shown(formSelect("Category"))).toBe("Select category");
    // empty Create: both select rules show, nothing is sent
    fireEvent.click(button("Create"));
    expect(await screen.findByText("Please select action")).toBeInTheDocument();
    expect(await screen.findByText("Please select category")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    await openSelect(formSelect("Action"));
    expect(optionTexts().slice(0, 6)).toEqual(["Read", "Write", "Create", "Update", "Delete", "Access"]);
    await pick("Write");
    await openSelect(formSelect("Category"));
    expect(optionTexts().slice(0, 4)).toEqual(["General", "User", "Role", "Tenant"]);
    await pick("Role");
    await wait(100);
    expect(shown(formSelect("Action"))).toBe("Write");
    expect(shown(formSelect("Category"))).toBe("Role");
    expect(screen.queryByText("Please select action")).toBeNull();
    expect(screen.queryByText("Please select category")).toBeNull();

    fill("e.g., View Users", "View users");
    fill("e.g., USER_VIEW", "USER_VIEW");
    fill("Enter a detailed description of this permission", "See the user list");
    fill("e.g., users, roles, accounts", "users");
    fireEvent.click(button("Create"));
    await wait(100);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0]).toEqual(
      expect.objectContaining({ name: "View users", code: "USER_VIEW", description: "See the user list", resource: "users", action: "write", category: "ROLE", level: 0, isActive: true }),
    );
  });

  test("edit: the saved action and category show; a changed action is sent on Update", async () => {
    const onSubmit = jest.fn(() => Promise.resolve());
    const permission = { name: "Delete roles", code: "ROLE_DELETE", description: "Remove a role", resource: "roles", action: "delete", category: "AUDIT", level: 40, isActive: true };
    render(<PermissionForm permission={permission} onClose={jest.fn()} onSubmit={onSubmit} />);
    await wait(50);
    expect(shown(formSelect("Action"))).toBe("Delete");
    expect(shown(formSelect("Category"))).toBe("Audit");
    await openSelect(formSelect("Action"));
    await pick("Manage");
    fireEvent.click(button("Update"));
    await wait(100);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0]).toEqual(expect.objectContaining({ action: "manage", category: "AUDIT", level: 40 }));
  });
});

// ---- management filters ------------------------------------------------------------------------
describe(`Management filter selects (${IMPL})`, () => {
  test("Permission Management: Category and Action show the store's values; picks dispatch the option values", async () => {
    render(<PermissionManagement onClose={jest.fn()} />);
    await wait();
    expect(shown(filter("Category"))).toBe("User");
    expect(shown(filter("Action"))).toBe("All Actions");
    await openSelect(filter("Action"));
    expect(optionTexts()).toEqual(["All Actions", "Read", "Write", "Delete"]);
    await pick("Delete");
    await openSelect(filter("Category"));
    await pick("Admin");
    expect(dispatched("permissions/action")).toEqual(["delete"]);
    expect(dispatched("permissions/category")).toEqual(["ADMIN"]);
  });

  test("Role Management: Tenant, Category and Status; picks dispatch the option values", async () => {
    render(<RoleManagement onClose={jest.fn()} />);
    await wait();
    expect(shown(filter("Tenant"))).toBe("All Tenants");
    expect(shown(filter("Category"))).toBe("Select category");
    expect(shown(filter("Status"))).toBe("Active");
    await openSelect(filter("Tenant"));
    const tenants = optionTexts();
    expect(tenants[0]).toBe("All Tenants");
    await pick(tenants[1]);
    await openSelect(filter("Category"));
    expect(optionTexts()[0]).toBe("All Categories");
    await pick("CRM Officers");
    await openSelect(filter("Status"));
    expect(optionTexts()).toEqual(["All Statuses", "Active", "Inactive"]);
    await pick("Inactive");
    expect(dispatched("roles/tenant")).toHaveLength(1);
    expect(dispatched("roles/category")).toEqual(["CRM_OFFICERS"]);
    expect(dispatched("roles/status")).toEqual(["inactive"]);
  });

  test("User Management: Tenant, User Type (the label is the value), Status and Role", async () => {
    render(<UserManagement onClose={jest.fn()} />);
    await wait();
    expect(shown(filter("Tenant"))).toBe("All Tenants");
    expect(shown(filter("User Type"))).toBe("all");
    expect(shown(filter("Status"))).toBe("All Statuses");
    expect(shown(filter("Role"))).toBe("All Roles");
    await openSelect(filter("User Type"));
    expect(optionTexts()).toEqual(["all", "PORTAL", "CRM"]);
    await pick("CRM");
    await openSelect(filter("Status"));
    await pick("Active");
    await openSelect(filter("Role"));
    await pick("Read Only");
    await openSelect(filter("Tenant"));
    await pick(optionTexts()[1]);
    expect(dispatched("users/type")).toEqual(["CRM"]);
    expect(dispatched("users/status")).toEqual(["active"]);
    expect(dispatched("users/role")).toEqual(["role8"]);
    expect(dispatched("users/tenant")).toHaveLength(1);
  });
});

// ---- Entra provisioning default role ---------------------------------------------------------
describe(`Provisioning default role (${IMPL})`, () => {
  const CONNECTION = { _id: "C1", connectionType: "entra", autoProvisionUsers: false, defaultRoleId: null };
  const DESCRIPTIONS = { automatic: "Users are created at first sign-in.", preauthorised: "Users must be added first." };
  const ROLES = [{ _id: "r1", name: "Regional Officer", code: "REO" }, { _id: "r2", name: "Read Only", code: "RO" }];
  const renderIt = (connection, entry, onSave = jest.fn(() => Promise.resolve(true))) => {
    mockRoleOptions.current = { entra: entry };
    render(<ProvisioningSettings tenantId="T1" connection={connection} canEdit disabled={false} descriptions={DESCRIPTIONS} onSave={onSave} />);
    fireEvent.click(button("Edit provisioning"));
    fireEvent.click(screen.getByLabelText(/^Automatic/));
    return onSave;
  };
  const roleSelect = () => document.getElementById("default-role-C1").closest(K().root);

  test("options listed; a pick is saved with automatic provisioning", async () => {
    const onSave = renderIt(CONNECTION, { status: "loaded", roles: ROLES });
    await wait();
    expect(shown(roleSelect())).toBe("Select a default role");
    // the switch is applied: the implementation under test renders
    expect(roleSelect().classList.contains(IMPL === "kit" ? "ps-select" : "ant-select")).toBe(true);
    // the field's name for assistive technology: its aria-label, on the focusable combobox
    const box = screen.getByRole("combobox", { name: "Default role" });
    expect(roleSelect().contains(box)).toBe(true);
    expect(box.id).toBe("default-role-C1");
    await openSelect(roleSelect());
    expect(optionTexts()).toEqual(["Regional Officer (REO)", "Read Only (RO)"]);
    await pick("Read Only (RO)");
    expect(shown(roleSelect())).toBe("Read Only (RO)");
    fireEvent.click(within(screen.getByTestId("provisioning-edit")).getByRole("button", { name: "Save" }));
    await wait(50);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith({ autoProvisionUsers: true, defaultRoleId: "r2" });
  });

  test("a saved role no longer offered shows as the disabled first option; loading disables the select", async () => {
    renderIt({ ...CONNECTION, defaultRoleId: "gone" }, { status: "loaded", roles: ROLES });
    await wait();
    expect(shown(roleSelect())).toBe("Unavailable role (inactive or not allowed)");
    await openSelect(roleSelect());
    expect(optionTexts()).toEqual(["Unavailable role (inactive or not allowed)", "Regional Officer (REO)", "Read Only (RO)"]);
    await pick("Unavailable role (inactive or not allowed)");
    expect(shown(roleSelect())).toBe("Unavailable role (inactive or not allowed)");
    document.body.innerHTML = "";

    renderIt(CONNECTION, { status: "loading" });
    await wait();
    expect(roleSelect().className).toContain(K().disabled);
    await openSelect(roleSelect());
    expect(optionTexts()).toEqual([]);
  });
});
