import React from "react";
import { createPortal } from "react-dom";
import * as PopperPrimitive from "@radix-ui/react-popper";
import { ConfigProvider } from "antd";
import { DisabledContext, FormItemStatusContext } from "./form-context";
import { getPortalContainer } from "./lib/portal";
import { stackedZIndex } from "./lib/overlay";

/**
 * Select: drop-in replacement for antd 5's <Select> (Phase 3d), Refined field standard.
 *
 * Behaviour is pinned by src/ui/select.parity.test.jsx, which runs unchanged against antd
 * (SELECT_IMPL=antd) and this component:
 * - Data: `options` [{ value, label, disabled, ...extra }] or `<Select.Option key value disabled>`
 *   children (option data { key, value, children, ...props }, as rc-select builds it).
 * - Value: controlled `value` / uncontrolled `defaultValue`; null or undefined = placeholder; a value
 *   never listed shows the raw value, one whose option has left the list keeps its last label (as
 *   rc-select's cache); values compare with ===. `mode` "multiple" / "tags" use arrays.
 * - onChange(value, option | options) with the option data (a created tag's option is {});
 *   onSelect / onDeselect (tag remove and Backspace, not clear); clear: onChange(undefined, undefined)
 *   single, ([], []) multiple, then onClear(). onChange only when the value changes; onSelect always.
 * - Search: `showSearch` (multiple / tags always). Default filter: case-insensitive substring on
 *   `optionFilterProp` (antd 5 default "value"), `filterOption` false (async) or fn(input, option),
 *   `filterSort` (with or without a search), `notFoundContent`. onSearch(text) on each change; a pick
 *   clears the text without onSearch; leaving the field: single onSearch(""), multiple drops the text,
 *   tags creates a tag from it. `tokenSeparators` (tags) split typed text into tags.
 * - Keyboard: ArrowDown / Up open and move (skipping disabled, wrapping), Enter opens / picks,
 *   Escape closes only the list (marked handled, so a kit Drawer / Modal around it stays open),
 *   Backspace on an empty search removes the last value, Tab leaves.
 * - Mouse: mouse down on the box opens (and closes a non-search single), option click picks; the
 *   input keeps focus throughout.
 * - Form: `disabled` from the kit Form / DisabledContextProvider and `status` from the kit Form.Item
 *   (./form-context), `size` from antd's ConfigProvider; Form.Item
 *   injects value / onChange / id. id, aria-*, autoFocus, tabIndex go on the input; className, style,
 *   data-*, title, mouse handlers on the root. ref: focus(), blur(), nativeElement.
 * - Long lists: over 100 options only the rows in view are rendered (fixed 36px rows), as antd's
 *   virtual list; `virtual={false}` renders every row.
 * - Presentation: placeholder, allowClear, disabled, status, size, variant / bordered={false},
 *   suffixIcon, loading, maxTagCount (a number, or "responsive": as many tags as fit on one line,
 *   then "+ N ...", whose title names the hidden values), classNames.popup.root / popupClassName / dropdownStyle (a
 *   percentage width is a share of the page's width, as antd's page-positioned popup),
 *   popupMatchSelectWidth, open / onDropdownVisibleChange / onOpenChange.
 * Not supported (not used in the app): labelInValue, fieldNames, optionRender / labelRender /
 * tagRender, OptGroup, dropdownRender / popupRender. `getPopupContainer` is
 * ignored: the list portals into the kit container with a z-index above the layer it opens from.
 */

const BASE_Z_INDEX = 1050;
// Long lists render only the rows in view (as antd's virtual list does), so a list of thousands
// of options opens and scrolls as fast as a short one. Rows are a fixed 36px in that mode.
const VIRTUAL_MIN_OPTIONS = 100;
const ROW_HEIGHT = 36;
const LIST_PADDING = 4;
const OVERSCAN = 6;
const cx = (...a) => a.flat().filter(Boolean).join(" ");
const isNil = (v) => v === undefined || v === null;
const asArray = (v) => (Array.isArray(v) ? v : isNil(v) ? [] : [v]);
const toText = (v) => (isNil(v) ? "" : Array.isArray(v) ? v.map(toText).join("") : typeof v === "object" ? "" : String(v));
let uid = 0;

