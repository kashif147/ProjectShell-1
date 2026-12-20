/**
 * Phase 3e-3: time pickers. Run once against antd's TimePicker (TIMEPICKER_IMPL=antd) and once
 * against the kit TimePicker (default); same assertions both ways, unless a test says otherwise.
 * Run the suite with TZ=Europe/Dublin and TZ=America/New_York as well as the default.
 *
 * The five uses: office opening hours (TenantOfficeSchedulePanel, "HH:mm" strings, 15-minute
 * steps), event sessions (ScheduleManagementDrawer, dayjs values, 15-minute steps, end after start
 * through disabledTime and defaultOpenValue), the grid date filter (DateRang, "hh:mm A" on a full
 * date and time), and the time range of the two "Add New Events" drawers (HeaderDetails and
 * RosterDetails, TimePicker.RangePicker "HH:mm", uncontrolled).
 *
 * "Now" is fixed at 29 March 2026 10:07:01.234 local time (the European daylight-saving change
 * day), so typed and picked values are exact moments.
 */
import React, { useState } from "react";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { TimePicker } from "../../ui/time-picker";
import DateRang from "./DateRang";
import TenantOfficeSchedulePanel from "../tenant/TenantOfficeSchedulePanel";
import ScheduleManagementDrawer from "../event/ScheduleManagementDrawer";
import { ExcelContext } from "../../context/ExcelContext";

dayjs.extend(customParseFormat);

// Unconditional mock that reads the switch in its factory (a jest.mock inside `if` is never applied).
jest.mock("../../ui/time-picker", () => {
  if (process.env.TIMEPICKER_IMPL !== "antd") return jest.requireActual("../../ui/time-picker");
  const { TimePicker } = jest.requireActual("antd");
  return { __esModule: true, TimePicker, default: TimePicker };
});
const mockUpdateFtn = jest.fn(() => Promise.resolve());
jest.mock("../../utils/Utilities", () => ({
  baseURL: "https://api.test",
  updateFtn: (...args) => mockUpdateFtn(...args),
}));
jest.mock("../../ui/feedback", () => ({ message: { success: jest.fn(), error: jest.fn(), warning: jest.fn() } }));
// MyDrawer's app context
jest.mock("../../context/TableColumnsContext ", () => ({ useTableColumns: () => ({ ProfileDetails: [] }) }));
const mockState = new Proxy(
  { countries: { countriesData: [], loadingC: false } },
  { get: (t, k) => (k in t ? t[k] : (t[k] = {})) },
);
jest.mock("react-redux", () => ({ useDispatch: () => () => {}, useSelector: (fn) => fn(mockState) }));
jest.mock("react-router-dom", () => ({ useLocation: () => ({ pathname: "/Events" }), useNavigate: () => jest.fn() }));

const IMPL = process.env.TIMEPICKER_IMPL === "antd" ? "antd" : "kit";
const ANTD = IMPL === "antd";
const SEL = ANTD
  ? {
      root: ".ant-picker",
      range: ".ant-picker-range",
      popup: () =>
        [...document.querySelectorAll(".ant-picker-dropdown:not(.ant-picker-dropdown-hidden)")].find((d) =>
          d.querySelector(".ant-picker-time-panel"),
        ),
      column: ".ant-picker-time-panel-column",
      selected: (li) => li.classList.contains("ant-picker-time-panel-cell-selected"),
      disabled: (li) => li.classList.contains("ant-picker-time-panel-cell-disabled"),
      clear: ".ant-picker-clear",
    }
  : {
      root: ".ps-time",
      range: ".ps-time--range",
      popup: () => document.querySelector(".ps-time__popup"),
      column: ".ps-time__column",
      selected: (li) => li.getAttribute("aria-selected") === "true",
      disabled: (li) => li.getAttribute("aria-disabled") === "true",
      clear: ".ps-time__clear",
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
});
afterAll(() => {
  global.Date = RealDate;
});
afterEach(() => {
  document.body.innerHTML = "";
  mockUpdateFtn.mockClear();
});

