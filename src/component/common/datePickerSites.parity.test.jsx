/**
 * Phase 3e-4a: the remaining non-finance direct DatePicker uses. Run once against antd's DatePicker
 * (DATEPICKER_IMPL=antd) and once against the kit DatePicker (default); same assertions both ways.
 * Run the suite with TZ=Europe/Dublin and TZ=America/New_York as well as the default.
 *
 * - HeaderDetails: the reminder / cancellation batch year filters (picker="year", "YYYY", the
 *   filter contexts read `.year()`), and the Edit Cases bulk dates ("YYYY-MM-DD", "Keep As Is",
 *   sent as "YYYY-MM-DD" only when set). Reduced to the same JSX: the page is not rendered here.
 * - MyDeatails: date of birth (a moment value parsed from "DD/MM/YYYY", stored back as that string)
 *   and the uncontrolled transfer date. Reduced to the same JSX.
 * - DateRang (the grid date filter): its two date fields keep the time already set on that end.
 * - CreateLifecycleBatchForm: the batch date (antd Form.Item, "DD/MM/YYYY") renames the batch and
 *   is sent as the start of that local day in ISO, with its "YYYY-MM" reference period.
 * - roster/AddNew (no importer, not reachable): uncontrolled, covered by the uncontrolled case.
 *
 * "Now" is fixed at 29 March 2026 10:07:01.234 local time (the European daylight-saving change
 * day), so picked and typed values are exact moments.
 */
import React, { createRef, useState } from "react";
import dayjs from "dayjs";
import moment from "moment";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { DatePicker } from "../../ui/date-picker";
import DateRang from "./DateRang";
import CreateLifecycleBatchForm from "./CreateLifecycleBatchForm";
import { ReminderBatchesFilterProvider, useReminderBatchesFilter } from "../../context/ReminderBatchesFilterContext";
import {
  CancellationBatchesFilterProvider,
  useCancellationBatchesFilter,
} from "../../context/CancellationBatchesFilterContext";

// Unconditional mock that reads the switch in its factory (a jest.mock inside `if` is never applied).
jest.mock("../../ui/date-picker", () => {
  if (process.env.DATEPICKER_IMPL !== "antd") return jest.requireActual("../../ui/date-picker");
  const { DatePicker } = jest.requireActual("antd");
  return { __esModule: true, DatePicker, default: DatePicker };
});
const mockPost = jest.fn();
jest.mock("axios", () => ({ __esModule: true, default: { post: (...a) => mockPost(...a) }, post: (...a) => mockPost(...a) }));
jest.mock("../../ui/feedback", () => ({ message: { success: jest.fn(), error: jest.fn(), warning: jest.fn() } }));
jest.mock("../../context/NotificationContext", () => ({ useNotifications: () => ({ setNotifications: () => {}, setBadge: () => {} }) }));
jest.mock("../../utils/lifecycleBatchNotifications", () => ({ notifyBatchGenerating: () => {}, watchBatchUntilPopulated: () => {} }));
jest.mock("../../config/serviceUrls", () => ({ getSubscriptionServiceBaseUrl: () => "https://subscription.test/api" }));

const IMPL = process.env.DATEPICKER_IMPL === "antd" ? "antd" : "kit";
const ANTD = IMPL === "antd";
const VISIBLE = ".ant-picker-dropdown:not(.ant-picker-dropdown-hidden)";
const SEL = ANTD
  ? {
      root: ".ant-picker",
      popup: VISIBLE,
      day: (iso) => `${VISIBLE} td[title="${iso}"] .ant-picker-cell-inner`,
      year: (y) => `${VISIBLE} td[title="${y}"] .ant-picker-cell-inner`,
      clear: ".ant-picker-clear",
    }
  : {
      root: ".ps-date",
      popup: ".ps-date__popup",
      day: (iso) => `.ps-date__popup [data-day="${iso}"] button`,
      year: (y) => `.ps-date__popup [data-year="${y}"]`,
      clear: ".ps-date__clear",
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
  mockPost.mockReset();
  localStorage.clear();
});

