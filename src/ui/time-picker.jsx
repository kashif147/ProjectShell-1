import React from "react";
import { createPortal } from "react-dom";
import * as PopperPrimitive from "@radix-ui/react-popper";
import { ConfigProvider, Form } from "antd";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import { getPortalContainer } from "./lib/portal";
import { stackedZIndex } from "./lib/overlay";

dayjs.extend(customParseFormat);

/**
 * TimePicker: drop-in replacement for antd 5's <TimePicker> and <TimePicker.RangePicker> (Phase
 * 3e-3), Refined field standard. The field is the kit DatePicker's (`.ps-date` look, with
 * `.ps-time`); the panel is one scrolling column per unit. Values stay dayjs, as antd's.
 *
 * Behaviour is pinned by src/component/common/timePickers.parity.test.jsx, which runs unchanged
 * against antd (TIMEPICKER_IMPL=antd) and this component:
 * - Columns from the format: hours (00-23, or 12, 01-11 with `use12Hours` / an "a" / "A" format),
 *   minutes, seconds, AM / PM; `hourStep` / `minuteStep` / `secondStep`; `disabledTime(date)` (or
 *   disabledHours / disabledMinutes / disabledSeconds) marks cells disabled; `hideDisabledOptions`.
 * - A clicked cell is a draft shown in the field: it sets that unit on the draft, else the value,
 *   else `defaultOpenValue`, else today 00:00:00, and then moves any disabled or off-step unit to the
 *   nearest allowed one below (the first allowed one if none), hour first (antd's rule). Nothing is
 *   sent until OK (or Enter); leaving the panel drops the draft. A pick keeps the value's day and
 *   seconds.
 * - OK is disabled while there is nothing allowed to confirm. "Now" (single picker, `showNow`) is the
 *   current moment moved onto the steps the same way, sent at once.
 * - Typing: a complete time in the format (strict: "9:5", "07:05 am" for "hh:mm A" are not) that is
 *   not disabled commits on Enter or when the field is left (today's date, seconds 00, as antd);
 *   anything else reverts. Off-step minutes typed are accepted (as antd).
 * - Keyboard: focus does not open; Enter opens, and closes again without a change (an open empty
 *   field stays open); Escape closes and drops a draft (marked handled, so a kit Drawer / Modal /
 *   Dropdown around it stays open). Focus stays in the field while cells are clicked (antd moves it
 *   into its panel, where Escape does nothing).
 * - `allowClear` (default true): the clear icon sends (null, "").
 * - onChange(time, timeString) only when the moment changes.
 * - Range (TimePicker.RangePicker): OK (or Enter) on one end moves to the other unless that end was
 *   already set in this opening; then the range is sent, put in order if the end is before the start
 *   (onChange([start, end], [startString, endString])). Leaving after one end (by mouse, Tab or
 *   Escape) sends the range when the other end has a value, and drops the end otherwise. Clear
 *   sends (null, ["", ""]). Only OK in the footer (as antd).
 * - Form: `disabled` / `size` from antd's Form / ConfigProvider, `status` from the Form.Item.
 *   `getPopupContainer` and antd styling props are accepted and ignored (kit portal).
 */

const BASE_Z_INDEX = 1050;
const FormItemStatusContext = Form.Item.useStatus.Context;

const cx = (...parts) => parts.filter(Boolean).join(" ");
const isNil = (v) => v === null || v === undefined;
const toDayjs = (v) => {
  if (isNil(v) || v === "") return null;
  const d = dayjs.isDayjs(v) ? v : dayjs(v);
  return d.isValid() ? d : null;
};
const sameMoment = (a, b) => (!a && !b) || (!!a && !!b && a.valueOf() === b.valueOf());
const pad = (n, len = 2) => String(n).padStart(len, "0");
const none = () => [];

function useMergedState(propValue, defaultValue) {
  const [inner, setInner] = React.useState(defaultValue);
  return [propValue !== undefined ? propValue : inner, setInner];
}

const ClockIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);
const ClearIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm3.54 12.12-1.42 1.42L12 13.41l-2.12 2.13-1.42-1.42L10.59 12 8.46 9.88l1.42-1.42L12 10.59l2.12-2.13 1.42 1.42L13.41 12l2.13 2.12Z" />
  </svg>
);
const SwapIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

