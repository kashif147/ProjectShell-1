/**
 * Phase 3e-4b: the date pickers with a time (`showTime`) and the rest of Cases Details' dates. Run
 * once against antd's DatePicker (DATEPICKER_IMPL=antd) and once against the kit DatePicker
 * (default); same assertions both ways unless a test says otherwise. Run the suite with
 * TZ=Europe/Dublin and TZ=America/New_York as well as the default.
 *
 * - CampaignDrawer (the real drawer): "Or schedule send", `showTime`, "YYYY-MM-DD HH:mm", in a
 *   Form.Item, disabled while "Send immediately" is on; sent as `scheduledAt` (toISOString) only
 *   when the switch is off.
 * - CasesDetails (reduced to the same JSX; the page is not rendered here): the activity date
 *   (`showTime`, "DD/MM/YYYY HH:mm", starts as "now", disabled on a closed issue, sent as
 *   toISOString), and Date Received / Date Resolved (`bordered={false}`, "DD/MM/YYYY", loaded with
 *   toFormValues and sent with buildIssueUpdatePayload / buildIssueStatusPayload).
 *
 * "Now" is fixed at 29 March 2026 10:07:01.234 local time. Payloads are compared as full ISO
 * strings (seconds and milliseconds included); the expected moments are built with local Date
 * fields, so each time zone checks its own wall-clock times, and both daylight-saving gaps
 * (29 March 01:30 in Dublin, 8 March 02:30 in New York) and folds (25 October / 1 November 01:30)
 * are covered in every run.
 *
 * Chrome probe of antd (2026-12-21, Dublin and New York): a clicked day or time cell is a draft
 * (nothing sent) until OK; antd then has focus in its panel, where Escape, Tab and Enter do
 * nothing and a click outside drops the draft; with focus back in the field, Escape, Tab and a
 * click outside commit it. The kit keeps focus in the field: OK or Enter sends the draft; Escape,
 * a click outside or Tab drops it (the kit TimePicker's rule, 3e-3). jsdom cannot reproduce
 * antd's focus move, so those leave rules are pinned for the kit only (last describe).
 */
import React, { useState } from "react";
import dayjs from "dayjs";
import { act, fireEvent, render, screen } from "@testing-library/react";
import axios from "axios";
import { DatePicker } from "../../ui/date-picker";
import CampaignDrawer from "../campaign/CampaignDrawer";
import { toFormValues, buildIssueUpdatePayload, buildIssueStatusPayload } from "../cases/issueOptions";

// Unconditional mock that reads the switch in its factory (a jest.mock inside `if` is never applied).
jest.mock("../../ui/date-picker", () => {
  if (process.env.DATEPICKER_IMPL !== "antd") return jest.requireActual("../../ui/date-picker");
  const { DatePicker } = jest.requireActual("antd");
  return { __esModule: true, DatePicker, default: DatePicker };
});
jest.mock("antd/es/input/TextArea", () => require("antd/lib/input/TextArea"));
jest.mock("axios");
jest.mock("../../ui/feedback", () => ({
  message: { error: jest.fn(), success: jest.fn(), warning: jest.fn(), info: jest.fn() },
}));
jest.mock("../../utils/communicationServiceUrl", () => ({
  communicationServicePath: (seg) => `https://comm.test/api${seg ? `/${seg}` : ""}`,
}));
jest.mock("react-router-dom", () => ({ useNavigate: () => jest.fn(), useLocation: () => ({ pathname: "/Summary" }) }));

