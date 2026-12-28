import React from "react";
import { createPortal } from "react-dom";
import * as PopperPrimitive from "@radix-ui/react-popper";
import { ConfigProvider } from "antd";
import { DisabledContext, FormItemStatusContext } from "./form-context";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import { DayPicker } from "react-day-picker";
import { getPortalContainer } from "./lib/portal";
import { stackedZIndex } from "./lib/overlay";
import { useTimeRules, TimeColumns, setUnit } from "./time-columns";

dayjs.extend(customParseFormat);

/**
 * DatePicker: drop-in replacement for antd 5's <DatePicker> (Phase 3e), Refined field standard.
 * The day grid is React DayPicker; values stay dayjs, as antd's.
 *
 * Behaviour is pinned by the parity tests that run unchanged against antd (DATEPICKER_IMPL=antd)
 * and this component (src/component/common/datePickers.parity.test.jsx and the call-site suites):
 * - Value: controlled `value` / uncontrolled `defaultValue` (dayjs or null). onChange(date, dateString)
 *   only when the day (month, year) changes; dateString is the date in the display format ("" when
 *   cleared).
 * - A picked day, month or year is the start of that day / month / year in local time (any time of
 *   day on the old value is dropped, as antd); "Today" is the current moment, as antd's. No
 *   conversion to or from UTC happens here.
 * - `picker`: "date" (default), "month", "year"; `format` a string or an array (the first is shown,
 *   any of them is accepted when typing); antd's defaults per picker.
 * - Typing: a complete, valid date (strict parse, not `disabledDate`) moves the calendar to it; Enter
 *   or leaving the field commits it; anything else is dropped when the field is left.
 * - Keyboard (as antd): focus does not open; Enter opens, and closes again without a change (an empty
 *   field's calendar stays open); Escape closes (marked handled, so a kit Drawer / Modal around it
 *   stays open); Tab leaves.
 * - Mouse: mouse down on the box opens; a day / month / year click picks and closes; the header's
 *   month and year captions switch to the month and year panels; "Today" (date picker) picks today.
 * - `allowClear` (default true): the clear icon on hover sets null (onChange(null, "")).
 * - `open` / `onOpenChange` (controlled or not), `disabledDate`, `inputReadOnly`, `placeholder`,
 *   `status`, `size`, `variant` / `bordered`, `suffixIcon`, `popupClassName`, `showToday`.
 * - Form: `disabled` from the kit Form / DisabledContextProvider and `status` from the kit Form.Item
 *   (./form-context), `size` from antd's ConfigProvider.
 *   id, name, aria-*, autoFocus, tabIndex, onFocus / onBlur go on the input; className, style on
 *   the root. ref: focus(), blur(), nativeElement.
 * - `getPopupContainer` is accepted and ignored: the calendar portals into the kit container with
 *   a z-index above the layer it opens from (as the kit Select).
 * - `showTime` (date picker, Phase 3e-4b; true or an object of the kit TimePicker's time props):
 *   the calendar gets the kit TimePicker's columns beside it (units from the time part of `format`,
 *   default "YYYY-MM-DD HH:mm:ss") and a footer with "Now" and "OK". A clicked day or time cell is a
 *   draft shown in the field: a day keeps the draft's (else the value's) time of day, else 00:00:00;
 *   a time cell keeps the draft's (else the value's) day, else today; then each unit moves onto the
 *   steps (antd: milliseconds to the 100 below). OK or Enter sends the draft (or the value, which is
 *   no change); Escape, a click outside or Tab drops it (the kit TimePicker's rule; antd moves focus
 *   into its panel on a cell click, where Escape, Tab and Enter do nothing). "Now" sends the current
 *   moment at once. A typed complete date and time commits as a typed date does. The value is sent
 *   as it is (no start of day); a change of any unit is a change.
 */

const BASE_Z_INDEX = 1050;
const DEFAULT_FORMAT = { date: "YYYY-MM-DD", month: "YYYY-MM", year: "YYYY" };
const DEFAULT_TIME_FORMAT = "YYYY-MM-DD HH:mm:ss";
// the time part of a date-time format ("DD/MM/YYYY HH:mm" -> "HH:mm"), for the time columns
const timeFormatOf = (fmt) => {
  const parts = String(fmt || "")
    .split(" ")
    .filter((part) => /[Hhms]/.test(part.replace(/\[[^\]]*\]/g, "")) || /^[aA]$/.test(part));
  return parts.length ? parts.join(" ") : "HH:mm:ss";
};
const DEFAULT_PLACEHOLDER = { date: "Select date", month: "Select month", year: "Select year" };
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];


const cx = (...parts) => parts.filter(Boolean).join(" ");
const isNil = (v) => v === null || v === undefined;
const toDayjs = (v) => {
  if (isNil(v) || v === "") return null;
  const d = dayjs.isDayjs(v) ? v : dayjs(v);
  return d.isValid() ? d : null;
};

function useMergedState(propValue, defaultValue) {
  const [inner, setInner] = React.useState(defaultValue);
  return [propValue !== undefined ? propValue : inner, setInner];
}

const CalendarIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1M4 10h16M8 3v4M16 3v4" />
  </svg>
);
const ClearIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm3.54 12.12-1.42 1.42L12 13.41l-2.12 2.13-1.42-1.42L10.59 12 8.46 9.88l1.42-1.42L12 10.59l2.12-2.13 1.42 1.42L13.41 12l2.13 2.12Z" />
  </svg>
);
const Chevron = ({ dir, double }) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {dir === "left" ? (
      <path d={double ? "M11 17l-5-5 5-5M18 17l-5-5 5-5" : "M15 18l-6-6 6-6"} />
    ) : (
      <path d={double ? "M13 17l5-5-5-5M6 17l5-5-5-5" : "M9 18l6-6-6-6"} />
    )}
  </svg>
);

