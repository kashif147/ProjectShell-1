/**
 * Phase 3e-1: the shared date wrappers MyDatePicker (antd DatePicker as the field) and
 * MyDatePicker1 (its own DD/MM/YYYY input, antd DatePicker as the calendar only), and the credit
 * note drawer's submitted date through MyDatePicker1. Run once against antd's DatePicker
 * (DATEPICKER_IMPL=antd) and once against the kit DatePicker (default); same assertions both ways.
 *
 * Dates must stay local calendar dates: a pick is local midnight (also on the 2026 daylight-saving
 * change days, 29 March and 25 October), and what the callers send ("YYYY-MM-DD") is that day.
 * Run the suite with TZ=Europe/Dublin and TZ=America/New_York as well as the default.
 */
import React, { useState } from "react";
import dayjs from "dayjs";
import { act, fireEvent, render, screen } from "@testing-library/react";
import MyDatePicker from "./MyDatePicker";
import MyDatePicker1 from "./MyDatePicker1";
import CreditNoteDrawer from "../finanace/CreditNoteDrawer";
import { ExcelContext } from "../../context/ExcelContext";

// Unconditional mock that reads the switch in its factory (a jest.mock inside `if` is never applied).
jest.mock("../../ui/date-picker", () => {
  if (process.env.DATEPICKER_IMPL !== "antd") return jest.requireActual("../../ui/date-picker");
  const { DatePicker } = jest.requireActual("antd");
  return { __esModule: true, DatePicker, default: DatePicker };
});
jest.mock("../../ui/feedback", () => ({ message: { success: jest.fn(), error: jest.fn(), warning: jest.fn() } }));
jest.mock("../profile/MemberSearch", () => () => <input aria-label="Member search" />);
// MyDrawer's app context
jest.mock("../../context/TableColumnsContext ", () => ({ useTableColumns: () => ({ ProfileDetails: [] }) }));
// any slice MyDrawer reads is an empty object
const mockState = new Proxy(
  { countries: { countriesData: [], loadingC: false } },
  { get: (t, k) => (k in t ? t[k] : (t[k] = {})) },
);
jest.mock("react-redux", () => ({ useDispatch: () => () => {}, useSelector: (fn) => fn(mockState) }));
jest.mock("react-router-dom", () => ({ useLocation: () => ({ pathname: "/CreditNotes" }), useNavigate: () => jest.fn() }));

const IMPL = process.env.DATEPICKER_IMPL === "antd" ? "antd" : "kit";
const SEL =
  IMPL === "antd"
    ? {
        root: ".ant-picker",
        popup: ".ant-picker-dropdown:not(.ant-picker-dropdown-hidden)",
        day: (iso) => `.ant-picker-dropdown:not(.ant-picker-dropdown-hidden) td[title="${iso}"] .ant-picker-cell-inner`,
        month: (ym) => `.ant-picker-dropdown:not(.ant-picker-dropdown-hidden) td[title="${ym}"] .ant-picker-cell-inner`,
        selectedDay: ".ant-picker-dropdown:not(.ant-picker-dropdown-hidden) td.ant-picker-cell-selected",
        clear: ".ant-picker-clear",
        today: ".ant-picker-now-btn",
        caption: ".ant-picker-dropdown:not(.ant-picker-dropdown-hidden) .ant-picker-header-view",
        weekday: ".ant-picker-dropdown:not(.ant-picker-dropdown-hidden) .ant-picker-content th",
        selectedIso: (el) => el.getAttribute("title"),
      }
    : {
        root: ".ps-date",
        popup: ".ps-date__popup",
        day: (iso) => `.ps-date__popup [data-day="${iso}"] button`,
        month: (ym) => `.ps-date__popup [data-month="${ym}"]`,
        selectedDay: ".ps-date__popup [data-selected] ",
        clear: ".ps-date__clear",
        today: ".ps-date__today",
        caption: ".ps-date__caption",
        weekday: ".ps-cal__weekday",
        selectedIso: (el) => el.getAttribute("data-day"),
      };

