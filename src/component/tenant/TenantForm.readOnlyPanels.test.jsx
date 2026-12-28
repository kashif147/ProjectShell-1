/**
 * Phase 3h-5: TenantForm's read-only scope (tenant:read without tenant:write) with the real
 * Departments, Offices and Public Holidays panels (TenantForm.test mocks them out). The scope
 * disables antd controls through ConfigProvider componentDisabled, kit controls through the kit's
 * DisabledContextProvider and native ones through the fieldset; the panels hide their add / edit /
 * delete actions without tenant:write. Pinned: the controls left usable on each tab, the same list
 * as on develop's kit code (antd's form contexts) before 3h-5. Nothing is sent but the list reads.
 * Fixtures are fictional.
 */
import React from "react";
import { act, render, screen } from "@testing-library/react";
import axios from "axios";
import TenantForm from "./TenantForm";

jest.mock("axios");
jest.mock("../../ui/drawer", () =>
  process.env.DRAWER_IMPL === "antd" ? { Drawer: require("antd").Drawer } : jest.requireActual("../../ui/drawer"),
);
const mockDispatch = jest.fn(() => Object.assign(Promise.resolve(), { unwrap: () => Promise.resolve() }));
jest.mock("react-redux", () => ({
  useDispatch: () => mockDispatch,
  useSelector: (select) => select({ countries: { countriesData: [], loadingC: false } }),
}));
jest.mock("../../features/TenantSlice", () => ({
  getAllTenants: jest.fn(() => ({ type: "tenants/getAll" })),
  updateOrganisationProfile: jest.fn(),
  updateBranding: jest.fn(),
  updateRegionalSettings: jest.fn(),
}));
jest.mock("../../utils/Utilities", () => ({ baseURL: "https://api.example.test", updateFtn: jest.fn(), insertDataFtn: jest.fn() }));
jest.mock("../../services/tenantAuthConnectionsApi", () => ({ fetchDefaultRoleOptions: jest.fn(() => Promise.resolve([])) }));
jest.mock("../common/MyAlert", () => jest.fn());
jest.mock("./TenantBrandingAssetUpload", () => () => null);
jest.mock("../../context/TenantBrandingContext", () => ({ notifyBrandingRefresh: jest.fn() }));
jest.mock("../../services/tenantBrandingService", () => ({
  clearTenantBrandingCache: jest.fn(),
  resolveTenantId: jest.fn(() => null),
}));
// a view-only user: tenant:read only
jest.mock("../../context/AuthorizationContext", () => ({
  useAuthorization: () => ({ hasPermission: (p) => p === "tenant:read" }),
}));

beforeAll(() => {
  window.matchMedia =
    window.matchMedia ||
    (() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
});

const ROWS = {
  departments: [{ _id: "d1", name: "Example Department", code: "EXD", isActive: true }],
  offices: [{ _id: "o1", name: "Example Office", code: "EXO", isPrimary: true, isActive: true, address: { city: "Example Town" } }],
  "public-holidays": [{ _id: "h1", name: "Example Holiday", date: "2027-01-01", isActive: true, recurring: true }],
};
beforeEach(() => {
  axios.get.mockImplementation((url) => {
    const key = Object.keys(ROWS).find((k) => url.includes(`/${k}`));
    return Promise.resolve({ data: { data: key ? ROWS[key] : [] } });
  });
});

const tenant = { _id: "t1", name: "Example Org", code: "EXO", description: "Organisation", subscription: { plan: "basic" }, authenticationConnections: [] };
const wait = (ms = 50) => new Promise((r) => setTimeout(r, ms));

const usableIn = (root) =>
  [...root.querySelectorAll("input, textarea, select, button, a[href], [role='button'], [role='switch'], [role='checkbox'], [role='radio'], [role='combobox'], [role='spinbutton'], [tabindex]:not([tabindex='-1'])")]
    .filter((c) => !(c.matches(":disabled") || c.getAttribute("aria-disabled") === "true" || c.closest("[class*='--disabled'], [class*='-disabled'], .disabled")))
    .map((c) => `${c.tagName.toLowerCase()}${c.getAttribute("role") ? `[${c.getAttribute("role")}]` : ""} ${(c.getAttribute("aria-label") || c.textContent || c.getAttribute("placeholder") || "").trim().slice(0, 40)}`);

// Left usable in the scope: a sortable column header, and (Public Holidays) the add row's date icons:
// TenantForm passes the panel no canWrite (it defaults to true), so its add row shows in the view-only
// drawer; MyDatePicker1's icons only follow its own disabled prop, not the fieldset. The add Button
// itself is disabled, so nothing can be saved (recorded as a backlog defect, not changed here).
const USABLE = {
  departments: ["th Order"],
  offices: [],
  publicHolidays: ["span[button] Clear", "span[button] Open calendar", "span[button] Open calendar"],
};
test.each(Object.keys(USABLE))("read-only %s tab: only the pinned controls are usable, no add / edit / delete", async (tab) => {
  render(<TenantForm tenant={tenant} onClose={jest.fn()} readOnly initialTab={tab} />);
  await act(async () => {
    await wait(100);
  });
  const scope = document.querySelector(".tenant-readonly-scope");
  expect(scope).toBeTruthy();
  expect(scope.querySelectorAll("input, textarea, button, [role='switch'], [role='combobox']").length).toBeGreaterThan(0);
  expect(usableIn(scope)).toEqual(USABLE[tab]);
  const enabledButtons = [...document.body.querySelectorAll("button")].filter((b) => !b.disabled).map((b) => b.textContent.trim());
  expect(enabledButtons.filter((t) => /add|edit|delete|deactivate|save|update|primary/i.test(t))).toEqual([]);
  if (tab === "publicHolidays") {
    // the row's Active switch passes disabled={!canWrite} = false, which beats both disabled contexts
    // (antd's and the kit's): the fieldset alone disables it (a <button>), as before 3h-5
    const sw = document.querySelector(".tenant-readonly-scope .ps-switch");
    expect(sw).toBeTruthy();
    expect(sw.disabled).toBe(false);
    expect(sw.matches(":disabled")).toBe(true);
  }
  expect(axios.post).not.toHaveBeenCalled();
  expect(axios.put).not.toHaveBeenCalled();
  expect(axios.patch).not.toHaveBeenCalled();
  expect(axios.delete).not.toHaveBeenCalled();
});
