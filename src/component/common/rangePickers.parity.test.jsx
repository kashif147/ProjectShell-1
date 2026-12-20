/**
 * Phase 3e-2: date range pickers (`DatePicker.RangePicker`), run once against antd's RangePicker
 * (RANGEPICKER_IMPL=antd) and once against the kit RangePicker (default); same assertions both ways.
 *
 * Observed on antd 5.29 first. Picks are local midnight on both ends (also when the old value had
 * a time, as the audit history's default "last 72 hours" does) and on the 2026 daylight-saving
 * change days (29 March, 25 October); what the reports send is "YYYY-MM-DD" of those days.
 * onChange fires only when a whole range is chosen. Run the suite with TZ=Europe/Dublin and
 * TZ=America/New_York as well as the default.
 *
 * Not compared (antd quirks the callers never see): after an abandoned first pick on an empty field,
 * or typed text not taken (invalid, or the picker left without Enter), antd leaves that text in the
 * input; the kit shows the value again. On blur after one pick antd sends the same range three
 * times; the kit sends it once.
 */
import React, { useState } from "react";
import dayjs from "dayjs";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { DatePicker } from "../../ui/date-picker";
import { Drawer } from "../../ui/drawer";
import JoinersReport from "../../pages/reports/JoinersReport";
import CancelledMembersReport from "../../features/reports/cancelled-members/CancelledMembersReport";
import HistoryByID from "../../pages/HistoryByID";
import reportService from "../../features/shared/services/reportService";
import { fetchMemberAuditHistory, fetchCrmUsersForActorLookup } from "../../services/auditApi";

// Unconditional mock that reads the switch in its factory (a jest.mock inside `if` is never applied).
jest.mock("../../ui/date-picker", () => {
  if (process.env.RANGEPICKER_IMPL !== "antd") return jest.requireActual("../../ui/date-picker");
  const { DatePicker } = jest.requireActual("antd");
  return { __esModule: true, DatePicker, default: DatePicker };
});
jest.mock("../../ui/feedback", () => ({ message: { success: jest.fn(), error: jest.fn(), warning: jest.fn() } }));
jest.mock("ag-grid-react", () => ({ AgGridReact: () => null }));
jest.mock("../../features/shared/services/reportService", () => {
  const svc = {
    getJoiners: jest.fn(),
    getCancelledMembers: jest.fn(),
    exportPdf: jest.fn(),
    exportExcel: jest.fn(),
  };
  return { __esModule: true, default: svc, reportService: svc };
});
jest.mock("../../services/auditApi", () => ({
  fetchMemberAuditHistory: jest.fn(),
  fetchCrmUsersForActorLookup: jest.fn(),
}));
jest.mock("../../component/common/MyTable", () => ({ dataSource }) => (
  <ul data-testid="rows">
    {dataSource.map((r) => (
      <li key={r.key}>{r.auditLogId}</li>
    ))}
  </ul>
));

const IMPL = process.env.RANGEPICKER_IMPL === "antd" ? "antd" : "kit";
const OPEN_ANTD = ".ant-picker-dropdown:not(.ant-picker-dropdown-hidden)";
const SEL =
  IMPL === "antd"
    ? {
        root: ".ant-picker-range",
        popup: OPEN_ANTD,
        day: (iso) => `${OPEN_ANTD} td.ant-picker-cell-in-view[title="${iso}"] .ant-picker-cell-inner`,
        caption: `${OPEN_ANTD} .ant-picker-header-view`,
        prev: `${OPEN_ANTD} .ant-picker-header-prev-btn`,
        clear: ".ant-picker-clear",
      }
    : {
        root: ".ps-date--range",
        popup: ".ps-date__popup",
        day: (iso) => `.ps-date__popup td[data-day="${iso}"]:not([data-outside]) button`,
        caption: ".ps-date__popup .ps-date__caption",
        prev: ".ps-date__popup .ps-date__nav--prev",
        clear: ".ps-date__clear",
      };