// ---- helpers ------------------------------------------------------------------------------------
const wait = (ms = 30) => act(() => new Promise((r) => setTimeout(r, ms)));
const TODAY = () => dayjs().format("YYYY-MM-DD");
const full = (d) => (d ? d.format("YYYY-MM-DD HH:mm:ss") : d);
const isOpen = () => !!SEL.popup();
const openField = async (input) => {
  await act(async () => {
    fireEvent.mouseDown(input);
    input.focus();
    fireEvent.click(input);
  });
  await wait();
};
const columns = () => [...SEL.popup().querySelectorAll(SEL.column)];
/** each column as "label", "label*" (selected), "labelx" (disabled) */
const cells = () =>
  columns().map((c) =>
    [...c.querySelectorAll("li")].map((li) => li.textContent + (SEL.selected(li) ? "*" : "") + (SEL.disabled(li) ? "x" : "")).join(","),
  );
const pickCell = async (col, label) => {
  const li = [...columns()[col].querySelectorAll("li")].find((x) => x.textContent === label);
  if (!li) throw new Error(`no cell ${label} in column ${col}`);
  await act(async () => {
    fireEvent.mouseDown(li);
    fireEvent.click(li);
  });
  await wait();
};
const footerButton = (text) =>
  [...SEL.popup().querySelectorAll("button, a")].find((b) => b.textContent.trim() === text);
const ok = async () => {
  await act(async () => fireEvent.click(footerButton("OK")));
  await wait();
};
const key = (el, k, code) =>
  act(async () => {
    const init = { key: k, code: k, keyCode: code, which: code };
    fireEvent.keyDown(el, init);
    fireEvent.keyUp(el, init);
  });
const typeInto = (el, text) => act(async () => fireEvent.change(el, { target: { value: text } }));
/** a mouse down outside, focus moving there */
const outside = async () => {
  const btn = screen.getByRole("button", { name: "outside" });
  await act(async () => {
    fireEvent.mouseDown(btn);
    btn.focus();
    fireEvent.mouseUp(btn);
    fireEvent.click(btn);
  });
  await wait(60);
};
const clearField = async (root) => {
  await act(async () => fireEvent.mouseEnter(root));
  const icon = root.querySelector(SEL.clear);
  if (!icon) throw new Error("no clear icon");
  await act(async () => {
    fireEvent.mouseDown(icon);
    fireEvent.mouseUp(icon);
    fireEvent.click(icon);
  });
  await wait();
};
const expectImpl = () => {
  expect(document.querySelector(SEL.root)).not.toBeNull();
  if (!ANTD) expect(document.querySelector(".ps-time .ant-picker, .ant-picker .ps-time")).toBeNull();
};

/** controlled, as every caller */
function Controlled({ init = null, spy, ...rest }) {
  const [v, setV] = useState(init);
  return (
    <>
      <TimePicker
        value={v}
        onChange={(d, s) => {
          spy(full(d), s);
          setV(d);
        }}
        {...rest}
      />
      <button type="button">outside</button>
    </>
  );
}

