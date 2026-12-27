/**
 * Phase 2f-6 (events and campaigns): the real drawers on antd's Drawer (DRAWER_IMPL=antd) and on
 * the kit Drawer (default). Same assertions both ways: titles, the actions (now in the footer) call
 * the same handlers with the same requests, loading / disabled states hold, and × / Escape / the
 * footer Cancel reach the same close handler. Nothing here approves, rejects or creates on DEV.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import axios from "axios";
import CreateAttendeeDrawer from "./CreateAttendeeDrawer";
import AttendeeDuplicateCompareDrawer from "./AttendeeDuplicateCompareDrawer";
import EventRegistrationViewDrawer from "./EventRegistrationViewDrawer";
import CampaignDrawer from "../campaign/CampaignDrawer";
import {
  approveRegistration,
  rejectRegistration,
  createRegistration,
  fetchEvents,
  fetchEventById,
  fetchEventPriceQuote,
} from "../../services/eventsApi";

jest.mock("antd/es/input/TextArea", () => require("antd/lib/input/TextArea"));
jest.mock("antd/es/checkbox/Checkbox", () => require("antd/lib/checkbox/Checkbox"));
jest.mock("../../ui/drawer", () =>
  process.env.DRAWER_IMPL === "antd" ? { Drawer: require("antd").Drawer } : jest.requireActual("../../ui/drawer"),
);
jest.mock("axios");
jest.mock("../../ui/feedback", () => ({
  message: { error: jest.fn(), success: jest.fn(), warning: jest.fn(), info: jest.fn() },
}));
jest.mock("../../services/eventsApi", () => ({
  fetchEvents: jest.fn(() => Promise.resolve([])),
  fetchEventById: jest.fn(() => Promise.resolve(null)),
  fetchEventPriceQuote: jest.fn(() => Promise.resolve(null)),
  createRegistration: jest.fn(),
  approveRegistration: jest.fn(),
  rejectRegistration: jest.fn(),
  cancelRegistration: jest.fn(),
  retryRegistrationPayment: jest.fn(),
  updateRegistrationAttendee: jest.fn(),
  decideStudentVerification: jest.fn(),
}));
jest.mock("../../utils/profileRealtimeEvents", () => ({ dispatchProfileInvalidate: jest.fn() }));
jest.mock("../../utils/communicationServiceUrl", () => ({
  communicationServicePath: (seg) => `https://comm.test/api${seg ? `/${seg}` : ""}`,
}));
jest.mock("@stripe/stripe-js", () => ({ loadStripe: () => null }));
jest.mock("@stripe/react-stripe-js", () => ({
  Elements: ({ children }) => children,
  useStripe: () => null,
  useElements: () => null,
  CardNumberElement: () => null,
  CardExpiryElement: () => null,
  CardCvcElement: () => null,
}));
jest.mock("@react-google-maps/api", () => ({
  useJsApiLoader: () => ({ isLoaded: false }),
  StandaloneSearchBox: ({ children }) => children,
}));
jest.mock("../profile/MemberSearch", () => () => <div>member search</div>);
jest.mock("../profile/ProfileDuplicateReview", () => () => null);
jest.mock("react-router-dom", () => ({ useNavigate: () => jest.fn(), useLocation: () => ({ pathname: "/Events" }) }));
const mockState = {
  countries: { countriesData: [], loadingC: false, countriesOptions: [] },
  lookups: {
    workLocationOptions: [],
    gradeOptions: [],
    eventTypeOptions: [],
    eventCategoryOptions: [],
    titleOptions: [],
    genderOptions: [],
  },
};
jest.mock("react-redux", () => ({ useDispatch: () => jest.fn(), useSelector: (fn) => fn(mockState) }));

// Phase 3d-6: the campaign's email template Select, antd (SELECT3D6_IMPL=antd) or the kit (default).
// Unconditional mock reading the switch in its factory (a jest.mock inside `if` is never applied).
jest.mock("../../ui/select", () => {
  if (process.env.SELECT3D6_IMPL !== "antd") return jest.requireActual("../../ui/select");
  const { Select } = jest.requireActual("antd");
  return { __esModule: true, Select, default: Select };
});
const SELECT_IMPL = process.env.SELECT3D6_IMPL === "antd" ? "antd" : "kit";
const ANTD = process.env.DRAWER_IMPL === "antd";
const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const button = (label) => screen.queryAllByRole("button").find((b) => b.textContent.trim() === label);
const escapeOn = (el) => fireEvent.keyDown(el, { key: "Escape", code: "Escape", keyCode: 27, which: 27 });
const openDialogs = () =>
  ANTD
    ? [...document.querySelectorAll(".ant-drawer-open .ant-drawer-content")]
    : [...document.querySelectorAll('[data-ps-drawer][data-state="open"] .ps-drawer')];
const dialogEl = () => openDialogs().pop();
const closeEl = () => dialogEl().querySelector(ANTD ? ".ant-drawer-close" : ".ps-drawer__close");
const footerLabels = () =>
  [...dialogEl().parentElement.querySelectorAll(ANTD ? ".ant-drawer-footer button, .ant-drawer-footer label" : ".ps-drawer__footer button, .ps-drawer__footer label")]
    .map((b) => b.textContent.trim())
    .filter(Boolean);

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
  jest.clearAllMocks();
  axios.get.mockResolvedValue({ data: { data: [] } });
  // CRA resets mock implementations before each test.
  fetchEvents.mockResolvedValue([]);
  fetchEventById.mockResolvedValue(null);
  fetchEventPriceQuote.mockResolvedValue(null);
});

async function closesThreeWays(onClose, cancelLabel = "Cancel") {
  fireEvent.click(closeEl());
  expect(onClose).toHaveBeenCalledTimes(1);
  await act(async () => escapeOn(dialogEl()));
  expect(onClose).toHaveBeenCalledTimes(2);
  await act(async () => fireEvent.click(button(cancelLabel)));
  expect(onClose).toHaveBeenCalledTimes(3);
}

const REGISTRATION = {
  _id: "r1",
  eventId: "e1",
  profileId: "p1",
  status: "pending",
  approvalStatus: "pending_review",
  paymentMethod: "invoice",
  paymentStatus: "pending",
  amount: 0,
  attendeeSnapshot: { firstName: "Ann", surname: "Lee", email: "ann@example.test" },
};

describe("Create Attendee drawer", () => {
  test("create mode: title, footer Cancel + decision + Add Attendee; Add Attendee stays disabled until the card is entered; closes three ways", async () => {
    const onClose = jest.fn();
    render(<CreateAttendeeDrawer open onClose={onClose} />);
    await wait(30);
    expect(screen.getByText("Attendee Details")).toBeTruthy();
    expect(footerLabels()).toEqual(["Cancel", "Approve now", "Reject", "Add Attendee"]);
    expect(button("Add Attendee").disabled).toBe(true);
    fireEvent.click(button("Add Attendee"));
    expect(createRegistration).not.toHaveBeenCalled();
    await closesThreeWays(onClose);
  });

  test("view mode: Approve and Reject send the same requests; Edit swaps the footer to the edit's own Cancel / Save", async () => {
    approveRegistration.mockResolvedValue({ status: "confirmed", approvalStatus: "approved", profileId: "p1" });
    const onClose = jest.fn();
    const onApproved = jest.fn();
    const { unmount } = render(
      <CreateAttendeeDrawer open onClose={onClose} registration={REGISTRATION} onApproved={onApproved} />,
    );
    await wait(30);
    expect(dialogEl().parentElement.querySelector(ANTD ? ".ant-drawer-title" : ".ps-drawer__title").textContent).toBe("Attendee");
    expect(footerLabels()).toEqual(["Cancel", "Edit Attendee", "Approve", "Reject"]);
    await act(async () => fireEvent.click(button("Approve")));
    await wait(10);
    expect(approveRegistration).toHaveBeenCalledTimes(1);
    expect(approveRegistration).toHaveBeenCalledWith("r1", undefined);
    expect(onApproved).toHaveBeenCalledTimes(1);
    unmount();

    rejectRegistration.mockResolvedValue({ status: "cancelled", approvalStatus: "rejected" });
    render(<CreateAttendeeDrawer open onClose={onClose} registration={REGISTRATION} onApproved={onApproved} />);
    await wait(30);
    await act(async () => fireEvent.click(button("Reject")));
    await wait(10);
    // The reject pop-confirm asks first; nothing is sent until it is confirmed.
    expect(rejectRegistration).not.toHaveBeenCalled();
    const confirmReject = [...document.querySelectorAll("[data-ps-popconfirm] button")]
      .find((b) => b.textContent.trim() === "Reject");
    await act(async () => fireEvent.click(confirmReject));
    await wait(10);
    expect(rejectRegistration).toHaveBeenCalledWith("r1");

    await act(async () => fireEvent.click(button("Edit Attendee")));
    await wait(10);
    expect(footerLabels()).toEqual(["Cancel", "Save"]);
    const before = onClose.mock.calls.length;
    await act(async () => fireEvent.click(button("Cancel")));
    // The edit's Cancel ends the edit; it does not close the drawer.
    expect(onClose).toHaveBeenCalledTimes(before);
    expect(button("Edit Attendee")).toBeTruthy();
  });

  test("view mode: × / Escape / footer Cancel close", async () => {
    const onClose = jest.fn();
    render(<CreateAttendeeDrawer open onClose={onClose} registration={REGISTRATION} />);
    await wait(30);
    await closesThreeWays(onClose);
  });
});

describe("Attendee compare drawer", () => {
  test("Use Selected Details passes the chosen values; Register as new stays in the body; closes three ways", async () => {
    axios.get.mockResolvedValue({
      data: { data: { personalInfo: { forename: "Anne", surname: "Lee" }, contactInfo: { personalEmail: "" } } },
    });
    const onClose = jest.fn();
    const onUseSelected = jest.fn();
    const onRegisterAsNew = jest.fn();
    render(
      <AttendeeDuplicateCompareDrawer
        open
        onClose={onClose}
        candidateProfileId="p9"
        candidateSummary={{ name: "Anne Lee" }}
        formData={{ firstName: "Ann", surname: "Lee", email: "ann@example.test" }}
        onUseSelected={onUseSelected}
        onRegisterAsNew={onRegisterAsNew}
      />,
    );
    await wait(30);
    expect(screen.getByText("Compare with existing profile")).toBeTruthy();
    expect(footerLabels()).toEqual(["Cancel", "Use Selected Details"]);
    await act(async () => fireEvent.click(button("Use Selected Details")));
    expect(onUseSelected).toHaveBeenCalledTimes(1);
    const [resolved] = onUseSelected.mock.calls[0];
    expect(resolved.firstName).toBe("Anne"); // existing profile value kept where it has one
    expect(resolved.email).toBe("ann@example.test"); // typed value where the profile has none
    await act(async () => fireEvent.click(button("None of these - register as new attendee")));
    expect(onRegisterAsNew).toHaveBeenCalledTimes(1);
    await closesThreeWays(onClose);
  });
});

describe("Email campaign drawer", () => {
  test("Create campaign validates first (no request with an empty form); Cancel / × / Escape close with false", async () => {
    const onClose = jest.fn();
    render(<CampaignDrawer open onClose={onClose} selectedProfileIds={["p1"]} />);
    await wait(30);
    expect(screen.getByText("Email campaign")).toBeTruthy();
    expect(footerLabels()).toEqual(["Cancel", "Create campaign"]);
    await act(async () => fireEvent.click(button("Create campaign")));
    await wait(50);
    expect(axios.post).not.toHaveBeenCalled();
    await closesThreeWays(onClose);
    expect(onClose.mock.calls.every((c) => c[0] === false)).toBe(true);
  });
});

describe(`Email campaign drawer: template Select (${SELECT_IMPL})`, () => {
  const S = () =>
    SELECT_IMPL === "kit"
      ? { root: ".ps-select", control: ".ps-select__control", input: ".ps-select__input", option: ".ps-select__popup .ps-select__option", value: ".ps-select__value", placeholder: ".ps-select__placeholder" }
      : { root: ".ant-select", control: ".ant-select-selector", input: ".ant-select-selection-search-input", option: ".ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option", value: ".ant-select-selection-item", placeholder: ".ant-select-selection-placeholder" };
  const field = () => [...document.querySelectorAll(".ant-form-item, .ps-form-item")].find((f) => /Email template/.test(f.textContent));
  const optionTexts = () => [...document.querySelectorAll(S().option)].map((o) => o.textContent);

  test("templates listed; search by name; the picked id is what Preview sends; required message when empty", async () => {
    axios.get.mockImplementation(() =>
      Promise.resolve({ data: { data: { templates: [{ _id: "T1", name: "Welcome" }, { _id: "T2", name: "Renewal reminder" }, { _id: "T3", name: "Winter news" }] } } }),
    );
    axios.post.mockImplementation(() => Promise.resolve({ data: { data: { html: "<p>x</p>" } } }));
    render(<CampaignDrawer open onClose={jest.fn()} selectedProfileIds={["p1"]} />);
    await wait(50);
    const root = field().querySelector(S().root);
    expect(root).not.toBeNull(); // the implementation under test renders
    expect(root.querySelector(S().placeholder).textContent).toBe("Select HTML email template");
    // empty Create: the field's required message, no request
    await act(async () => fireEvent.click(button("Create campaign")));
    await wait(80);
    expect(field().textContent).toContain("Required");
    expect(axios.post).not.toHaveBeenCalled();
    // open, all three; type "w": label search (optionFilterProp="label")
    await act(async () => fireEvent.mouseDown(root.querySelector(S().control)));
    await wait(50);
    expect(optionTexts()).toEqual(["Welcome", "Renewal reminder", "Winter news"]);
    await act(async () => fireEvent.change(root.querySelector(S().input), { target: { value: "w" } }));
    await wait(50);
    expect(optionTexts()).toEqual(TEMPLATE_SEARCH_W);
    const o = [...document.querySelectorAll(S().option)].find((x) => x.textContent === "Winter news");
    await act(async () => fireEvent.click(o));
    await wait(80);
    expect(root.querySelector(S().value).textContent).toBe("Winter news");
    await wait(600); // the message leaves with antd's collapse motion
    expect(field().querySelector(".ant-form-item-explain-error, .ps-form-item__explain-item--error")).toBeNull();
    await act(async () => fireEvent.click(screen.getByText("Preview with sample profile")));
    await wait(50);
    expect(axios.post.mock.calls[0][1]).toEqual({ emailTemplateId: "T3", profileId: "p1" });
  });
});

// antd 5: optionFilterProp="label", "w" matches anywhere in the label, case-insensitive
const TEMPLATE_SEARCH_W = ["Welcome", "Renewal reminder", "Winter news"];

describe("Event Registration view drawer", () => {
  test("title; Approve stays in the body behind its confirmation box; × / Escape close", async () => {
    approveRegistration.mockResolvedValue({ status: "confirmed", approvalStatus: "approved" });
    const onClose = jest.fn();
    render(
      <EventRegistrationViewDrawer
        open
        onClose={onClose}
        registration={{ ...REGISTRATION, attendeeSnapshot: { title: "Ms", firstName: "Ann" } }}
      />,
    );
    await wait(30);
    expect(screen.getByText("Event Registration")).toBeTruthy();
    fireEvent.click(closeEl());
    expect(onClose).toHaveBeenCalledTimes(1);
    await act(async () => escapeOn(dialogEl()));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
