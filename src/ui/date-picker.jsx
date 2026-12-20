import React from "react";
import { createPortal } from "react-dom";
import * as PopperPrimitive from "@radix-ui/react-popper";
import { ConfigProvider, Form } from "antd";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import { DayPicker } from "react-day-picker";
import { getPortalContainer } from "./lib/portal";
import { stackedZIndex } from "./lib/overlay";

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
 * - Form: `disabled` / `size` from antd's Form / ConfigProvider, `status` from the Form.Item.
 *   id, name, aria-*, autoFocus, tabIndex, onFocus / onBlur go on the input; className, style on
 *   the root. ref: focus(), blur(), nativeElement.
 * - `getPopupContainer` is accepted and ignored: the calendar portals into the kit container with
 *   a z-index above the layer it opens from (as the kit Select).
 */

const BASE_Z_INDEX = 1050;
const DEFAULT_FORMAT = { date: "YYYY-MM-DD", month: "YYYY-MM", year: "YYYY" };
const DEFAULT_PLACEHOLDER = { date: "Select date", month: "Select month", year: "Select year" };
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const FormItemStatusContext = Form.Item.useStatus.Context;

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

  const { componentDisabled, componentSize } = ConfigProvider.useConfig();
  const formItem = React.useContext(FormItemStatusContext) || {};
  const disabled = Boolean(disabledProp ?? componentDisabled);
  const status = statusProp || formItem.status || undefined;
  const size = sizeProp ?? componentSize;
  const borderless = variant === "borderless" || bordered === false;

  const formats = (Array.isArray(formatProp) ? formatProp : [formatProp || DEFAULT_FORMAT[picker] || DEFAULT_FORMAT.date]).filter(
    (f) => typeof f === "string",
  );
  const displayFormat = formats[0];
  const placeholder = placeholderProp !== undefined ? placeholderProp : DEFAULT_PLACEHOLDER[picker] || DEFAULT_PLACEHOLDER.date;
  const unit = picker === "month" ? "month" : picker === "year" ? "year" : "day";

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
      if (d.isValid()) return d.startOf(unit);
    }
    return null;
  };
  const typed = text !== null ? parseText(text) : null;
  const typedValid = typed && !isDisabledDate(typed) ? typed : null;
  // the date the calendar marks as selected: a valid typed date, else the value
  const shownSelected = text !== null && typedValid ? typedValid : value;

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
    const d = next ? (exact ? next : next.startOf(unit)) : null;
    setText(null);
    // as antd: the same day (month, year) as the value is no change, even when the value has a time
    if ((!d && !value) || (d && value && d.isSame(value, unit))) return;
    if (valueProp === undefined) setRawValue(d);
    if (onChange) onChange(d, d ? d.format(displayFormat) : "");
  };

  const pick = (d, opts) => {
    if (!d || isDisabledDate(d)) return;
    commit(d, opts);
    setOpen(false);
  };

  // ---- input --------------------------------------------------------------------------------
  const handleInputChange = (event) => {
    const t = event.target.value;
    setText(t);
    if (!open) setOpen(true);
    const d = parseText(t);
    if (d && !isDisabledDate(d)) setViewDate(d.startOf("month"));
  };

  const handleKeyDown = (event) => {
    if (onKeyDown) onKeyDown(event);
    if (event.defaultPrevented) return;
    const k = event.key;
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
        onSelect={(d) => pick(dayjs(d).startOf("day"))}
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
  const footer =
    picker === "date" && panel === "date" && showToday ? (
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
  const shownText = text !== null ? text : valueText;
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
                    className={cx("ps-date__popup", popupClassName || dropdownClassName)}
                    style={popupStyle}
                    onMouseDown={(e) => e.preventDefault()}
                  >
                    {header}
                    <div className="ps-date__body">{body}</div>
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

export default DatePicker;