// ---- time rules (antd / rc-picker's useTimeInfo and findValidateTime) ----------------------------
function generateUnits(start, end, step, hide, disabledList, len = 2) {
  const out = [];
  const s = step >= 1 ? step | 0 : 1;
  for (let i = start; i <= end; i += s) {
    const disabled = disabledList.includes(i);
    if (!disabled || !hide) out.push({ value: i, label: pad(i, len), disabled });
  }
  return out;
}

function useTimeRules(props, kind) {
  const {
    format,
    use12Hours,
    hourStep = 1,
    minuteStep = 1,
    secondStep = 1,
    hideDisabledOptions,
    disabledTime,
    disabledHours,
    disabledMinutes,
    disabledSeconds,
  } = props;
  const fmt = format || (use12Hours ? "h:mm:ss a" : "HH:mm:ss");
  const twelve = !!use12Hours || /[aA]/.test(fmt.replace(/\[[^\]]*\]/g, ""));
  const plain = fmt.replace(/\[[^\]]*\]/g, "");
  const show = {
    hour: /[Hh]/.test(plain),
    minute: /m/.test(plain),
    second: /s/.test(plain),
    meridiem: twelve,
  };
  const disabledFor = (date) => {
    const cfg = (typeof disabledTime === "function" ? disabledTime(date, kind) : null) || {};
    return {
      hours: cfg.disabledHours || disabledHours || none,
      minutes: cfg.disabledMinutes || disabledMinutes || none,
      seconds: cfg.disabledSeconds || disabledSeconds || none,
      ms: cfg.disabledMilliseconds || none,
    };
  };
  const unitsFor = (date) => {
    const d = disabledFor(date);
    return {
      hours: generateUnits(0, 23, hourStep, hideDisabledOptions, d.hours() || []),
      minutes: (h) => generateUnits(0, 59, minuteStep, hideDisabledOptions, d.minutes(h) || []),
      seconds: (h, m) => generateUnits(0, 59, secondStep, hideDisabledOptions, d.seconds(h, m) || []),
      ms: (h, m, s) => generateUnits(0, 999, 100, hideDisabledOptions, d.ms(h, m, s) || [], 3),
    };
  };
  // nearest allowed unit at or below each unit's value (the first allowed one if none), hour first
  const validTime = (date, refDate) => {
    const u = unitsFor(refDate || date);
    let next = date;
    const align = (get, set, units) => {
      let v = next[get]();
      const unit = units.find((x) => x.value === v);
      if (!unit || unit.disabled) {
        const enabled = units.filter((x) => !x.disabled);
        const pick = [...enabled].reverse().find((x) => x.value <= v) || enabled[0];
        if (pick) {
          v = pick.value;
          next = next[set](v);
        }
      }
      return v;
    };
    const h = align("hour", "hour", u.hours);
    const m = align("minute", "minute", u.minutes(h));
    const s = align("second", "second", u.seconds(h, m));
    align("millisecond", "millisecond", u.ms(h, m, s));
    return next;
  };
  const isDisabled = (date, refDate) => {
    if (!date) return true;
    const d = disabledFor(refDate || date);
    const h = date.hour();
    const m = date.minute();
    return (d.hours() || []).includes(h) || (d.minutes(h) || []).includes(m) || (d.seconds(h, m) || []).includes(date.second());
  };
  const parse = (text) => {
    if (!text) return null;
    const d = dayjs(text, fmt, true);
    return d.isValid() ? d : null;
  };
  return { fmt, twelve, show, unitsFor, validTime, isDisabled, parse };
}

