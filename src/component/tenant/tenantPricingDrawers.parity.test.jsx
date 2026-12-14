/**
 * Phase 2f-8 (tenant and pricing): the real drawers on antd's Drawer (DRAWER_IMPL=antd) and on the
 * kit Drawer (default). Tenant saves are covered by TenantForm.test.jsx (run on both too); this file
 * covers the footer / close paths of the tenant drawers, the nested office-schedule and
 * department-contacts drawers, and the pricing drawer's create / clone / edit flows. Nothing here
 * is run on DEV: pricing and tenant changes are writes.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import TenantForm from "./TenantForm";
import TenantOfficeScheduleDrawer from "./TenantOfficeScheduleDrawer";
import TenantDepartmentContactsDrawer from "./TenantDepartmentContactsDrawer";
import PricingDrawer from "../../pages/product-management/components/PricingForm";
import { Drawer } from "../../ui/drawer";
import { insertDataFtn, updateFtn } from "../../utils/Utilities";

jest.mock("../../ui/drawer", () =>
  process.env.DRAWER_IMPL === "antd" ? { Drawer: require("antd").Drawer } : jest.requireActual("../../ui/drawer"),
);
const mockDispatch = jest.fn(() => Object.assign(Promise.resolve(), { unwrap: () => Promise.resolve() }));
jest.mock("react-redux", () => ({
  useDispatch: () => mockDispatch,
  useSelector: (select) => select({ countries: { countriesData: [], loadingC: false } }),
}));
jest.mock("../../utils/Utilities", () => ({
  ...jest.requireActual("../../utils/Utilities"),
  updateFtn: jest.fn(),
  insertDataFtn: jest.fn(),
  deleteFtn: jest.fn(),
}));
jest.mock("../../features/TenantSlice", () => ({
  getAllTenants: jest.fn(() => ({ type: "tenants/getAll" })),
  updateOrganisationProfile: jest.fn(),
  updateBranding: jest.fn(),
  updateRegionalSettings: jest.fn(),
}));
jest.mock("../../services/tenantAuthConnectionsApi", () => ({ fetchDefaultRoleOptions: jest.fn(() => Promise.resolve([])) }));
jest.mock("../common/MyAlert", () => jest.fn());
jest.mock("./TenantBrandingAssetUpload", () => () => null);
jest.mock("./TenantOfficesPanel", () => () => null);
jest.mock("./TenantDepartmentsPanel", () => () => null);
jest.mock("./TenantPublicHolidaysPanel", () => () => null);
jest.mock("../../context/TenantBrandingContext", () => ({ notifyBrandingRefresh: jest.fn() }));
jest.mock("../../services/tenantBrandingService", () => ({
  clearTenantBrandingCache: jest.fn(),
  resolveTenantId: jest.fn(() => null),
}));
const mockSchedulePanel = jest.fn(() => <div>Schedule panel</div>);
jest.mock("./TenantOfficeSchedulePanel", () => (props) => mockSchedulePanel(props));
const mockContactsPanel = jest.fn(() => <div>Contacts panel</div>);
jest.mock("./TenantDepartmentContactsPanel", () => (props) => mockContactsPanel(props));
const mockHasPermission = jest.fn();
jest.mock("../../context/AuthorizationContext", () => ({
  useAuthorization: () => ({ hasPermission: mockHasPermission }),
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
const panelWith = (text) =>
  [...document.querySelectorAll(ANTD ? ".ant-drawer-content" : ".ps-drawer")].find((d) =>
    (d.querySelector(ANTD ? ".ant-drawer-title" : ".ps-drawer__title")?.textContent || "").includes(text),
  );
const openCount = () =>
  ANTD
    ? document.querySelectorAll(".ant-drawer-open").length
    : [...document.querySelectorAll("[data-ps-drawer]")].filter((r) => r.getAttribute("data-state") === "open").length;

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
});

async function closesBy(onClose, footerLabel) {
  fireEvent.click(closeEl());
  expect(onClose).toHaveBeenCalledTimes(1);
  await act(async () => escapeOn(dialogEl()));
  expect(onClose).toHaveBeenCalledTimes(2);
  if (footerLabel) {
    fireEvent.click(button(footerLabel));
    expect(onClose).toHaveBeenCalledTimes(3);
  }
}

const tenant = { _id: "t1", name: "Original Org", code: "ORG", description: "Organisation", subscription: { plan: "basic" } };

describe(`tenant and pricing drawers (${ANTD ? "antd" : "kit"} Drawer)`, () => {
  test("Tenant form: Cancel + Update in the footer; ×, Escape and Cancel close without saving", async () => {
    const onClose = jest.fn();
    render(<TenantForm tenant={tenant} onClose={onClose} />);
    if (!ANTD) {
      expect(footerLabels()).toEqual(["Cancel", "Update"]);
      expect(dialogEl().style.width).toBe("1000px");
    }
    await closesBy(onClose, "Cancel");
    expect(updateFtn).not.toHaveBeenCalled();
  });

  test("Tenant form read-only: only Close; it closes", async () => {
    const onClose = jest.fn();
    render(<TenantForm tenant={tenant} onClose={onClose} readOnly />);
    if (!ANTD) expect(footerLabels()).toEqual(["Close"]);
    await closesBy(onClose, "Close");
  });

  test("Office schedule: title, office name, write permission and path reach the panel; × / Escape close", async () => {
    mockHasPermission.mockImplementation((p) => p === "tenant:write");
    const onClose = jest.fn();
    const onSaved = jest.fn();
    render(
      <TenantOfficeScheduleDrawer open onClose={onClose} tenantId="t1" office={{ _id: "o1", name: "Dublin office" }} onSaved={onSaved} />,
    );
    expect(screen.getByText("Opening hours & closures")).toBeInTheDocument();
    if (!ANTD) expect(screen.getByText("Dublin office")).toBeInTheDocument(); // kit subtitle
    expect(mockSchedulePanel.mock.calls.at(-1)[0]).toMatchObject({
      officesPath: "/tenants/t1/offices",
      canWrite: true,
      onSaved,
    });
    if (!ANTD) expect(dialogEl().style.width).toBe("880px");
    await closesBy(onClose);
  });

  test("Office schedule: read-only user gets canWrite false; current-tenant path", () => {
    mockHasPermission.mockReturnValue(false);
    render(
      <TenantOfficeScheduleDrawer open onClose={jest.fn()} useCurrentTenant office={{ _id: "o1", name: "Dublin office" }} />,
    );
    expect(mockSchedulePanel.mock.calls.at(-1)[0]).toMatchObject({ officesPath: "/tenant/offices", canWrite: false });
  });

  test("Department contacts nested in a drawer: Escape closes only the contacts drawer", async () => {
    const onClose = jest.fn();
    const onParentClose = jest.fn();
    render(
      <Drawer open onClose={onParentClose} title="Tenant">
        <TenantDepartmentContactsDrawer
          open
          onClose={onClose}
          tenantId="t1"
          department={{ _id: "d1", name: "Nursing", code: "NUR" }}
        />
      </Drawer>,
    );
    await wait(0);
    expect(screen.getByText("Department contacts")).toBeInTheDocument();
    if (!ANTD) expect(screen.getByText("Nursing · NUR")).toBeInTheDocument(); // kit subtitle
    expect(mockContactsPanel.mock.calls.at(-1)[0]).toMatchObject({ tenantId: "t1", departmentId: "d1", departmentName: "Nursing" });
    expect(openCount()).toBe(2);
    if (!ANTD) expect(panelWith("Department contacts").style.width).toBe("1000px");
    const contacts = panelWith("Department contacts");
    await act(async () => escapeOn(contacts));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onParentClose).not.toHaveBeenCalled();
    fireEvent.click(contacts.querySelector(ANTD ? ".ant-drawer-close" : ".ps-drawer__close"));
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onParentClose).not.toHaveBeenCalled();
  });

  const product = {
    _id: "p1",
    name: "Annual dinner",
    currentPricing: {
      _id: "pr1",
      currency: "EUR",
      memberPrice: 5000,
      nonMemberPrice: 7000,
      effectiveFrom: "2026-01-01",
      effectiveTo: "2099-12-31",
      status: "Active",
    },
  };

  test("Pricing: Cancel + Clone Last Active; clone then Create sends one new price and closes on success", async () => {
    const onClose = jest.fn();
    const onSubmit = jest.fn();
    render(<PricingDrawer open onClose={onClose} product={product} productType={{ name: "Event" }} onSubmit={onSubmit} />);
    await wait(0);
    if (!ANTD) {
      expect(footerLabels()).toEqual(["Cancel", "Clone Last Active"]);
      expect(dialogEl().style.width).toBe("880px");
    }
    fireEvent.click(button("Clone Last Active"));
    if (!ANTD) expect(footerLabels()).toEqual(["Cancel", "Create"]);
    await act(async () => {
      fireEvent.click(button("Create"));
    });
    expect(insertDataFtn).toHaveBeenCalledTimes(1);
    expect(insertDataFtn.mock.calls[0][1]).toBe("/pricing");
    expect(insertDataFtn.mock.calls[0][2]).toMatchObject({ productId: "p1", currency: "EUR", status: "Active" });
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => insertDataFtn.mock.calls[0][5]());
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("Pricing: editing a row swaps the footer; its Cancel ends the edit without closing; Update sends once", async () => {
    const onClose = jest.fn();
    render(<PricingDrawer open onClose={onClose} product={product} productType={{ name: "Event" }} />);
    await wait(0);
    fireEvent.click(document.querySelector(".anticon-edit").closest("button"));
    if (!ANTD) expect(footerLabels()).toEqual(["Delete", "Cancel", "Update"]);
    fireEvent.click(button("Cancel"));
    expect(onClose).not.toHaveBeenCalled();
    expect(button("Clone Last Active")).toBeDefined();
    fireEvent.click(document.querySelector(".anticon-edit").closest("button"));
    await act(async () => {
      fireEvent.click(button("Update"));
    });
    expect(updateFtn).toHaveBeenCalledTimes(1);
    expect(updateFtn.mock.calls[0][1]).toBe("/pricing/pr1");
    expect(insertDataFtn).not.toHaveBeenCalled();
  });

  test("Pricing: ×, Escape and Cancel close without a request", async () => {
    const onClose = jest.fn();
    render(<PricingDrawer open onClose={onClose} product={product} productType={{ name: "Event" }} />);
    await wait(0);
    await closesBy(onClose, "Cancel");
    expect(insertDataFtn).not.toHaveBeenCalled();
    expect(updateFtn).not.toHaveBeenCalled();
  });
});