// ---- generic ------------------------------------------------------------------------------------
describe(`TimePicker on ${IMPL}: HH:mm, 15-minute steps (office hours, event sessions)`, () => {
  const setup = (init = dayjs("09:00", "HH:mm"), extra = {}) => {
    const spy = jest.fn();
    render(<Controlled init={init} spy={spy} format="HH:mm" minuteStep={15} placeholder="Open" {...extra} />);
    return { spy, input: screen.getByPlaceholderText("Open") };
  };

  test("renders the implementation under test; value, empty and disabled", () => {
    setup();
    render(<TimePicker format="HH:mm" placeholder="Close" value={null} onChange={() => {}} />);
    render(<TimePicker format="HH:mm" placeholder="Off" value={dayjs("17:00", "HH:mm")} disabled onChange={() => {}} />);
    expectImpl();
    expect(screen.getByPlaceholderText("Open").value).toBe("09:00");
    expect(screen.getByPlaceholderText("Close").value).toBe("");
    expect(screen.getByPlaceholderText("Off").disabled).toBe(true);
    expect(isOpen()).toBe(false);
  });

  test("the panel: hours 00-23, minutes in 15-minute steps, the value selected, Now and OK", async () => {
    const { input } = setup();
    await openField(input);
    expect(isOpen()).toBe(true);
    expect(cells()).toEqual([
      "00,01,02,03,04,05,06,07,08,09*,10,11,12,13,14,15,16,17,18,19,20,21,22,23",
      "00*,15,30,45",
    ]);
    expect(!!footerButton("Now")).toBe(true);
    expect(!!footerButton("OK")).toBe(true);
  });

  test("picked cells are a draft until OK; OK sends the exact moment on the value's day", async () => {
    const { spy, input } = setup();
    await openField(input);
    await pickCell(0, "10");
    await pickCell(1, "30");
    expect(spy).not.toHaveBeenCalled();
    expect(isOpen()).toBe(true);
    expect(input.value).toBe("10:30");
    await ok();
    expect(spy.mock.calls).toEqual([[`${TODAY()} 10:30:00`, "10:30"]]);
    expect(isOpen()).toBe(false);
    expect(input.value).toBe("10:30");
  });

  test("a draft is dropped when the panel is left by mouse; nothing is sent", async () => {
    const { spy, input } = setup();
    await openField(input);
    await pickCell(0, "10");
    await outside();
    expect(isOpen()).toBe(false);
    expect(spy).not.toHaveBeenCalled();
    expect(input.value).toBe("09:00");
  });

  test("typing: a valid time commits on Enter (today, seconds 00); off-step minutes are accepted", async () => {
    const { spy, input } = setup();
    await openField(input);
    await typeInto(input, "14:45");
    expect(spy).not.toHaveBeenCalled();
    await key(input, "Enter", 13);
    await wait();
    expect(spy.mock.calls.at(-1)).toEqual([`${TODAY()} 14:45:00`, "14:45"]);
    expect(isOpen()).toBe(false);
    await openField(input);
    await typeInto(input, "14:37");
    await key(input, "Enter", 13);
    await wait();
    expect(spy.mock.calls.at(-1)).toEqual([`${TODAY()} 14:37:00`, "14:37"]);
    expect(input.value).toBe("14:37");
  });

  test("typing: a valid time also commits when the field is left; invalid text reverts", async () => {
    const { spy, input } = setup();
    await openField(input);
    await typeInto(input, "16:15");
    await outside();
    expect(spy.mock.calls).toEqual([[`${TODAY()} 16:15:00`, "16:15"]]);
    expect(input.value).toBe("16:15");
    for (const bad of ["25:00", "9:5", ""]) {
      await openField(input);
      await typeInto(input, bad);
      await key(input, "Enter", 13);
      await wait();
      await outside();
      expect(input.value).toBe("16:15");
    }
    expect(spy).toHaveBeenCalledTimes(1);
  });

  test("midnight: 00:00 typed and picked is the start of the day", async () => {
    const { spy, input } = setup();
    await openField(input);
    await typeInto(input, "00:00");
    await key(input, "Enter", 13);
    await wait();
    expect(spy.mock.calls.at(-1)).toEqual([`${TODAY()} 00:00:00`, "00:00"]);
    await openField(input);
    await pickCell(0, "23");
    await pickCell(1, "45");
    await ok();
    await openField(input);
    await pickCell(0, "00");
    await pickCell(1, "00");
    await ok();
    expect(spy.mock.calls.at(-1)).toEqual([`${TODAY()} 00:00:00`, "00:00"]);
  });

  test("the clear icon sends (null, \"\"); an emptied field left without clearing reverts", async () => {
    const { spy, input } = setup();
    await openField(input);
    await typeInto(input, "");
    await outside();
    expect(input.value).toBe("09:00");
    expect(spy).not.toHaveBeenCalled();
    await clearField(input.closest(SEL.root));
    expect(spy.mock.calls).toEqual([[null, ""]]);
    expect(input.value).toBe("");
  });

  test("keyboard: Enter opens and closes without a change; an empty field stays open on Enter; Escape closes", async () => {
    const { spy, input } = setup();
    await act(async () => input.focus());
    expect(isOpen()).toBe(false);
    await key(input, "Enter", 13);
    await wait();
    expect(isOpen()).toBe(true);
    await key(input, "Enter", 13);
    await wait();
    expect(isOpen()).toBe(false);
    await key(input, "Enter", 13);
    await wait();
    await key(input, "Escape", 27);
    await wait();
    expect(isOpen()).toBe(false);
    expect(spy).not.toHaveBeenCalled();
    expect(input.value).toBe("09:00");
  });

  test("an empty field: a minute alone is 00:mm today; Now is now on the step below (seconds kept)", async () => {
    const { spy, input } = setup(null);
    await openField(input);
    await key(input, "Enter", 13);
    await wait();
    expect(isOpen()).toBe(true);
    await pickCell(1, "15");
    await ok();
    expect(spy.mock.calls.at(-1)).toEqual([`${TODAY()} 00:15:00`, "00:15"]);
    await openField(input);
    await act(async () => fireEvent.click(footerButton("Now")));
    await wait();
    // antd sends this twice; the count is not pinned
    expect(spy.mock.calls.at(-1)).toEqual([`${TODAY()} 10:00:01`, "10:00"]);
    expect(isOpen()).toBe(false);
  });
});