/** the column panel: one list per unit; cells are clicked by mouse, focus stays in the field */
function TimeColumns({ rules, shown, refDate, onPick }) {
  const u = rules.unitsFor(refDate);
  const base = shown || dayjs().startOf("day");
  const h = base.hour();
  const m = base.minute();
  const isPM = h >= 12;
  const cols = [];
  if (rules.show.hour) {
    const hours = rules.twelve ? u.hours.filter((x) => (x.value >= 12) === isPM) : u.hours;
    cols.push({
      key: "hour",
      label: "Hours",
      cells: hours.map((x) => ({ ...x, label: rules.twelve ? pad(x.value % 12 || 12) : x.label })),
      selected: shown ? h : null,
    });
  }
  if (rules.show.minute) cols.push({ key: "minute", label: "Minutes", cells: u.minutes(h), selected: shown ? m : null });
  if (rules.show.second) cols.push({ key: "second", label: "Seconds", cells: u.seconds(h, m), selected: shown ? base.second() : null });
  if (rules.show.meridiem) {
    const amAll = u.hours.filter((x) => x.value < 12);
    const pmAll = u.hours.filter((x) => x.value >= 12);
    cols.push({
      key: "meridiem",
      label: "AM / PM",
      cells: [
        { value: "am", label: "AM", disabled: amAll.every((x) => x.disabled) },
        { value: "pm", label: "PM", disabled: pmAll.every((x) => x.disabled) },
      ],
      selected: shown ? (isPM ? "pm" : "am") : null,
    });
  }

  const listRefs = React.useRef({});
  const selectedKey = cols.map((c) => String(c.selected)).join("|");
  // the selected cell at the top of each column (as antd), on open and when the selection changes
  // (not on other re-renders, so a column scrolled by the user stays where it is)
  React.useLayoutEffect(() => {
    Object.values(listRefs.current).forEach((ul) => {
      if (!ul) return;
      const sel = ul.querySelector('[aria-selected="true"]');
      if (sel && typeof ul.scrollTo === "function") ul.scrollTo({ top: sel.offsetTop });
      else if (sel) ul.scrollTop = sel.offsetTop;
    });
  }, [selectedKey]);

  return (
    <div className="ps-time__columns">
      {cols.map((col) => (
        <ul
          key={col.key}
          ref={(el) => {
            listRefs.current[col.key] = el;
          }}
          className={cx("ps-time__column", `ps-time__column--${col.key}`)}
          role="listbox"
          aria-label={col.label}
        >
          {col.cells.map((cell) => {
            const selected = col.selected === cell.value;
            return (
              <li
                key={cell.value}
                role="option"
                data-value={cell.value}
                aria-selected={selected}
                aria-disabled={cell.disabled || undefined}
                className={cx("ps-time__cell", selected && "ps-time__cell--selected", cell.disabled && "ps-time__cell--disabled")}
                onClick={() => {
                  if (!cell.disabled) onPick(col.key, cell.value);
                }}
              >
                {cell.label}
              </li>
            );
          })}
        </ul>
      ))}
    </div>
  );
}

/** the next moment after picking `value` in column `key`, from `tmpl` */
const setUnit = (tmpl, key, value) => {
  if (key === "hour") return tmpl.hour(value);
  if (key === "minute") return tmpl.minute(value);
  if (key === "second") return tmpl.second(value);
  const h = tmpl.hour();
  if (value === "am" && h >= 12) return tmpl.hour(h - 12);
  if (value === "pm" && h < 12) return tmpl.hour(h + 12);
  return tmpl;
};

function useFieldEnv(props) {
  const { componentDisabled, componentSize } = ConfigProvider.useConfig();
  const formItem = React.useContext(FormItemStatusContext) || {};
  return {
    disabled: Boolean(props.disabled ?? componentDisabled),
    status: props.status || formItem.status || undefined,
    size: props.size ?? componentSize,
    borderless: props.variant === "borderless" || props.bordered === false,
  };
}

function useOutsideClose(open, refs, onOutside) {
  React.useEffect(() => {
    if (!open) return undefined;
    const onDown = (event) => {
      const t = event.target;
      if (!(t instanceof Node)) return;
      if (refs.some((r) => r.current && r.current.contains(t))) return;
      onOutside();
    };
    document.addEventListener("mousedown", onDown, true);
    return () => document.removeEventListener("mousedown", onDown, true);
  });
}

const splitRest = (rest) => {
  const inputProps = {};
  const rootProps = {};
  Object.keys(rest).forEach((k) => {
    if (k.startsWith("aria-")) inputProps[k] = rest[k];
    else if (k.startsWith("data-") || k === "title") rootProps[k] = rest[k];
  });
  return { inputProps, rootProps };
};