const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const roots = () => [...document.querySelectorAll(SEL.root)];
const inputs = (n = 0) => [...roots()[n].querySelectorAll("input")];
const isOpen = () => !!document.querySelector(SEL.popup);
const shown = (n = 0) => inputs(n).map((i) => i.value);
const captions = () => [...document.querySelectorAll(SEL.caption)].map((c) => c.textContent.replace(/\s/g, ""));
const midnight = (d) => d.format("YYYY-MM-DD HH:mm:ss.SSS");
const calls = (spy) => spy.mock.calls.map(([v, s]) => [v ? v.map(midnight) : v, s]);
const openAt = async (i, n = 0) => {
  const el = inputs(n)[i];
  await act(async () => {
    el.focus();
    fireEvent.focus(el);
    fireEvent.mouseDown(el);
    fireEvent.mouseUp(el);
    fireEvent.click(el);
  });
  await wait(80);
};
const pick = async (iso) => {
  const el = document.querySelector(SEL.day(iso));
  if (!el) throw new Error(`day ${iso} not shown (${captions().join(" ")})`);
  await act(async () => fireEvent.click(el));
  await wait(40);
};
const key = async (el, k, keyCode) => {
  await act(async () => fireEvent.keyDown(el, { key: k, keyCode }));
  await wait(50);
};
const type = async (el, text) => {
  await act(async () => fireEvent.change(el, { target: { value: text } }));
  await wait(40);
};
const blurAway = async () => {
  await act(async () => {
    fireEvent.mouseDown(document.body);
    if (document.activeElement) document.activeElement.blur();
  });
  await wait(300);
};

function Controlled({ init = null, spy, ...props }) {
  const [v, setV] = useState(init);
  return (
    <DatePicker.RangePicker
      value={v}
      onChange={(dates, strings) => {
        spy(dates, strings);
        setV(dates);
      }}
      {...props}
    />
  );
}