describe(`TimePicker on ${IMPL}: session end after the start (disabledTime, defaultOpenValue)`, () => {
  const disabledAfter = (startTime) => {
    // ScheduleManagementDrawer's getDisabledEndTime
    if (!startTime) return {};
    const start = dayjs(startTime);
    const h = start.hour();
    const m = start.minute();
    return {
      disabledHours: () => Array.from({ length: h }, (_, i) => i),
      disabledMinutes: (sh) => (sh === h ? Array.from({ length: m + 1 }, (_, i) => i) : []),
    };
  };
  const setup = (start) => {
    const spy = jest.fn();
    render(
      <Controlled
        spy={spy}
        format="HH:mm"
        minuteStep={15}
        placeholder="00:00"
        disabledTime={() => disabledAfter(start)}
        defaultOpenValue={start ? dayjs(start) : undefined}
      />,
    );
    return { spy, input: screen.getByPlaceholderText("00:00") };
  };

  test("earlier hours and minutes are disabled; the start is shown but cannot be confirmed", async () => {
    const { input } = setup(dayjs("09:30", "HH:mm"));
    await openField(input);
    expect(cells()).toEqual([
      "00x,01x,02x,03x,04x,05x,06x,07x,08x,09*,10,11,12,13,14,15,16,17,18,19,20,21,22,23",
      "00x,15x,30*x,45",
    ]);
    expect(input.value).toBe("");
    expect(footerButton("OK").disabled).toBe(true);
  });

  test("a minute alone takes the start's hour; an hour alone keeps its minute, or the first allowed one", async () => {
    const { spy, input } = setup(dayjs("09:30", "HH:mm"));
    await openField(input);
    await pickCell(1, "45");
    await ok();
    expect(spy.mock.calls.at(-1)).toEqual([`${TODAY()} 09:45:00`, "09:45"]);
    await act(async () => spy.mockClear());
    await clearField(input.closest(SEL.root));
    await openField(input);
    await pickCell(0, "10");
    expect(input.value).toBe("10:30");
    await outside();
    await openField(input);
    await pickCell(0, "09");
    expect(input.value).toBe("09:45");
    await ok();
    expect(spy.mock.calls.at(-1)).toEqual([`${TODAY()} 09:45:00`, "09:45"]);
  });

  test("a disabled time cannot be typed", async () => {
    const { spy, input } = setup(dayjs("09:30", "HH:mm"));
    for (const t of ["08:00", "09:30"]) {
      await openField(input);
      await typeInto(input, t);
      await key(input, "Enter", 13);
      await wait();
      await outside();
      expect(input.value).toBe("");
    }
    expect(spy).not.toHaveBeenCalled();
  });

  test("a start of 23:45 leaves no later time on the day", async () => {
    const { input } = setup(dayjs("23:45", "HH:mm"));
    await openField(input);
    const [hours, minutes] = cells();
    expect(hours.split(",").filter((c) => !c.endsWith("x"))).toEqual(["23*"]);
    expect(minutes).toBe("00x,15x,30x,45*x");
    expect(footerButton("OK").disabled).toBe(true);
  });
});