// ---- single -------------------------------------------------------------------------------------
export const TimePicker = React.forwardRef(function TimePicker(props, ref) {
  const {
    value: valueProp,
    defaultValue,
    onChange,
    defaultOpenValue,
    placeholder = "Select time",
    allowClear = true,
    open: openProp,
    defaultOpen,
    onOpenChange,
    showNow = true,
    inputReadOnly,
    suffixIcon,
    popupClassName,
    dropdownClassName,
    popupStyle,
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
    onOk,
    // rules (useTimeRules), read from props
    format,
    use12Hours,
    hourStep,
    minuteStep,
    secondStep,
    hideDisabledOptions,
    disabledTime,
    disabledHours,
    disabledMinutes,
    disabledSeconds,
    // field env (useFieldEnv), read from props
    disabled: _disabled,
    status: _status,
    size: _size,
    variant,
    bordered,
    // accepted and ignored (antd-only)
    getPopupContainer,
    placement,
    locale,
    needConfirm,
    changeOnScroll,
    ...rest
  } = props;
  const rules = useTimeRules(props, undefined);
  const { disabled, status, size, borderless } = useFieldEnv(props);

  const [rawValue, setRawValue] = useMergedState(valueProp, defaultValue);
  const value = toDayjs(rawValue);
  const valueText = value ? value.format(rules.fmt) : "";
  const openBase = toDayjs(defaultOpenValue);

  const [openInner, setOpenInner] = React.useState(!!defaultOpen);
  const open = !disabled && (openProp !== undefined ? !!openProp : openInner);
  const [focused, setFocused] = React.useState(false);
  const [hovered, setHovered] = React.useState(false);
  const [zIndex, setZIndex] = React.useState(BASE_Z_INDEX);
  const [text, setText] = React.useState(null);
  const [draft, setDraft] = React.useState(null);

  const rootRef = React.useRef(null);
  const inputRef = React.useRef(null);
  const popupRef = React.useRef(null);
  const popupId = `ps-time-${React.useId().replace(/:/g, "")}`;

  React.useImperativeHandle(ref, () => ({
    focus: (opts) => inputRef.current && inputRef.current.focus(opts),
    blur: () => inputRef.current && inputRef.current.blur(),
    nativeElement: rootRef.current,
  }));

  const typed = text !== null ? rules.parse(text) : null;
  const typedValid = typed && !rules.isDisabled(typed) ? typed : null;
  const refDate = draft || value || dayjs();
  const shown = typedValid || draft || value || openBase;
  const candidate = typedValid || draft || value;
  const canConfirm = !!candidate && !rules.isDisabled(candidate, refDate);

  const setOpen = (next) => {
    if (disabled && next) return;
    if (next === open) return;
    if (openProp === undefined) setOpenInner(next);
    if (onOpenChange) onOpenChange(next);
  };

  React.useLayoutEffect(() => {
    if (!open) {
      setDraft(null);
      return;
    }
    setZIndex(stackedZIndex(rootRef.current, BASE_Z_INDEX, 50));
  }, [open]);

  useOutsideClose(open, [rootRef, popupRef], () => {
    // a typed time is taken when the field loses focus (blur); a draft is dropped
    setDraft(null);
    setOpen(false);
  });

  const commit = (next) => {
    setText(null);
    setDraft(null);
    if (sameMoment(next, value)) return;
    if (valueProp === undefined) setRawValue(next);
    if (onChange) onChange(next, next ? next.format(rules.fmt) : "");
  };
  const confirm = (next) => {
    if (!next || rules.isDisabled(next, refDate)) return;
    if (onOk) onOk(next);
    commit(next);
    setOpen(false);
  };

  const pickCell = (key, v) => {
    const tmpl = typedValid || draft || value || openBase || dayjs().startOf("day");
    setText(null);
    setDraft(rules.validTime(setUnit(tmpl, key, v), refDate));
  };

  const handleInputChange = (event) => {
    setText(event.target.value);
    setDraft(null);
    if (!open) setOpen(true);
  };

  const handleKeyDown = (event) => {
    if (onKeyDown) onKeyDown(event);
    if (event.defaultPrevented) return;
    const k = event.key;
    if (k === "Enter") {
      if (text !== null && text !== valueText) {
        if (typedValid) confirm(typedValid);
        return;
      }
      setText(null);
      if (open && draft) {
        confirm(draft);
        return;
      }
      // as antd: an open field with nothing chosen stays open
      if (open && !value) return;
      setOpen(!open);
      return;
    }
    if (k === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      setText(null);
      setDraft(null);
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
    setDraft(null);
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

  const hasClear = allowClear && !disabled && !!value;
  const shownText = text !== null ? text : draft ? draft.format(rules.fmt) : valueText;
  const { inputProps, rootProps } = splitRest(rest);

  return (
    <PopperPrimitive.Root>
      <PopperPrimitive.Anchor asChild>
        <div
          {...rootProps}
          ref={rootRef}
          className={cx(
            "ps-date",
            "ps-time",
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
            className="ps-date__input ps-time__input"
            type="text"
            autoComplete="off"
            value={shownText}
            placeholder={placeholder}
            disabled={disabled}
            readOnly={inputReadOnly}
            autoFocus={autoFocus}
            tabIndex={tabIndex}
            size={10}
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
            {suffixIcon !== undefined ? suffixIcon : <ClockIcon />}
          </span>
          {hasClear ? (
            <span
              className={cx("ps-date__clear", "ps-time__clear", hovered && "ps-date__clear--shown")}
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
                    className={cx("ps-time__popup", popupClassName || dropdownClassName)}
                    style={popupStyle}
                    onMouseDown={(e) => e.preventDefault()}
                  >
                    <TimeColumns rules={rules} shown={shown} refDate={refDate} onPick={pickCell} />
                    <div className="ps-time__footer">
                      {showNow ? (
                        <button
                          type="button"
                          className="ps-time__now"
                          onClick={() => confirm(rules.validTime(dayjs(), dayjs()))}
                        >
                          Now
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="ps-time__ok"
                        disabled={!canConfirm}
                        onClick={() => confirm(candidate)}
                      >
                        OK
                      </button>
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

// ---- range --------------------------------------------------------------------------------------
export const RangePicker = React.forwardRef(function RangePicker(props, ref) {
  const {
    value: valueProp,
    defaultValue,
    onChange,
    defaultOpenValue,
    placeholder: placeholderProp,
    allowClear = true,
    open: openProp,
    defaultOpen,
    onOpenChange,
    order = true,
    inputReadOnly,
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
    onOk,
    // rules / env, read from props
    format,
    use12Hours,
    hourStep,
    minuteStep,
    secondStep,
    hideDisabledOptions,
    disabledTime,
    disabledHours,
    disabledMinutes,
    disabledSeconds,
    disabled: _disabled,
    status: _status,
    size: _size,
    variant,
    bordered,
    // accepted and ignored (antd-only)
    getPopupContainer,
    placement,
    locale,
    needConfirm,
    changeOnScroll,
    ...rest
  } = props;
  const startRules = useTimeRules(props, "start");
  const endRules = useTimeRules(props, "end");
  const { disabled, status, size, borderless } = useFieldEnv(props);
  const placeholder = Array.isArray(placeholderProp) ? placeholderProp : ["Start time", "End time"];

  const [rawValue, setRawValue] = useMergedState(valueProp, defaultValue);
  const value = [toDayjs(rawValue && rawValue[0]), toDayjs(rawValue && rawValue[1])];
  const openBase = toDayjs(defaultOpenValue);

  const [openInner, setOpenInner] = React.useState(!!defaultOpen);
  const open = !disabled && (openProp !== undefined ? !!openProp : openInner);
  const [active, setActive] = React.useState(0);
  const [focused, setFocused] = React.useState(false);
  const [hovered, setHovered] = React.useState(false);
  const [zIndex, setZIndex] = React.useState(BASE_Z_INDEX);
  const [texts, setTexts] = React.useState([null, null]);
  const [draft, setDraft] = React.useState(null);
  // ends set (OK / Enter) during this opening
  const [pending, setPending] = React.useState([undefined, undefined]);
  // live copy for the blur and focus-move handlers
  const live = React.useRef({});

  const rootRef = React.useRef(null);
  const popupRef = React.useRef(null);
  const inputRefs = [React.useRef(null), React.useRef(null)];
  const popupId = `ps-time-${React.useId().replace(/:/g, "")}`;

  React.useImperativeHandle(ref, () => ({
    focus: () => inputRefs[0].current && inputRefs[0].current.focus(),
    blur: () => document.activeElement && document.activeElement.blur(),
    nativeElement: rootRef.current,
  }));

  const rules = active === 0 ? startRules : endRules;
  const endValue = (i) => (pending[i] !== undefined ? pending[i] : value[i]);
  const typed = texts[active] !== null ? rules.parse(texts[active]) : null;
  const typedValid = typed && !rules.isDisabled(typed) ? typed : null;
  const refDate = draft || endValue(active) || dayjs();
  const shown = typedValid || draft || endValue(active) || openBase;
  const candidate = typedValid || draft || endValue(active);
  const canConfirm = !!candidate && !rules.isDisabled(candidate, refDate);
  live.current = { pending, texts, value, active, open };

  const setOpen = (next) => {
    if (disabled && next) return;
    if (next === open) return;
    if (openProp === undefined) setOpenInner(next);
    if (onOpenChange) onOpenChange(next);
  };

  const reset = () => {
    setPending([undefined, undefined]);
    setTexts([null, null]);
    setDraft(null);
  };

  React.useLayoutEffect(() => {
    if (!open) {
      reset();
      return;
    }
    setZIndex(stackedZIndex(rootRef.current, BASE_Z_INDEX, 50));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = (s, e) => {
    let next = [s, e];
    if (order && s && e && s.isAfter(e)) next = [e, s];
    const changed = !sameMoment(next[0], value[0]) || !sameMoment(next[1], value[1]);
    reset();
    setOpen(false);
    if (!changed) return;
    if (valueProp === undefined) setRawValue(next);
    if (onChange) onChange(next, [next[0] ? next[0].format(startRules.fmt) : "", next[1] ? next[1].format(endRules.fmt) : ""]);
  };

  /** OK / Enter on the active end */
  const confirmEnd = (next) => {
    if (!next || rules.isDisabled(next, refDate)) return;
    const other = 1 - active;
    const nextPending = [...pending];
    nextPending[active] = next;
    if (onOk) onOk(nextPending);
    if (pending[other] === undefined) {
      // the other end next (antd): focus moves there, the panel stays open
      setPending(nextPending);
      setTexts([null, null]);
      setDraft(null);
      setActive(other);
      if (inputRefs[other].current) inputRefs[other].current.focus();
      return;
    }
    send(nextPending[0], nextPending[1]);
  };

  /** leaving: the range is sent when both ends have a value and one was set in this opening */
  const leave = () => {
    const { pending: p, texts: t, value: v, active: a } = live.current;
    const r = a === 0 ? startRules : endRules;
    const typedNow = t[a] !== null ? r.parse(t[a]) : null;
    const ends = [p[0], p[1]];
    if (typedNow && !r.isDisabled(typedNow)) ends[a] = typedNow;
    const touched = ends.some((x) => x !== undefined);
    const s = ends[0] !== undefined ? ends[0] : v[0];
    const e = ends[1] !== undefined ? ends[1] : v[1];
    if (touched && s && e) send(s, e);
    else {
      reset();
      setOpen(false);
    }
  };

  // leaving by mouse, Tab or Escape (antd): the range is sent when both ends have a value
  useOutsideClose(open, [rootRef, popupRef], leave);

  const pickCell = (key, v) => {
    const tmpl = typedValid || draft || endValue(active) || openBase || dayjs().startOf("day");
    setTexts((prev) => prev.map((x, i) => (i === active ? null : x)));
    setDraft(rules.validTime(setUnit(tmpl, key, v), refDate));
  };

  const handleKeyDown = (i) => (event) => {
    if (rest.onKeyDown) rest.onKeyDown(event);
    if (event.defaultPrevented) return;
    const k = event.key;
    const valueText = endValue(i) ? endValue(i).format(rules.fmt) : "";
    if (k === "Enter") {
      if (texts[i] !== null && texts[i] !== valueText) {
        if (typedValid) confirmEnd(typedValid);
        return;
      }
      if (open && draft) {
        confirmEnd(draft);
        return;
      }
      if (open && !endValue(i)) return;
      setOpen(!open);
      return;
    }
    if (k === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      leave();
    }
  };

  const handleBlur = (event) => {
    const to = event.relatedTarget;
    // focus moving between the two ends, or into the panel, is not leaving
    if (to instanceof Node && ((rootRef.current && rootRef.current.contains(to)) || (popupRef.current && popupRef.current.contains(to)))) return;
    setFocused(false);
    if (live.current.open) leave();
    if (onBlur) onBlur(event);
  };

  const handleRootMouseDown = (event) => {
    if (rest.onMouseDown) rest.onMouseDown(event);
    if (disabled) return;
    const hit = inputRefs.findIndex((r) => r.current === event.target);
    if (hit < 0) event.preventDefault();
    const i = hit >= 0 ? hit : open ? active : 0;
    if (i !== active) {
      setActive(i);
      setDraft(null);
    }
    if (inputRefs[i].current && document.activeElement !== inputRefs[i].current) inputRefs[i].current.focus();
    setOpen(true);
  };

  const handleClear = (event) => {
    event.preventDefault();
    event.stopPropagation();
    reset();
    setOpen(false);
    if (!value[0] && !value[1]) return;
    if (valueProp === undefined) setRawValue(null);
    if (onChange) onChange(null, ["", ""]);
  };

  const hasClear = allowClear && !disabled && !!(value[0] || value[1]);
  const textFor = (i) => {
    if (texts[i] !== null) return texts[i];
    const r = i === 0 ? startRules : endRules;
    if (i === active && draft) return draft.format(r.fmt);
    const v = endValue(i);
    return v ? v.format(r.fmt) : "";
  };
  const { inputProps, rootProps } = splitRest(rest);

  const input = (i) => (
    <input
      {...inputProps}
      ref={inputRefs[i]}
      id={i === 0 ? id : undefined}
      className={cx("ps-date__input", "ps-time__input", open && active === i && "ps-date__input--active")}
      type="text"
      autoComplete="off"
      value={textFor(i)}
      placeholder={placeholder[i]}
      disabled={disabled}
      readOnly={inputReadOnly}
      autoFocus={i === 0 ? autoFocus : undefined}
      size={10}
      role="combobox"
      aria-haspopup="dialog"
      aria-expanded={open && active === i}
      aria-controls={open ? popupId : undefined}
      onChange={(event) => {
        const t = event.target.value;
        setTexts((prev) => prev.map((x, j) => (j === i ? t : x)));
        setDraft(null);
        if (active !== i) setActive(i);
        if (!open) setOpen(true);
      }}
      onKeyDown={handleKeyDown(i)}
      onFocus={(event) => {
        setFocused(true);
        if (active !== i) {
          setActive(i);
          setDraft(null);
        }
        if (onFocus) onFocus(event);
      }}
      onBlur={handleBlur}
    />
  );

  return (
    <PopperPrimitive.Root>
      <PopperPrimitive.Anchor asChild>
        <div
          {...rootProps}
          ref={rootRef}
          className={cx(
            "ps-date",
            "ps-date--range",
            "ps-time",
            "ps-time--range",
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
          {input(0)}
          <span className="ps-date__sep" aria-hidden="true">
            {separator !== undefined ? separator : <SwapIcon />}
          </span>
          {input(1)}
          <span className="ps-date__suffix" aria-hidden="true">
            {suffixIcon !== undefined ? suffixIcon : <ClockIcon />}
          </span>
          {hasClear ? (
            <span
              className={cx("ps-date__clear", "ps-time__clear", hovered && "ps-date__clear--shown")}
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
                    aria-label={placeholder[active]}
                    className={cx("ps-time__popup", "ps-time__popup--range", popupClassName || dropdownClassName)}
                    style={popupStyle}
                    onMouseDown={(e) => e.preventDefault()}
                  >
                    <TimeColumns rules={rules} shown={shown} refDate={refDate} onPick={pickCell} />
                    <div className="ps-time__footer">
                      <button
                        type="button"
                        className="ps-time__ok"
                        disabled={!canConfirm}
                        onClick={() => confirmEnd(candidate)}
                      >
                        OK
                      </button>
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

TimePicker.RangePicker = RangePicker;

export default TimePicker;
