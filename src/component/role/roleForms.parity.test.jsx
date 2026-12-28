/**
 * Phase 3h-2: the role and permission forms on antd's Form (FORM_IMPL=antd) and on the kit Form
 * (default). Same assertions both ways. Every save is offline: the permission form's onSubmit is a
 * mock (PermissionManagement sends it to the API) and the role form's insert / update helpers are
 * mocked. Pinned: the exact payloads, the permission identifiers (code, resource, action,
 * category), every validation message, the warning on a failed submit, Enter in a field, quick
 * repeated clicks, the loading state, reset after a save and on Cancel. Fixtures are fictional.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import RoleForm from "./RoleForm";
import PermissionForm from "../../pages/permission-management/components/PermissionForm";
import { insertDataFtn, updateFtn } from "../../utils/Utilities";
import MyAlert from "../common/MyAlert";

jest.mock("../../ui/form", () =>
  process.env.FORM_IMPL === "antd" ? { Form: require("antd").Form } : jest.requireActual("../../ui/form"),
);
jest.mock("antd/es/input/TextArea", () => require("antd/lib/input/TextArea"));
jest.mock("../../utils/Utilities", () => {
  const insert = jest.fn();
  return { __esModule: true, default: insert, insertDataFtn: insert, updateFtn: jest.fn() };
});
jest.mock("../common/MyAlert", () => jest.fn());
jest.mock("../../ui/feedback", () => ({ message: { error: jest.fn(), success: jest.fn(), info: jest.fn() } }));
jest.mock("../../features/RoleSlice", () => ({ getAllRoles: jest.fn(() => ({ type: "roles/getAll" })) }));
jest.mock("../../context/AuthorizationContext", () => ({
  useAuthorization: () => ({ hasPermission: () => true, permissionDefinitions: [] }),
}));
jest.mock("react-redux", () => ({
  useDispatch: () => (a) => a,
  useSelector: (fn) => fn({ countries: { countriesData: [], loadingC: false } }),
}));

const IMPL = process.env.FORM_IMPL === "antd" ? "antd" : "kit";
const ITEM = ".ant-form-item, .ps-form-item";
const ERROR = ".ant-form-item-explain-error, .ps-form-item__explain-item--error";
const wait = (ms = 30) => act(() => new Promise((r) => setTimeout(r, ms)));
const button = (label) => screen.queryAllByRole("button").find((b) => b.textContent.trim() === label);
const item = (label) => [...document.querySelectorAll(ITEM)].find((f) => f.querySelector("label")?.textContent.trim() === label);
const errors = (label) => [...item(label).querySelectorAll(ERROR)].map((e) => e.textContent.trim());
const allErrors = () => [...document.querySelectorAll(ERROR)].map((e) => e.textContent.trim());
const fill = (placeholder, value) => fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
// antd's message lines enter with a motion (a second or more in jsdom): wait until the expected ones show
const until = async (fn) => { for (let t = 0; t < 30 && !fn(); t++) await wait(100); };
const marked = (label) => !!item(label).querySelector(".ant-form-item-required, .ps-form-item__label-text--required");

const PERMISSION = {
  name: "Delete roles",
  code: "ROLE_DELETE",
  description: "Remove a role",
  resource: "roles",
  action: "delete",
  category: "AUDIT",
  level: 40,
  isActive: false,
};

beforeAll(() => {
  window.matchMedia =
    window.matchMedia ||
    ((query) => ({ matches: false, media: query, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
});
beforeEach(() => jest.clearAllMocks());

async function pickIn(label, option) {
  const root = item(label).querySelector(".ps-select, .ant-select");
  await act(async () => fireEvent.mouseDown(root.querySelector(".ps-select__control, .ant-select-selector")));
  await wait();
  const o = [...document.querySelectorAll(".ps-select__option, .ant-select-item-option")].find((x) => x.textContent === option);
  await act(async () => fireEvent.click(o));
  await wait();
}

async function fillNew() {
  fill("e.g., View Users", "View users");
  fill("e.g., USER_VIEW", "USER_VIEW");
  fill("Enter a detailed description of this permission", "See the user list");
  fill("e.g., users, roles, accounts", "users");
  await pickIn("Action", "Read");
  await pickIn("Category", "User");
}

test(`the form under test renders on ${IMPL}`, () => {
  render(<PermissionForm permission={null} onClose={jest.fn()} onSubmit={jest.fn()} />);
  expect(document.querySelector(IMPL === "kit" ? ".ps-form.permission-form" : ".ant-form.permission-form")).not.toBeNull();
});

describe(`Permission form on ${IMPL}`, () => {
  test("new: Status on, Level 0, every rule-required field marked; Status not", async () => {
    render(<PermissionForm permission={null} onClose={jest.fn()} onSubmit={jest.fn()} />);
    await wait();
    expect(item("Status").querySelector("[role=switch], button").getAttribute("aria-checked")).toBe("true");
    expect(item("Level").querySelector("input").value).toBe("0");
    expect(["Permission Name", "Code", "Description", "Resource", "Action", "Category", "Level", "Status"].map(marked)).toEqual([
      true, true, true, true, true, true, true, false,
    ]);
    expect(button("Create")).toBeTruthy();
  });

  test("empty Create: each field's message, the warning, nothing sent", async () => {
    const onSubmit = jest.fn();
    render(<PermissionForm permission={null} onClose={jest.fn()} onSubmit={onSubmit} />);
    await act(async () => fireEvent.click(button("Create")));
    await wait(80);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(MyAlert).toHaveBeenCalledTimes(1);
    expect(MyAlert).toHaveBeenCalledWith("warning", "Missing Information", "Please fill in all required fields");
    expect(errors("Permission Name")).toEqual(["Please enter permission name"]);
    expect(errors("Code")).toEqual(["Please enter permission code"]);
    expect(errors("Description")).toEqual(["Please enter description"]);
    expect(errors("Resource")).toEqual(["Please enter resource"]);
    expect(errors("Action")).toEqual(["Please select action"]);
    expect(errors("Category")).toEqual(["Please select category"]);
  });

  test("the rules' own messages: name and description length, code pattern, level range", async () => {
    const onSubmit = jest.fn();
    render(<PermissionForm permission={null} onClose={jest.fn()} onSubmit={onSubmit} />);
    fill("e.g., View Users", "V");
    fill("e.g., USER_VIEW", "user-view");
    fill("Enter a detailed description of this permission", "abc");
    await until(() => allErrors().length >= 3);
    expect(errors("Permission Name")).toEqual(["Name must be at least 2 characters"]);
    expect(errors("Code")).toEqual(["Code must be uppercase with underscores only"]);
    expect(errors("Description")).toEqual(["Description must be at least 5 characters"]);
    fill("e.g., USER_VIEW", "USER_VIEW");
    await until(() => errors("Code").length === 0);
    expect(errors("Code")).toEqual([]);
  });

  test("a filled new form: onSubmit once with exactly the cleaned values; the button is loading until it settles; then the form is reset", async () => {
    let settle;
    const onSubmit = jest.fn(() => new Promise((r) => (settle = r)));
    render(<PermissionForm permission={null} onClose={jest.fn()} onSubmit={onSubmit} />);
    await fillNew();
    await act(async () => fireEvent.click(button("Create")));
    await wait(50);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0]).toEqual({
      name: "View users",
      code: "USER_VIEW",
      description: "See the user list",
      resource: "users",
      action: "read",
      category: "USER",
      level: 0,
      isActive: true,
    });
    expect(button("Create").className).toMatch(/ant-btn-loading/);
    // a further click while it is open sends nothing (antd's Button ignores clicks while loading)
    await act(async () => fireEvent.click(button("Create")));
    await wait(50);
    const whileOpen = onSubmit.mock.calls.length;
    await act(async () => settle());
    await wait(50);
    expect(whileOpen).toBe(1);
    // reset after the save: back to the initial values
    expect(screen.getByPlaceholderText("e.g., View Users").value).toBe("");
    expect(item("Level").querySelector("input").value).toBe("0");
    expect(MyAlert).not.toHaveBeenCalled();
  });

  test("two clicks in the same moment call onSubmit once (as on antd)", async () => {
    const onSubmit = jest.fn(() => Promise.resolve());
    render(<PermissionForm permission={null} onClose={jest.fn()} onSubmit={onSubmit} />);
    await fillNew();
    await act(async () => {
      fireEvent.click(button("Create"));
      fireEvent.click(button("Create"));
    });
    await wait(80);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  test("Enter in a field (the form's submit event): no onSubmit (the form has no onFinish); empty fields show their messages", async () => {
    const onSubmit = jest.fn();
    render(<PermissionForm permission={null} onClose={jest.fn()} onSubmit={onSubmit} />);
    fill("e.g., View Users", "View users");
    await act(async () => fireEvent.submit(screen.getByPlaceholderText("e.g., View Users").closest("form")));
    await wait(80);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(MyAlert).not.toHaveBeenCalled();
    expect(errors("Code")).toEqual(["Please enter permission code"]);
    expect(errors("Permission Name")).toEqual([]);
  });

  test("edit: the saved identifiers and values show; Update sends them exactly, Status off kept off", async () => {
    const onSubmit = jest.fn(() => Promise.resolve());
    render(<PermissionForm permission={PERMISSION} onClose={jest.fn()} onSubmit={onSubmit} />);
    await wait(50);
    expect(screen.getByPlaceholderText("e.g., USER_VIEW").value).toBe("ROLE_DELETE");
    expect(screen.getByPlaceholderText("e.g., users, roles, accounts").value).toBe("roles");
    expect(item("Status").querySelector("[role=switch], button").getAttribute("aria-checked")).toBe("false");
    await act(async () => fireEvent.click(button("Update")));
    await wait(80);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0]).toEqual(PERMISSION);
  });

  test("a rejected onSubmit: no warning, the values stay (not reset), the button is no longer loading", async () => {
    const onSubmit = jest.fn(() => Promise.reject(new Error("server")));
    const err = jest.spyOn(console, "error").mockImplementation(() => {});
    render(<PermissionForm permission={PERMISSION} onClose={jest.fn()} onSubmit={onSubmit} />);
    await wait(50);
    await act(async () => fireEvent.click(button("Update")));
    await wait(80);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(MyAlert).not.toHaveBeenCalled();
    expect(screen.getByPlaceholderText("e.g., USER_VIEW").value).toBe("ROLE_DELETE");
    expect(button("Update").className).not.toMatch(/ant-btn-loading/);
    err.mockRestore();
  });

  test("Cancel resets and closes; nothing sent", async () => {
    const onSubmit = jest.fn();
    const onClose = jest.fn();
    render(<PermissionForm permission={null} onClose={onClose} onSubmit={onSubmit} />);
    fill("e.g., View Users", "View users");
    await act(async () => fireEvent.click(button("Cancel")));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByPlaceholderText("e.g., View Users").value).toBe("");
    expect(onSubmit).not.toHaveBeenCalled();
    expect(allErrors()).toEqual([]);
  });
});

describe(`Role form on ${IMPL}`, () => {
  test("Cancel (with the unconnected form instance reset) closes; nothing sent", async () => {
    const onClose = jest.fn();
    render(<RoleForm onClose={onClose} />);
    await act(async () => fireEvent.click(button("Cancel")));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(insertDataFtn).not.toHaveBeenCalled();
    expect(updateFtn).not.toHaveBeenCalled();
  });

  test("create: the exact insert payload (the typed fields, the tenant as picked, userType CRM) to /roles, once", async () => {
    const { SAMPLE_TENANTS } = require("../../constants/Roles");
    render(<RoleForm onClose={jest.fn()} />);
    await wait();
    const footer = [...document.querySelectorAll(".ps-drawer__footer button, .ant-drawer-footer button")].map((b) => b.textContent.trim());
    const save = footer.find((t) => t !== "Cancel");
    // empty: nothing sent
    await act(async () => fireEvent.click(button(save)));
    expect(insertDataFtn).not.toHaveBeenCalled();
    fireEvent.change(screen.getByPlaceholderText("Enter role name"), { target: { value: "Branch officer" } });
    fireEvent.change(screen.getByPlaceholderText("Enter Code"), { target: { value: "BRANCH_OFFICER" } });
    fireEvent.change(screen.getAllByPlaceholderText("1-100")[0], { target: { value: "7" } });
    fireEvent.change(screen.getByPlaceholderText("Enter role description"), { target: { value: "Officer for one branch" } });
    // the Tenant field (the shared CustomSelect, the kit select since 3d)
    const tenant = document.querySelector('label[for="tenantId"]').closest(".ps-field").querySelector(".ps-select");
    fireEvent.mouseDown(tenant.querySelector(".ps-select__control, .ant-select-selector"));
    await wait(50);
    const opt = [...document.querySelectorAll(".ps-select__popup .ps-select__option, .ant-select-item-option")].find((o) => o.textContent === SAMPLE_TENANTS[0].name);
    await act(async () => fireEvent.click(opt));
    await act(async () => fireEvent.click(button(save)));
    expect(insertDataFtn).toHaveBeenCalledTimes(1);
    expect(insertDataFtn.mock.calls[0][1]).toBe("/roles");
    expect(insertDataFtn.mock.calls[0][2]).toEqual({
      name: "Branch officer",
      code: "BRANCH_OFFICER",
      level: 7,
      description: "Officer for one branch",
      // DEFECT (recorded separately, kept as is): the Tenant CustomSelect has no isIDs, so it sends the
      // tenant's name, not its id (CustomSelect has done so since before 3d-2)
      tenantId: SAMPLE_TENANTS[0].name,
      userType: "CRM",
    });
  });

  test("edit: an unchanged Update sends nothing; a changed description sends only that field to the role", async () => {
    const role = { _id: "r9", name: "Officer", code: "OFFICER", description: "CRM officer", tenantId: "t1", category: "CRM_OFFICERS", status: "ACTIVE", level: 5 };
    render(<RoleForm isEdit role={role} onClose={jest.fn()} />);
    await wait();
    const footer = [...document.querySelectorAll(".ps-drawer__footer button, .ant-drawer-footer button")].map((b) => b.textContent.trim());
    const save = footer.find((t) => t !== "Cancel");
    await act(async () => fireEvent.click(button(save)));
    expect(updateFtn).not.toHaveBeenCalled();
    const desc = screen.getByDisplayValue("CRM officer");
    fireEvent.change(desc, { target: { value: "CRM officer, north" } });
    await act(async () => fireEvent.click(button(save)));
    expect(updateFtn).toHaveBeenCalledTimes(1);
    expect(updateFtn.mock.calls[0][1]).toBe("/roles/r9");
    expect(updateFtn.mock.calls[0][2]).toEqual({ description: "CRM officer, north" });
  });
});