const IMPL = process.env.DATEPICKER_IMPL === "antd" ? "antd" : "kit";
const ANTD = IMPL === "antd";
const VISIBLE = ".ant-picker-dropdown:not(.ant-picker-dropdown-hidden)";
const SEL = ANTD
  ? {
      root: ".ant-picker",
      popup: VISIBLE,
      day: (iso) => `${VISIBLE} td[title="${iso}"] .ant-picker-cell-inner`,
      column: (i) => document.querySelectorAll(`${VISIBLE} .ant-picker-time-panel-column`)[i],
      cell: (col, label) =>
        [...col.querySelectorAll(".ant-picker-time-panel-cell-inner")].find((c) => c.textContent === label),
      ok: `${VISIBLE} .ant-picker-ok button`,
      now: `${VISIBLE} .ant-picker-now-btn`,
      clear: ".ant-picker-clear",
      borderless: ".ant-picker-borderless",
    }
  : {
      root: ".ps-date",
      popup: ".ps-date__popup",
      day: (iso) => `.ps-date__popup [data-day="${iso}"] button`,
      column: (i) => document.querySelectorAll(".ps-date__popup .ps-time__column")[i],
      cell: (col, label) => [...col.querySelectorAll(".ps-time__cell")].find((c) => c.textContent === label),
      ok: ".ps-date__popup .ps-date__ok",
      now: ".ps-date__popup .ps-date__now",
      clear: ".ps-date__clear",
      borderless: ".ps-date--borderless",
    };

// ---- a fixed "now" ------------------------------------------------------------------------------
const RealDate = Date;
const NOW = () => new RealDate(2026, 2, 29, 10, 7, 1, 234).getTime();
beforeAll(() => {
  global.Date = class extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(NOW());
      else super(...args);
    }
    static now() {
      return NOW();
    }
  };
  Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || (() => {});
  Element.prototype.scrollTo = Element.prototype.scrollTo || (() => {});
  window.matchMedia =
    window.matchMedia ||
    (() => ({ matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {} }));
  if (!window.ResizeObserver)
    window.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
});
afterAll(() => {
  global.Date = RealDate;
});
afterEach(() => {
  document.body.innerHTML = "";
  jest.clearAllMocks();
});

// local wall-clock time -> the ISO string the app sends (Date resolves gaps forward, folds to the first)
const iso = (y, mo, d, h = 0, mi = 0, s = 0, ms = 0) => new RealDate(y, mo - 1, d, h, mi, s, ms).toISOString();

// ---- helpers ------------------------------------------------------------------------------------
const wait = (ms = 30) => act(() => new Promise((r) => setTimeout(r, ms)));
const isOpen = () => !!document.querySelector(SEL.popup);
const openField = async (input) => {
  await act(async () => {
    fireEvent.mouseDown(input);
    input.focus();
    fireEvent.click(input);
  });
  await wait();
};
const click = async (selector) => {
  const el = typeof selector === "string" ? document.querySelector(selector) : selector;
  if (!el) throw new Error(`not found: ${selector}`);
  await act(async () => {
    fireEvent.mouseDown(el);
    fireEvent.mouseUp(el);
    fireEvent.click(el);
  });
  await wait();
};
const pickTime = async (hh, mm) => {
  await click(SEL.cell(SEL.column(0), hh));
  if (mm !== undefined) await click(SEL.cell(SEL.column(1), mm));
};
const key = (el, k, code) =>
  act(async () => {
    const init = { key: k, code: k, keyCode: code, which: code };
    fireEvent.keyDown(el, init);
    fireEvent.keyUp(el, init);
  });
const typeInto = (el, text) => act(async () => fireEvent.change(el, { target: { value: text } }));
const clearField = async (input) => {
  const root = input.closest(SEL.root);
  await act(async () => fireEvent.mouseEnter(root));
  const x = root.querySelector(SEL.clear);
  if (!x) throw new Error("no clear icon");
  await act(async () => {
    fireEvent.mouseDown(x);
    fireEvent.mouseUp(x);
    fireEvent.click(x);
  });
  await wait();
};
const expectImpl = (input) => {
  expect(input.closest(SEL.root)).not.toBeNull();
  expect(input.closest(ANTD ? ".ps-date" : ".ant-picker")).toBeNull();
};

// ---- CampaignDrawer ------------------------------------------------------------------------------
const campaignField = () => [...document.querySelectorAll(".ant-form-item, .ps-form-item")].find((f) => /Or schedule send/.test(f.textContent));
const campaignInput = () => campaignField().querySelector("input");
const switchEl = () =>
  [...document.querySelectorAll(".ant-form-item, .ps-form-item")].find((f) => /Send immediately/.test(f.textContent)).querySelector("button, [role=switch]");