const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const isOpen = () => !!document.querySelector(SEL.popup);
const ymd = (d) => (d ? d.format("YYYY-MM-DD HH:mm:ss.SSS") : d);
const localMidnight = (y, m, d) => new Date(y, m - 1, d).getTime();
const openField = async (input) => {
  await act(async () => fireEvent.mouseDown(input));
  await act(async () => fireEvent.click(input));
  await wait(30);
};
const click = async (selector) => {
  const el = document.querySelector(selector);
  if (!el) throw new Error(`not found: ${selector}`);
  await act(async () => fireEvent.click(el));
  await wait(30);
};
const key = (el, k, code) =>
  act(async () => {
    const init = { key: k, code: k, keyCode: code, which: code };
    fireEvent.keyDown(el, init);
    fireEvent.keyUp(el, init);
  });
const type = (el, text) => act(async () => fireEvent.change(el, { target: { value: text } }));

// controlled, as every caller uses the wrappers
function Controlled({ Comp, init, spy, ...rest }) {
  const [v, setV] = useState(init);
  return (
    <Comp
      name="field"
      label="Date"
      value={v}
      onChange={(d, s) => {
        spy(d, s);
        setV(d);
      }}
      {...rest}
    />
  );
}

beforeAll(() => {
  Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || (() => {});
  // antd's Row / Col (the drawer's layout) watch the screen size
  window.matchMedia =
    window.matchMedia ||
    (() => ({ matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(() => {
  document.body.innerHTML = "";
});

describe(`MyDatePicker on ${IMPL}`, () => {
  test("renders the implementation under test; shows dayjs, string and empty values", () => {
    render(<MyDatePicker name="a" label="A" value={dayjs("2026-03-10")} onChange={() => {}} />);
    render(<MyDatePicker name="b" label="B" value="2026-03-10" onChange={() => {}} />);
    render(<MyDatePicker name="c" label="C" value={null} onChange={() => {}} />);
    render(<MyDatePicker name="d" label="D" value={dayjs("2026-03-10")} disabled onChange={() => {}} />);
    expect(document.querySelectorAll(SEL.root).length).toBe(4);
    expect(document.querySelector(IMPL === "kit" ? ".ant-picker" : ".ps-date")).toBeNull();
    const [a, b, c, d] = [...document.querySelectorAll("input")];
    expect([a.value, b.value, c.value, c.placeholder]).toEqual(["10/03/2026", "10/03/2026", "", "Select date"]);
    expect(d.disabled).toBe(true);
    expect([a.id, a.name]).toEqual(["a", "a"]);
  });

  test("a mouse pick is local midnight on the DST change day, in the display format; the calendar opens on the value", async () => {
    const spy = jest.fn();
    render(<Controlled Comp={MyDatePicker} init={dayjs("2026-03-10T15:45:12")} spy={spy} />);
    const input = document.querySelector("input");
    await openField(input);
    expect(isOpen()).toBe(true);
    expect(document.querySelector(SEL.caption).textContent.replace(/\s/g, "")).toBe("Mar2026");
    expect([...document.querySelectorAll(SEL.weekday)].map((e) => e.textContent)).toEqual(["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]);
    await click(SEL.day("2026-03-29"));
    expect(spy).toHaveBeenCalledTimes(1);
    const [d, s] = spy.mock.calls[0];
    expect([ymd(d), s]).toEqual(["2026-03-29 00:00:00.000", "29/03/2026"]);
    expect(d.valueOf()).toBe(localMidnight(2026, 3, 29));
    expect(isOpen()).toBe(false);
    expect(input.value).toBe("29/03/2026");
    // re-picking the same day sends nothing
    await openField(input);
    await click(SEL.day("2026-03-29"));
    expect(spy).toHaveBeenCalledTimes(1);
  });

  test("Today picks the current moment (antd keeps the time of day), shown as today", async () => {
    const spy = jest.fn();
    render(<Controlled Comp={MyDatePicker} init={dayjs("2020-01-15")} spy={spy} />);
    await openField(document.querySelector("input"));
    const before = Date.now();
    await click(SEL.today);
    const [d, s] = spy.mock.calls[0];
    expect(d.valueOf()).toBeGreaterThanOrEqual(before - 1000);
    expect(d.valueOf()).toBeLessThanOrEqual(Date.now());
    expect(s).toBe(dayjs().format("DD/MM/YYYY"));
    expect(isOpen()).toBe(false);
  });

  test("typing: a valid date + Enter commits it; an invalid one is dropped on blur; a valid one commits on blur", async () => {
    const spy = jest.fn();
    render(<Controlled Comp={MyDatePicker} init={dayjs("2026-03-10")} spy={spy} />);
    const input = document.querySelector("input");
    await openField(input);
    await type(input, "25/10/2026");
    await wait(30);
    // the calendar follows a complete typed date
    expect(document.querySelector(SEL.caption).textContent.replace(/\s/g, "")).toBe("Oct2026");
    expect(SEL.selectedIso(document.querySelector(SEL.selectedDay))).toBe("2026-10-25");
    expect(spy).not.toHaveBeenCalled();
    await key(input, "Enter", 13);
    await wait(30);
    // antd reports this change twice; every report is the same day
    expect(spy.mock.calls.length).toBeGreaterThanOrEqual(1);
    spy.mock.calls.forEach(([d, s]) => {
      expect([ymd(d), s]).toEqual(["2026-10-25 00:00:00.000", "25/10/2026"]);
      expect(d.valueOf()).toBe(localMidnight(2026, 10, 25));
    });
    expect(input.value).toBe("25/10/2026");
    spy.mockClear();

    await type(input, "31/02/2026");
    await act(async () => fireEvent.blur(input));
    await wait(300);
    expect(spy).not.toHaveBeenCalled();
    expect(input.value).toBe("25/10/2026");

    await openField(input);
    await type(input, "01/11/2026");
    await act(async () => fireEvent.blur(input));
    await wait(300);
    expect(spy.mock.calls.map(([d]) => ymd(d))).toEqual(["2026-11-01 00:00:00.000"]);
    expect(input.value).toBe("01/11/2026");
  });

  test("keyboard: focus does not open; Enter opens and closes; Escape closes; nothing changes", async () => {
    const spy = jest.fn();
    render(<Controlled Comp={MyDatePicker} init={dayjs("2026-03-10")} spy={spy} />);
    const input = document.querySelector("input");
    await act(async () => {
      input.focus();
      fireEvent.focus(input);
    });
    await wait(30);
    expect(isOpen()).toBe(false);
    await key(input, "Enter", 13);
    await wait(30);
    expect(isOpen()).toBe(true);
    await key(input, "Enter", 13);
    await wait(30);
    expect(isOpen()).toBe(false);
    await key(input, "Enter", 13);
    await wait(30);
    expect(isOpen()).toBe(true);
    await key(input, "Escape", 27);
    await wait(30);
    expect(isOpen()).toBe(false);
    expect(spy).not.toHaveBeenCalled();
    expect(input.value).toBe("10/03/2026");
  });

  test("keyboard on an empty field: Enter opens, and Enter again keeps the calendar open; Escape closes", async () => {
    const spy = jest.fn();
    render(<Controlled Comp={MyDatePicker} init={null} spy={spy} />);
    const input = document.querySelector("input");
    await act(async () => {
      input.focus();
      fireEvent.focus(input);
    });
    await key(input, "Enter", 13);
    await wait(30);
    expect(isOpen()).toBe(true);
    await key(input, "Enter", 13);
    await wait(30);
    expect(isOpen()).toBe(true);
    await key(input, "Escape", 27);
    await wait(30);
    expect(isOpen()).toBe(false);
    expect(spy).not.toHaveBeenCalled();
    expect(input.value).toBe("");
  });

  test("clear sends (null, \"\") and empties the field", async () => {
    const spy = jest.fn();
    render(<Controlled Comp={MyDatePicker} init={dayjs("2026-03-10")} spy={spy} />);
    const clear = document.querySelector(SEL.clear);
    await act(async () => {
      fireEvent.mouseDown(clear);
      fireEvent.mouseUp(clear);
      fireEvent.click(clear);
    });
    await wait(30);
    expect(spy.mock.calls).toEqual([[null, ""]]);
    expect(document.querySelector("input").value).toBe("");
  });

  test("month picker (MM/YYYY): shows a string value, a pick is the first of that month", async () => {
    const spy = jest.fn();
    render(<Controlled Comp={MyDatePicker} init="2026-03-01" spy={spy} picker="month" format="MM/YYYY" />);
    const input = document.querySelector("input");
    expect(input.value).toBe("03/2026");
    await openField(input);
    await click(SEL.month("2026-10"));
    const [d, s] = spy.mock.calls[0];
    expect([ymd(d), s]).toEqual(["2026-10-01 00:00:00.000", "10/2026"]);
    expect(d.valueOf()).toBe(localMidnight(2026, 10, 1));
    expect(input.value).toBe("10/2026");
  });
});

describe(`MyDatePicker1 calendar on ${IMPL}`, () => {
  const parts = () => ({
    input: document.querySelector("input.my-date-input"),
    icon: document.querySelector(".my-date-input__icon"),
  });

  test("the icon opens the calendar on the value's month; a pick is local midnight and refocuses the field", async () => {
    const spy = jest.fn();
    render(<Controlled Comp={MyDatePicker1} init={dayjs("2026-10-10")} spy={spy} />);
    const { input, icon } = parts();
    expect(input.value).toBe("10/10/2026");
    await act(async () => fireEvent.click(icon));
    await wait(50);
    expect(isOpen()).toBe(true);
    expect(document.querySelector(SEL.caption).textContent.replace(/\s/g, "")).toBe("Oct2026");
    expect(SEL.selectedIso(document.querySelector(SEL.selectedDay))).toBe("2026-10-10");
    await click(SEL.day("2026-10-25"));
    await wait(50);
    expect(spy.mock.calls.map(([d]) => ymd(d))).toEqual(["2026-10-25 00:00:00.000"]);
    expect(spy.mock.calls[0][0].valueOf()).toBe(localMidnight(2026, 10, 25));
    expect(input.value).toBe("25/10/2026");
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(input);
  });

  test("ArrowDown in the field opens the calendar, Escape closes it; a typed date moves the calendar to it", async () => {
    const spy = jest.fn();
    render(<Controlled Comp={MyDatePicker1} init={null} spy={spy} />);
    const { input } = parts();
    await act(async () => input.focus());
    await type(input, "05042026");
    expect(input.value).toBe("05/04/2026");
    expect(spy.mock.calls.map(([d]) => ymd(d)).pop()).toBe("2026-04-05 00:00:00.000");
    spy.mockClear();
    await key(input, "ArrowDown", 40);
    await wait(50);
    expect(isOpen()).toBe(true);
    expect(document.querySelector(SEL.caption).textContent.replace(/\s/g, "")).toBe("Apr2026");
    expect(SEL.selectedIso(document.querySelector(SEL.selectedDay))).toBe("2026-04-05");
    await key(input, "Escape", 27);
    await wait(50);
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(input);
    expect(spy).not.toHaveBeenCalled();
  });

  test("an empty field opens the calendar on the current month", async () => {
    render(<Controlled Comp={MyDatePicker1} init={null} spy={jest.fn()} />);
    await act(async () => fireEvent.click(parts().icon));
    await wait(50);
    expect(document.querySelector(SEL.caption).textContent.replace(/\s/g, "")).toBe(dayjs().format("MMMYYYY"));
  });
});

describe(`Credit note drawer date on ${IMPL}`, () => {
  test("a calendar pick reaches the payload as that local day", async () => {
    const onSubmitCreate = jest.fn(() => false);
    render(
      <ExcelContext.Provider value={{ excelData: [], setExcelData: () => {} }}>
        <CreditNoteDrawer
          open
          onClose={() => {}}
          memberId="M-1001"
          invoiceDocNo="INV-2001"
          prefillAmountEuro={12.5}
          onSubmitCreate={onSubmitCreate}
        />
      </ExcelContext.Provider>,
    );
    await wait(50);
    const input = document.querySelector("input.my-date-input");
    await act(async () => input.focus());
    await type(input, "20102026");
    await act(async () => fireEvent.click(document.querySelector(".my-date-input__icon")));
    await wait(50);
    await click(SEL.day("2026-10-25"));
    await wait(50);
    expect(input.value).toBe("25/10/2026");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Submit" })));
    await wait(50);
    expect(onSubmitCreate).toHaveBeenCalledTimes(1);
    expect(onSubmitCreate.mock.calls[0][0]).toMatchObject({ memberId: "M-1001", invoiceDocNo: "INV-2001", amount: 1250, date: "2026-10-25" });
  });
});