describe(`TimePicker on ${IMPL}: hh:mm A on a full date and time (12-hour)`, () => {
  test("the panel: hours 12, 01-11, minutes 00-59, AM / PM; 00:00 is 12:00 AM", async () => {
    const spy = jest.fn();
    render(<Controlled init={dayjs("2026-03-29 00:00:00")} spy={spy} format="hh:mm A" use12Hours placeholder="Start time" />);
    const input = screen.getByPlaceholderText("Start time");
    expect(input.value).toBe("12:00 AM");
    await openField(input);
    const [h, m, ap] = cells();
    expect(h).toBe("12*,01,02,03,04,05,06,07,08,09,10,11");
    expect(m.split(",").length).toBe(60);
    expect(ap).toBe("AM*,PM");
  });

  test("a pick keeps the value's day and seconds; noon and midnight", async () => {
    const spy = jest.fn();
    render(<Controlled init={dayjs("2026-03-30 23:59:59")} spy={spy} format="hh:mm A" use12Hours placeholder="End time" />);
    const input = screen.getByPlaceholderText("End time");
    expect(input.value).toBe("11:59 PM");
    await openField(input);
    await pickCell(0, "08");
    await ok();
    expect(spy.mock.calls.at(-1)).toEqual(["2026-03-30 20:59:59", "08:59 PM"]);
    await openField(input);
    await pickCell(0, "12");
    await ok();
    expect(spy.mock.calls.at(-1)).toEqual(["2026-03-30 12:59:59", "12:59 PM"]);
    await openField(input);
    await pickCell(2, "AM");
    await ok();
    expect(spy.mock.calls.at(-1)).toEqual(["2026-03-30 00:59:59", "12:59 AM"]);
  });

  test("typing needs the exact format (upper-case AM / PM, 12-hour) and lands on today, seconds 00", async () => {
    const spy = jest.fn();
    render(<Controlled init={dayjs("2026-03-30 23:59:59")} spy={spy} format="hh:mm A" use12Hours placeholder="End time" />);
    const input = screen.getByPlaceholderText("End time");
    for (const bad of ["07:05 am", "19:05"]) {
      await openField(input);
      await typeInto(input, bad);
      await key(input, "Enter", 13);
      await wait();
      await outside();
      expect(input.value).toBe("11:59 PM");
    }
    expect(spy).not.toHaveBeenCalled();
    await openField(input);
    await typeInto(input, "07:05 PM");
    await key(input, "Enter", 13);
    await wait();
    expect(spy.mock.calls.at(-1)).toEqual([`${TODAY()} 19:05:00`, "07:05 PM"]);
  });

  test("daylight saving: a pick on the change day goes through dayjs as antd's (no conversion)", async () => {
    const spy = jest.fn();
    render(<Controlled init={dayjs("2026-03-29 00:00:00")} spy={spy} format="hh:mm A" use12Hours placeholder="Start time" />);
    const input = screen.getByPlaceholderText("Start time");
    await openField(input);
    await pickCell(0, "01");
    await pickCell(1, "30");
    await ok();
    const expected = dayjs("2026-03-29 00:00:00").hour(1).minute(30).second(0);
    expect(spy.mock.calls.at(-1)[0]).toBe(full(expected));
  });
});