function Option() {
  return null;
}
Option.isSelectOption = true;

// antd's popup is positioned against the page, so a percentage width in dropdownStyle is a share of
// the page's width (e.g. "10%" of 1400px = 140px). The kit's list sits in a popper sized to its
// content, where a percentage would resolve against that content; resolve it to pixels instead.
const PAGE_RELATIVE = ["width", "minWidth", "maxWidth"];
function pageRelativeWidths(style) {
  if (!style || typeof document === "undefined") return style;
  let out = style;
  PAGE_RELATIVE.forEach((k) => {
    const v = style[k];
    if (typeof v === "string" && /^\s*\d+(\.\d+)?%\s*$/.test(v)) {
      if (out === style) out = { ...style };
      out[k] = Math.round((parseFloat(v) / 100) * document.documentElement.clientWidth);
    }
  });
  return out;
}

function childrenToData(children) {
  const out = [];
  React.Children.forEach(children, (node) => {
    if (!React.isValidElement(node)) return;
    if (node.type === React.Fragment) {
      out.push(...childrenToData(node.props.children));
      return;
    }
    const { children: text, value, ...rest } = node.props;
    const key = node.key;
    out.push({ key, value: value !== undefined ? value : key, children: text, ...rest });
  });
  return out;
}

function buildEntries(options, children) {
  if (Array.isArray(options)) {
    return options.filter(Boolean).map((data) => ({
      data,
      value: data.value,
      label: data.label !== undefined ? data.label : data.value,
      disabled: !!data.disabled,
      title: data.title,
    }));
  }
  return childrenToData(children).map((data) => ({
    data,
    value: data.value,
    label: data.children !== undefined ? data.children : data.value,
    disabled: !!data.disabled,
    title: data.title,
  }));
}

function useMergedState(propValue, defaultValue) {
  const [inner, setInner] = React.useState(defaultValue);
  const mounted = React.useRef(false);
  // as rc-util's useMergedState: back to undefined (controlled -> uncontrolled) resets the inner value
  React.useLayoutEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (propValue === undefined) setInner(undefined);
  }, [propValue]);
  return [propValue !== undefined ? propValue : inner, setInner];
}

const ChevronIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m6 9 6 6 6-6" />
  </svg>
);
const ClearIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm3.54 12.12-1.42 1.42L12 13.41l-2.12 2.13-1.42-1.42L10.59 12 8.46 9.88l1.42-1.42L12 10.59l2.12-2.13 1.42 1.42L13.41 12l2.13 2.12Z" />
  </svg>
);
const CheckIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 6 9 17l-5-5" />
  </svg>
);
const TagCloseIcon = () => (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);
const Spinner = () => <span className="ps-select__spinner" aria-hidden="true" />;

const ROOT_PROP = /^(data-|on(Click|DoubleClick|MouseDown|MouseUp|MouseEnter|MouseLeave|PointerDown|PointerEnter|PointerLeave|ContextMenu)$|title$)/;

