/**
 * Functional parity for the Associate Member search (phase 2d-3a), which DEV data cannot reach
 * (no refunds; Online Payments never opens it). Runs against antd's Dropdown (DROPDOWN_IMPL=antd)
 * and the kit panel (default) inside an antd Drawer, as in the app. Nothing is submitted.
 */
import React from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import AssociateMemberModal from "./AssociateMemberModal";
import { searchProfilesByQuery } from "../../services/profileSearchApi";

jest.mock("../../ui/dropdown", () =>
  process.env.DROPDOWN_IMPL === "antd"
    ? { Dropdown: require("antd").Dropdown }
    : jest.requireActual("../../ui/dropdown"),
);
jest.mock("../../services/profileSearchApi", () => ({
  getProfileServiceApiBase: () => "https://profile.example/api",
  searchProfilesByQuery: jest.fn(),
}));
// The real MyDrawer / MyInput pull in Redux and app contexts; a plain antd Drawer and input keep
// the layout that matters here (the picker opens from an input inside a drawer body).
jest.mock("../common/MyDrawer", () => ({
  __esModule: true,
  default: ({ open, title, onClose, children }) => {
    const { Drawer: AntDrawer } = require("antd");
    return (
      <AntDrawer open={open} title={title} onClose={onClose} width={700}>
        <div className="drawer-main-cntainer">{children}</div>
      </AntDrawer>
    );
  },
}));
jest.mock("../common/MyInput", () => ({
  __esModule: true,
  default: ({ label, name, value, onChange }) => (
    <label>
      {label}
      <input name={name} value={value || ""} onChange={onChange} />
    </label>
  ),
}));
jest.mock("../profile/MemberSearchOptionLabel", () => ({
  __esModule: true,
  default: ({ member }) => (
    <span>{`${member.membershipNumber} ${member.surname}`}</span>
  ),
}));

const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const pickerVisible = () => {
  const opt = document.querySelector('[role="option"]');
  return (
    !!opt &&
    !opt.closest(".ant-dropdown-hidden") &&
    !opt.closest('[data-state="closed"]')
  );
};

beforeAll(() => {
  // antd Row/Col (grid breakpoints) need matchMedia, which jsdom lacks.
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
  searchProfilesByQuery.mockReset();
  searchProfilesByQuery.mockResolvedValue([
    { _id: "1", membershipNumber: "B00003", surname: "Ryan" },
    { _id: "2", membershipNumber: "B00004", surname: "Ryder" },
  ]);
});

function renderModal() {
  const onClose = jest.fn();
  render(
    <AssociateMemberModal
      open
      onClose={onClose}
      onSuccess={jest.fn()}
      selectedRows={[{ _id: "r1" }]}
      variant="refunds"
    />,
  );
  return {
    onClose,
    input: screen.getByPlaceholderText(/search or type membership no/),
  };
}

async function type(input, value) {
  await act(async () => {
    input.focus();
    fireEvent.change(input, { target: { value } });
  });
  await wait(350); // 300ms debounce
  await act(async () => {});
}

describe(`AssociateMemberModal member search on ${process.env.DROPDOWN_IMPL === "antd" ? "antd" : "the kit"}`, () => {
  test("typing 2+ characters searches and shows results; the input keeps focus", async () => {
    const { input } = renderModal();
    await type(input, "ry");
    expect(searchProfilesByQuery).toHaveBeenCalledWith("ry");
    await waitFor(() => expect(pickerVisible()).toBe(true));
    expect(screen.getByText("B00003 Ryan")).toBeTruthy();
    expect(document.activeElement).toBe(input);
  });

  test("fewer than 2 characters: no search and no picker", async () => {
    const { input } = renderModal();
    await type(input, "r");
    expect(searchProfilesByQuery).not.toHaveBeenCalled();
    expect(pickerVisible()).toBe(false);
  });

  test("choosing a result fills the membership number and closes the picker; drawer stays open", async () => {
    const { input, onClose } = renderModal();
    await type(input, "ry");
    await waitFor(() => expect(pickerVisible()).toBe(true));
    const option = screen.getByText("B00004 Ryder").closest('[role="option"]');
    await act(async () => {
      fireEvent.mouseDown(option);
      fireEvent.pointerDown(option);
      fireEvent.click(option);
    });
    await wait(50);
    expect(input.value).toBe("B00004");
    expect(pickerVisible()).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
    expect(document.querySelector(".ant-drawer-open")).not.toBeNull();
  });

  test("no matches shows the empty state; an outside click leaves it as antd did (owner-controlled)", async () => {
    searchProfilesByQuery.mockResolvedValue([]);
    const { input } = renderModal();
    await type(input, "zz");
    await waitFor(() => expect(screen.getByText("No matches")).toBeTruthy());
    const label = screen.getByText("Application ID");
    await act(async () => {
      fireEvent.mouseDown(label);
      fireEvent.pointerDown(label);
      fireEvent.click(label);
    });
    await wait(50);
    const empty = screen.getByText("No matches");
    expect(
      !empty.closest(".ant-dropdown-hidden") &&
        !empty.closest('[data-state="closed"]'),
    ).toBe(true);
  });
});