async function renderCampaign() {
  axios.get.mockImplementation(() => Promise.resolve({ data: { data: { templates: [{ _id: "T1", name: "Welcome" }] } } }));
  axios.post.mockImplementation(() => Promise.resolve({ status: 201, data: { data: { campaign: { _id: "C1" } } } }));
  render(<CampaignDrawer open onClose={jest.fn()} selectedProfileIds={["p1"]} />);
  await wait(50);
  const nameItem = [...document.querySelectorAll(".ant-form-item, .ps-form-item")].find((f) => /Campaign name/.test(f.textContent));
  await typeInto(nameItem.querySelector("input"), "Spring news");
  const tplItem = [...document.querySelectorAll(".ant-form-item, .ps-form-item")].find((f) => /Email template/.test(f.textContent));
  await act(async () => fireEvent.mouseDown(tplItem.querySelector(".ps-select__control")));
  await wait(30);
  await click([...document.querySelectorAll(".ps-select__popup .ps-select__option")].find((o) => o.textContent === "Welcome"));
  await wait(30);
}
async function submitCampaign() {
  await act(async () => fireEvent.click(screen.getByText("Create campaign")));
  await wait(80);
  const call = axios.post.mock.calls.find(([url]) => /\/campaigns$/.test(url));
  return call ? call[1] : null;
}

