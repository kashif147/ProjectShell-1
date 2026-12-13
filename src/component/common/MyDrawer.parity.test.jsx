/**
 * Phase 2f: the real MyDrawer (used by ~60 drawers) on antd's Drawer (DRAWER_IMPL=antd) and on the
 * kit Drawer (default). Same assertions both ways: the same actions exist and call the same
 * handlers; only where they sit changes (kit: Cancel + primary in the footer).
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import MyDrawer from "./MyDrawer";
import { ExcelContext } from "../../context/ExcelContext";

// Jest runs CommonJS: MyDrawer imports antd's ES build of TextArea directly.
jest.mock("antd/es/input/TextArea", () => require("antd/lib/input/TextArea"));
jest.mock("../../ui/drawer", () =>
  process.env.DRAWER_IMPL === "antd" ? { Drawer: require("antd").Drawer } : jest.requireActual("../../ui/drawer"),
);
const mockTableColumns = { selectLokups: {}, lookupsForSelect: {}, disableFtn: jest.fn(), isDisable: false };
jest.mock("../../context/TableColumnsContext ", () => ({ useTableColumns: () => mockTableColumns }));
// One stable store state (new arrays on every render would loop MyDrawer's state sync).
const mockState = {
  applications: { applications: [], applicationsLoading: false },
  contactType: { contactTypes: [], contactTypesloading: false, error: null },
  contact: { contacts: [], contactsLoading: false },
};
const mockDispatch = () => {};
jest.mock("react-redux", () => ({
  useDispatch: () => mockDispatch,
  useSelector: (fn) => fn(mockState),
}));
jest.mock("react-router-dom", () => ({ useNavigate: () => jest.fn(), useLocation: () => ({ pathname: "/x" }) }));
jest.mock("../profile/MemberSearch", () => () => <input aria-label="Member search" />);
jest.mock("./UnifiedPagination", () => () => <nav aria-label="Pagination" />);

const ANTD = process.env.DRAWER_IMPL === "antd";
const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const button = (label) => screen.queryAllByRole("button").find((b) => b.textContent.trim() === label);
const escapeOn = (el) => fireEvent.keyDown(el, { key: "Escape", code: "Escape", keyCode: 27, which: 27 });
const maskEl = () => document.querySelector(ANTD ? ".ant-drawer-mask" : ".ps-drawer-mask");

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
  mockTableColumns.isDisable = false;
  mockTableColumns.disableFtn.mockReset();
});

const renderDrawer = (props) =>
  render(
    <ExcelContext.Provider value={{ excelData: [], selectedRowIndex: null, selectedRowData: null }}>
      <MyDrawer open title="Lookup" {...props}>
        <input aria-label="Field" />
      </MyDrawer>
    </ExcelContext.Provider>,
  );

describe(`MyDrawer on ${ANTD ? "antd" : "the kit"} Drawer`, () => {
  test("Submit calls add; close button, Escape and mask call onClose", async () => {
    const add = jest.fn();
    const onClose = jest.fn();
    renderDrawer({ add, onClose });
    await wait(50);
    await act(async () => fireEvent.click(button("Submit")));
    expect(add).toHaveBeenCalledTimes(1);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /close/i })));
    await act(async () => escapeOn(screen.getByLabelText("Field")));
    await act(async () => fireEvent.click(maskEl()));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  test("isEdit shows Update calling update; isLoading disables it", async () => {
    const update = jest.fn();
    const add = jest.fn();
    const { rerender } = renderDrawer({ isEdit: true, update, add, onClose: () => {} });
    await wait(50);
    await act(async () => fireEvent.click(button("Update")));
    expect(update).toHaveBeenCalledTimes(1);
    expect(add).not.toHaveBeenCalled();
    rerender(
      <ExcelContext.Provider value={{ excelData: [] }}>
        <MyDrawer open title="Lookup" isEdit update={update} isLoading onClose={() => {}}>
          <input aria-label="Field" />
        </MyDrawer>
      </ExcelContext.Provider>,
    );
    await wait(50);
    expect(button("Update").disabled).toBe(true);
  });

  test("disabled form: Add calls disableFtn(false)", async () => {
    mockTableColumns.isDisable = true;
    renderDrawer({ add: jest.fn(), onClose: () => {} });
    await wait(50);
    await act(async () => fireEvent.click(button("Add")));
    expect(mockTableColumns.disableFtn).toHaveBeenCalledWith(false);
  });

  test("a caller's own extra replaces the action buttons", async () => {
    renderDrawer({ add: jest.fn(), onClose: () => {}, extra: <button type="button">Own action</button> });
    await wait(50);
    expect(button("Own action")).toBeTruthy();
    expect(button("Submit")).toBeUndefined();
  });

  test("contextual header tools still work (Process / pagination)", async () => {
    const handleChangeApprove = jest.fn();
    renderDrawer({ add: jest.fn(), onClose: () => {}, isAppRej: true, handleChangeApprove, isPagination: true, total: 3 });
    await wait(50);
    await act(async () => fireEvent.click(screen.getByText("Process")));
    expect(handleChangeApprove).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("navigation", { name: "Pagination" })).toBeTruthy();
  });

  test("kit only: Cancel in the footer calls onClose; primary sits after it", async () => {
    if (ANTD) return; // the antd original had no footer Cancel
    const onClose = jest.fn();
    renderDrawer({ add: jest.fn(), onClose });
    await wait(50);
    const footer = document.querySelector(".ps-drawer__footer");
    expect([...footer.querySelectorAll("button")].map((b) => b.textContent.trim())).toEqual(["Cancel", "Submit"]);
    await act(async () => fireEvent.click(button("Cancel")));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("kit only: pagination sits in the footer before Cancel (no overlap with the actions)", async () => {
    if (ANTD) return;
    renderDrawer({ add: jest.fn(), onClose: () => {}, isPagination: true, total: 3 });
    await wait(50);
    const footer = document.querySelector(".ps-drawer__footer");
    const nav = screen.getByRole("navigation", { name: "Pagination" });
    expect(footer.contains(nav)).toBe(true);
    expect(nav.compareDocumentPosition(button("Cancel")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.querySelectorAll(".bottom-div")).toHaveLength(0);
  });

  test("pagination stays in the body when a caller's own extra replaces the actions", async () => {
    renderDrawer({ add: jest.fn(), onClose: () => {}, isPagination: true, total: 3, extra: <span>x</span> });
    await wait(50);
    expect(screen.getByRole("navigation", { name: "Pagination" }).closest(".bottom-div")).toBeTruthy();
  });
});