beforeAll(() => {
  window.matchMedia =
    window.matchMedia ||
    (() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
});

describe(`RangePicker on ${IMPL}`, () => {
  test("renders the implementation under test (guard), placeholders and no calendar on focus", async () => {
    render(<Controlled spy={jest.fn()} />);
    expect(roots()).toHaveLength(1);
    const other = IMPL === "antd" ? ".ps-date" : ".ant-picker";
    expect(document.querySelector(other)).toBeNull();
    expect(inputs().map((i) => i.placeholder)).toEqual(["Start date", "End date"]);
    await act(async () => {
      inputs()[0].focus();
      fireEvent.focus(inputs()[0]);
    });
    await wait(50);
    expect(isOpen()).toBe(false);
  });

  test("mouse: start then end; one onChange with local midnight on both ends; closes", async () => {
    const spy = jest.fn();
    render(<Controlled spy={spy} />);
    await openAt(0);
    expect(isOpen()).toBe(true);
    const m = dayjs();
    expect(captions()).toEqual([m.format("MMMYYYY"), m.add(1, "month").format("MMMYYYY")]);
    await pick(m.date(10).format("YYYY-MM-DD"));
    expect(spy).not.toHaveBeenCalled();
    expect(isOpen()).toBe(true);
    expect(document.activeElement).toBe(inputs()[1]);
    await pick(m.date(20).format("YYYY-MM-DD"));
    const a = m.date(10).format("YYYY-MM-DD");
    const b = m.date(20).format("YYYY-MM-DD");
    expect(calls(spy)).toEqual([[[`${a} 00:00:00.000`, `${b} 00:00:00.000`], [a, b]]]);
    expect(isOpen()).toBe(false);
    expect(shown()).toEqual([a, b]);
  });

  test("a value with times (last 72 hours): shown as dates; new picks are midnight", async () => {
    const spy = jest.fn();
    const init = [dayjs("2026-03-27T22:15:00"), dayjs("2026-03-30T22:15:00")];
    render(<Controlled spy={spy} init={init} format="DD/MM/YYYY" allowClear />);
    expect(shown()).toEqual(["27/03/2026", "30/03/2026"]);
    await openAt(0);
    expect(captions()).toEqual(["Mar2026", "Apr2026"]);
    await pick("2026-03-28");
    await pick("2026-03-29");
    expect(calls(spy)).toEqual([[["2026-03-28 00:00:00.000", "2026-03-29 00:00:00.000"], ["28/03/2026", "29/03/2026"]]]);
  });

  test("from the end field: the end, then the start; end before start is put in order", async () => {
    const spy = jest.fn();
    render(<Controlled spy={spy} init={[dayjs("2026-03-10"), dayjs("2026-03-20")]} format="DD/MM/YYYY" />);
    await openAt(1);
    expect(captions()).toEqual(["Mar2026", "Apr2026"]);
    await pick("2026-03-29");
    expect(spy).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(inputs()[0]);
    await pick("2026-03-25");
    expect(calls(spy)).toEqual([[["2026-03-25 00:00:00.000", "2026-03-29 00:00:00.000"], ["25/03/2026", "29/03/2026"]]]);

    const spy2 = jest.fn();
    render(<Controlled spy={spy2} format="DD/MM/YYYY" />);
    await openAt(0, 1);
    await act(async () => {}); // the second picker's calendar is the open one
    const m = dayjs();
    await pick(m.date(25).format("YYYY-MM-DD"));
    const shownCaps = captions();
    if (!document.querySelector(SEL.day(m.date(5).format("YYYY-MM-DD")))) {
      await act(async () => fireEvent.click(document.querySelector(SEL.prev)));
      await wait(30);
    }
    expect(shownCaps.length).toBe(2);
    await pick(m.date(5).format("YYYY-MM-DD"));
    expect(calls(spy2)).toEqual([
      [
        [`${m.date(5).format("YYYY-MM-DD")} 00:00:00.000`, `${m.date(25).format("YYYY-MM-DD")} 00:00:00.000`],
        [m.date(5).format("DD/MM/YYYY"), m.date(25).format("DD/MM/YYYY")],
      ],
    ]);
  });

  test("one end picked, then Escape or a click away: the range is kept with the other end", async () => {
    const spy = jest.fn();
    render(<Controlled spy={spy} init={[dayjs("2026-03-10"), dayjs("2026-03-20")]} format="DD/MM/YYYY" />);
    await openAt(0);
    await pick("2026-03-05");
    expect(spy).not.toHaveBeenCalled();
    await key(document.activeElement, "Escape", 27);
    await wait(250);
    expect(isOpen()).toBe(false);
    expect(spy).toHaveBeenCalled();
    expect(calls(spy).at(-1)).toEqual([["2026-03-05 00:00:00.000", "2026-03-20 00:00:00.000"], ["05/03/2026", "20/03/2026"]]);
    expect(shown()).toEqual(["05/03/2026", "20/03/2026"]);

    const spy2 = jest.fn();
    render(<Controlled spy={spy2} init={[dayjs("2026-03-10"), dayjs("2026-03-20")]} format="DD/MM/YYYY" />);
    await openAt(0, 1);
    await pick("2026-03-12");
    await blurAway();
    expect(isOpen()).toBe(false);
    expect(new Set(calls(spy2).map((c) => JSON.stringify(c)))).toEqual(
      new Set([JSON.stringify([["2026-03-12 00:00:00.000", "2026-03-20 00:00:00.000"], ["12/03/2026", "20/03/2026"]])]),
    );
  });

  test("an empty field: one end picked and abandoned sends nothing", async () => {
    const spy = jest.fn();
    render(<Controlled spy={spy} format="DD/MM/YYYY" />);
    await openAt(0);
    await pick(dayjs().date(5).format("YYYY-MM-DD"));
    await blurAway();
    expect(isOpen()).toBe(false);
    expect(spy).not.toHaveBeenCalled();
  });

  test("typed: start + Enter moves to the end, end + Enter commits; DST days stay those days", async () => {
    const spy = jest.fn();
    render(<Controlled spy={spy} format="DD/MM/YYYY" />);
    await openAt(0);
    await type(inputs()[0], "29/03/2026");
    expect(captions()[0]).toBe("Mar2026");
    await key(inputs()[0], "Enter", 13);
    expect(spy).not.toHaveBeenCalled();
    expect(isOpen()).toBe(true);
    expect(document.activeElement).toBe(inputs()[1]);
    await type(inputs()[1], "25/10/2026");
    await key(inputs()[1], "Enter", 13);
    expect(calls(spy)).toEqual([[["2026-03-29 00:00:00.000", "2026-10-25 00:00:00.000"], ["29/03/2026", "25/10/2026"]]]);
    expect(isOpen()).toBe(false);
  });

  test("invalid typed text and a click away: no change", async () => {
    const spy = jest.fn();
    render(<Controlled spy={spy} init={[dayjs("2026-03-10"), dayjs("2026-03-20")]} format="DD/MM/YYYY" />);
    await openAt(0);
    await type(inputs()[0], "31/02/2026");
    await blurAway();
    expect(spy).not.toHaveBeenCalled();
    expect(isOpen()).toBe(false);
  });

  test("from the end field: the end's month is on the right when the start is in an earlier month", async () => {
    for (const [a, b, want] of [
      ["2026-11-20", "2026-12-20", ["Nov2026", "Dec2026"]],
      ["2026-01-10", "2026-03-20", ["Feb2026", "Mar2026"]],
      ["2025-12-10", "2026-01-20", ["Dec2025", "Jan2026"]],
      ["2026-03-10", "2026-03-20", ["Mar2026", "Apr2026"]],
    ]) {
      const { unmount } = render(<Controlled spy={jest.fn()} init={[dayjs(a), dayjs(b)]} format="DD/MM/YYYY" />);
      await openAt(1);
      expect([a, b, captions()]).toEqual([a, b, want]);
      await key(document.activeElement, "Escape", 27);
      await wait(250);
      unmount();
    }
  });

  test("onChange compares exact moments: the same days re-picked on a value with times are sent at midnight", async () => {
    const spy = jest.fn();
    render(<Controlled spy={spy} init={[dayjs("2026-03-27T22:15:00"), dayjs("2026-03-30T22:15:00")]} format="DD/MM/YYYY" />);
    await openAt(0);
    await pick("2026-03-27");
    await pick("2026-03-30");
    expect(calls(spy)).toEqual([[["2026-03-27 00:00:00.000", "2026-03-30 00:00:00.000"], ["27/03/2026", "30/03/2026"]]]);

    const spy2 = jest.fn();
    render(<Controlled spy={spy2} init={[dayjs("2026-03-27"), dayjs("2026-03-30")]} format="DD/MM/YYYY" />);
    await openAt(0, 1);
    await pick("2026-03-27");
    await pick("2026-03-30");
    expect(spy2).not.toHaveBeenCalled();
  });

  test("one end picked then Escape on a value with times: the other end keeps its time", async () => {
    const spy = jest.fn();
    render(<Controlled spy={spy} init={[dayjs("2026-03-27T22:15:00"), dayjs("2026-03-30T22:15:00")]} format="DD/MM/YYYY" />);
    await openAt(0);
    await pick("2026-03-25");
    await key(document.activeElement, "Escape", 27);
    await wait(300);
    expect(calls(spy)).toEqual([[["2026-03-25 00:00:00.000", "2026-03-30 22:15:00.000"], ["25/03/2026", "30/03/2026"]]]);

    const spy2 = jest.fn();
    render(<Controlled spy={spy2} init={[dayjs("2026-03-27T22:15:00"), dayjs("2026-03-30T22:15:00")]} format="DD/MM/YYYY" />);
    await openAt(1, 1);
    await pick("2026-03-31");
    await key(document.activeElement, "Escape", 27);
    await wait(300);
    expect(calls(spy2)).toEqual([[["2026-03-27 22:15:00.000", "2026-03-31 00:00:00.000"], ["27/03/2026", "31/03/2026"]]]);
  });

  test("typed start, then the end field (mouse or Tab), typed end + Enter: the range is sent", async () => {
    const spy = jest.fn();
    render(<Controlled spy={spy} format="DD/MM/YYYY" />);
    await openAt(0);
    await type(inputs()[0], "29/03/2026");
    await openAt(1);
    expect(isOpen()).toBe(true);
    await type(inputs()[1], "25/10/2026");
    await key(inputs()[1], "Enter", 13);
    expect(calls(spy)).toEqual([[["2026-03-29 00:00:00.000", "2026-10-25 00:00:00.000"], ["29/03/2026", "25/10/2026"]]]);
    expect(isOpen()).toBe(false);

    const spy2 = jest.fn();
    render(<Controlled spy={spy2} format="DD/MM/YYYY" />);
    await openAt(0, 1);
    await type(inputs(1)[0], "29/03/2026");
    await act(async () => {
      fireEvent.blur(inputs(1)[0], { relatedTarget: inputs(1)[1] });
      inputs(1)[1].focus();
      fireEvent.focus(inputs(1)[1]);
    });
    await wait(100);
    await type(inputs(1)[1], "25/10/2026");
    await key(inputs(1)[1], "Enter", 13);
    expect(calls(spy2)).toEqual([[["2026-03-29 00:00:00.000", "2026-10-25 00:00:00.000"], ["29/03/2026", "25/10/2026"]]]);
  });

  test("a valid date typed and the picker left without Enter: no change", async () => {
    const spy = jest.fn();
    render(<Controlled spy={spy} init={[dayjs("2026-03-10"), dayjs("2026-03-20")]} format="DD/MM/YYYY" />);
    await openAt(0);
    await type(inputs()[0], "05/03/2026");
    await blurAway();
    expect(spy).not.toHaveBeenCalled();
    expect(isOpen()).toBe(false);
  });

  test("keyboard: Enter opens (and an empty calendar stays open), Escape closes", async () => {
    const spy = jest.fn();
    render(<Controlled spy={spy} format="DD/MM/YYYY" />);
    await act(async () => {
      inputs()[0].focus();
      fireEvent.focus(inputs()[0]);
    });
    await key(inputs()[0], "Enter", 13);
    expect(isOpen()).toBe(true);
    expect(captions()[0]).toBe(dayjs().format("MMMYYYY"));
    await key(inputs()[0], "Enter", 13);
    expect(isOpen()).toBe(true);
    await key(inputs()[0], "Escape", 27);
    expect(isOpen()).toBe(false);
    expect(spy).not.toHaveBeenCalled();
  });

  test("clear sends (null, ['', '']) and empties both fields", async () => {
    const spy = jest.fn();
    render(<Controlled spy={spy} init={[dayjs("2026-03-10"), dayjs("2026-03-20")]} format="DD/MM/YYYY" />);
    const clear = roots()[0].querySelector(SEL.clear);
    await act(async () => {
      fireEvent.mouseEnter(roots()[0]);
      fireEvent.mouseDown(clear);
      fireEvent.mouseUp(clear);
      fireEvent.click(clear);
    });
    await wait(50);
    expect(calls(spy)).toEqual([[null, ["", ""]]]);
    expect(shown()).toEqual(["", ""]);
  });

  test("in a kit Drawer: the first Escape closes only the calendar, the next closes the drawer", async () => {
    const onClose = jest.fn();
    render(
      <Drawer open title="Range drawer" onClose={onClose}>
        <DatePicker.RangePicker format="DD/MM/YYYY" />
      </Drawer>,
    );
    await wait(50);
    await openAt(0);
    expect(isOpen()).toBe(true);
    await key(document.activeElement, "Escape", 27);
    expect(isOpen()).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
    await key(document.activeElement, "Escape", 27);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe(`Report date ranges on ${IMPL}`, () => {
  beforeEach(() => {
    reportService.getJoiners.mockResolvedValue({ data: [], total: 0 });
    reportService.getCancelledMembers.mockResolvedValue({ data: [], total: 0 });
  });

  test.each([
    ["Joiners", JoinersReport, "getJoiners"],
    ["Cancelled members", CancelledMembersReport, "getCancelledMembers"],
  ])("%s: last 30 days by default; a typed range is sent as YYYY-MM-DD", async (_name, Report, fn) => {
    render(<Report />);
    await wait(100);
    const first = reportService[fn].mock.calls[0][0];
    expect(first).toMatchObject({
      startDate: dayjs().subtract(30, "days").format("YYYY-MM-DD"),
      endDate: dayjs().format("YYYY-MM-DD"),
    });
    expect(shown()).toEqual([dayjs().subtract(30, "days").format("DD/MM/YYYY"), dayjs().format("DD/MM/YYYY")]);
    await openAt(0);
    await type(inputs()[0], "29/03/2026");
    await key(inputs()[0], "Enter", 13);
    await type(inputs()[1], "25/10/2026");
    await key(inputs()[1], "Enter", 13);
    await wait(100);
    const last = reportService[fn].mock.calls.at(-1)[0];
    expect(last).toMatchObject({ startDate: "2026-03-29", endDate: "2026-10-25" });
  });
});

describe(`Audit history date range on ${IMPL}`, () => {
  const at = (s) => dayjs(s).toISOString();
  const ITEMS = [
    { auditLogId: "IN-START", field: "forename", oldValue: "A", newValue: "B", actorDisplayName: "Ann Example", occurredAt: at("2026-03-29T00:30:00"), resourceType: "profile" },
    { auditLogId: "IN-END", field: "surname", oldValue: "A", newValue: "B", actorDisplayName: "Ann Example", occurredAt: at("2026-10-25T23:30:00"), resourceType: "profile" },
    { auditLogId: "AFTER", field: "gender", oldValue: "A", newValue: "B", actorDisplayName: "Ann Example", occurredAt: at("2026-10-26T00:10:00"), resourceType: "profile" },
    { auditLogId: "BEFORE", field: "eircode", oldValue: "A", newValue: "B", actorDisplayName: "Ann Example", occurredAt: at("2026-03-28T23:50:00"), resourceType: "profile" },
    { auditLogId: "RECENT", field: "title", oldValue: "A", newValue: "B", actorDisplayName: "Ann Example", occurredAt: new Date(Date.now() - 3600000).toISOString(), resourceType: "profile" },
  ];
  beforeEach(() => {
    fetchMemberAuditHistory.mockResolvedValue({ items: ITEMS, total: ITEMS.length });
    fetchCrmUsersForActorLookup.mockResolvedValue([]);
  });
  const rows = () => [...screen.getByTestId("rows").querySelectorAll("li")].map((li) => li.textContent);
  // stable id arrays, as the real call site passes memoised ones (a new array reloads the history)
  const SUBSCRIPTION_IDS = ["S1"];
  const APPLICATION_IDS = ["AP1"];

  test("the last 72 hours by default; a picked range includes the whole end day; clear shows all", async () => {
    render(<HistoryByID profileId="P1" membershipNumber="M1" subscriptionIds={SUBSCRIPTION_IDS} applicationIds={APPLICATION_IDS} />);
    await wait(150);
    expect(rows()).toEqual(["RECENT"]);
    expect(inputs().map((i) => i.placeholder)).toEqual(["From date", "To date"]);
    expect(shown()).toEqual([dayjs().subtract(72, "hour").format("DD/MM/YYYY"), dayjs().format("DD/MM/YYYY")]);
    await openAt(0);
    await type(inputs()[0], "29/03/2026");
    await key(inputs()[0], "Enter", 13);
    await type(inputs()[1], "25/10/2026");
    await key(inputs()[1], "Enter", 13);
    await wait(50);
    expect(rows().sort()).toEqual(["IN-END", "IN-START"]);
    const clear = roots()[0].querySelector(SEL.clear);
    await act(async () => {
      fireEvent.mouseEnter(roots()[0]);
      fireEvent.mouseDown(clear);
      fireEvent.mouseUp(clear);
      fireEvent.click(clear);
    });
    await wait(50);
    expect(rows().sort()).toEqual(["AFTER", "BEFORE", "IN-END", "IN-START", "RECENT"]);
  });
});
