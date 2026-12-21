import React from "react";
import dayjs from "dayjs";

/**
 * The time rules and the column panel shared by the kit TimePicker (src/ui/time-picker.jsx, Phase
 * 3e-3) and the kit DatePicker with `showTime` (src/ui/date-picker.jsx, Phase 3e-4b): one scrolling
 * column per unit (styles in time-picker.css). Its own module, so a test that swaps the TimePicker
 * for antd's leaves the DatePicker whole.
 */

const cx = (...parts) => parts.filter(Boolean).join(" ");
const pad = (n, len = 2) => String(n).padStart(len, "0");
const none = () => [];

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

export function useTimeRules(props, kind) {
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
export function TimeColumns({ rules, shown, refDate, onPick }) {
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
export const setUnit = (tmpl, key, value) => {
  if (key === "hour") return tmpl.hour(value);
  if (key === "minute") return tmpl.minute(value);
  if (key === "second") return tmpl.second(value);
  const h = tmpl.hour();
  if (value === "am" && h >= 12) return tmpl.hour(h - 12);
  if (value === "pm" && h < 12) return tmpl.hour(h + 12);
  return tmpl;
};