// ---- the callers --------------------------------------------------------------------------------
describe(`DateRang (grid date filter) with the TimePicker on ${IMPL}`, () => {
  beforeAll(() => {
    if (!window.ResizeObserver)
      window.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
  });
  const setup = () => {
    const onApply = jest.fn();
    function Harness() {
      const [state, setState] = useState({ selectedValues: [], operator: "between" });
      return (
        <>
          <DateRang
            label="Created At"
            selectedValues={state.selectedValues}
            operator={state.operator}
            onApply={(next) => {
              onApply(next);
              setState({ selectedValues: next.selectedValues, operator: next.operator });
            }}
          />
          <button type="button">outside</button>
        </>
      );
    }
    render(<Harness />);
    return onApply;
  };
  const visibleMenu = () =>
    [...document.querySelectorAll(".filter-dropdown-menu")].find(
      (el) => !el.closest(".ant-dropdown-hidden") && !el.closest('[data-state="closed"]'),
    );
  const openFilter = async () => {
    await act(async () => fireEvent.click(screen.getByText("Created At")));
    await wait(50);
  };
  const apply = async () => {
    const btn = [...visibleMenu().querySelectorAll("button")].find((b) => b.textContent.trim() === "Apply");
    await act(async () => fireEvent.click(btn));
    await wait(50);
  };

  test("start and end times picked inside the filter panel keep it open; Apply sends them", async () => {
    const onApply = setup();
    await openFilter();
    const start = visibleMenu().querySelector('input[placeholder="Start time"]');
    expect(start.closest(SEL.root)).not.toBeNull();
    await openField(start);
    await pickCell(0, "10");
    await pickCell(1, "15");
    await pickCell(2, "PM");
    await ok();
    expect(!!visibleMenu()).toBe(true);
    const end = visibleMenu().querySelector('input[placeholder="End time"]');
    await openField(end);
    await pickCell(0, "08");
    await ok();
    expect(!!visibleMenu()).toBe(true);
    await apply();
    // no date or time yet: a picked cell starts from 00:00:00 today, the caller sets its hour,
    // minute and second on today (start) or the end of today (end)
    expect(onApply.mock.calls.at(-1)[0]).toEqual({
      label: "Created At",
      operator: "between",
      selectedValues: [`${TODAY()} 22:15:00`, `${TODAY()} 08:00:00`],
    });
  });

  test("a typed end time; clearing a time keeps the time it had (the caller ignores null)", async () => {
    const onApply = setup();
    await openFilter();
    const end = visibleMenu().querySelector('input[placeholder="End time"]');
    await openField(end);
    await typeInto(end, "07:05 PM");
    await key(end, "Enter", 13);
    await wait();
    await clearField(end.closest(SEL.root));
    // what the cleared field shows: antd empties it although the filter still holds 07:05 PM (and
    // applies it); the kit field shows the value it is given. Listed for the owner in the 3e-3 PR.
    expect(end.value).toBe(ANTD ? "" : "07:05 PM");
    await apply();
    expect(onApply.mock.calls.at(-1)[0].selectedValues).toEqual([`${TODAY()} 19:05:00`]);
    // unchanged DateRang behaviour (recorded separately, not changed here): an end-only range is
    // sent as one value, which reopens as the start
    await openFilter();
    const reopened = [...visibleMenu().querySelectorAll('input[placeholder="Start time"], input[placeholder="End time"]')];
    expect(reopened.map((i) => i.value)).toEqual(["07:05 PM", ""]);
  });
});