describe(`Campaign scheduled send on ${IMPL}`, () => {
  test("disabled while Send immediately is on (sent as null); off and empty sends null", async () => {
    await renderCampaign();
    const input = campaignInput();
    expectImpl(input);
    expect(input.disabled).toBe(true);
    expect(input.placeholder).toBe("Select date");
    let body = await submitCampaign();
    expect(body).toMatchObject({ name: "Spring news", emailTemplateId: "T1", sendImmediately: true, scheduledAt: null });
    axios.post.mockClear();
    await click(switchEl());
    expect(campaignInput().disabled).toBe(false);
    body = await submitCampaign();
    expect(body).toMatchObject({ sendImmediately: false, scheduledAt: null });
  });

  test("panel: hours and minutes only, Now and OK; OK disabled until a day or time is clicked", async () => {
    await renderCampaign();
    await click(switchEl());
    const input = campaignInput();
    await openField(input);
    expect(isOpen()).toBe(true);
    const cols = [0, 1, 2].map((i) => SEL.column(i)).filter(Boolean);
    expect(cols.length).toBe(2);
    expect(cols[0].querySelectorAll("li").length).toBe(24);
    expect(cols[1].querySelectorAll("li").length).toBe(60);
    expect(document.querySelector(SEL.now).textContent).toBe("Now");
    expect(document.querySelector(SEL.ok).disabled).toBe(true);
  });

  test("a day and a time are a draft until OK; the payload is that local moment, seconds 00", async () => {
    await renderCampaign();
    await click(switchEl());
    const input = campaignInput();
    await openField(input);
    await click(SEL.day("2026-03-30"));
    expect(isOpen()).toBe(true);
    expect(input.value).toBe("2026-03-30 00:00");
    await pickTime("14", "30");
    expect(input.value).toBe("2026-03-30 14:30");
    expect(isOpen()).toBe(true);
    expect(axios.post).not.toHaveBeenCalled();
    await click(SEL.ok);
    expect(isOpen()).toBe(false);
    expect(input.value).toBe("2026-03-30 14:30");
    const body = await submitCampaign();
    expect(body.scheduledAt).toBe(iso(2026, 3, 30, 14, 30));
  });

  test("a time clicked first is today at that hour; a later day keeps the time", async () => {
    await renderCampaign();
    await click(switchEl());
    const input = campaignInput();
    await openField(input);
    await pickTime("16");
    expect(input.value).toBe("2026-03-29 16:00");
    await click(SEL.day("2026-04-02"));
    expect(input.value).toBe("2026-04-02 16:00");
    await click(SEL.ok);
    expect((await submitCampaign()).scheduledAt).toBe(iso(2026, 4, 2, 16, 0));
  });

  test("Now sends the current moment at once (milliseconds to the 100 below, as antd)", async () => {
    await renderCampaign();
    await click(switchEl());
    const input = campaignInput();
    await openField(input);
    await click(SEL.now);
    expect(isOpen()).toBe(false);
    expect(input.value).toBe("2026-03-29 10:07");
    expect((await submitCampaign()).scheduledAt).toBe(iso(2026, 3, 29, 10, 7, 1, 200));
  });

  test("typing: a full date and time + Enter commits; a date alone or 25:00 does not", async () => {
    await renderCampaign();
    await click(switchEl());
    const input = campaignInput();
    await openField(input);
    await typeInto(input, "2026-04-02 08:15");
    await key(input, "Enter", 13);
    await wait();
    expect(input.value).toBe("2026-04-02 08:15");
    expect(isOpen()).toBe(false);
    await openField(input);
    await typeInto(input, "2026-04-05");
    await key(input, "Enter", 13);
    await wait();
    expect(isOpen()).toBe(true);
    await act(async () => fireEvent.blur(input));
    await wait(300);
    expect(input.value).toBe("2026-04-02 08:15");
    // 25:00 is not taken: Enter keeps the calendar open and the value stays (in Chrome both put the
    // field text back when the field is left; jsdom does not run antd's leave, so the payload is checked)
    await openField(input);
    await typeInto(input, "2026-04-06 25:00");
    await key(input, "Enter", 13);
    await wait();
    expect(isOpen()).toBe(true);
    expect((await submitCampaign()).scheduledAt).toBe(iso(2026, 4, 2, 8, 15));
  });

  test("daylight saving: both gap times move forward an hour; both fold times are the first one", async () => {
    await renderCampaign();
    await click(switchEl());
    const input = campaignInput();
    // Dublin's gap (29 March 01:00-02:00) and New York's (8 March 02:00-03:00), picked in the panel
    await openField(input);
    await click(SEL.day("2026-03-29"));
    await pickTime("01", "30");
    await click(SEL.ok);
    expect((await submitCampaign()).scheduledAt).toBe(iso(2026, 3, 29, 1, 30));
    axios.post.mockClear();
    await openField(input);
    await click(SEL.day("2026-03-08"));
    await pickTime("02", "30");
    await click(SEL.ok);
    expect((await submitCampaign()).scheduledAt).toBe(iso(2026, 3, 8, 2, 30));
    axios.post.mockClear();
    // the folds, typed
    for (const [text, y, mo, d] of [
      ["2026-10-25 01:30", 2026, 10, 25],
      ["2026-11-01 01:30", 2026, 11, 1],
    ]) {
      await openField(input);
      await typeInto(input, text);
      await key(input, "Enter", 13);
      await wait();
      expect(input.value).toBe(text);
      expect((await submitCampaign()).scheduledAt).toBe(iso(y, mo, d, 1, 30));
      axios.post.mockClear();
    }
  });

  test("clear sends null", async () => {
    await renderCampaign();
    await click(switchEl());
    const input = campaignInput();
    await openField(input);
    await click(SEL.now);
    await clearField(input);
    expect(input.value).toBe("");
    expect((await submitCampaign()).scheduledAt).toBe(null);
  });
});

// ---- CasesDetails: the activity date (same JSX) ---------------------------------------------------
function Activity({ spy, closed = false }) {
  const [interactionDate, setD] = useState(() => dayjs());
  return (
    <div>
      <DatePicker
        value={interactionDate}
        onChange={(d) => {
          spy(d);
          setD(d);
        }}
        style={{ width: "100%" }}
        format="DD/MM/YYYY HH:mm"
        showTime
        disabled={closed}
      />
      <span data-testid="payload">{interactionDate ? interactionDate.toISOString() : new Date().toISOString()}</span>
    </div>
  );
}