// ---- helpers ------------------------------------------------------------------------------------
const wait = (ms = 30) => act(() => new Promise((r) => setTimeout(r, ms)));
const isOpen = () => !!document.querySelector(SEL.popup);
const full = (d) => (d ? d.format("YYYY-MM-DD HH:mm:ss") : d);
const openField = async (input) => {
  await act(async () => {
    fireEvent.mouseDown(input);
    input.focus();
    fireEvent.click(input);
  });
  await wait();
};
const click = async (selector) => {
  const el = document.querySelector(selector);
  if (!el) throw new Error(`not found: ${selector}`);
  await act(async () => fireEvent.click(el));
  await wait();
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

// ---- HeaderDetails: batch year filters ------------------------------------------------------------
function YearFilters({ onApplied }) {
  const reminder = useReminderBatchesFilter();
  const cbFilter = useCancellationBatchesFilter();
  onApplied({ reminder: reminder.applied.year, cancellation: cbFilter.applied.year });
  return (
    <>
      <DatePicker
        picker="year"
        format="YYYY"
        value={reminder.draftYear}
        onChange={reminder.setDraftYear}
        allowClear
        placeholder="Reminder year"
        style={{ width: 160, height: 30 }}
      />
      <button type="button" onClick={reminder.applySearch}>
        Search reminders
      </button>
      <DatePicker
        picker="year"
        format="YYYY"
        value={cbFilter.draftYear}
        onChange={cbFilter.setDraftYear}
        allowClear
        placeholder="Batch year"
        style={{ width: 160, height: 30 }}
      />
      <button type="button" onClick={cbFilter.applySearch}>
        Search cancellations
      </button>
    </>
  );
}

describe(`HeaderDetails batch year filters on ${IMPL}`, () => {
  const setup = () => {
    const applied = jest.fn();
    render(
      <ReminderBatchesFilterProvider>
        <CancellationBatchesFilterProvider>
          <YearFilters onApplied={applied} />
        </CancellationBatchesFilterProvider>
      </ReminderBatchesFilterProvider>,
    );
    return { applied, last: () => applied.mock.calls.at(-1)[0] };
  };

  test("a year picked from the decade panel is shown as YYYY and applied as that year", async () => {
    const { last } = setup();
    const input = screen.getByPlaceholderText("Reminder year");
    expectImpl(input);
    await openField(input);
    expect(isOpen()).toBe(true);
    expect(document.querySelector(SEL.year(2026))).not.toBeNull();
    await click(SEL.year(2025));
    expect(isOpen()).toBe(false);
    expect(input.value).toBe("2025");
    await act(async () => fireEvent.click(screen.getByText("Search reminders")));
    expect(last()).toEqual({ reminder: 2025, cancellation: null });
  });

  test("a typed year commits on Enter; clear empties it and applies no year", async () => {
    const { last } = setup();
    const input = screen.getByPlaceholderText("Batch year");
    await openField(input);
    await typeInto(input, "2024");
    await key(input, "Enter", 13);
    await wait();
    expect(input.value).toBe("2024");
    await act(async () => fireEvent.click(screen.getByText("Search cancellations")));
    expect(last()).toEqual({ reminder: null, cancellation: 2024 });
    await clearField(input);
    expect(input.value).toBe("");
    await act(async () => fireEvent.click(screen.getByText("Search cancellations")));
    expect(last()).toEqual({ reminder: null, cancellation: null });
  });
});

// ---- HeaderDetails: Edit Cases bulk dates -------------------------------------------------------
function EditCasesDates({ onSave }) {
  const [draft, setDraft] = useState({ incidentDate: null, dueDate: null });
  const save = () => {
    const payload = {};
    if (draft.incidentDate != null) payload["Incident Date"] = draft.incidentDate.format("YYYY-MM-DD");
    if (draft.dueDate != null) payload["Due Date"] = draft.dueDate.format("YYYY-MM-DD");
    onSave(payload);
  };
  return (
    <>
      <DatePicker
        value={draft.incidentDate}
        onChange={(d) => setDraft((prev) => ({ ...prev, incidentDate: d }))}
        format="YYYY-MM-DD"
        style={{ width: "100%" }}
        placeholder="Keep As Is"
        allowClear
      />
      <DatePicker
        value={draft.dueDate}
        onChange={(d) => setDraft((prev) => ({ ...prev, dueDate: d }))}
        format="YYYY-MM-DD"
        style={{ width: "100%" }}
        placeholder="Keep As Is"
        allowClear
      />
      <button type="button" onClick={save}>
        Save
      </button>
    </>
  );
}

describe(`HeaderDetails Edit Cases dates on ${IMPL}`, () => {
  test("untouched dates are kept as they are; a picked and a typed date are sent as YYYY-MM-DD", async () => {
    const onSave = jest.fn();
    render(<EditCasesDates onSave={onSave} />);
    const [incident, due] = screen.getAllByPlaceholderText("Keep As Is");
    expectImpl(incident);
    await act(async () => fireEvent.click(screen.getByText("Save")));
    expect(onSave).toHaveBeenLastCalledWith({});
    await openField(incident);
    await click(SEL.day("2026-03-29"));
    expect(incident.value).toBe("2026-03-29");
    await openField(due);
    await typeInto(due, "2026-04-30");
    await key(due, "Enter", 13);
    await wait();
    expect(due.value).toBe("2026-04-30");
    await act(async () => fireEvent.click(screen.getByText("Save")));
    expect(onSave).toHaveBeenLastCalledWith({ "Incident Date": "2026-03-29", "Due Date": "2026-04-30" });
    await clearField(incident);
    await act(async () => fireEvent.click(screen.getByText("Save")));
    expect(onSave).toHaveBeenLastCalledWith({ "Due Date": "2026-04-30" });
  });
});

// ---- MyDeatails: date of birth (moment value), transfer date (uncontrolled) ------------------------
function DateOfBirth({ initial, onStore }) {
  const [InfData, setInfData] = useState({ dateOfBirth: initial });
  const handleInputChangeWhole = (field, value) => {
    onStore(field, value);
    setInfData((prev) => ({ ...prev, [field]: value }));
  };
  return (
    <DatePicker
      style={{ width: "100%", borderRadius: "3px" }}
      value={InfData?.dateOfBirth ? moment(InfData.dateOfBirth, "DD/MM/YYYY") : null}
      onChange={(date, dateString) => {
        handleInputChangeWhole("dateOfBirth", date ? date.format("DD/MM/YYYY") : null);
      }}
      format="DD/MM/YYYY"
    />
  );
}

describe(`MyDeatails dates on ${IMPL}`, () => {
  test("date of birth: the stored DD/MM/YYYY string is shown (moment value); type and clear store DD/MM/YYYY or null; the calendar", async () => {
    const onStore = jest.fn();
    const { container } = render(<DateOfBirth initial="12/05/1990" onStore={onStore} />);
    const input = container.querySelector("input");
    expectImpl(input);
    expect(input.value).toBe("12/05/1990");
    await openField(input);
    if (ANTD) {
      // antd 5 cannot read the moment value in its calendar: it opens on a wrong month with many
      // days marked as selected (also on DEV in Chrome, 2026-12-20). The field text is right.
      expect(document.querySelectorAll(`${VISIBLE} td.ant-picker-cell-selected`).length).toBeGreaterThan(1);
      await key(input, "Escape", 27);
      await wait();
    } else {
      // the kit reads it as that day: the calendar opens on the stored month, the day selected
      expect(document.querySelectorAll(".ps-date__popup [data-selected]").length).toBe(1);
      expect(document.querySelector(".ps-date__popup [data-selected]").getAttribute("data-day")).toBe("1990-05-12");
      await click(SEL.day("1990-05-20"));
      expect(onStore).toHaveBeenLastCalledWith("dateOfBirth", "20/05/1990");
      expect(input.value).toBe("20/05/1990");
    }
    await openField(input);
    await typeInto(input, "01/02/1985");
    await key(input, "Enter", 13);
    await wait();
    expect(onStore).toHaveBeenLastCalledWith("dateOfBirth", "01/02/1985");
    expect(input.value).toBe("01/02/1985");
    await clearField(input);
    expect(onStore).toHaveBeenLastCalledWith("dateOfBirth", null);
    expect(input.value).toBe("");
  });

  test("an empty date of birth: the calendar opens on the current month", async () => {
    const { container } = render(<DateOfBirth initial={null} onStore={jest.fn()} />);
    const input = container.querySelector("input");
    expect(input.value).toBe("");
    await openField(input);
    expect(document.querySelector(SEL.day("2026-03-29"))).not.toBeNull();
  });

  test("uncontrolled (transfer date, roster AddNew): a picked day is shown in the default YYYY-MM-DD and sent as local midnight", async () => {
    const onChange = jest.fn();
    const { container } = render(<DatePicker className="w-100" onChange={onChange} />);
    const input = container.querySelector("input");
    expectImpl(input);
    expect(input.closest(SEL.root).classList.contains("w-100")).toBe(true);
    expect(input.placeholder).toBe("Select date");
    await openField(input);
    await click(SEL.day("2026-03-29"));
    expect(input.value).toBe("2026-03-29");
    expect([full(onChange.mock.calls.at(-1)[0]), onChange.mock.calls.at(-1)[1]]).toEqual(["2026-03-29 00:00:00", "2026-03-29"]);
  });
});

// ---- DateRang: the grid date filter's date fields -------------------------------------------------
describe(`DateRang date fields on ${IMPL}`, () => {
  const setup = () => {
    const onApply = jest.fn();
    function Harness() {
      const [state, setState] = useState({ selectedValues: [], operator: "between" });
      return (
        <DateRang
          label="Created At"
          selectedValues={state.selectedValues}
          operator={state.operator}
          onApply={(next) => {
            onApply(next);
            setState({ selectedValues: next.selectedValues, operator: next.operator });
          }}
        />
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
  const field = (ph) => visibleMenu().querySelector(`input[placeholder="${ph}"]`);

  test("picked days keep the menu open; the start is the start of its day, the end the end of its day", async () => {
    const onApply = setup();
    await openFilter();
    expectImpl(field("Start date"));
    await openField(field("Start date"));
    await click(SEL.day("2026-03-02"));
    expect(!!visibleMenu()).toBe(true);
    expect(field("Start date").value).toBe("2026-03-02");
    await openField(field("End date"));
    await click(SEL.day("2026-03-29"));
    expect(!!visibleMenu()).toBe(true);
    await apply();
    expect(onApply.mock.calls.at(-1)[0]).toEqual({
      label: "Created At",
      operator: "between",
      selectedValues: ["2026-03-02 00:00:00", "2026-03-29 23:59:59"],
    });
  });

  test("a day picked after a time keeps that time; a typed day too; a cleared start drops it from Apply", async () => {
    const onApply = setup();
    await openFilter();
    const startTime = field("Start time");
    await act(async () => {
      fireEvent.mouseDown(startTime);
      startTime.focus();
      fireEvent.click(startTime);
    });
    await wait();
    await typeInto(startTime, "09:45 PM");
    await key(startTime, "Enter", 13);
    await wait();
    await openField(field("Start date"));
    await click(SEL.day("2026-03-10"));
    const endDate = field("End date");
    await openField(endDate);
    await typeInto(endDate, "2026-03-20");
    await key(endDate, "Enter", 13);
    await wait();
    expect(endDate.value).toBe("2026-03-20");
    await apply();
    expect(onApply.mock.calls.at(-1)[0].selectedValues).toEqual(["2026-03-10 21:45:00", "2026-03-20 23:59:59"]);
    await openFilter();
    await clearField(field("Start date"));
    expect(field("Start date").value).toBe("");
    await apply();
    expect(onApply.mock.calls.at(-1)[0].selectedValues).toEqual(["2026-03-20 23:59:59"]);
  });
});

// ---- CreateLifecycleBatchForm: the batch date -------------------------------------------------------
describe(`CreateLifecycleBatchForm batch date on ${IMPL}`, () => {
  const setup = (variant) => {
    localStorage.setItem("token", "test-token");
    mockPost.mockResolvedValue({ status: 201, data: { data: { _id: "b1", status: "pending", name: "x" } } });
    const ref = createRef();
    const { container } = render(<CreateLifecycleBatchForm ref={ref} variant={variant} />);
    const date = container.querySelector(`${SEL.root} input`);
    const name = [...container.querySelectorAll("input")].find((i) => i !== date);
    return { ref, date, name };
  };
  const submit = async (ref) => {
    await act(async () => {
      await ref.current.submit();
    });
    return mockPost.mock.calls.at(-1);
  };

  test("today by default; a picked day renames the batch and is sent as the start of that local day", async () => {
    const { ref, date, name } = setup("reminder");
    await wait();
    expectImpl(date);
    expect(date.value).toBe("29/03/2026");
    expect(name.value).toBe("Reminders - Mar 2026");
    let call = await submit(ref);
    expect(call[0]).toBe("https://subscription.test/api/reminder-batches");
    expect(call[1]).toEqual({
      name: "Reminders - Mar 2026",
      kind: "REMINDER",
      batchDate: new Date(2026, 2, 29).toISOString(),
      referencePeriod: "2026-03",
    });
    await openField(date);
    // the calendar opens on the value's month
    expect(document.querySelector(SEL.day("2026-03-29"))).not.toBeNull();
    await click(SEL.day("2026-03-01"));
    expect(date.value).toBe("01/03/2026");
    call = await submit(ref);
    expect(call[1].batchDate).toBe(new Date(2026, 2, 1).toISOString());
  });

  test("a typed day in another month renames the batch (cancellation); clearing sends today", async () => {
    const { ref, date, name } = setup("cancellation");
    await wait();
    await openField(date);
    await typeInto(date, "15/04/2026");
    await key(date, "Enter", 13);
    await wait();
    expect(date.value).toBe("15/04/2026");
    expect(name.value).toBe("Cancellations - Apr 2026");
    let call = await submit(ref);
    expect(call[1]).toEqual({
      name: "Cancellations - Apr 2026",
      kind: "CANCELLATION",
      batchDate: new Date(2026, 3, 15).toISOString(),
      referencePeriod: "2026-04",
    });
    await clearField(date);
    expect(date.value).toBe("");
    // the name stays; the form sends today when the date is empty
    expect(name.value).toBe("Cancellations - Apr 2026");
    call = await submit(ref);
    expect(call[1].batchDate).toBe(new Date(2026, 2, 29).toISOString());
    expect(call[1].referencePeriod).toBe("2026-03");
  });

  test("the date field is the Form.Item's control: its label points at it", async () => {
    const { container, date } = (() => {
      const r = setup("reminder");
      return { container: document.body, date: r.date };
    })();
    await wait();
    const label = [...container.querySelectorAll("label")].find((l) => l.textContent.trim() === "Batch Date");
    expect(label.getAttribute("for")).toBe(date.id);
  });
});