const SelectBase = React.forwardRef(function Select(props, ref) {
  const {
    options,
    children,
    value: valueProp,
    defaultValue,
    mode,
    onChange,
    onSelect,
    onDeselect,
    onClear,
    onSearch,
    onFocus,
    onBlur,
    onKeyDown,
    onDropdownVisibleChange,
    onOpenChange,
    open: openProp,
    defaultOpen,
    showSearch: showSearchProp,
    filterOption = true,
    filterSort,
    optionFilterProp = "value",
    notFoundContent,
    allowClear,
    placeholder,
    disabled: disabledProp,
    status: statusProp,
    size: sizeProp,
    variant,
    bordered,
    className,
    style,
    suffixIcon,
    loading,
    maxTagCount,
    tokenSeparators,
    popupClassName,
    dropdownClassName,
    classNames: classNamesProp,
    dropdownStyle,
    popupMatchSelectWidth = true,
    dropdownMatchSelectWidth,
    autoFocus,
    tabIndex,
    id,
    // accepted and ignored (antd-only)
    getPopupContainer,
    virtual,
    listHeight = 256,
    autoClearSearchValue,
    menuItemSelectedIcon,
    showArrow,
    ...rest
  } = props;

  const multiple = mode === "multiple" || mode === "tags";
  const tags = mode === "tags";
  const searchable = multiple || !!showSearchProp;

  // ---- form / config context ----------------------------------------------------------------
  const { componentSize } = ConfigProvider.useConfig();
  const componentDisabled = React.useContext(DisabledContext);
  const formItem = React.useContext(FormItemStatusContext) || {};
  const disabled = Boolean(disabledProp ?? componentDisabled);
  const status = statusProp || formItem.status || undefined;
  const size = sizeProp ?? componentSize;
  const borderless = variant === "borderless" || bordered === false;
  // as antd 5.29: classNames.popup.root, else popupClassName / dropdownClassName (a string in
  // classNames.popup is ignored)
  const popupClassNames =
    (classNamesProp && classNamesProp.popup && classNamesProp.popup.root) || popupClassName || dropdownClassName;

  // ---- data ---------------------------------------------------------------------------------
  const entries = React.useMemo(() => buildEntries(options, children), [options, children]);
  const [rawValue, setRawValue] = useMergedState(valueProp, defaultValue);
  const values = multiple ? asArray(rawValue) : isNil(rawValue) ? [] : [rawValue];
  // as antd's value map: when options share a value, the last of them is that value's option (its
  // label is shown, and it is the option passed to onChange / onSelect / onDeselect)
  const findEntry = React.useCallback(
    (v) => {
      for (let i = entries.length - 1; i >= 0; i -= 1) if (entries[i].value === v) return entries[i];
      return undefined;
    },
    [entries],
  );
  // as rc-select's label cache: a selected value keeps the option it was last seen with, so its
  // label still shows after the options change (an async search replacing the list). Only the
  // current values are kept; a value never listed shows as itself.
  const valueCacheRef = React.useRef(new Map());
  const cachedEntry = (v) => findEntry(v) || valueCacheRef.current.get(v);
  {
    const next = new Map();
    values.forEach((v) => {
      const e = cachedEntry(v);
      if (e) next.set(v, e);
    });
    valueCacheRef.current = next;
  }
  const dataOf = (v) => {
    const e = cachedEntry(v);
    return e ? e.data : {};
  };

  const [searchText, setSearchText] = React.useState("");
  const [openInner, setOpenInner] = React.useState(!!defaultOpen);
  const open = !disabled && (openProp !== undefined ? !!openProp : openInner);
  const [activeIndex, setActiveIndex] = React.useState(-1);
  const [focused, setFocused] = React.useState(false);
  const [zIndex, setZIndex] = React.useState(BASE_Z_INDEX);

  const rootRef = React.useRef(null);
  const inputRef = React.useRef(null);
  const listRef = React.useRef(null);
  const [listScrollTop, setListScrollTop] = React.useState(0);
  const pickedRef = React.useRef(false);
  const [listId] = React.useState(() => `ps-select-list-${++uid}`);

  React.useImperativeHandle(ref, () => ({
    focus: (opts) => inputRef.current && inputRef.current.focus(opts),
    blur: () => inputRef.current && inputRef.current.blur(),
    scrollTo: () => {},
    nativeElement: rootRef.current,
  }));

  // ---- visible list -------------------------------------------------------------------------
  const visible = React.useMemo(() => {
    let list = entries;
    if (searchText && filterOption !== false) {
      const upper = searchText.toUpperCase();
      list = list.filter((e) =>
        typeof filterOption === "function"
          ? filterOption(searchText, e.data)
          : toText(e.data[optionFilterProp]).toUpperCase().includes(upper),
      );
    }
    if (typeof filterSort === "function") {
      list = [...list].sort((a, b) => filterSort(a.data, b.data, { searchValue: searchText }));
    }
    if (tags && searchText && !entries.some((e) => toText(e.value) === searchText)) {
      list = [{ data: {}, value: searchText, label: searchText, disabled: false, created: true }, ...list];
    }
    return list;
  }, [entries, searchText, filterOption, filterSort, optionFilterProp, tags]);

  const firstEnabled = (list, from = 0, step = 1) => {
    const n = list.length;
    for (let i = 0; i < n; i += 1) {
      const idx = (((from + step * i) % n) + n) % n;
      if (!list[idx].disabled) return idx;
    }
    return -1;
  };

  const setOpen = (next) => {
    if (disabled && next) return;
    if (next === open) return;
    if (openProp === undefined) setOpenInner(next);
    if (onDropdownVisibleChange) onDropdownVisibleChange(next);
    if (onOpenChange) onOpenChange(next);
    if (next) {
      setZIndex(stackedZIndex(rootRef.current, BASE_Z_INDEX, 50));
      // as rc-select: a single select reopens on its value; otherwise the last active option stays
      if (!multiple && values.length === 1) {
        const selectedIdx = visible.findIndex((e) => e.value === values[0]);
        if (selectedIdx >= 0) setActiveIndex(selectedIdx);
      }
    }
  };

  // as rc-select: the first enabled option becomes active when the list length or the search changes
  React.useEffect(() => {
    setActiveIndex(firstEnabled(visible));
  }, [visible.length, searchText]); // eslint-disable-line react-hooks/exhaustive-deps

  const windowed = virtual !== false && visible.length > VIRTUAL_MIN_OPTIONS;

  // a new list (search, other options) starts at the top
  React.useEffect(() => {
    setListScrollTop(0);
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [visible.length, searchText, open]);

  // scroll the active option into view (keyboard)
  React.useEffect(() => {
    const list = listRef.current;
    if (!open || activeIndex < 0 || !list) return;
    if (windowed) {
      // the row may not be rendered yet: place it from its index
      const top = LIST_PADDING + activeIndex * ROW_HEIGHT;
      const view = list.clientHeight || listHeight;
      let next = list.scrollTop;
      if (top < next + LIST_PADDING) next = top - LIST_PADDING;
      else if (top + ROW_HEIGHT > next + view - LIST_PADDING) next = top + ROW_HEIGHT - view + LIST_PADDING;
      const max = Math.max(0, LIST_PADDING * 2 + visible.length * ROW_HEIGHT - view);
      next = Math.max(0, Math.min(next, max));
      if (next !== list.scrollTop) {
        list.scrollTop = next;
        setListScrollTop(next);
      }
      return;
    }
    const el = list.querySelector(`[data-index="${activeIndex}"]`);
    if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open, windowed]); // eslint-disable-line react-hooks/exhaustive-deps

  // outside pointer down closes (focus leaving closes too, through blur)
  React.useEffect(() => {
    if (!open) return undefined;
    const onDown = (event) => {
      const t = event.target;
      if (!(t instanceof Node)) return;
      if (rootRef.current && rootRef.current.contains(t)) return;
      if (listRef.current && listRef.current.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDown, true);
    return () => document.removeEventListener("mousedown", onDown, true);
  }); // re-bound each render so setOpen sees current state

  // ---- value changes ------------------------------------------------------------------------
  const commit = (nextValues, { optionFor } = {}) => {
    const changed =
      nextValues.length !== values.length || nextValues.some((v, i) => v !== values[i]);
    if (multiple) {
      setRawValue(nextValues);
      if (changed && onChange) {
        onChange(nextValues, nextValues.map((v) => (optionFor && optionFor(v)) || dataOf(v)));
      }
    } else {
      const v = nextValues.length ? nextValues[0] : undefined;
      setRawValue(v);
      if (changed && onChange) {
        onChange(v, isNil(v) ? undefined : (optionFor && optionFor(v)) || dataOf(v));
      }
    }
  };

  const clearSearch = () => setSearchText("");

  const pickEntry = (entry) => {
    if (!entry || entry.disabled) return;
    pickedRef.current = true;
    // the value's option (the last one sharing the value, as antd); a created tag's own data
    const picked = findEntry(entry.value) || entry;
    const data = picked.data;
    // keep its label even if the host replaces the options in the same update (as rc-select)
    valueCacheRef.current.set(entry.value, picked);
    if (multiple) {
      if (values.includes(entry.value)) {
        if (onDeselect) onDeselect(entry.value, data);
        commit(values.filter((v) => v !== entry.value));
      } else {
        const next = [...values, entry.value];
        commit(next, { optionFor: (v) => (v === entry.value ? data : undefined) });
        if (onSelect) onSelect(entry.value, data);
      }
      clearSearch();
    } else {
      commit([entry.value], { optionFor: (v) => (v === entry.value ? data : undefined) });
      if (onSelect) onSelect(entry.value, data);
      clearSearch();
      setOpen(false);
    }
  };

  const removeValue = (v) => {
    if (onDeselect) onDeselect(v, dataOf(v));
    commit(values.filter((x) => x !== v));
  };

  const addTags = (words) => {
    const add = words.filter((w) => w !== "" && !values.includes(w));
    if (!add.length) return;
    const next = [...values, ...add];
    commit(next);
    add.forEach((w) => onSelect && onSelect(w, dataOf(w)));
  };

  // As antd (checked in Chrome): clearing while the list is open closes it when the value that
  // results is empty (undefined / null / [], or uncontrolled); if the parent keeps a value ("",
  // an object, or ignores the change) the list stays open. Focus stays on the input either way.
  const pendingClearRef = React.useRef(false);
  React.useEffect(() => {
    if (!pendingClearRef.current) return;
    pendingClearRef.current = false;
    if (open && values.length === 0) setOpen(false);
  });

  const doClear = () => {
    pendingClearRef.current = true;
    if (multiple) {
      setRawValue([]);
      if (onChange) onChange([], []);
    } else {
      setRawValue(undefined);
      if (onChange) onChange(undefined, undefined);
    }
    clearSearch();
    if (onClear) onClear();
  };

  // ---- input events -------------------------------------------------------------------------
  const handleInputChange = (event) => {
    if (!searchable) return;
    const text = event.target.value;
    if (tags && Array.isArray(tokenSeparators) && tokenSeparators.length && tokenSeparators.some((s) => text.includes(s))) {
      let parts = [text];
      tokenSeparators.forEach((sep) => {
        parts = parts.flatMap((p) => p.split(sep));
      });
      addTags(parts.filter((p) => p !== ""));
      if (searchText !== "" && onSearch) onSearch("");
      clearSearch();
      setOpen(false);
      return;
    }
    if (text !== searchText && onSearch) onSearch(text);
    setSearchText(text);
    if (!open) setOpen(true);
  };

  const move = (step) => {
    if (!visible.length) return;
    const from = activeIndex < 0 ? (step > 0 ? 0 : visible.length - 1) : activeIndex + step;
    setActiveIndex(firstEnabled(visible, from, step));
  };

  const handleKeyDown = (event) => {
    if (onKeyDown) onKeyDown(event);
    if (disabled) return;
    const k = event.key;
    if (k === "ArrowDown" || k === "ArrowUp") {
      event.preventDefault();
      if (!open) setOpen(true);
      else move(k === "ArrowDown" ? 1 : -1);
      return;
    }
    if (k === "Enter") {
      if (!open) {
        event.preventDefault();
        setOpen(true);
        return;
      }
      const entry = visible[activeIndex >= 0 ? activeIndex : firstEnabled(visible)];
      if (entry) {
        event.preventDefault();
        pickEntry(entry);
      }
      return;
    }
    if (k === " " && !searchable && !open) {
      event.preventDefault();
      setOpen(true);
      return;
    }
    if (k === "Escape") {
      if (open) {
        event.preventDefault();
        event.stopPropagation();
        // as antd: with search text, a single or tags select's Escape only clears the search
        // (onSearch("")) and keeps the list open; a multiple select drops the text (no onSearch) and closes
        if (searchText !== "" && (!multiple || tags)) {
          if (onSearch) onSearch("");
          clearSearch();
          return;
        }
        clearSearch();
        setOpen(false);
      }
      return;
    }
    if (k === "Backspace" && multiple && searchText === "" && values.length) {
      removeValue(values[values.length - 1]);
    }
  };

  const handleFocus = (event) => {
    setFocused(true);
    if (onFocus) onFocus(event);
  };

  const handleBlur = (event) => {
    setFocused(false);
    if (searchText) {
      if (tags) {
        const word = searchText.trim();
        if (word) addTags([word]);
      } else if (!multiple && onSearch) {
        onSearch("");
      }
      clearSearch();
    }
    pickedRef.current = false;
    setOpen(false);
    if (onBlur) onBlur(event);
  };

  // ---- mouse --------------------------------------------------------------------------------
  const handleControlMouseDown = (event) => {
    if (rest.onMouseDown) rest.onMouseDown(event);
    // a mousedown from the list (portalled, but a React child of the root) is the list's own
    if (rootRef.current && !rootRef.current.contains(event.target)) return;
    if (disabled) return;
    if (event.target !== inputRef.current) event.preventDefault();
    if (inputRef.current && document.activeElement !== inputRef.current) inputRef.current.focus();
    if (!open) setOpen(true);
    else if (!searchable) setOpen(false);
  };

  // ---- render -------------------------------------------------------------------------------
  const rootProps = {};
  const inputProps = {};
  Object.entries(rest).forEach(([k, v]) => {
    if (k === "onMouseDown") return;
    if (/^aria-/.test(k) || k === "role" || k === "name") inputProps[k] = v;
    else if (ROOT_PROP.test(k)) rootProps[k] = v;
  });

  // maxTagCount="responsive" (antd's rc-overflow): after layout, count the tags that fit on one
  // line beside the search input; if not all do, as many as fit beside the "+ N ..." tag. The
  // count is only display: values and onChange are untouched when the box is resized.
  const responsive = multiple && maxTagCount === "responsive";
  const controlRef = React.useRef(null);
  const restWidthRef = React.useRef(0);
  const [fitCount, setFitCount] = React.useState(null);
  // the box's width, so a resize measures again
  const [controlWidth, setControlWidth] = React.useState(0);
  React.useLayoutEffect(() => {
    const el = controlRef.current;
    if (!responsive || !el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => setControlWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [responsive]);

  const showPlaceholder = values.length === 0 && !searchText && !isNil(placeholder);
  const labelFor = (v) => {
    const e = cachedEntry(v);
    return e ? e.label : toText(v);
  };
  const hasClear = allowClear && !disabled && (values.length > 0 || searchText !== "");
  // what the tags' widths depend on: their labels, the search text, the remove icons, the size
  const measureKey = responsive ? [values.map((v) => toText(labelFor(v)) || toText(v)).join("\u0001"), searchText, disabled, size].join("\u0002") : "";
  React.useLayoutEffect(() => {
    const el = controlRef.current;
    if (!responsive || !el) return;
    const width = el.clientWidth;
    if (!width) {
      setFitCount((c) => (c === null ? c : null));
      return;
    }
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    const outer = (node) => (node ? node.getBoundingClientRect().width + gap : 0);
    const tagWidths = [...el.querySelectorAll(":scope > .ps-select__tag[data-tag-index]")].map(outer);
    // the widest "+ N ..." seen, so the count does not flip as N gains a digit (as rc-overflow)
    restWidthRef.current = Math.max(restWidthRef.current, outer(el.querySelector(":scope > .ps-select__tag--rest")));
    const restWidth = restWidthRef.current;
    let total = outer(el.querySelector(":scope > .ps-select__search"));
    const n = tagWidths.length;
    let count = n;
    for (let i = 0; i < n; i += 1) {
      total += tagWidths[i];
      if ((n === 1 && total <= width) || (i === n - 2 && total + tagWidths[n - 1] <= width)) {
        count = n;
        break;
      }
      if (total + restWidth > width) {
        count = i;
        break;
      }
    }
    setFitCount((c) => (c === count ? c : count));
  }, [responsive, controlWidth, measureKey]);


  let tagNodes = null;
  if (multiple) {
    // maxTagCount="responsive": every tag is rendered so it can be measured; those that don't fit
    // on the line are taken out of the flow and hidden (as antd's rc-overflow does), and fitCount
    // (measured after layout, below) says how many show. Before the first measurement, or with no
    // layout (jsdom), all show.
    const limit = typeof maxTagCount === "number" ? maxTagCount : responsive && fitCount !== null ? fitCount : values.length;
    const shown = responsive ? values : values.slice(0, limit);
    tagNodes = shown.map((v, i) => (
      <span
        key={`${toText(v)}-${i}`}
        className={cx("ps-select__tag", responsive && i >= limit && "ps-select__tag--measure")}
        data-tag-index={responsive ? i : undefined}
        aria-hidden={responsive && i >= limit ? true : undefined}
        title={typeof labelFor(v) === "string" ? labelFor(v) : undefined}
      >
        <span className="ps-select__tag-text">{labelFor(v)}</span>
        {!disabled ? (
          <span
            className="ps-select__tag-remove"
            role="button"
            aria-label="Remove"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={(e) => {
              e.stopPropagation();
              removeValue(v);
            }}
          >
            <TagCloseIcon />
          </span>
        ) : null}
      </span>
    ));
    const omitted = values.slice(limit);
    if (omitted.length || responsive) {
      // The values not shown are named in the "+ N ..." tag's title and accessible name (antd's
      // title is only "+ N ..."), so a hidden selection can still be read; they stay selected,
      // marked in the open list, and Backspace removes the last of them, as in antd. In responsive
      // mode with nothing omitted, the tag is still rendered hidden, to measure its width.
      const hiddenLabels = omitted.map((v) => toText(labelFor(v)) || toText(v)).join(", ");
      tagNodes.push(
        <span
          key="ps-rest"
          className={cx("ps-select__tag ps-select__tag--rest", !omitted.length && "ps-select__tag--measure")}
          aria-hidden={omitted.length ? undefined : true}
          title={omitted.length ? hiddenLabels : undefined}
          aria-label={omitted.length ? `${omitted.length} more selected: ${hiddenLabels}` : undefined}
          role={omitted.length ? "img" : undefined}
        >
          <span className="ps-select__tag-text">{`+ ${Math.max(1, omitted.length)} ...`}</span>
        </span>,
      );
    }
  }

  const singleValue = !multiple && values.length ? labelFor(values[0]) : null;
  const activeEntry = open && activeIndex >= 0 ? visible[activeIndex] : null;
  const popupWidthMatch = dropdownMatchSelectWidth !== undefined ? dropdownMatchSelectWidth : popupMatchSelectWidth;
  const popupStyle = {
    zIndex,
    ...(popupWidthMatch === true
      ? { width: "var(--radix-popper-anchor-width)" }
      : typeof popupWidthMatch === "number"
        ? { width: popupWidthMatch }
        : { minWidth: "var(--radix-popper-anchor-width)" }),
  };
  const emptyContent = notFoundContent === undefined ? <span className="ps-select__empty-default">No data</span> : notFoundContent;
  const showPopup = open && (visible.length > 0 || notFoundContent !== null);

  const suffix = loading ? (
    <Spinner />
  ) : suffixIcon !== undefined ? (
    suffixIcon
  ) : (
    <ChevronIcon />
  );

  return (
    <PopperPrimitive.Root>
      <PopperPrimitive.Anchor asChild>
        <div
          {...rootProps}
          ref={rootRef}
          className={cx(
            "ps-select",
            multiple ? "ps-select--multiple" : "ps-select--single",
            searchable && "ps-select--searchable",
            open && "ps-select--open",
            focused && "ps-select--focused",
            disabled && "ps-select--disabled",
            borderless && "ps-select--borderless",
            variant === "filled" && "ps-select--filled",
            size === "small" && "ps-select--sm",
            size === "large" && "ps-select--lg",
            (status === "error" || status === "warning") && `ps-select--${status}`,
            hasClear && "ps-select--has-clear",
            responsive && "ps-select--responsive",
            className,
          )}
          style={style}
          onMouseDown={handleControlMouseDown}
        >
          <div className="ps-select__control" ref={controlRef}>
            {multiple ? tagNodes : null}
            <span className={cx("ps-select__search", multiple && "ps-select__search--inline")}>
              {/* An <input> is focusable without a tabindex; the rule can't see that through the props spread. */}
              {/* eslint-disable-next-line jsx-a11y/aria-activedescendant-has-tabindex */}
              <input
                {...inputProps}
                ref={inputRef}
                id={id}
                className={cx("ps-select__input", responsive && !searchText && "ps-select__input--empty")}
                type="search"
                role="combobox"
                aria-expanded={open}
                aria-haspopup="listbox"
                aria-controls={open ? listId : undefined}
                aria-owns={open ? listId : undefined}
                aria-autocomplete="list"
                aria-activedescendant={activeEntry ? `${listId}-${activeIndex}` : undefined}
                autoComplete="off"
                autoFocus={autoFocus}
                tabIndex={tabIndex}
                readOnly={!searchable}
                disabled={disabled}
                value={searchText}
                size={multiple ? Math.max(1, searchText.length + 1) : undefined}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                onFocus={handleFocus}
                onBlur={handleBlur}
              />
            </span>
            {!multiple && singleValue !== null && !searchText ? (
              <span className={cx("ps-select__value", open && searchable && "ps-select__value--faded")} title={typeof singleValue === "string" ? singleValue : undefined}>
                {singleValue}
              </span>
            ) : null}
            {showPlaceholder ? <span className="ps-select__placeholder">{placeholder}</span> : null}
          </div>
          {suffix !== null ? <span className="ps-select__arrow">{suffix}</span> : null}
          {hasClear ? (
            <span
              className="ps-select__clear"
              role="button"
              aria-label="Clear"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                doClear();
              }}
            >
              <ClearIcon />
            </span>
          ) : null}
          {/* The list is portalled in the DOM but stays inside the root in the React tree, as
              antd's does: events from it pass the root's own handlers (e.g. an onClick that
              stops propagation) on their way to the host. */}
          {showPopup
            ? createPortal(
                <PopperPrimitive.Content
                  side="bottom"
                  align="start"
                  sideOffset={4}
                  collisionPadding={8}
                  avoidCollisions
                  className="ps-select__popper"
                  style={{ zIndex }}
                >
                  <div
                    ref={listRef}
                    id={listId}
                    role="listbox"
                    aria-multiselectable={multiple || undefined}
                    className={cx("ps-select__popup", popupClassNames)}
                    style={{ ...popupStyle, maxHeight: listHeight, ...pageRelativeWidths(dropdownStyle) }}
                    onMouseDown={(e) => e.preventDefault()}
                    onScroll={windowed ? (e) => setListScrollTop(e.currentTarget.scrollTop) : undefined}
                  >
                    {visible.length ? (
                      windowRows(visible, windowed, listScrollTop, listHeight, (entry, index) => {
                        const selected = values.includes(entry.value) && !entry.created;
                        return (
                          <div
                            key={`${toText(entry.value)}-${index}`}
                            id={`${listId}-${index}`}
                            data-index={index}
                            style={windowed ? { height: ROW_HEIGHT } : undefined}
                            role="option"
                            aria-selected={selected}
                            aria-disabled={entry.disabled || undefined}
                            title={entry.title !== undefined ? entry.title : typeof entry.label === "string" ? entry.label : undefined}
                            className={cx(
                              "ps-select__option",
                              index === activeIndex && "ps-select__option--active",
                              selected && "ps-select__option--selected",
                              entry.disabled && "ps-select__option--disabled",
                            )}
                            onMouseMove={() => {
                              if (!entry.disabled && index !== activeIndex) setActiveIndex(index);
                            }}
                            onClick={() => pickEntry(entry)}
                          >
                            <span className="ps-select__option-label">{entry.label}</span>
                            {multiple && selected ? (
                              <span className="ps-select__option-check">
                                <CheckIcon />
                              </span>
                            ) : null}
                          </div>
                        );
                      })
                    ) : (
                      <div className="ps-select__empty">{emptyContent}</div>
                    )}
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

// All rows, or (windowed) the rows in view plus OVERSCAN either side between two spacers that
// keep the list's full scroll height. Indexes stay the list indexes (ids, keyboard, data-index).
function windowRows(entries, windowed, scrollTop, listHeight, renderRow) {
  if (!windowed) return entries.map(renderRow);
  const inView = Math.ceil(listHeight / ROW_HEIGHT);
  const start = Math.max(0, Math.floor((scrollTop - LIST_PADDING) / ROW_HEIGHT) - OVERSCAN);
  const end = Math.min(entries.length, start + inView + 2 * OVERSCAN);
  const rows = [];
  for (let i = start; i < end; i += 1) rows.push(renderRow(entries[i], i));
  return [
    <div key="__before" aria-hidden="true" style={{ height: start * ROW_HEIGHT }} />,
    ...rows,
    <div key="__after" aria-hidden="true" style={{ height: (entries.length - end) * ROW_HEIGHT }} />,
  ];
}

const Select = SelectBase;
Select.Option = Option;
Select.displayName = "Select";

export { Select, Option };
export default Select;