describe(`Cases Details activity date on ${IMPL}`, () => {
  test("starts as now; an untouched OK sends nothing; a day keeps the time (milliseconds to the 100 below)", async () => {
    const spy = jest.fn();
    render(<Activity spy={spy} />);
    const input = document.querySelector("input");
    expectImpl(input);
    expect(input.value).toBe("29/03/2026 10:07");
    expect(screen.getByTestId("payload").textContent).toBe(iso(2026, 3, 29, 10, 7, 1, 234));
    await openField(input);
    expect(document.querySelector(SEL.ok).disabled).toBe(false);
    await click(SEL.ok);
    expect(spy).not.toHaveBeenCalled();
    expect(isOpen()).toBe(false);
    await openField(input);
    await click(SEL.day("2026-03-27"));
    expect(input.value).toBe("27/03/2026 10:07");
    expect(spy).not.toHaveBeenCalled();
    await click(SEL.ok);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0].toISOString()).toBe(iso(2026, 3, 27, 10, 7, 1, 200));
    expect(screen.getByTestId("payload").textContent).toBe(iso(2026, 3, 27, 10, 7, 1, 200));
  });

  test("a time keeps the day; Enter with the calendar open and nothing clicked closes it, no change", async () => {
    const spy = jest.fn();
    render(<Activity spy={spy} />);
    const input = document.querySelector("input");
    await openField(input);
    await key(input, "Enter", 13);
    await wait();
    expect(isOpen()).toBe(false);
    expect(spy).not.toHaveBeenCalled();
    await openField(input);
    await pickTime("09", "45");
    expect(input.value).toBe("29/03/2026 09:45");
    await click(SEL.ok);
    expect(spy.mock.calls.map(([d]) => d.toISOString())).toEqual([iso(2026, 3, 29, 9, 45, 1, 200)]);
  });

  test("a closed issue disables the field", () => {
    render(<Activity spy={jest.fn()} closed />);
    expect(document.querySelector("input").disabled).toBe(true);
  });
});

// ---- CasesDetails: Date Received / Date Resolved (same JSX) ----------------------------------------
function IssueDates({ issue, spy }) {
  const [formValues, setFormValues] = useState(() => toFormValues(issue));
  const handleFieldChange = (field, v) => {
    spy(field, v);
    setFormValues((prev) => ({ ...prev, [field]: v }));
  };
  return (
    <div>
      <div data-testid="received">
        <DatePicker value={formValues.dateReceived} onChange={(d) => handleFieldChange("dateReceived", d)} format="DD/MM/YYYY" bordered={false} allowClear />
      </div>
      <div data-testid="resolved">
        <DatePicker value={formValues.dateResolved} onChange={(d) => handleFieldChange("dateResolved", d)} format="DD/MM/YYYY" bordered={false} allowClear />
      </div>
      <span data-testid="update">{JSON.stringify(buildIssueUpdatePayload(formValues, "WORKPLACE"))}</span>
      <span data-testid="status">{JSON.stringify(buildIssueStatusPayload(formValues))}</span>
    </div>
  );
}

