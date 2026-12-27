/**
 * Phase 3h-1: the general (non-finance) forms on antd's Form (FORM_IMPL=antd) and on the kit Form
 * (default): the email campaign drawer, the editable grid cells (Claims; TableComponent has the
 * same EditableRow / EditableCell) and the Add New Roster modal. The lifecycle batch form's
 * payloads are pinned in datePickerSites.parity.test.jsx, which now runs on the kit Form. Same
 * assertions both ways; every request is mocked, nothing is sent. Fixtures are fictional.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import axios from "axios";
import CampaignDrawer from "../campaign/CampaignDrawer";
import Claims from "../../pages/Claims/Claims";
import AddNew from "../roster/AddNew";

jest.mock("../../ui/form", () =>
  process.env.FORM_IMPL === "antd" ? { Form: require("antd").Form } : jest.requireActual("../../ui/form"),
);
jest.mock("react-router-dom", () => ({ useNavigate: () => mockNavigate, useLocation: () => ({ pathname: "/" }) }));
const mockNavigate = jest.fn();
jest.mock("axios");
jest.mock("../../ui/feedback", () => ({
  message: { error: jest.fn(), success: jest.fn(), warning: jest.fn(), info: jest.fn() },
}));
jest.mock("../../utils/communicationServiceUrl", () => ({
  communicationServicePath: (seg) => `https://comm.test/api${seg ? `/${seg}` : ""}`,
}));
jest.mock("antd/es/input/TextArea", () => require("antd/lib/input/TextArea"));

const IMPL = process.env.FORM_IMPL === "antd" ? "antd" : "kit";
const ITEM = ".ant-form-item, .ps-form-item";
const ERROR = ".ant-form-item-explain-error, .ps-form-item__explain-item--error";
const wait = (ms = 30) => act(() => new Promise((r) => setTimeout(r, ms)));
const button = (label) => screen.queryAllByRole("button").find((b) => b.textContent.trim() === label);
const item = (label) => [...document.querySelectorAll(ITEM)].find((f) => f.querySelector("label")?.textContent.trim() === label);
const errors = (label) => [...item(label).querySelectorAll(ERROR)].map((e) => e.textContent.trim());

beforeAll(() => {
  window.matchMedia =
    window.matchMedia ||
    ((query) => ({ matches: false, media: query, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
});
beforeEach(() => {
  jest.clearAllMocks();
  localStorage.setItem("token", "test-token");
});

test(`the forms under test render on ${IMPL}`, () => {
  render(<AddNew isModalOpen handleOk={jest.fn()} handleCancel={jest.fn()} />);
  expect(document.querySelector(IMPL === "kit" ? ".ps-form" : ".ant-form")).not.toBeNull();
});

describe(`Email campaign drawer on ${IMPL}`, () => {
  const setup = async () => {
    axios.get.mockResolvedValue({ data: { data: { templates: [{ _id: "T1", name: "Welcome" }, { _id: "T2", name: "Winter news" }] } } });
    let resolvePost;
    axios.post.mockImplementation(() => new Promise((r) => (resolvePost = r)));
    const onClose = jest.fn();
    render(<CampaignDrawer open onClose={onClose} selectedProfileIds={["p1", "p2"]} />);
    await wait(50);
    return { onClose, resolve: (v) => act(async () => resolvePost(v)) };
  };
  const pickTemplate = async (name) => {
    const root = item("Email template").querySelector(".ps-select, .ant-select");
    await act(async () => fireEvent.mouseDown(root.querySelector(".ps-select__control, .ant-select-selector")));
    await wait();
    const o = [...document.querySelectorAll(".ps-select__option, .ant-select-item-option")].find((x) => x.textContent === name);
    await act(async () => fireEvent.click(o));
    await wait();
  };
  const fill = async () => {
    fireEvent.change(item("Campaign name").querySelector("input"), { target: { value: "Spring news" } });
    await pickTemplate("Winter news");
  };

  test("starts with Send immediately on and the schedule disabled; required marks on name and template", async () => {
    await setup();
    expect(item("Send immediately").querySelector("[role=switch], button").getAttribute("aria-checked")).toBe("true");
    expect(item("Or schedule send").querySelector("input").disabled).toBe(true);
    const marked = (label) => !!item(label).querySelector(".ant-form-item-required, .ps-form-item__label-text--required");
    // requiredMark is antd's default here: rule-required items carry the mark
    expect(["Campaign name", "Email template", "Description", "From address (optional)"].map(marked)).toEqual([true, true, false, false]);
  });

  test("Create campaign with empty fields: both Required messages, no request", async () => {
    await setup();
    await act(async () => fireEvent.click(button("Create campaign")));
    await wait(80);
    expect(errors("Campaign name")).toEqual(["Required"]);
    expect(errors("Email template")).toEqual(["Required"]);
    expect(axios.post).not.toHaveBeenCalled();
  });

  test("a filled form posts once with the same payload; the button is loading until the reply; then closes and opens the campaign", async () => {
    const { onClose, resolve } = await setup();
    await fill();
    fireEvent.change(item("From address (optional)").querySelector("input"), { target: { value: "news@example.test" } });
    await act(async () => fireEvent.click(button("Create campaign")));
    await wait(50);
    expect(axios.post).toHaveBeenCalledTimes(1);
    expect(axios.post.mock.calls[0][0]).toBe("https://comm.test/api/campaigns");
    expect(axios.post.mock.calls[0][1]).toEqual({
      name: "Spring news",
      description: "",
      audienceProfileIds: ["p1", "p2"],
      emailTemplateId: "T2",
      sendImmediately: true,
      scheduledAt: null,
      fromEmail: "news@example.test",
    });
    // while the request is open the button is loading: a further click sends nothing
    const create = button("Create campaign");
    expect(create.className).toMatch(/ant-btn-loading/);
    await act(async () => fireEvent.click(create));
    await wait(50);
    expect(axios.post).toHaveBeenCalledTimes(1);
    await resolve({ status: 201, data: { data: { campaign: { _id: "C9" } } } });
    await wait();
    expect(onClose).toHaveBeenCalledWith(true);
    expect(mockNavigate).toHaveBeenCalledWith("/EmailCampaignDetail?campaignId=C9");
  });

  // the drawer sets its loading state only after validation; two clicks in the same moment still
  // post once, because the second validation makes the first out of date (rc-field-form rejects it
  // with errorFields, which the drawer ignores). Pinned on antd; the kit Form keeps it.
  test("two clicks in the same moment post once (as on antd)", async () => {
    await setup();
    await fill();
    await act(async () => {
      fireEvent.click(button("Create campaign"));
      fireEvent.click(button("Create campaign"));
    });
    await wait(50);
    expect(axios.post).toHaveBeenCalledTimes(1);
  });

  test("turning Send immediately off enables the schedule and an empty schedule sends null", async () => {
    await setup();
    await fill();
    await act(async () => fireEvent.click(item("Send immediately").querySelector("[role=switch], button")));
    await wait();
    expect(item("Or schedule send").querySelector("input").disabled).toBe(false);
    await act(async () => fireEvent.click(button("Create campaign")));
    await wait(50);
    expect(axios.post.mock.calls[0][1]).toMatchObject({ sendImmediately: false, scheduledAt: null });
  });
});

describe(`Editable grid cells (Claims) on ${IMPL}`, () => {
  const cell = (text) => screen.getByText(text).closest(".editable-cell-value-wrap");
  const editor = () => document.querySelector("td input");

  test("click edits with the row's value focused; Enter saves; blur saves", async () => {
    render(<Claims />);
    await act(async () => fireEvent.click(cell("Edward King 0")));
    await wait();
    expect(editor().value).toBe("Edward King 0");
    expect(document.activeElement).toBe(editor());
    fireEvent.change(editor(), { target: { value: "Ann Example" } });
    await act(async () => fireEvent.keyDown(editor(), { key: "Enter", code: "Enter", keyCode: 13 }));
    await wait();
    expect(editor()).toBeNull();
    expect(screen.getByText("Ann Example")).toBeTruthy();
    await act(async () => fireEvent.click(cell("London, Park Lane no. 1")));
    await wait();
    fireEvent.change(editor(), { target: { value: "Example Street 1" } });
    await act(async () => fireEvent.blur(editor()));
    await wait();
    expect(editor()).toBeNull();
    expect(screen.getByText("Example Street 1")).toBeTruthy();
  });

  test("an emptied cell does not save: the required message shows and the editor stays", async () => {
    render(<Claims />);
    await act(async () => fireEvent.click(cell("Edward King 1")));
    await wait();
    fireEvent.change(editor(), { target: { value: "" } });
    await act(async () => fireEvent.keyDown(editor(), { key: "Enter", code: "Enter", keyCode: 13 }));
    await wait(50);
    expect(editor()).not.toBeNull();
    const td = editor().closest("td");
    expect([...td.querySelectorAll(ERROR)].map((e) => e.textContent.trim())).toEqual(["name is required."]);
    // no <form> element in the row (component={false}): the table markup stays valid
    expect(td.closest("form")).toBeNull();
  });
});

describe(`Add New Roster on ${IMPL}`, () => {
  test("labels, Recurring shows Frequency, OK and Cancel reach their handlers", async () => {
    const handleOk = jest.fn();
    const handleCancel = jest.fn();
    render(<AddNew isModalOpen handleOk={handleOk} handleCancel={handleCancel} />);
    expect(item("Event Type")).toBeTruthy();
    expect(item("Frequency")).toBeUndefined();
    const root = item("Event Type").querySelector(".ps-select");
    await act(async () => fireEvent.mouseDown(root.querySelector(".ps-select__control")));
    await wait();
    const o = [...document.querySelectorAll(".ps-select__option")].find((x) => x.textContent === "Recurring");
    await act(async () => fireEvent.click(o));
    await wait();
    expect(item("Frequency")).toBeTruthy();
    await act(async () => fireEvent.click(button("OK")));
    await act(async () => fireEvent.click(button("Cancel")));
    expect(handleOk).toHaveBeenCalledTimes(1);
    expect(handleCancel).toHaveBeenCalledTimes(1);
  });
});