describe(`TenantOfficeSchedulePanel (office opening hours) with the TimePicker on ${IMPL}`, () => {
  const office = {
    _id: "office-1",
    name: "Head office",
    openingHours: [
      { day: "MONDAY", openTime: "09:00", closeTime: "17:00", isClosed: false },
      { day: "TUESDAY", openTime: "09:00", closeTime: "17:00", isClosed: false },
      { day: "SUNDAY", openTime: "", closeTime: "", isClosed: true },
    ],
  };
  const save = async () => {
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /Save schedule/ })));
    await wait(50);
    return mockUpdateFtn.mock.calls.at(-1)[2].openingHours;
  };

  test("picked, typed, midnight and cleared times are saved as HH:mm strings; closed days disabled", async () => {
    render(
      <>
        <TenantOfficeSchedulePanel office={office} officesPath="/offices" canWrite onSaved={() => {}} />
        <button type="button">outside</button>
      </>,
    );
    expectImpl();
    const opens = screen.getAllByPlaceholderText("Open");
    const closes = screen.getAllByPlaceholderText("Close");
    expect(opens.map((i) => i.value).slice(0, 2)).toEqual(["09:00", "09:00"]);
    expect(opens[6].disabled).toBe(true);
    // Monday open 08:15 by mouse
    await openField(opens[0]);
    await pickCell(0, "08");
    await pickCell(1, "15");
    await ok();
    // Monday close 00:00 typed
    await openField(closes[0]);
    await typeInto(closes[0], "00:00");
    await key(closes[0], "Enter", 13);
    await wait();
    // Tuesday close cleared
    await clearField(closes[1].closest(SEL.root));
    // Tuesday open: a draft left by mouse is not saved
    await openField(opens[1]);
    await pickCell(0, "11");
    await outside();
    const hours = await save();
    expect(hours.slice(0, 2)).toEqual([
      { day: "MONDAY", openTime: "08:15", closeTime: "00:00", isClosed: false },
      { day: "TUESDAY", openTime: "09:00", closeTime: "", isClosed: false },
    ]);
    expect(hours[6]).toEqual({ day: "SUNDAY", openTime: "", closeTime: "", isClosed: true });
  });
});

describe(`ScheduleManagementDrawer (event sessions) with the TimePicker on ${IMPL}`, () => {
  test("start and end changes reach onSessionTimeChange as exact moments; the end follows the start", async () => {
    const calls = [];
    const day = (start, end) => [
      { id: 1, date: dayjs("2026-04-02"), sessions: [{ id: 7, sessionId: null, startTime: start, endTime: end }] },
    ];
    function Harness() {
      const [data, setData] = useState(day(dayjs("09:30", "HH:mm"), null));
      return (
        <>
          <ScheduleManagementDrawer
            open
            onClose={() => {}}
            scheduleData={data}
            onDayChange={() => {}}
            onSessionTimeChange={(dayId, sessionId, field, value) => {
              calls.push([dayId, sessionId, field, full(value)]);
              setData((prev) => [
                { ...prev[0], sessions: [{ ...prev[0].sessions[0], [field]: value }] },
              ]);
            }}
            onSave={() => {}}
            onAddDay={() => {}}
            onRemoveDay={() => {}}
            onAddSessionToDay={() => {}}
            onRemoveSession={() => {}}
          />
          <button type="button">outside</button>
        </>
      );
    }
    render(
      <ExcelContext.Provider value={{}}>
        <Harness />
      </ExcelContext.Provider>,
    );
    await wait(100);
    expectImpl();
    const [start, end] = screen.getAllByPlaceholderText("00:00");
    expect([start.value, end.value]).toEqual(["09:30", ""]);
    await openField(end);
    expect(cells()[0].startsWith("00x,01x,02x,03x,04x,05x,06x,07x,08x,09*")).toBe(true);
    await pickCell(0, "11");
    await ok();
    expect(calls.at(-1)).toEqual([1, 7, "endTime", `${TODAY()} 11:30:00`]);
    await openField(start);
    await pickCell(0, "10");
    await pickCell(1, "45");
    await ok();
    expect(calls.at(-1)).toEqual([1, 7, "startTime", `${TODAY()} 10:45:00`]);
    // the end's limits follow the new start
    await openField(end);
    expect(cells()[0].startsWith("00x,01x,02x,03x,04x,05x,06x,07x,08x,09x,10,11*")).toBe(true);
    expect(cells()[1]).toBe("00,15,30*,45");
  });
});