const DAY_CLASSNAMES = {
  root: "ps-cal",
  months: "ps-cal__months",
  month: "ps-cal__month",
  month_caption: "ps-cal__caption",
  month_grid: "ps-cal__grid",
  weekdays: "ps-cal__weekdays",
  weekday: "ps-cal__weekday",
  weeks: "ps-cal__weeks",
  week: "ps-cal__week",
  day: "ps-cal__day",
  day_button: "ps-cal__day-button",
  selected: "ps-cal__day--selected",
  today: "ps-cal__day--today",
  outside: "ps-cal__day--outside",
  disabled: "ps-cal__day--disabled",
  hidden: "ps-cal__day--hidden",
  focused: "ps-cal__day--focused",
};

export const DatePicker = React.forwardRef(function DatePicker(props, ref) {
  const {
    value: valueProp,
    defaultValue,
    onChange,
    format: formatProp,
    picker = "date",
    placeholder: placeholderProp,
    disabled: disabledProp,
    allowClear = true,
    open: openProp,
    defaultOpen,
    onOpenChange,
    disabledDate,
    inputReadOnly,
    status: statusProp,
    size: sizeProp,
    variant,
    bordered,
    suffixIcon,
    popupClassName,
    dropdownClassName,
    popupStyle,
    showToday = true,
    showTime,
    showNow = true,
    disabledTime,
    className,
    style,
    id,
    name,
    autoFocus,
    tabIndex,
    onFocus,
    onBlur,
    onKeyDown,
    onMouseDown,
    onClick,
    onMouseEnter,
    onMouseLeave,
    // accepted and ignored (antd-only)
    getPopupContainer,
    dropdownAlign,
    placement,
    locale,
    ...rest
  } = props;
  const withTime = !!showTime && picker === "date";

  const { componentSize } = ConfigProvider.useConfig();
  const componentDisabled = React.useContext(DisabledContext);
  const formItem = React.useContext(FormItemStatusContext) || {};
  const disabled = Boolean(disabledProp ?? componentDisabled);
  const status = statusProp || formItem.status || undefined;
  const size = sizeProp ?? componentSize;
  const borderless = variant === "borderless" || bordered === false;

  const formats = (
    Array.isArray(formatProp) ? formatProp : [formatProp || (withTime ? DEFAULT_TIME_FORMAT : DEFAULT_FORMAT[picker] || DEFAULT_FORMAT.date)]
  ).filter((f) => typeof f === "string");
  const displayFormat = formats[0];
  const placeholder = placeholderProp !== undefined ? placeholderProp : DEFAULT_PLACEHOLDER[picker] || DEFAULT_PLACEHOLDER.date;
  const unit = picker === "month" ? "month" : picker === "year" ? "year" : "day";
  const timeOptions = withTime && typeof showTime === "object" ? showTime : {};
  const timeRules = useTimeRules(
    {
      ...timeOptions,
      format: timeOptions.format || timeFormatOf(displayFormat),
      disabledTime: typeof disabledTime === "function" ? (d) => disabledTime(d) : undefined,
    },
    undefined,
  );

  const [rawValue, setRawValue] = useMergedState(valueProp, defaultValue);
  const value = toDayjs(rawValue);
  const valueText = value ? value.format(displayFormat) : "";

  const [openInner, setOpenInner] = React.useState(!!defaultOpen);
  const open = !disabled && (openProp !== undefined ? !!openProp : openInner);
  const [focused, setFocused] = React.useState(false);
  const [hovered, setHovered] = React.useState(false);
  const [zIndex, setZIndex] = React.useState(BASE_Z_INDEX);
  // typed text while editing (null = show the value)
  const [text, setText] = React.useState(null);
  // showTime: the day and time clicked in this opening, not sent until OK / Enter (null = none)
  const [draft, setDraft] = React.useState(null);
  // the calendar's month / panel while open
  const initialPanel = picker === "month" ? "month" : picker === "year" ? "year" : "date";
  const [panel, setPanel] = React.useState(initialPanel);
  const [viewDate, setViewDate] = React.useState(() => (value || dayjs()).startOf("month"));

  const rootRef = React.useRef(null);
  const inputRef = React.useRef(null);
  const popupId = `ps-date-${React.useId().replace(/:/g, "")}`;
  const popupRef = React.useRef(null);

  React.useImperativeHandle(ref, () => ({
    focus: (opts) => inputRef.current && inputRef.current.focus(opts),
    blur: () => inputRef.current && inputRef.current.blur(),
    nativeElement: rootRef.current,
  }));

  const isDisabledDate = React.useCallback(
    (d) => (typeof disabledDate === "function" ? !!disabledDate(d, { type: picker }) : false),
    [disabledDate, picker],
  );

  const parseText = (t) => {
    if (!t) return null;
    for (const f of formats) {
      const d = dayjs(t, f, true);
      if (d.isValid()) return withTime ? d : d.startOf(unit);
    }
    return null;
  };
  const typed = text !== null ? parseText(text) : null;
  const typedValid = typed && !isDisabledDate(typed) && !(withTime && timeRules.isDisabled(typed)) ? typed : null;
  // the date the calendar marks as selected: the draft, a valid typed date, else the value
  const shownSelected = withTime && draft ? draft : text !== null && typedValid ? typedValid : value;

  const setOpen = (next) => {
    if (disabled && next) return;
    if (next === open) return;
    if (openProp === undefined) setOpenInner(next);
    if (onOpenChange) onOpenChange(next);
  };

  // opening: start on the selected date's month, in the picker's own panel
  React.useLayoutEffect(() => {
    if (!open) return;
    setZIndex(stackedZIndex(rootRef.current, BASE_Z_INDEX, 50));
    setPanel(initialPanel);
    setViewDate((shownSelected || dayjs()).startOf("month"));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // showTime: closing (OK, Escape, outside, Tab) ends the draft
  React.useEffect(() => {
    if (!open) setDraft(null);
  }, [open]);

  // outside mouse down closes
  React.useEffect(() => {
    if (!open) return undefined;
    const onDown = (event) => {
      const t = event.target;
      if (!(t instanceof Node)) return;
      if (rootRef.current && rootRef.current.contains(t)) return;
      if (popupRef.current && popupRef.current.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDown, true);
    return () => document.removeEventListener("mousedown", onDown, true);
  });

  const commit = (next, { exact = false } = {}) => {
    const d = next ? (exact || withTime ? next : next.startOf(unit)) : null;
    setText(null);
    setDraft(null);
    // as antd: the same day (month, year) as the value is no change, even when the value has a time;
    // with showTime, the same moment
    if (!d && !value) return;
    if (d && value && (withTime ? d.valueOf() === value.valueOf() : d.isSame(value, unit))) return;
    if (valueProp === undefined) setRawValue(d);
    if (onChange) onChange(d, d ? d.format(displayFormat) : "");
  };

  const pick = (d, opts) => {
    if (!d || isDisabledDate(d)) return;
    commit(d, opts);
    setOpen(false);
  };

  // ---- showTime drafts ----------------------------------------------------------------------
  // the moment the time columns show and a click builds on: the draft, a valid typed value, the value
  const timeBase = draft || (text !== null ? typedValid : null) || value;
  const draftDay = (day) => {
    if (isDisabledDate(day)) return;
    const b = timeBase;
    const next = b ? day.hour(b.hour()).minute(b.minute()).second(b.second()).millisecond(b.millisecond()) : day.startOf("day");
    setText(null);
    setDraft(timeRules.validTime(next));
  };
  const draftTime = (key, v) => {
    const next = setUnit(timeBase || dayjs().startOf("day"), key, v);
    setText(null);
    setDraft(timeRules.validTime(next));
  };
  const confirm = () => {
    const d = draft || (text !== null ? typedValid : null) || value;
    if (!d) return;
    commit(d, { exact: true });
    setOpen(false);
  };

  // ---- input --------------------------------------------------------------------------------
  const handleInputChange = (event) => {
    const t = event.target.value;
    setText(t);
    setDraft(null);
    if (!open) setOpen(true);
    const d = parseText(t);
    if (d && !isDisabledDate(d)) setViewDate(d.startOf("month"));
  };

  const handleKeyDown = (event) => {
    if (onKeyDown) onKeyDown(event);
    if (event.defaultPrevented) return;
    const k = event.key;
    if (k === "Enter" && withTime && open && draft) {
      event.preventDefault();
      confirm();
      return;
    }
    if (k === "Enter") {
      if (text !== null && text !== valueText) {
        if (typedValid) {
          commit(typedValid);
          setOpen(false);
        }
        return;
      }
      setText(null);
      // as antd: an open calendar with nothing chosen stays open
      if (open && !value) return;
      setOpen(!open);
      return;
    }
    if (k === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
  };

  const handleFocus = (event) => {
    setFocused(true);
    if (onFocus) onFocus(event);
  };
  const handleBlur = (event) => {
    // showTime: React DayPicker focuses a clicked day; the panel stays open and focus returns to
    // the field, so Enter and Escape keep working (as the kit TimePicker)
    const to = event.relatedTarget;
    if (withTime && open && to instanceof Node && popupRef.current && popupRef.current.contains(to)) {
      if (inputRef.current) inputRef.current.focus();
      return;
    }
    setFocused(false);
    if (text !== null) {
      if (typedValid) commit(typedValid);
      else setText(null);
    }
    setOpen(false);
    if (onBlur) onBlur(event);
  };

  const handleRootMouseDown = (event) => {
    if (onMouseDown) onMouseDown(event);
    if (disabled) return;
    if (event.target !== inputRef.current) event.preventDefault();
    if (inputRef.current && document.activeElement !== inputRef.current) inputRef.current.focus();
    setOpen(true);
  };

  const handleClear = (event) => {
    event.preventDefault();
    event.stopPropagation();
    commit(null);
    setOpen(false);
  };

  // ---- panels -------------------------------------------------------------------------------
  const viewYear = viewDate.year();
  const decadeStart = Math.floor(viewYear / 10) * 10;
  const header = (
    <div className="ps-date__header">
      <button type="button" className="ps-date__nav ps-date__nav--super-prev" aria-label={panel === "year" ? "Previous decade" : "Previous year"} onClick={() => setViewDate(viewDate.subtract(panel === "year" ? 10 : 1, "year"))}>
        <Chevron dir="left" double />
      </button>
      {panel === "date" ? (
        <button type="button" className="ps-date__nav ps-date__nav--prev" aria-label="Previous month" onClick={() => setViewDate(viewDate.subtract(1, "month"))}>
          <Chevron dir="left" />
        </button>
      ) : null}
      <div className="ps-date__caption">
        {panel === "year" ? (
          <span className="ps-date__caption-text">{`${decadeStart}-${decadeStart + 9}`}</span>
        ) : (
          <>
            {panel === "date" ? (
              <button type="button" className="ps-date__caption-btn" onClick={() => setPanel("month")}>
                {MONTHS_SHORT[viewDate.month()]}
              </button>
            ) : null}
            <button type="button" className="ps-date__caption-btn" onClick={() => setPanel("year")}>
              {viewYear}
            </button>
          </>
        )}
      </div>
      {panel === "date" ? (
        <button type="button" className="ps-date__nav ps-date__nav--next" aria-label="Next month" onClick={() => setViewDate(viewDate.add(1, "month"))}>
          <Chevron dir="right" />
        </button>
      ) : null}
      <button type="button" className="ps-date__nav ps-date__nav--super-next" aria-label={panel === "year" ? "Next decade" : "Next year"} onClick={() => setViewDate(viewDate.add(panel === "year" ? 10 : 1, "year"))}>
        <Chevron dir="right" double />
      </button>
    </div>
  );

  const today = dayjs();
  const cellClass = (selected, isToday, cellDisabled, outside) =>
    cx(
      "ps-date__cell",
      selected && "ps-date__cell--selected",
      isToday && "ps-date__cell--today",
      cellDisabled && "ps-date__cell--disabled",
      outside && "ps-date__cell--outside",
    );

  let body;
  if (panel === "date") {
    body = (
      <DayPicker
        mode="single"
        required
        month={viewDate.toDate()}
        onMonthChange={(m) => setViewDate(dayjs(m).startOf("month"))}
        selected={shownSelected ? shownSelected.startOf("day").toDate() : undefined}
        onSelect={(d) => (withTime ? draftDay(dayjs(d).startOf("day")) : pick(dayjs(d).startOf("day")))}
        disabled={disabledDate ? (d) => isDisabledDate(dayjs(d)) : undefined}
        weekStartsOn={0}
        showOutsideDays
        fixedWeeks
        hideNavigation
        classNames={DAY_CLASSNAMES}
        components={{ MonthCaption: () => null }}
      />
    );
  } else if (panel === "month") {
    body = (
      <div className="ps-date__grid ps-date__grid--months" role="grid">
        {MONTHS_SHORT.map((label, m) => {
          const d = viewDate.month(m).startOf("month");
          const cellDisabled = picker === "month" && isDisabledDate(d);
          const selected = shownSelected && shownSelected.isSame(d, "month");
          return (
            <button
              key={label}
              type="button"
              data-month={d.format("YYYY-MM")}
              disabled={cellDisabled}
              aria-pressed={selected || undefined}
              className={cellClass(selected, today.isSame(d, "month"), cellDisabled, false)}
              onClick={() => {
                if (picker === "month") pick(d);
                else {
                  setViewDate(d);
                  setPanel("date");
                }
              }}
            >
              {label}
            </button>
          );
        })}
      </div>
    );
  } else {
    body = (
      <div className="ps-date__grid ps-date__grid--years" role="grid">
        {Array.from({ length: 12 }, (_, i) => decadeStart - 1 + i).map((y) => {
          const d = viewDate.year(y).startOf("year");
          const outside = y < decadeStart || y > decadeStart + 9;
          const cellDisabled = picker === "year" && isDisabledDate(d);
          const selected = shownSelected && shownSelected.year() === y;
          return (
            <button
              key={y}
              type="button"
              data-year={String(y)}
              disabled={cellDisabled}
              aria-pressed={selected || undefined}
              className={cellClass(selected, today.year() === y, cellDisabled, outside)}
              onClick={() => {
                if (picker === "year") pick(d);
                else {
                  setViewDate(viewDate.year(y));
                  setPanel("month");
                }
              }}
            >
              {y}
            </button>
          );
        })}
      </div>
    );
  }

  const todayDisabled = isDisabledDate(today.startOf("day"));
  const okDisabled = !(draft || (text !== null ? typedValid : null) || value);
  const footer = withTime ? (
    <div className="ps-date__footer ps-date__footer--time">
      {showNow ? (
        <button
          type="button"
          className="ps-date__now"
          aria-disabled={todayDisabled || undefined}
          onClick={() => {
            // as antd: the current moment, moved onto the steps
            if (!todayDisabled) pick(timeRules.validTime(dayjs()), { exact: true });
          }}
        >
          Now
        </button>
      ) : (
        <span />
      )}
      <button type="button" className="ps-date__ok" disabled={okDisabled} onClick={confirm}>
        OK
      </button>
    </div>
  ) : picker === "date" && panel === "date" && showToday ? (
      <div className="ps-date__footer">
        <button
          type="button"
          className="ps-date__today"
          aria-disabled={todayDisabled || undefined}
          onClick={() => {
            // as antd: "Today" is the current moment, time of day included
            if (!todayDisabled) pick(dayjs(), { exact: true });
          }}
        >
          Today
        </button>
      </div>
    ) : null;

  const hasClear = allowClear && !disabled && !!value;
  const shownText = text !== null ? text : withTime && draft ? draft.format(displayFormat) : valueText;
  const inputProps = {};
  Object.keys(rest).forEach((k) => {
    if (k.startsWith("aria-")) inputProps[k] = rest[k];
  });
  const rootRest = {};
  Object.keys(rest).forEach((k) => {
    if (k.startsWith("data-") || k === "title") rootRest[k] = rest[k];
  });

  return (
    <PopperPrimitive.Root>
      <PopperPrimitive.Anchor asChild>
        <div
          {...rootRest}
          ref={rootRef}
          className={cx(
            "ps-date",
            `ps-date--${picker}`,
            open && "ps-date--open",
            focused && "ps-date--focused",
            disabled && "ps-date--disabled",
            status === "error" && "ps-date--error",
            status === "warning" && "ps-date--warning",
            size === "small" && "ps-date--sm",
            size === "large" && "ps-date--lg",
            borderless && "ps-date--borderless",
            hasClear && "ps-date--has-clear",
            className,
          )}
          style={style}
          onMouseDown={handleRootMouseDown}
          onClick={onClick}
          onMouseEnter={(e) => {
            setHovered(true);
            if (onMouseEnter) onMouseEnter(e);
          }}
          onMouseLeave={(e) => {
            setHovered(false);
            if (onMouseLeave) onMouseLeave(e);
          }}
        >
          <input
            {...inputProps}
            ref={inputRef}
            id={id}
            name={name}
            className="ps-date__input"
            type="text"
            autoComplete="off"
            value={shownText}
            placeholder={placeholder}
            disabled={disabled}
            readOnly={inputReadOnly}
            autoFocus={autoFocus}
            tabIndex={tabIndex}
            size={12}
            role="combobox"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-controls={open ? popupId : undefined}
            aria-invalid={status === "error" || inputProps["aria-invalid"] || undefined}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            onFocus={handleFocus}
            onBlur={handleBlur}
          />
          <span className="ps-date__suffix" aria-hidden="true">
            {suffixIcon !== undefined ? suffixIcon : <CalendarIcon />}
          </span>
          {hasClear ? (
            <span
              className={cx("ps-date__clear", hovered && "ps-date__clear--shown")}
              role="button"
              aria-label="Clear"
              onMouseDown={handleClear}
            >
              <ClearIcon />
            </span>
          ) : null}
          {open
            ? createPortal(
                <PopperPrimitive.Content
                  side="bottom"
                  align="start"
                  sideOffset={4}
                  collisionPadding={8}
                  avoidCollisions
                  className="ps-date__popper"
                  style={{ zIndex }}
                >
                  <div
                    ref={popupRef}
                    id={popupId}
                    role="dialog"
                    aria-label={placeholder}
                    className={cx("ps-date__popup", withTime && "ps-date__popup--time", popupClassName || dropdownClassName)}
                    style={popupStyle}
                    onMouseDown={(e) => e.preventDefault()}
                  >
                    {withTime ? (
                      <div className="ps-date__main">
                        <div className="ps-date__calendar">
                          {header}
                          <div className="ps-date__body">{body}</div>
                        </div>
                        {panel === "date" ? (
                          <div className="ps-date__time">
                            <div className="ps-date__time-head">{timeBase ? timeBase.format(timeRules.fmt) : ""}</div>
                            <TimeColumns rules={timeRules} shown={timeBase} refDate={timeBase} onPick={draftTime} />
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <>
                        {header}
                        <div className="ps-date__body">{body}</div>
                      </>
                    )}
                    {footer}
                  </div>
                </PopperPrimitive.Content>,
                getPortalContainer(),
              )
            : null}
        </div>
      </PopperPrimitive.Anchor>
    </PopperPrimitive.Root>
  );
});

const SwapIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

// the two-month calendar's width (date-picker.css: 2 x 252 + 16 gap + 2 x 8 padding + 2 border)
const RANGE_POPUP_WIDTH = 538;
const RANGE_DAY_CLASSNAMES = { ...DAY_CLASSNAMES, months: "ps-cal__months ps-cal__months--range" };
// as antd: a range is unchanged only when both ends are the same moments (re-picking the same days
// on a value with times is a change, to midnight)
const sameMoment = (a, b) => (!a && !b) || (!!a && !!b && a.valueOf() === b.valueOf());

/**
 * RangePicker: drop-in replacement for antd 5's <DatePicker.RangePicker> (Phase 3e-2), dates only
 * (no showTime). Exposed as `DatePicker.RangePicker`, so `const { RangePicker } = DatePicker` works
 * unchanged. Behaviour pinned by src/component/common/rangePickers.parity.test.jsx (run against
 * antd with RANGEPICKER_IMPL=antd):
 * - Value: [start, end] of dayjs, or null; controlled `value` / uncontrolled `defaultValue`.
 *   onChange([start, end], [startString, endString]) once a whole range is chosen, (null, ["", ""])
 *   on clear. Picked days are local midnight (a time on the old value is dropped); no UTC conversion.
 * - Two inputs (start, end) and a two-month calendar. Mouse down on an input opens the calendar for
 *   that end. A pick fills the active end; if the other end has not been picked since opening, it
 *   becomes active (focus moves there), otherwise the range is committed and the calendar closes.
 *   An end before the start is put in order.
 * - Closing after one pick (Escape, a click outside, Tab away) keeps the range when the other end
 *   has a value; with one end empty nothing is sent and the value is shown again.
 * - Typing a complete valid date (strict parse of `format`) moves the calendar to it; Enter, or
 *   moving to the other field, takes it as a pick. Leaving the picker does not take typed text;
 *   invalid text is dropped.
 * - From the end field the calendar shows the end's month on the right when the start is in an
 *   earlier month. onChange compares exact moments: re-picking the same days of a value with times
 *   sends them again at midnight.
 * - Keyboard as the single picker: focus does not open; Enter opens (an empty calendar stays open on
 *   a second Enter); Escape closes, marked handled (a kit Drawer / Modal around it stays open).
 * - `allowClear` (default true), `placeholder` [start, end] ("Start date" / "End date"), `format`
 *   (default "YYYY-MM-DD"), `disabled`, `disabledDate`, `status`, `size`, `open` / `onOpenChange`,
 *   className / style on the root. Form context as the single picker.
 * - While one end is picked, hovering a day previews the range (dashed band), as antd.
 * Differences: the month captions are not buttons (antd's open month / year panels; the « » buttons
 * move a year).
 */
export const RangePicker = React.forwardRef(function RangePicker(props, ref) {
  const {
    value: valueProp,
    defaultValue,
    onChange,
    format: formatProp,
    placeholder: placeholderProp,
    disabled: disabledProp,
    allowClear = true,
    open: openProp,
    onOpenChange,
    disabledDate,
    status: statusProp,
    size: sizeProp,
    variant,
    bordered,
    suffixIcon,
    separator,
    popupClassName,
    dropdownClassName,
    popupStyle,
    className,
    style,
    id,
    autoFocus,
    onFocus,
    onBlur,
    // accepted and ignored (antd-only)
    getPopupContainer,
    dropdownAlign,
    placement,
    locale,
    picker,
    ...rest
  } = props;

  const { componentSize } = ConfigProvider.useConfig();
  const componentDisabled = React.useContext(DisabledContext);
  const formItem = React.useContext(FormItemStatusContext) || {};
  const disabled = Boolean(Array.isArray(disabledProp) ? disabledProp[0] && disabledProp[1] : disabledProp ?? componentDisabled);
  const status = statusProp || formItem.status || undefined;
  const size = sizeProp ?? componentSize;
  const borderless = variant === "borderless" || bordered === false;

  const formats = (Array.isArray(formatProp) ? formatProp : [formatProp || DEFAULT_FORMAT.date]).filter((f) => typeof f === "string");
  const displayFormat = formats[0];
  const placeholders = Array.isArray(placeholderProp) ? placeholderProp : ["Start date", "End date"];

  const [rawValue, setRawValue] = useMergedState(valueProp, defaultValue);
  const value = Array.isArray(rawValue) ? [toDayjs(rawValue[0]), toDayjs(rawValue[1])] : null;
  const hasValue = !!(value && (value[0] || value[1]));

  const [openInner, setOpenInner] = React.useState(false);
  const open = !disabled && (openProp !== undefined ? !!openProp : openInner);
  const [active, setActive] = React.useState(0);
  const [draft, setDraft] = React.useState([null, null]);
  const [picked, setPicked] = React.useState([false, false]);
  const [texts, setTexts] = React.useState([null, null]);
  const [hoverDay, setHoverDay] = React.useState(null);
  const [focused, setFocused] = React.useState(false);
  const [hovered, setHovered] = React.useState(false);
  const [zIndex, setZIndex] = React.useState(BASE_Z_INDEX);
  const [align, setAlign] = React.useState("start");
  const [viewDate, setViewDate] = React.useState(() => ((value && (value[0] || value[1])) || dayjs()).startOf("month"));

  const rootRef = React.useRef(null);
  const inputRefs = [React.useRef(null), React.useRef(null)];
  const popupRef = React.useRef(null);
  const popupId = `ps-range-${React.useId().replace(/:/g, "")}`;
  // the range when the calendar opened (a typed end that is no longer valid goes back to it)
  const openValue = React.useRef([null, null]);
  // the latest state for handlers that run after several updates in one event
  const live = React.useRef({});
  live.current = { draft, picked, texts, active, open, value };
  // the input to focus after a pick (DayPicker focuses the clicked day; the field keeps the focus)
  const focusAfter = React.useRef(null);
  React.useEffect(() => {
    if (focusAfter.current === null) return;
    const el = inputRefs[focusAfter.current].current;
    focusAfter.current = null;
    if (el && document.activeElement !== el) el.focus();
  });

  React.useImperativeHandle(ref, () => ({
    focus: (opts) => inputRefs[0].current && inputRefs[0].current.focus(opts),
    blur: () => {
      inputRefs[0].current && inputRefs[0].current.blur();
      inputRefs[1].current && inputRefs[1].current.blur();
    },
    nativeElement: rootRef.current,
  }));

  const isDisabledDate = React.useCallback(
    (d) => (typeof disabledDate === "function" ? !!disabledDate(d, { type: "date" }) : false),
    [disabledDate],
  );
  const parseText = (t) => {
    if (!t) return null;
    for (const f of formats) {
      const d = dayjs(t, f, true);
      if (d.isValid()) return d.startOf("day");
    }
    return null;
  };
  const validTyped = (t) => {
    const d = t !== null ? parseText(t) : null;
    return d && !isDisabledDate(d) ? d : null;
  };

  const setOpenState = (next) => {
    if (disabled && next) return;
    if (next === live.current.open) return;
    live.current.open = next;
    if (openProp === undefined) setOpenInner(next);
    if (onOpenChange) onOpenChange(next);
  };

  const emit = (range) => {
    const cur = live.current.value;
    if (!range) {
      if (!hasValue) return;
      if (valueProp === undefined) setRawValue(null);
      if (onChange) onChange(null, ["", ""]);
      return;
    }
    let [a, b] = range;
    if (a.isAfter(b, "day")) [a, b] = [b, a];
    if (cur && sameMoment(cur[0], a) && sameMoment(cur[1], b)) return;
    if (valueProp === undefined) setRawValue([a, b]);
    if (onChange) onChange([a, b], [a.format(displayFormat), b.format(displayFormat)]);
  };

  const openAt = (i) => {
    if (disabled) return;
    setActive(i);
    if (live.current.open) return;
    const start = value ? [value[0], value[1]] : [null, null];
    setDraft(start);
    setPicked([false, false]);
    setTexts([null, null]);
    setHoverDay(null);
    // as antd: from the end field, the end's month is the right-hand month when the start is in an
    // earlier month, else the left-hand one; from the start field, the start's month on the left
    let left = (start[0] || start[1] || dayjs()).startOf("month");
    if (i === 1 && start[1]) left = start[0] && !start[0].isSame(start[1], "month") ? start[1].startOf("month").subtract(1, "month") : start[1].startOf("month");
    setViewDate(left);
    openValue.current = start;
    setZIndex(stackedZIndex(rootRef.current, BASE_Z_INDEX, 50));
    // as antd: the calendar lines up with the field's right edge when it does not fit to the right
    const r = rootRef.current ? rootRef.current.getBoundingClientRect() : null;
    setAlign(r && r.left + RANGE_POPUP_WIDTH > window.innerWidth - 8 && r.right - RANGE_POPUP_WIDTH >= 8 ? "end" : "start");
    setOpenState(true);
  };

  // close: keep a range that has both ends after a pick this time; otherwise show the value again.
  // As antd, text typed in the field being left is not taken (Enter or moving to the other field
  // takes it).
  const close = () => {
    if (!live.current.open) return;
    const { draft: d, picked: nextPicked } = live.current;
    const next = [nextPicked[0] ? d[0] : openValue.current[0], nextPicked[1] ? d[1] : openValue.current[1]];
    setTexts([null, null]);
    setHoverDay(null);
    setOpenState(false);
    if ((nextPicked[0] || nextPicked[1]) && next[0] && next[1]) emit(next);
  };

  const pickDay = (day, i = live.current.active) => {
    if (!day || isDisabledDate(day)) return;
    const { draft: d, picked: p } = live.current;
    const next = [d[0], d[1]];
    next[i] = day.startOf("day");
    const nextPicked = [p[0], p[1]];
    nextPicked[i] = true;
    const other = 1 - i;
    const nextTexts = [live.current.texts[0], live.current.texts[1]];
    nextTexts[i] = null;
    live.current.draft = next;
    live.current.picked = nextPicked;
    live.current.texts = nextTexts;
    setDraft(next);
    setPicked(nextPicked);
    setTexts(nextTexts);
    if (!nextPicked[other]) {
      live.current.active = other;
      setActive(other);
      focusAfter.current = other;
      return;
    }
    focusAfter.current = i;
    setHoverDay(null);
    setOpenState(false);
    setTexts([null, null]);
    if (next[0] && next[1]) emit(next);
  };

  // outside mouse down closes
  React.useEffect(() => {
    if (!open) return undefined;
    const onDown = (event) => {
      const t = event.target;
      if (!(t instanceof Node)) return;
      if (rootRef.current && rootRef.current.contains(t)) return;
      if (popupRef.current && popupRef.current.contains(t)) return;
      close();
    };
    document.addEventListener("mousedown", onDown, true);
    return () => document.removeEventListener("mousedown", onDown, true);
  });

  // ---- inputs -------------------------------------------------------------------------------
  const shownText = (i) => {
    if (texts[i] !== null) return texts[i];
    const d = open ? draft[i] : value && value[i];
    return d ? d.format(displayFormat) : "";
  };

  const handleChange = (i) => (event) => {
    const t = event.target.value;
    const nextTexts = [texts[0], texts[1]];
    nextTexts[i] = t;
    if (!open) openAt(i);
    live.current.texts = nextTexts;
    setTexts(nextTexts);
    // a valid date is that end of the calendar's range (not yet chosen); otherwise the end goes back
    const d = validTyped(t);
    const nextDraft = [live.current.draft[0], live.current.draft[1]];
    nextDraft[i] = d || (live.current.picked[i] ? live.current.draft[i] : openValue.current[i]);
    live.current.draft = nextDraft;
    setDraft(nextDraft);
    if (d) setViewDate(d.startOf("month"));
  };

  // moving to the other field takes the valid date typed in the one being left, as antd
  const confirmTyped = (j) => {
    const t = live.current.texts[j];
    if (t === null) return;
    const d = validTyped(t);
    const nextTexts = [live.current.texts[0], live.current.texts[1]];
    nextTexts[j] = null;
    live.current.texts = nextTexts;
    setTexts(nextTexts);
    if (!d) return;
    const nextPicked = [live.current.picked[0], live.current.picked[1]];
    nextPicked[j] = true;
    live.current.picked = nextPicked;
    setPicked(nextPicked);
  };

  const handleKeyDown = (i) => (event) => {
    if (rest.onKeyDown) rest.onKeyDown(event);
    if (event.defaultPrevented) return;
    const k = event.key;
    if (k === "Enter") {
      const t = texts[i];
      if (t !== null) {
        const d = validTyped(t);
        if (d) pickDay(d, i);
        return;
      }
      if (!open) {
        openAt(i);
        return;
      }
      // as antd: an open calendar with nothing chosen stays open
      if (!hasValue && !draft[0] && !draft[1]) return;
      close();
      return;
    }
    if (k === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  };

  const handleFocus = (i) => (event) => {
    setFocused(true);
    if (live.current.open && live.current.active !== i) {
      confirmTyped(live.current.active);
      live.current.active = i;
      setActive(i);
    }
    if (onFocus) onFocus(event);
  };
  const handleBlur = (event) => {
    const to = event.relatedTarget;
    if (to instanceof Node && ((rootRef.current && rootRef.current.contains(to)) || (popupRef.current && popupRef.current.contains(to)))) return;
    setFocused(false);
    close();
    if (onBlur) onBlur(event);
  };

  const handleInputMouseDown = (i) => (event) => {
    if (disabled) return;
    event.stopPropagation();
    if (live.current.open && live.current.active !== i) {
      confirmTyped(live.current.active);
      live.current.active = i;
    }
    const el = inputRefs[i].current;
    if (el && document.activeElement !== el) el.focus();
    openAt(i);
  };
  const handleRootMouseDown = (event) => {
    if (disabled) return;
    event.preventDefault();
    const i = live.current.open ? live.current.active : 0;
    const el = inputRefs[i].current;
    if (el && document.activeElement !== el) el.focus();
    openAt(i);
  };

  const handleClear = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setTexts([null, null]);
    setOpenState(false);
    emit(null);
  };

  // ---- calendar -----------------------------------------------------------------------------
  const shownDraft = open ? draft : value || [null, null];
  const ends = [0, 1].map((i) => (texts[i] !== null ? validTyped(texts[i]) || shownDraft[i] : shownDraft[i]));
  let rangeStart = ends[0];
  let rangeEnd = ends[1];
  if (rangeStart && rangeEnd && rangeStart.isAfter(rangeEnd, "day")) [rangeStart, rangeEnd] = [rangeEnd, rangeStart];
  // as antd: while one end is picked, the hovered day previews the range with a dashed band; the
  // chosen start and end keep their marks
  const anchor = open && hoverDay && picked[0] !== picked[1] ? ends[picked[0] ? 0 : 1] : null;
  let hover = null;
  if (anchor) hover = anchor.isAfter(hoverDay, "day") ? [hoverDay, anchor] : [anchor, hoverDay];
  const modifiers = {
    rangeStart: rangeStart ? rangeStart.toDate() : [],
    rangeEnd: rangeEnd ? rangeEnd.toDate() : [],
    rangeMiddle: rangeStart && rangeEnd ? { after: rangeStart.toDate(), before: rangeEnd.toDate() } : [],
    rangeHover: hover ? { from: hover[0].toDate(), to: hover[1].toDate() } : [],
  };
  const right = viewDate.add(1, "month");
  const header = (
    <div className="ps-date__header ps-date__header--range">
      <button type="button" className="ps-date__nav ps-date__nav--super-prev" aria-label="Previous year" onClick={() => setViewDate(viewDate.subtract(1, "year"))}>
        <Chevron dir="left" double />
      </button>
      <button type="button" className="ps-date__nav ps-date__nav--prev" aria-label="Previous month" onClick={() => setViewDate(viewDate.subtract(1, "month"))}>
        <Chevron dir="left" />
      </button>
      {[viewDate, right].map((m) => (
        <div key={m.format("YYYY-MM")} className="ps-date__caption">
          <span className="ps-date__caption-text">{MONTHS_SHORT[m.month()]}</span>
          <span className="ps-date__caption-text">{m.year()}</span>
        </div>
      ))}
      <button type="button" className="ps-date__nav ps-date__nav--next" aria-label="Next month" onClick={() => setViewDate(viewDate.add(1, "month"))}>
        <Chevron dir="right" />
      </button>
      <button type="button" className="ps-date__nav ps-date__nav--super-next" aria-label="Next year" onClick={() => setViewDate(viewDate.add(1, "year"))}>
        <Chevron dir="right" double />
      </button>
    </div>
  );

  const hasClear = allowClear && !disabled && hasValue;
  const rootRest = {};
  Object.keys(rest).forEach((k) => {
    if (k.startsWith("data-") || k === "title") rootRest[k] = rest[k];
  });

  return (
    <PopperPrimitive.Root>
      <PopperPrimitive.Anchor asChild>
        <div
          {...rootRest}
          ref={rootRef}
          className={cx(
            "ps-date",
            "ps-date--range",
            open && "ps-date--open",
            focused && "ps-date--focused",
            disabled && "ps-date--disabled",
            status === "error" && "ps-date--error",
            status === "warning" && "ps-date--warning",
            size === "small" && "ps-date--sm",
            size === "large" && "ps-date--lg",
            borderless && "ps-date--borderless",
            hasClear && "ps-date--has-clear",
            className,
          )}
          style={style}
          onMouseDown={handleRootMouseDown}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
        >
          {[0, 1].map((i) => (
            <React.Fragment key={i}>
              {i === 1 ? (
                <span className="ps-date__sep" aria-hidden="true">
                  {separator !== undefined ? separator : <SwapIcon />}
                </span>
              ) : null}
              <input
                ref={inputRefs[i]}
                id={i === 0 ? id : undefined}
                className={cx("ps-date__input", open && active === i && "ps-date__input--active")}
                type="text"
                autoComplete="off"
                value={shownText(i)}
                placeholder={placeholders[i]}
                disabled={disabled}
                autoFocus={i === 0 ? autoFocus : undefined}
                size={12}
                role="combobox"
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-controls={open ? popupId : undefined}
                aria-label={rest["aria-label"] ? `${rest["aria-label"]} ${placeholders[i]}` : placeholders[i]}
                aria-invalid={status === "error" || undefined}
                onMouseDown={handleInputMouseDown(i)}
                onChange={handleChange(i)}
                onKeyDown={handleKeyDown(i)}
                onFocus={handleFocus(i)}
                onBlur={handleBlur}
              />
            </React.Fragment>
          ))}
          <span className="ps-date__suffix" aria-hidden="true">
            {suffixIcon !== undefined ? suffixIcon : <CalendarIcon />}
          </span>
          {hasClear ? (
            <span className={cx("ps-date__clear", hovered && "ps-date__clear--shown")} role="button" aria-label="Clear" onMouseDown={handleClear}>
              <ClearIcon />
            </span>
          ) : null}
          {open
            ? createPortal(
                <PopperPrimitive.Content side="bottom" align={align} sideOffset={4} collisionPadding={8} avoidCollisions className="ps-date__popper" style={{ zIndex }}>
                  <div
                    ref={popupRef}
                    id={popupId}
                    role="dialog"
                    aria-label={placeholders.join(" – ")}
                    className={cx("ps-date__popup", "ps-date__popup--range", popupClassName || dropdownClassName)}
                    style={popupStyle}
                    onMouseDown={(e) => e.preventDefault()}
                  >
                    {header}
                    <div className="ps-date__body" onMouseLeave={() => setHoverDay(null)}>
                      <DayPicker
                        numberOfMonths={2}
                        month={viewDate.toDate()}
                        onMonthChange={(m) => setViewDate(dayjs(m).startOf("month"))}
                        onDayClick={(d) => pickDay(dayjs(d).startOf("day"))}
                        onDayMouseEnter={(d) => setHoverDay(dayjs(d).startOf("day"))}
                        modifiers={modifiers}
                        modifiersClassNames={{
                          rangeStart: "ps-cal__day--range-start",
                          rangeEnd: "ps-cal__day--range-end",
                          rangeMiddle: "ps-cal__day--range-middle",
                          rangeHover: "ps-cal__day--range-hover",
                        }}
                        disabled={disabledDate ? (d) => isDisabledDate(dayjs(d)) : undefined}
                        weekStartsOn={0}
                        showOutsideDays
                        fixedWeeks
                        hideNavigation
                        classNames={RANGE_DAY_CLASSNAMES}
                        components={{ MonthCaption: () => null }}
                      />
                    </div>
                  </div>
                </PopperPrimitive.Content>,
                getPortalContainer(),
              )
            : null}
        </div>
      </PopperPrimitive.Anchor>
    </PopperPrimitive.Root>
  );
});

DatePicker.RangePicker = RangePicker;

export default DatePicker;