describe(`Cases Details Date Received / Date Resolved on ${IMPL}`, () => {
  const issue = { dateReceived: "2026-03-20T14:25:00.000Z", dateResolved: null, description: "d" };
  test("borderless; loaded dates shown as DD/MM/YYYY; a picked day is the start of that local day", async () => {
    const spy = jest.fn();
    render(<IssueDates issue={issue} spy={spy} />);
    const received = screen.getByTestId("received").querySelector("input");
    const resolved = screen.getByTestId("resolved").querySelector("input");
    expectImpl(received);
    expect(received.closest(SEL.borderless)).not.toBeNull();
    expect(received.value).toBe(dayjs("2026-03-20T14:25:00.000Z").format("DD/MM/YYYY"));
    expect(resolved.value).toBe("");
    expect(JSON.parse(screen.getByTestId("update").textContent).dateReceived).toBe("2026-03-20T14:25:00.000Z");
    // DIFFERENCE (for owner decision; the kit's rule since 3e-1, probed in Chrome 2026-12-21): the
    // same day picked again on a stored value with a time. antd sends the start of that day (the
    // stored time is lost); the kit keeps the value (no change)
    const storedDay = dayjs("2026-03-20T14:25:00.000Z");
    await openField(received);
    await click(SEL.day(storedDay.format("YYYY-MM-DD")));
    if (ANTD) {
      expect(spy.mock.calls.map(([f, v]) => [f, v.toISOString()])).toEqual([["dateReceived", storedDay.startOf("day").toISOString()]]);
      spy.mockClear();
    } else {
      expect(spy).not.toHaveBeenCalled();
      expect(JSON.parse(screen.getByTestId("update").textContent).dateReceived).toBe("2026-03-20T14:25:00.000Z");
    }
    await openField(received);
    await click(SEL.day("2026-03-18"));
    expect(received.value).toBe("18/03/2026");
    expect(JSON.parse(screen.getByTestId("update").textContent).dateReceived).toBe(iso(2026, 3, 18));
    await openField(resolved);
    await click(SEL.day("2026-03-29"));
    expect(JSON.parse(screen.getByTestId("status").textContent).dateResolved).toBe(iso(2026, 3, 29));
    expect(spy.mock.calls.map(([f]) => f)).toEqual(["dateReceived", "dateResolved"]);
  });

  test("typed DD/MM/YYYY + Enter; clear sends null", async () => {
    render(<IssueDates issue={issue} spy={jest.fn()} />);
    const resolved = screen.getByTestId("resolved").querySelector("input");
    await openField(resolved);
    await typeInto(resolved, "25/10/2026");
    await key(resolved, "Enter", 13);
    await wait();
    expect(resolved.value).toBe("25/10/2026");
    expect(JSON.parse(screen.getByTestId("status").textContent).dateResolved).toBe(iso(2026, 10, 25));
    await clearField(resolved);
    expect(resolved.value).toBe("");
    expect(JSON.parse(screen.getByTestId("status").textContent).dateResolved).toBe(null);
  });
});

// ---- the kit's leave rules for a draft (antd differs in Chrome: see the header) -------------------
(ANTD ? describe.skip : describe)("kit: leaving with a draft", () => {
  test("Escape, a click outside and Tab drop the draft; Enter sends it", async () => {
    const spy = jest.fn();
    render(
      <div>
        <Activity spy={spy} />
        <button type="button">elsewhere</button>
      </div>,
    );
    const input = document.querySelector("input");
    // Escape
    await openField(input);
    await click(SEL.day("2026-03-27"));
    expect(input.value).toBe("27/03/2026 10:07");
    await key(input, "Escape", 27);
    await wait();
    expect(isOpen()).toBe(false);
    expect(input.value).toBe("29/03/2026 10:07");
    // a click outside
    await openField(input);
    await click(SEL.day("2026-03-26"));
    await act(async () => fireEvent.mouseDown(screen.getByText("elsewhere")));
    await wait();
    expect(isOpen()).toBe(false);
    expect(input.value).toBe("29/03/2026 10:07");
    // Tab (the field is left)
    await openField(input);
    await click(SEL.day("2026-03-25"));
    await act(async () => fireEvent.blur(input, { relatedTarget: screen.getByText("elsewhere") }));
    await wait();
    expect(isOpen()).toBe(false);
    expect(input.value).toBe("29/03/2026 10:07");
    expect(spy).not.toHaveBeenCalled();
    // Enter
    await openField(input);
    await click(SEL.day("2026-03-24"));
    await key(input, "Enter", 13);
    await wait();
    expect(isOpen()).toBe(false);
    expect(spy.mock.calls.map(([d]) => d.toISOString())).toEqual([iso(2026, 3, 24, 10, 7, 1, 200)]);
  });

  test("Escape with the panel open is marked handled (a kit Drawer / Modal around it stays open)", async () => {
    render(<Activity spy={jest.fn()} />);
    const input = document.querySelector("input");
    await openField(input);
    const ev = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    await act(async () => input.dispatchEvent(ev));
    expect(ev.defaultPrevented).toBe(true);
  });
});