describe(`TimePicker.RangePicker on ${IMPL} (the "Add New Events" drawers: HH:mm, uncontrolled)`, () => {
  const setup = () => {
    const spy = jest.fn();
    render(
      <>
        <TimePicker.RangePicker format="HH:mm" onChange={(v, s) => spy(v && v.map(full), s)} />
        <button type="button">outside</button>
      </>,
    );
    const root = document.querySelector(SEL.range);
    const [start, end] = [...root.querySelectorAll("input")];
    return { spy, root, start, end };
  };

  test("start then end by mouse; an end before the start is put in order; clear", async () => {
    const { spy, root, start, end } = setup();
    expectImpl();
    await openField(start);
    await pickCell(0, "10");
    await pickCell(1, "30");
    await ok();
    expect(spy).not.toHaveBeenCalled();
    expect(isOpen()).toBe(true);
    expect([start.value, end.value]).toEqual(["10:30", ""]);
    await pickCell(0, "08");
    await pickCell(1, "15");
    await ok();
    expect(spy.mock.calls).toEqual([[[`${TODAY()} 08:15:00`, `${TODAY()} 10:30:00`], ["08:15", "10:30"]]]);
    expect([start.value, end.value]).toEqual(["08:15", "10:30"]);
    expect(isOpen()).toBe(false);
    await clearField(root);
    expect(spy.mock.calls.at(-1)).toEqual([null, ["", ""]]);
    expect([start.value, end.value]).toEqual(["", ""]);
  });

  test("leaving after the start only: nothing is sent and the start is dropped", async () => {
    const { spy, start, end } = setup();
    await openField(start);
    await pickCell(0, "10");
    await ok();
    await key(end, "Escape", 27);
    await wait();
    await outside();
    expect(spy).not.toHaveBeenCalled();
    expect([start.value, end.value]).toEqual(["", ""]);
  });

  test("a changed start, then leaving by mouse, Tab or Escape: sent with the end it had", async () => {
    for (const how of ["outside", "Tab", "Escape"]) {
      const { spy, start, end } = setup();
      await openField(start);
      await pickCell(0, "10");
      await ok();
      await pickCell(0, "12");
      await ok();
      expect([start.value, end.value]).toEqual(["10:00", "12:00"]);
      await openField(start);
      await pickCell(0, "09");
      await ok();
      // in Chrome antd moves to the end and sends when it is left (as the kit); in jsdom its focus
      // move does not happen and it sends at OK. The range sent is the same either way.
      if (how === "outside") await outside();
      else {
        await key(end, how, how === "Tab" ? 9 : 27);
        if (how === "Tab") await act(async () => end.blur());
        await wait(60);
      }
      expect([how, spy.mock.calls.at(-1)]).toEqual([how, [[`${TODAY()} 09:00:00`, `${TODAY()} 12:00:00`], ["09:00", "12:00"]]]);
      expect([start.value, end.value]).toEqual(["09:00", "12:00"]);
      document.body.innerHTML = "";
    }
  });

  test("typed: Enter on the start moves to the end; Enter on the end sends the range in order", async () => {
    const { spy, start, end } = setup();
    await openField(start);
    await typeInto(start, "10:00");
    await key(start, "Enter", 13);
    await wait();
    expect(spy).not.toHaveBeenCalled();
    await typeInto(end, "09:00");
    await key(end, "Enter", 13);
    await wait();
    // antd sends a second change and then shows 10:00 - 10:00 (its own glitch, value unused by the
    // callers); the first change is the range in order, which the kit sends once
    expect(spy.mock.calls[0]).toEqual([[`${TODAY()} 09:00:00`, `${TODAY()} 10:00:00`], ["09:00", "10:00"]]);
    if (!ANTD) {
      expect(spy).toHaveBeenCalledTimes(1);
      expect([start.value, end.value]).toEqual(["09:00", "10:00"]);
    }
  });
});
