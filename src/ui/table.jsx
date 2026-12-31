/**
 * Table with Ant Design 5's API (Phase 4b), drawn to the Refined Enterprise standard at the Compact
 * Productivity density (32px rows, 13px text, 30px controls): the root carries
 * data-ps-density="compact". Plain classes (src/ui/styles/table.css), every colour a --ps-* token,
 * so it works inside and outside `.ps-ui`. Header checkboxes, row checkboxes, radios and the size
 * changer are the kit's own (Checkbox, Radio, Pagination).
 *
 * Behaviour is pinned by src/ui/table.parity.test.jsx, which runs unchanged against antd
 * (TABLE_IMPL=antd) and this component. Kept from antd 5.29 / rc-table:
 * - columns: title (node or function), dataIndex (string or path array; none = the record), key,
 *   render(value, record, index), width, align, ellipsis (cell title for string / number values),
 *   className, fixed ("left" / "right" / true), hidden, onCell(record, index) and
 *   onHeaderCell(column) props (colSpan / rowSpan 0 hides the cell).
 * - rowKey: a field name (default "key") or a function (record, index); data-row-key on each row.
 * - Sorting: sorter (function, { compare } or true for server-side), compare(a, b, sortOrder),
 *   multi-column sorting with sorter.multiple (antd's priority: the higher number sorts first;
 *   clicking a multiple column keeps the other multiple sorts, a column without it replaces them;
 *   onChange then gets an array of sorters; Phase 4c, TableComponent),
 *   sortDirections (column or table, default ["ascend", "descend"]), defaultSortOrder, controlled
 *   sortOrder (any column carrying the key makes sorting controlled; the first active one wins),
 *   header click or Enter cycles the order, aria-sort, sort tooltip texts as antd's en_US.
 * - Filters: filters [{ text, value, children }], onFilter(value, record) with the filter's own
 *   value type, filterMultiple, filterSearch (true or a function), filteredValue (controlled) /
 *   defaultFilteredValue, filterDropdown (node or function with setSelectedKeys / selectedKeys /
 *   confirm / clearFilters / close / filters / visible), filterIcon, filtered, filterOnClose (close
 *   applies the choice), Reset (disabled with nothing chosen) and OK; onFilterDropdownOpenChange /
 *   filterDropdownProps.onOpenChange.
 * - onChange(pagination, filters, sorter, { action, currentDataSource }): a filter change goes back
 *   to page 1 (and calls pagination.onChange(1, pageSize)); a sort change keeps the page; with
 *   `scroll` the body scrolls to the top on every change (scroll.scrollToFirstRowOnChange: false
 *   turns it off); Enter / clicks inside a filter panel do not reach the header. The sorter is { column, order, field, columnKey } (an empty sort keeps the last
 *   column's field shape with undefined values, as antd); filters map each filter column's key to
 *   its values (in the filters' order) or null; pagination is {} when `pagination={false}`.
 * - rowSelection: type checkbox / radio, selectedRowKeys (controlled) / defaultSelectedRowKeys,
 *   onChange(keys, rows, { type: "single" | "all" | "multiple" }) (keys missing from the data are
 *   dropped), onSelect(record, selected, rows, event), onSelectAll(selected, rows, changeRows),
 *   shift-click range selection with onSelectMultiple(selected, rows, changeRows),
 *   getCheckboxProps(record) (disabled rows are left out of select-all), hideSelectAll,
 *   columnWidth, columnTitle, fixed, renderCell; a checkbox click does not reach onRow's onClick.
 * - expandable: expandedRowRender(record, index, indent, expanded), rowExpandable,
 *   expandedRowKeys (controlled) / defaultExpandedRowKeys / defaultExpandAllRows, onExpand(expanded,
 *   record), onExpandedRowsChange(keys), expandRowByClick, showExpandColumn, columnWidth,
 *   columnTitle, expandIcon({ expanded, onExpand, record, expandable }); the expand column comes
 *   before the selection column, as antd.
 * - pagination: false, or antd's object (current, pageSize, total, defaultCurrent, defaultPageSize,
 *   onChange, showSizeChanger, showTotal, ...); default 10 rows a page, the page clamped to the last
 *   one; rendered with the kit Pagination (small for "small" / "middle" tables).
 * - loading (boolean or { spinning }), locale.emptyText (default "No data"), summary(pageData) with
 *   Table.Summary / Table.Summary.Row / Table.Summary.Cell (index, colSpan, rowSpan, align),
 *   rowClassName (string or function), onRow(record, index), bordered, size, tableLayout,
 *   scroll { x, y }, sticky (true or { offsetHeader }), showHeader, title / footer (functions of the
 *   page data), components { header: { cell }, body: { row, cell } }, className / style / id.
 *
 * Differences, deliberate (Refined Enterprise / one table element):
 * - One <table> in one scroll container instead of antd's separate header and body tables: with
 *   scroll.y the header is sticky inside the container, and scroll.y caps header + body (antd: the
 *   body only). For antd's height pass `calc(<y>px + var(--ps-table-head-h, 0px))`: the container
 *   carries the header's measured height in that variable. sticky without scroll.y sticks to the page
 *   only when the table does not scroll horizontally (a horizontal scroll container stops it).
 * - Fixed columns are position: sticky with offsets measured from the header cells.
 * - Row checkboxes carry aria-label "Select row"; the loading overlay is role="status".
 * Not supported (not used in the app): column groups (children), tree data (`children` rows),
 * rowSelection.selections / checkStrictly: false / preserveSelectedRowKeys,
 * filterMode "tree", virtual.
 */
import React from "react";
import { LuChevronDown, LuChevronRight, LuChevronUp, LuFilter, LuLoaderCircle, LuSearch } from "react-icons/lu";
import { Checkbox } from "./checkbox";
import { Radio } from "./radio";
import { Pagination } from "./pagination";
import { Dropdown } from "./dropdown";
import { Tooltip } from "./tooltip";
import "./styles/table.css";

const cx = (...a) => a.filter(Boolean).join(" ");
const ASCEND = "ascend";
const DESCEND = "descend";
const DEFAULT_SORT_DIRECTIONS = [ASCEND, DESCEND];
const DEFAULT_PAGE_SIZE = 10;
const LOCALE = {
  filterConfirm: "OK",
  filterReset: "Reset",
  filterEmptyText: "No filters",
  filterSearchPlaceholder: "Search in filters",
  emptyText: "No data",
  expand: "Expand row",
  collapse: "Collapse row",
  triggerDesc: "Click to sort descending",
  triggerAsc: "Click to sort ascending",
  cancelSort: "Click to cancel sorting",
};

// ---------------------------------------------------------------- helpers (antd's table/util)

export function getColumnKey(column, defaultKey) {
  if ("key" in column && column.key !== undefined && column.key !== null) return column.key;
  if (column.dataIndex) return Array.isArray(column.dataIndex) ? column.dataIndex.join(".") : column.dataIndex;
  return defaultKey;
}
function getPathValue(record, dataIndex) {
  if (dataIndex === null || dataIndex === undefined || dataIndex === "") return record;
  const path = Array.isArray(dataIndex) ? dataIndex : [dataIndex];
  if (!path.length) return record;
  let current = record;
  for (let i = 0; i < path.length; i += 1) {
    if (current === null || current === undefined) return undefined;
    current = current[path[i]];
  }
  return current;
}
function renderTitle(title, props) {
  return typeof title === "function" ? title(props) : title;
}
function safeTitleText(title, props) {
  const res = renderTitle(title, props);
  if (Object.prototype.toString.call(res) === "[object Object]") return "";
  return res;
}
function flattenKeys(filters) {
  let keys = [];
  (filters || []).forEach(({ value, children }) => {
    keys.push(value);
    if (children) keys = keys.concat(flattenKeys(children));
  });
  return keys;
}
function sameKeys(a, b) {
  const x = a || [];
  const y = b || [];
  if (a == null && b == null) return true;
  if ((a == null) !== (b == null)) return false;
  return x.length === y.length && x.every((v, i) => v === y[i]);
}
function getSortFunction(sorter) {
  if (typeof sorter === "function") return sorter;
  if (sorter && typeof sorter === "object" && sorter.compare) return sorter.compare;
  return false;
}
function nextSortDirection(directions, current) {
  if (!current) return directions[0];
  return directions[directions.indexOf(current) + 1];
}
function searchMatched(searchValue, text) {
  if (typeof text === "string" || typeof text === "number") {
    return text.toString().toLowerCase().includes(searchValue.trim().toLowerCase());
  }
  return false;
}
const isFn = (v) => typeof v === "function";

// ---------------------------------------------------------------- sort and filter states

// antd: a number when the sorter is { multiple: n }, else false
function getMultiplePriority(column) {
  if (column.sorter && typeof column.sorter === "object" && typeof column.sorter.multiple === "number") return column.sorter.multiple;
  return false;
}
function collectSortStates(columns, init) {
  const states = [];
  columns.forEach((column, index) => {
    if (!column.sorter) return;
    const key = getColumnKey(column, String(index));
    const multiplePriority = getMultiplePriority(column);
    if ("sortOrder" in column) states.push({ column, key, multiplePriority, sortOrder: column.sortOrder });
    else if (init && column.defaultSortOrder) states.push({ column, key, multiplePriority, sortOrder: column.defaultSortOrder });
  });
  return states;
}
function stateToInfo({ column, sortOrder }) {
  return { column, order: sortOrder, field: column.dataIndex, columnKey: column.key };
}
function generateSorterInfo(states) {
  const active = states.filter(({ sortOrder }) => sortOrder).map(stateToInfo);
  if (active.length === 0 && states.length) {
    return { ...stateToInfo(states[states.length - 1]), column: undefined, order: undefined, field: undefined, columnKey: undefined };
  }
  if (active.length <= 1) return active[0] || {};
  return active;
}
function sortData(data, states) {
  // the higher multiple first (antd getSortData; false counts as 0, the sort is stable)
  const prio = (st) => Number(st.multiplePriority ?? false);
  const running = states
    .slice()
    .sort((a, b) => prio(b) - prio(a))
    .filter(({ column, sortOrder }) => getSortFunction(column.sorter) && sortOrder);
  const copy = data.slice();
  if (!running.length) return copy;
  return copy.sort((a, b) => {
    for (let i = 0; i < running.length; i += 1) {
      const { column, sortOrder } = running[i];
      const result = getSortFunction(column.sorter)(a, b, sortOrder);
      if (result !== 0) return sortOrder === ASCEND ? result : -result;
    }
    return 0;
  });
}
function collectFilterStates(columns, init) {
  const states = [];
  columns.forEach((column, index) => {
    const hasDropdown = column.filterDropdown !== undefined;
    if (!(column.filters || hasDropdown || "onFilter" in column)) return;
    const key = getColumnKey(column, String(index));
    if ("filteredValue" in column) {
      let keys = column.filteredValue;
      if (!hasDropdown) keys = keys?.map(String) ?? keys;
      states.push({ column, key, filteredKeys: keys, forceFiltered: column.filtered });
    } else {
      states.push({
        column,
        key,
        filteredKeys: init && column.defaultFilteredValue ? column.defaultFilteredValue : undefined,
        forceFiltered: column.filtered,
      });
    }
  });
  return states;
}
function generateFilterInfo(states) {
  const out = {};
  states.forEach(({ key, filteredKeys, column }) => {
    if (column.filterDropdown) out[key] = filteredKeys || null;
    else if (Array.isArray(filteredKeys)) {
      out[key] = flattenKeys(column.filters).filter((k) => filteredKeys.includes(String(k)));
    } else out[key] = null;
  });
  return out;
}
function filterData(data, states) {
  return states.reduce((current, { column: { onFilter, filters }, filteredKeys }) => {
    if (!(onFilter && filteredKeys && filteredKeys.length)) return current;
    const keys = flattenKeys(filters);
    return current
      .map((record) => ({ ...record }))
      .filter((record) =>
        filteredKeys.some((key) => {
          const i = keys.findIndex((k) => String(k) === String(key));
          return onFilter(i !== -1 ? keys[i] : key, record);
        })
      );
  }, data);
}

// ---------------------------------------------------------------- filter dropdown

function FilterDropdown({ column, columnKey, filterState, triggerFilter, children }) {
  const { filterMultiple = true, filterSearch = false, filterOnClose = true, filterDropdownProps = {} } = column;
  const [visible, setVisible] = React.useState(false);
  const filtered = !!(filterState && (filterState.filteredKeys?.length || filterState.forceFiltered));
  const propKeys = filterState?.filteredKeys;
  const keysRef = React.useRef(propKeys || []);
  const [, force] = React.useReducer((n) => n + 1, 0);
  const getKeys = () => keysRef.current;
  const setKeys = (keys) => {
    keysRef.current = keys || [];
    force();
  };
  const [searchValue, setSearchValue] = React.useState("");

  const triggerVisible = (next) => {
    setVisible(next);
    filterDropdownProps.onOpenChange?.(next);
    column.onFilterDropdownOpenChange?.(next);
    column.onFilterDropdownVisibleChange?.(next);
  };
  const mergedVisible = filterDropdownProps.open ?? column.filterDropdownOpen ?? column.filterDropdownVisible ?? visible;

  React.useEffect(() => {
    if (visible) setKeys(propKeys || []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propKeys]);
  React.useEffect(() => {
    if (!visible) setSearchValue("");
  }, [visible]);

  const internalTrigger = (keys) => {
    const merged = keys?.length ? keys : null;
    if (merged === null && (!filterState || !filterState.filteredKeys)) return;
    if (sameKeys(merged, filterState?.filteredKeys)) return;
    triggerFilter({ column, key: columnKey, filteredKeys: merged });
  };
  const onConfirm = () => {
    triggerVisible(false);
    internalTrigger(getKeys());
  };
  const onReset = ({ confirm, closeDropdown } = { confirm: false, closeDropdown: false }) => {
    if (confirm) internalTrigger([]);
    if (closeDropdown) triggerVisible(false);
    setSearchValue("");
    if (column.filterResetToDefaultFilteredValue) setKeys((column.defaultFilteredValue || []).map(String));
    else setKeys([]);
  };
  const doFilter = ({ closeDropdown } = { closeDropdown: true }) => {
    if (closeDropdown) triggerVisible(false);
    internalTrigger(getKeys());
  };
  const onOpenChange = (next, info) => {
    if (info && info.source && info.source !== "trigger") return;
    if (next && propKeys !== undefined) setKeys(propKeys || []);
    triggerVisible(next);
    if (!next && !column.filterDropdown && filterOnClose) {
      internalTrigger(getKeys());
    }
  };

  let content;
  if (typeof column.filterDropdown === "function") {
    content = column.filterDropdown({
      prefixCls: "ps-table-filter-custom",
      setSelectedKeys: (keys) => setKeys(keys),
      selectedKeys: getKeys(),
      confirm: doFilter,
      clearFilters: onReset,
      filters: column.filters,
      visible: mergedVisible,
      close: () => triggerVisible(false),
    });
  } else if (column.filterDropdown) {
    content = column.filterDropdown;
  } else {
    const selected = getKeys() || [];
    const items = (column.filters || [])
      .map((filter, index) => {
        const key = filter.value !== undefined ? String(filter.value) : String(index);
        if (searchValue.trim()) {
          const match = isFn(filterSearch)
            ? filterSearch(searchValue, filter)
            : filterSearch
              ? searchMatched(searchValue, filter.text)
              : true;
          if (!match) return null;
        }
        return { key, text: filter.text };
      })
      .filter(Boolean);
    const toggle = (key) => {
      if (!filterMultiple) setKeys([key]);
      else setKeys(selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key]);
    };
    const Choice = filterMultiple ? Checkbox : Radio;
    content = (
      <>
        {filterSearch ? (
          <div className="ps-table-filter__search">
            <LuSearch aria-hidden="true" />
            <input
              type="text"
              placeholder={LOCALE.filterSearchPlaceholder}
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              aria-label={LOCALE.filterSearchPlaceholder}
            />
          </div>
        ) : null}
        {(column.filters || []).length === 0 || items.length === 0 ? (
          <div className="ps-table-filter__empty">{LOCALE.filterEmptyText}</div>
        ) : (
          <ul className="ps-table-filter__list" role="menu">
            {items.map(({ key, text }) => {
              const checked = selected.includes(key);
              return (
                <li
                  key={key}
                  role={filterMultiple ? "menuitemcheckbox" : "menuitemradio"}
                  aria-checked={checked}
                  tabIndex={-1}
                  className={cx("ps-table-filter__item", checked && "is-selected")}
                  onClick={(e) => {
                    e.preventDefault();
                    toggle(key);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggle(key);
                    }
                  }}
                >
                  <Choice checked={checked} tabIndex={-1} onClick={(e) => e.preventDefault()} />
                  <span className="ps-table-filter__text">{text}</span>
                </li>
              );
            })}
          </ul>
        )}
        <div className="ps-table-filter__btns">
          <button type="button" className="ps-table-filter__reset" disabled={column.filterResetToDefaultFilteredValue ? sameKeys((column.defaultFilteredValue || []).map(String), selected) : selected.length === 0} onClick={() => onReset()}>
            {LOCALE.filterReset}
          </button>
          <button type="button" className="ps-table-filter__ok" onClick={onConfirm}>
            {LOCALE.filterConfirm}
          </button>
        </div>
      </>
    );
  }

  let icon;
  if (isFn(column.filterIcon)) icon = column.filterIcon(filtered);
  else if (column.filterIcon) icon = column.filterIcon;
  else icon = <LuFilter aria-hidden="true" />;

  return (
    <div className="ps-table__filter-column">
      <span className="ps-table__filter-title">{children}</span>
      <Dropdown
        trigger={["click"]}
        open={mergedVisible}
        onOpenChange={onOpenChange}
        placement="bottomRight"
        popupRender={() => (
          <div
            className="ps-table-filter"
            data-ps-density="compact"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.keyCode === 13) e.stopPropagation();
            }}
          >
            {content}
          </div>
        )}
      >
        <span
          role="button"
          tabIndex={-1}
          aria-label="Filter"
          className={cx("ps-table__filter-trigger", filtered && "is-active")}
          onClick={(e) => e.stopPropagation()}
        >
          {icon}
        </span>
      </Dropdown>
    </div>
  );
}

// ---------------------------------------------------------------- summary

const SummaryContext = React.createContext({ columnCount: 0 });
function Summary({ children }) {
  return <>{children}</>;
}
function SummaryRow({ children, className, style, ...rest }) {
  return (
    <tr className={cx("ps-table__summary-row", className)} style={style} {...rest}>
      {children}
    </tr>
  );
}
function SummaryCell({ children, className, style, colSpan, rowSpan, align, index, ...rest }) {
  return (
    <td
      className={cx("ps-table__cell", "ps-table__summary-cell", className)}
      colSpan={colSpan}
      rowSpan={rowSpan}
      style={{ ...(align ? { textAlign: align } : null), ...style }}
      {...rest}
    >
      {children}
    </td>
  );
}
Summary.Row = SummaryRow;
Summary.Cell = SummaryCell;

// ---------------------------------------------------------------- table

const SELECTION_KEY = "__ps_selection__";
const EXPAND_KEY = "__ps_expand__";

function useMergedState(controlled, initial) {
  const [inner, setInner] = React.useState(initial);
  const isControlled = controlled !== undefined;
  return [isControlled ? controlled : inner, setInner, isControlled];
}

function toCssSize(v) {
  if (v === undefined || v === null || v === "") return undefined;
  return typeof v === "number" ? `${v}px` : v;
}

function TableInner(props, ref) {
  const {
    columns: rawColumns = [],
    dataSource,
    rowKey = "key",
    loading = false,
    rowSelection,
    pagination,
    onChange,
    expandable,
    summary,
    locale,
    rowClassName,
    onRow,
    bordered = false,
    size = "large",
    tableLayout,
    scroll,
    sticky,
    showHeader = true,
    title,
    footer,
    components,
    sortDirections: tableSortDirections = DEFAULT_SORT_DIRECTIONS,
    showSorterTooltip = { target: "full-header" },
    className,
    rootClassName,
    style,
    id,
    "data-testid": testId,
  } = props;

  const rawData = React.useMemo(() => (Array.isArray(dataSource) ? dataSource : []), [dataSource]);
  const columns = React.useMemo(() => (rawColumns || []).filter((c) => c && !c.hidden), [rawColumns]);
  const getRowKey = React.useMemo(() => (isFn(rowKey) ? rowKey : (record) => record?.[rowKey]), [rowKey]);
  const keyOf = React.useCallback((record, index) => {
    const k = getRowKey(record, index);
    return k === undefined || k === null ? index : k;
  }, [getRowKey]);

  // ---- sort states (antd useSorter)
  const [sortStates, setSortStates] = React.useState(() => collectSortStates(columns, true));
  const mergedSortStates = React.useMemo(() => {
    const collected = collectSortStates(columns, false);
    if (!collected.length) {
      const keys = columns.map((c, i) => getColumnKey(c, String(i)));
      return sortStates
        .filter(({ key }) => keys.includes(key))
        .map((s) => ({ ...s, column: columns[keys.indexOf(s.key)] }));
    }
    // antd: the first active sort wins, unless the active sorts are all multiple ones
    let valid = true;
    let multipleMode = null;
    const out = [];
    const patch = (state) => out.push(valid ? state : { ...state, sortOrder: null });
    collected.forEach((state) => {
      if (multipleMode === null) {
        patch(state);
        if (state.sortOrder) {
          if (state.multiplePriority === false) valid = false;
          else multipleMode = true;
        }
      } else if (multipleMode && state.multiplePriority !== false) {
        patch(state);
      } else {
        valid = false;
        patch(state);
      }
    });
    return out;
  }, [columns, sortStates]);

  // ---- filter states (antd useFilter)
  const [filterStates, setFilterStates] = React.useState(() => collectFilterStates(columns, true));
  const mergedFilterStates = React.useMemo(() => {
    const collected = collectFilterStates(columns, false);
    if (!collected.length) return collected;
    const allUncontrolled = collected.every(({ filteredKeys }) => filteredKeys === undefined);
    if (allUncontrolled) {
      const keys = columns.map((c, i) => getColumnKey(c, String(i)));
      return filterStates
        .filter(({ key }) => keys.includes(key))
        .map((item) => {
          const col = columns[keys.indexOf(item.key)];
          return { ...item, column: { ...item.column, ...col }, forceFiltered: col.filtered };
        });
    }
    return collected;
  }, [columns, filterStates]);

  // ---- pagination (antd usePagination)
  const paginationObj = pagination && typeof pagination === "object" ? pagination : {};
  const [innerPage, setInnerPage] = React.useState(() => ({
    current: paginationObj.defaultCurrent || 1,
    pageSize: paginationObj.defaultPageSize || DEFAULT_PAGE_SIZE,
  }));

  const sortedData = React.useMemo(() => sortData(rawData, mergedSortStates), [rawData, mergedSortStates]);
  const mergedData = React.useMemo(() => filterData(sortedData, mergedFilterStates), [sortedData, mergedFilterStates]);

  // antd usePagination: extendsObject (undefined props do not override), total from the prop when
  // positive, else the filtered data length; the page is clamped to the last one.
  const mergedPagination = (() => {
    if (pagination === false) return null;
    const { total: paginationTotal = 0, ...rest } = paginationObj;
    const merged = { ...innerPage };
    Object.keys(rest).forEach((k) => {
      if (rest[k] !== undefined) merged[k] = rest[k];
    });
    merged.total = paginationTotal > 0 ? paginationTotal : mergedData.length;
    const maxPage = Math.ceil((paginationTotal || mergedData.length) / merged.pageSize);
    if (merged.current > maxPage) merged.current = maxPage || 1;
    return merged;
  })();

  // antd getPaginationParam: current and pageSize, plus every non-function key the pagination prop
  // names, read from the merged pagination.
  const paginationParam = () => {
    if (!mergedPagination) return {};
    const param = { current: mergedPagination.current, pageSize: mergedPagination.pageSize };
    Object.keys(paginationObj).forEach((k) => {
      const value = mergedPagination[k];
      if (!isFn(value)) param[k] = value;
    });
    return param;
  };

  const pageCurrent = mergedPagination?.current;
  const pageSizeNow = mergedPagination?.pageSize;
  const pageTotal = mergedPagination?.total;
  const pageData = React.useMemo(() => {
    if (pagination === false || !pageSizeNow) return mergedData;
    const current = pageCurrent ?? 1;
    const pageSize = pageSizeNow ?? DEFAULT_PAGE_SIZE;
    if (mergedData.length < pageTotal) {
      if (mergedData.length > pageSize) return mergedData.slice((current - 1) * pageSize, current * pageSize);
      return mergedData;
    }
    return mergedData.slice((current - 1) * pageSize, current * pageSize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!pagination, mergedData, pageCurrent, pageSizeNow, pageTotal]);

  // antd triggerOnChange: a filter change goes back to page 1 (inner state, the event's current and
  // pagination.onChange(1, pageSize)); with `scroll` the body scrolls to the top on every change.
  const fireChange = (info, action, reset) => {
    const sorterStatesNow = info.sorterStates ?? mergedSortStates;
    const filterStatesNow = info.filterStates ?? mergedFilterStates;
    let pag = info.pagination ?? (pagination === false ? {} : paginationParam());
    if (reset) {
      if (mergedPagination) setInnerPage({ current: 1, pageSize: mergedPagination.pageSize });
      if (pag.current) pag = { ...pag, current: 1 };
      if (pagination) paginationObj.onChange?.(1, pag.pageSize);
    }
    if (scroll && scroll.scrollToFirstRowOnChange !== false && containerRef.current) {
      containerRef.current.scrollTop = 0;
    }
    if (onChange) {
      onChange(pag, generateFilterInfo(filterStatesNow), generateSorterInfo(sorterStatesNow), {
        currentDataSource: filterData(sortData(rawData, sorterStatesNow), filterStatesNow),
        action,
      });
    }
  };

  const triggerSorter = (state) => {
    // antd: a multiple sorter joins the other multiple sorts; anything else replaces them
    const next =
      state.multiplePriority === false || !mergedSortStates.length || mergedSortStates[0].multiplePriority === false
        ? [state]
        : [...mergedSortStates.filter(({ key }) => key !== state.key), state];
    setSortStates(next);
    fireChange({ sorterStates: next }, "sort", false);
  };
  const triggerFilter = (state) => {
    const next = mergedFilterStates.filter(({ key }) => key !== state.key);
    next.push(state);
    setFilterStates(next);
    fireChange({ filterStates: next }, "filter", true);
  };
  const onPageChange = (current, pageSize) => {
    if (pagination) paginationObj.onChange?.(current, pageSize);
    setInnerPage({ current: current ?? 1, pageSize: pageSize || mergedPagination.pageSize });
    fireChange(
      { pagination: { ...paginationParam(), current, pageSize: pageSize || mergedPagination.pageSize } },
      "paginate",
      false
    );
  };

  // ---- selection (antd useSelection, flat data)
  const sel = rowSelection || null;
  const [selectedKeys, setSelectedKeysState] = useMergedState(sel?.selectedRowKeys, sel?.defaultSelectedRowKeys || []);
  React.useEffect(() => {
    if (!sel) setSelectedKeysState([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!sel]);
  const recordByKey = React.useMemo(() => {
    const map = new Map();
    rawData.forEach((record, index) => map.set(keyOf(record, index), record));
    return map;
  }, [rawData, keyOf]);
  const checkboxPropsMap = React.useMemo(() => {
    const map = new Map();
    pageData.forEach((record, index) => {
      map.set(keyOf(record, index), (sel?.getCheckboxProps ? sel.getCheckboxProps(record) : null) || {});
    });
    return map;
  }, [pageData, keyOf, sel]);
  const selectionType = sel?.type || "checkbox";
  const derivedSelected = React.useMemo(() => {
    const keys = selectedKeys || [];
    return selectionType === "radio" ? keys.slice(0, 1) : keys;
  }, [selectedKeys, selectionType]);
  const keySet = React.useMemo(() => new Set(derivedSelected), [derivedSelected]);

  const commitSelection = (keys, method) => {
    const available = [];
    const records = [];
    keys.forEach((k) => {
      if (recordByKey.has(k)) {
        available.push(k);
        records.push(recordByKey.get(k));
      }
    });
    setSelectedKeysState(available);
    if (sel?.onChange) sel.onChange(available, records, { type: method });
  };
  // antd useMultipleSelect: shift-click selects (or clears) the range from the last checked row.
  const [prevSelectedIndex, setPrevSelectedIndex] = React.useState(null);
  const multipleSelect = (currentIndex, data, keySetCopy) => {
    const from = prevSelectedIndex ?? currentIndex;
    const start = Math.min(from || 0, currentIndex);
    const end = Math.max(from || 0, currentIndex);
    const range = data.slice(start, end + 1);
    const shouldSelect = range.some((k) => !keySetCopy.has(k));
    const changed = [];
    range.forEach((k) => {
      if (shouldSelect) {
        if (!keySetCopy.has(k)) changed.push(k);
        keySetCopy.add(k);
      } else {
        keySetCopy.delete(k);
        changed.push(k);
      }
    });
    setPrevSelectedIndex(shouldSelect ? end : null);
    return changed;
  };
  const selectSingle = (key, selected, keys, event) => {
    if (sel?.onSelect) sel.onSelect(recordByKey.get(key), selected, keys.map((k) => recordByKey.get(k)), event);
    commitSelection(keys, "single");
  };

  // ---- expansion
  const exp = expandable || {};
  const expandEnabled = !!exp.expandedRowRender && exp.showExpandColumn !== false;
  const [expandedKeys, setExpandedKeys] = useMergedState(
    exp.expandedRowKeys,
    exp.defaultExpandedRowKeys || (exp.defaultExpandAllRows ? rawData.map((r, i) => keyOf(r, i)) : [])
  );
  const toggleExpand = (record, index) => {
    const key = keyOf(record, index);
    const has = expandedKeys.includes(key);
    const next = has ? expandedKeys.filter((k) => k !== key) : [...expandedKeys, key];
    setExpandedKeys(next);
    if (exp.onExpand) exp.onExpand(!has, record);
    if (exp.onExpandedRowsChange) exp.onExpandedRowsChange(next);
  };

  // ---- fixed column offsets
  const tableRef = React.useRef(null);
  const containerRef = React.useRef(null);
  React.useImperativeHandle(ref, () => ({
    nativeElement: tableRef.current,
    scrollTo: ({ top = 0 } = {}) => {
      if (containerRef.current) containerRef.current.scrollTop = top;
    },
  }));

  const firstFixedLeft = columns[0] && (columns[0].fixed === "left" || columns[0].fixed === true);
  const leafColumns = React.useMemo(() => {
    const list = [];
    if (expandEnabled) {
      list.push({ __kind: "expand", key: EXPAND_KEY, width: exp.columnWidth ?? 40, fixed: exp.fixed ?? (firstFixedLeft ? "left" : undefined) });
    }
    if (sel) {
      list.push({ __kind: "selection", key: SELECTION_KEY, width: sel.columnWidth ?? 40, fixed: sel.fixed ? "left" : firstFixedLeft ? "left" : undefined });
    }
    columns.forEach((column, index) => list.push({ __kind: "data", column, index, key: getColumnKey(column, String(index)), width: column.width, fixed: column.fixed === true ? "left" : column.fixed }));
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columns, expandEnabled, !!sel, sel?.columnWidth, sel?.fixed, exp.columnWidth, exp.fixed, firstFixedLeft]);

  const anyFixed = leafColumns.some((c) => c.fixed);
  const [offsets, setOffsets] = React.useState({});
  const [scrollEdges, setScrollEdges] = React.useState({ left: false, right: false });
  React.useLayoutEffect(() => {
    if (!anyFixed || !tableRef.current) return undefined;
    const measure = () => {
      const rows = tableRef.current?.tHead?.rows;
      const ths = rows && rows.length ? rows[rows.length - 1].cells : null;
      if (!ths || !ths.length) return;
      const widths = Array.from(ths).map((th) => th.getBoundingClientRect().width);
      const next = {};
      let left = 0;
      leafColumns.forEach((c, i) => {
        if (c.fixed === "left") next[i] = { left };
        left += widths[i] || 0;
      });
      let right = 0;
      for (let i = leafColumns.length - 1; i >= 0; i -= 1) {
        if (leafColumns[i].fixed === "right") next[i] = { right };
        right += widths[i] || 0;
      }
      setOffsets((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(tableRef.current);
    return () => ro.disconnect();
  }, [anyFixed, leafColumns, pageData]);
  const onScroll = () => {
    const el = containerRef.current;
    if (!el || !anyFixed) return;
    const left = el.scrollLeft > 0;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    setScrollEdges((p) => (p.left === left && p.right === right ? p : { left, right }));
  };
  React.useLayoutEffect(onScroll);

  const lastFixedLeft = leafColumns.reduce((acc, c, i) => (c.fixed === "left" ? i : acc), -1);
  const firstFixedRight = leafColumns.findIndex((c) => c.fixed === "right");
  const fixedProps = (i) => {
    const c = leafColumns[i];
    if (!c.fixed) return {};
    const o = offsets[i] || {};
    return {
      className: cx(
        c.fixed === "left" ? "ps-table__cell--fix-left" : "ps-table__cell--fix-right",
        i === lastFixedLeft && "ps-table__cell--fix-left-last",
        i === firstFixedRight && "ps-table__cell--fix-right-first"
      ),
      style: c.fixed === "left" ? { left: o.left ?? 0 } : { right: o.right ?? 0 },
    };
  };

  // ---- header
  const HeaderCell = components?.header?.cell || "th";
  // column headers carry scope (a11y): "col", or "colgroup" for a header spanning several columns. Only on
  // the default th; a custom header cell component decides for itself (a caller's scope prop wins).
  const headerScope = (span) => (HeaderCell === "th" ? { scope: span > 1 ? "colgroup" : "col" } : {});
  const BodyRow = components?.body?.row || "tr";
  const BodyCell = components?.body?.cell || "td";
  const sortTitleProps = {
    sortColumns: mergedSortStates.map(({ column, sortOrder }) => ({ column, order: sortOrder })),
    sortColumn: mergedSortStates[0]?.column,
    sortOrder: mergedSortStates[0]?.sortOrder,
    filters: generateFilterInfo(mergedFilterStates),
  };

  const recordKeys = pageData.map((r, i) => keyOf(r, i)).filter((k) => !checkboxPropsMap.get(k)?.disabled);
  const checkedAll = recordKeys.every((k) => keySet.has(k));
  const checkedSome = recordKeys.some((k) => keySet.has(k));
  const onSelectAllChange = () => {
    const next = new Set(keySet);
    const changed = [];
    if (checkedAll) recordKeys.forEach((k) => { next.delete(k); changed.push(k); });
    else recordKeys.forEach((k) => { if (!next.has(k)) { next.add(k); changed.push(k); } });
    const keys = Array.from(next);
    if (sel?.onSelectAll) sel.onSelectAll(!checkedAll, keys.map((k) => recordByKey.get(k)), changed.map((k) => recordByKey.get(k)));
    commitSelection(keys, "all");
    setPrevSelectedIndex(null);
  };
  const disabledRows = pageData
    .map((r, i) => ({ key: keyOf(r, i), ...(checkboxPropsMap.get(keyOf(r, i)) || {}) }))
    .filter((p) => p.disabled);
  const allDisabled = !!disabledRows.length && disabledRows.length === pageData.length;
  const allDisabledChecked = allDisabled && disabledRows.every((p) => keySet.has(p.key));
  const allDisabledSome = allDisabled && disabledRows.some((p) => keySet.has(p.key));

  const renderHeaderCell = (c, i) => {
    const fx = fixedProps(i);
    if (c.__kind === "expand") {
      return (
        <HeaderCell key={c.key} {...headerScope(1)} className={cx("ps-table__cell", "ps-table__th", "ps-table__expand-column", fx.className)} style={fx.style}>
          {exp.columnTitle ?? null}
        </HeaderCell>
      );
    }
    if (c.__kind === "selection") {
      let content = null;
      if (selectionType !== "radio" && !sel.hideSelectAll) {
        const titleBox = (
          <Checkbox
            aria-label="Select all"
            checked={!allDisabled ? !!pageData.length && checkedAll : allDisabledChecked}
            indeterminate={!allDisabled ? !checkedAll && checkedSome : !allDisabledChecked && allDisabledSome}
            disabled={pageData.length === 0 || allDisabled}
            onChange={onSelectAllChange}
          />
        );
        content = sel.columnTitle !== undefined ? (isFn(sel.columnTitle) ? sel.columnTitle(titleBox) : sel.columnTitle) : titleBox;
      } else if (sel.columnTitle !== undefined) {
        content = isFn(sel.columnTitle) ? sel.columnTitle(null) : sel.columnTitle;
      }
      return (
        <HeaderCell key={c.key} {...headerScope(1)} className={cx("ps-table__cell", "ps-table__th", "ps-table__selection-column", fx.className)} style={fx.style}>
          {content}
        </HeaderCell>
      );
    }
    const { column } = c;
    const columnKey = c.key;
    const headerProps = (column.onHeaderCell ? column.onHeaderCell(column) : null) || {};
    let titleNode = renderTitle(column.title, sortTitleProps);
    const cellProps = { ...headerProps };
    const classes = [
      "ps-table__cell",
      "ps-table__th",
      column.className,
      headerProps.className,
      fx.className,
      column.ellipsis && "ps-table__cell--ellipsis",
    ];
    const styleObj = { ...(column.align ? { textAlign: column.align } : null), ...fx.style, ...headerProps.style };

    if (column.sorter) {
      const state = mergedSortStates.find(({ key }) => key === columnKey);
      const sortOrder = state ? state.sortOrder : null;
      const directions = column.sortDirections || tableSortDirections;
      const nextOrder = nextSortDirection(directions, sortOrder);
      const tip = nextOrder === DESCEND ? LOCALE.triggerDesc : nextOrder === ASCEND ? LOCALE.triggerAsc : LOCALE.cancelSort;
      const showTip = column.showSorterTooltip === undefined ? showSorterTooltip : column.showSorterTooltip;
      const sorterIcons = (
        <span className="ps-table__sorter" aria-hidden="true">
          {directions.includes(ASCEND) ? <LuChevronUp className={cx("ps-table__sorter-up", sortOrder === ASCEND && "is-active")} /> : null}
          {directions.includes(DESCEND) ? <LuChevronDown className={cx("ps-table__sorter-down", sortOrder === DESCEND && "is-active")} /> : null}
        </span>
      );
      let inner = (
        <span className="ps-table__sorters">
          <span className="ps-table__title">{titleNode}</span>
          {sorterIcons}
        </span>
      );
      if (showTip) inner = <Tooltip title={tip}>{inner}</Tooltip>;
      titleNode = inner;
      const trigger = () => triggerSorter({ column, key: columnKey, multiplePriority: getMultiplePriority(column), sortOrder: nextOrder });
      const originClick = cellProps.onClick;
      const originKeyDown = cellProps.onKeyDown;
      cellProps.onClick = (event) => {
        trigger();
        originClick?.(event);
      };
      cellProps.onKeyDown = (event) => {
        if (event.key === "Enter" || event.keyCode === 13) {
          trigger();
          originKeyDown?.(event);
        }
      };
      const text = safeTitleText(column.title, {});
      if (sortOrder) cellProps["aria-sort"] = sortOrder === ASCEND ? "ascending" : "descending";
      cellProps["aria-label"] = text || "";
      cellProps.tabIndex = 0;
      if (column.ellipsis) cellProps.title = (text ?? "").toString();
      classes.push("ps-table__th--sortable", sortOrder && "is-sorted");
    }
    if (column.filters || column.filterDropdown) {
      const filterState = mergedFilterStates.find(({ key }) => key === columnKey);
      titleNode = (
        <FilterDropdown column={column} columnKey={columnKey} filterState={filterState} triggerFilter={triggerFilter}>
          {titleNode}
        </FilterDropdown>
      );
    }
    if (cellProps.title === undefined && column.ellipsis) {
      if (typeof titleNode === "string" || typeof titleNode === "number") cellProps.title = String(titleNode);
      else if (React.isValidElement(titleNode) && typeof titleNode.props.children === "string") cellProps.title = titleNode.props.children;
    }
    delete cellProps.className;
    delete cellProps.style;
    if (cellProps.colSpan === 0 || cellProps.rowSpan === 0) return null;
    return (
      <HeaderCell key={`${columnKey}-${i}`} {...headerScope(cellProps.colSpan)} {...cellProps} className={cx(...classes)} style={styleObj}>
        {titleNode}
      </HeaderCell>
    );
  };

  // ---- body
  const emptyText = locale && "emptyText" in locale ? locale.emptyText : null;
  const colCount = leafColumns.length;

  const renderRow = (record, index) => {
    const key = keyOf(record, index);
    const rowProps = (onRow ? onRow(record, index) : null) || {};
    const rowClass = isFn(rowClassName) ? rowClassName(record, index, 0) : rowClassName;
    const expanded = expandedKeys.includes(key);
    const canExpand = expandEnabled && (exp.rowExpandable ? exp.rowExpandable(record) : true);
    const rowOnClick = (event) => {
      if (exp.expandRowByClick && canExpand) toggleExpand(record, index);
      rowProps.onClick?.(event);
    };
    const cells = leafColumns.map((c, i) => {
      const fx = fixedProps(i);
      if (c.__kind === "expand") {
        let iconNode;
        const onExpandClick = (e) => {
          e.stopPropagation();
          toggleExpand(record, index);
        };
        if (exp.expandIcon) {
          iconNode = exp.expandIcon({ expanded, onExpand: (r, e) => { e?.stopPropagation?.(); toggleExpand(record, index); }, record, expandable: canExpand, prefixCls: "ps-table" });
        } else if (canExpand) {
          iconNode = (
            <button type="button" className={cx("ps-table__expand-icon", expanded && "is-expanded")} aria-label={expanded ? LOCALE.collapse : LOCALE.expand} aria-expanded={expanded} onClick={onExpandClick}>
              <LuChevronRight aria-hidden="true" />
            </button>
          );
        } else iconNode = <span className="ps-table__expand-icon-spaced" />;
        return (
          <BodyCell key={c.key} className={cx("ps-table__cell", "ps-table__expand-column", fx.className)} style={fx.style}>
            {iconNode}
          </BodyCell>
        );
      }
      if (c.__kind === "selection") {
        const boxProps = checkboxPropsMap.get(key) || (sel.getCheckboxProps ? sel.getCheckboxProps(record) : {}) || {};
        const checked = keySet.has(key);
        let node;
        if (selectionType === "radio") {
          node = (
            <Radio
              {...boxProps}
              aria-label="Select row"
              checked={checked}
              onClick={(e) => {
                e.stopPropagation();
                boxProps.onClick?.(e);
              }}
              onChange={(event) => {
                if (!keySet.has(key)) selectSingle(key, true, [key], event.nativeEvent);
                boxProps.onChange?.(event);
              }}
            />
          );
        } else {
          node = (
            <Checkbox
              {...boxProps}
              aria-label="Select row"
              checked={checked}
              onClick={(e) => {
                e.stopPropagation();
                boxProps.onClick?.(e);
              }}
              onChange={(event) => {
                const nativeEvent = event.nativeEvent || {};
                const currentIndex = recordKeys.indexOf(key);
                const isMultiple = derivedSelected.some((k) => recordKeys.includes(k));
                if (nativeEvent.shiftKey && isMultiple) {
                  const copy = new Set(keySet);
                  const changed = multipleSelect(currentIndex, recordKeys, copy);
                  const keys = Array.from(copy);
                  sel.onSelectMultiple?.(!checked, keys.map((k) => recordByKey.get(k)), changed.map((k) => recordByKey.get(k)));
                  commitSelection(keys, "multiple");
                } else {
                  const next = checked ? derivedSelected.filter((k) => k !== key) : [...derivedSelected, key];
                  selectSingle(key, !checked, next, nativeEvent);
                }
                setPrevSelectedIndex(checked ? null : currentIndex);
                boxProps.onChange?.(event);
              }}
            />
          );
        }
        const content = sel.renderCell ? sel.renderCell(checked, record, index, node) : node;
        return (
          <BodyCell key={c.key} className={cx("ps-table__cell", "ps-table__selection-column", fx.className)} style={fx.style}>
            {content}
          </BodyCell>
        );
      }
      const { column } = c;
      const value = getPathValue(record, column.dataIndex);
      let child = column.render ? column.render(value, record, index) : value;
      let legacyProps = {};
      if (child && typeof child === "object" && !React.isValidElement(child) && !Array.isArray(child) && ("children" in child || "props" in child)) {
        legacyProps = child.props || {};
        child = child.children;
      }
      const cellProps = { ...((column.onCell ? column.onCell(record, index) : null) || {}), ...legacyProps };
      if (cellProps.colSpan === 0 || cellProps.rowSpan === 0) return null;
      const { className: cellClass, style: cellStyle, ...restCell } = cellProps;
      // rc-table: an ellipsis cell's title is its text, or the text of a single element child.
      let titleAttr = restCell.title;
      if (titleAttr === undefined && column.ellipsis && (column.ellipsis === true || column.ellipsis.showTitle)) {
        if (typeof child === "string" || typeof child === "number") titleAttr = String(child);
        else if (React.isValidElement(child) && typeof child.props.children === "string") titleAttr = child.props.children;
      }
      delete restCell.title;
      if (child !== null && typeof child === "object" && !React.isValidElement(child) && !Array.isArray(child)) child = null;
      return (
        <BodyCell
          key={`${c.key}-${i}`}
          title={titleAttr}
          {...restCell}
          className={cx("ps-table__cell", column.className, cellClass, fx.className, column.ellipsis && "ps-table__cell--ellipsis")}
          style={{ ...(column.align ? { textAlign: column.align } : null), ...fx.style, ...cellStyle }}
        >
          {column.ellipsis ? <span className="ps-table__ellipsis">{child}</span> : child}
        </BodyCell>
      );
    });
    const { className: rowPropClass, onClick: _rowClick, ...restRow } = rowProps;
    const out = [
      <BodyRow
        key={key}
        data-row-key={key}
        {...restRow}
        onClick={rowOnClick}
        className={cx("ps-table__row", keySet.has(key) && "ps-table__row--selected", rowClass, rowPropClass)}
      >
        {cells}
      </BodyRow>,
    ];
    if (expandEnabled && canExpand && expanded) {
      out.push(
        <tr key={`${key}-expanded`} className="ps-table__expanded-row">
          <td className="ps-table__cell" colSpan={colCount}>
            {exp.expandedRowRender(record, index, 0, expanded)}
          </td>
        </tr>
      );
    }
    return out;
  };

  const spinning = typeof loading === "object" && loading !== null ? !!loading.spinning : !!loading;
  const scrollX = scroll?.x;
  const scrollY = scroll?.y;
  const isSticky = !!sticky || scrollY !== undefined;
  const offsetHeader = sticky && typeof sticky === "object" ? sticky.offsetHeader || 0 : 0;
  const mergedLayout =
    tableLayout ||
    (anyFixed ? (scrollX === "max-content" ? "auto" : "fixed") : isSticky || columns.some((c) => c.ellipsis) ? "fixed" : "auto");
  const tableStyle = {
    tableLayout: mergedLayout,
    ...(scrollX !== undefined ? { width: scrollX === true ? "auto" : toCssSize(scrollX), minWidth: "100%" } : null),
  };
  // --ps-table-head-h on the scroll container (only with scroll.y): the header's measured height, so a
  // caller can give scroll.y antd's meaning, the body's height without the header, with
  // `calc(<y> + var(--ps-table-head-h, 0px))` (TableComponent does). Set on the element, not through
  // state, so measuring never re-renders; callers that do not use it are unaffected.
  React.useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el || scrollY === undefined) return undefined;
    const head = showHeader ? tableRef.current?.tHead : null;
    const set = () => el.style.setProperty("--ps-table-head-h", `${head ? Math.round(head.getBoundingClientRect().height) : 0}px`);
    set();
    if (!head || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(set);
    ro.observe(head);
    return () => ro.disconnect();
  }, [scrollY, showHeader]);
  const containerStyle = {
    ...(scrollY !== undefined ? { maxHeight: toCssSize(scrollY), overflowY: "auto" } : null),
    ...(scrollX !== undefined ? { overflowX: "auto" } : null),
  };

  const tableSize = size === "small" ? "small" : size === "middle" ? "middle" : "large";
  const summaryNode = summary ? summary(pageData) : null;
  const pagNode = mergedPagination ? (
    <Pagination
      {...paginationObj}
      className={cx("ps-table__pagination", paginationObj.className)}
      current={mergedPagination.current}
      pageSize={mergedPagination.pageSize}
      total={mergedPagination.total}
      size={paginationObj.size ?? (tableSize === "small" || tableSize === "middle" ? "small" : undefined)}
      align={paginationObj.align ?? "end"}
      onChange={onPageChange}
      onShowSizeChange={paginationObj.onShowSizeChange}
    />
  ) : null;

  return (
    <div
      id={id}
      data-testid={testId}
      className={cx("ps-table-wrapper", rootClassName, className)}
      style={style}
      data-ps-density="compact"
    >
      <div
        className={cx(
          "ps-table",
          `ps-table--${tableSize}`,
          bordered && "ps-table--bordered",
          isSticky && "ps-table--sticky",
          spinning && "ps-table--loading",
          scrollEdges.left && "ps-table--ping-left",
          scrollEdges.right && "ps-table--ping-right"
        )}
        aria-busy={spinning || undefined}
      >
        {title ? <div className="ps-table__title-bar">{title(pageData)}</div> : null}
        <div ref={containerRef} className="ps-table__container" style={containerStyle} onScroll={onScroll}>
          <table ref={tableRef} className="ps-table__table" style={tableStyle}>
            <colgroup>
              {leafColumns.map((c, i) => (
                <col key={`${c.key}-${i}`} style={c.width !== undefined ? { width: toCssSize(c.width) } : undefined} />
              ))}
            </colgroup>
            {showHeader ? (
              <thead className="ps-table__thead" style={isSticky ? { "--ps-table-sticky-top": `${offsetHeader}px` } : undefined}>
                <tr>{leafColumns.map(renderHeaderCell)}</tr>
              </thead>
            ) : null}
            <tbody className="ps-table__tbody">
              {pageData.length ? (
                pageData.map(renderRow)
              ) : (
                <tr className="ps-table__placeholder">
                  <td className="ps-table__cell" colSpan={colCount || 1}>
                    {emptyText !== null && emptyText !== undefined ? (
                      emptyText
                    ) : (
                      <div className="ps-table__empty">{LOCALE.emptyText}</div>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
            {summaryNode ? (
              <SummaryContext.Provider value={{ columnCount: colCount }}>
                <tfoot className="ps-table__summary">{summaryNode}</tfoot>
              </SummaryContext.Provider>
            ) : null}
          </table>
        </div>
        {footer ? <div className="ps-table__footer">{footer(pageData)}</div> : null}
        {spinning ? (
          <div className="ps-table__spin" role="status" aria-label="Loading">
            <LuLoaderCircle aria-hidden="true" />
            {typeof loading === "object" && loading?.tip ? <span className="ps-table__spin-tip">{loading.tip}</span> : null}
          </div>
        ) : null}
      </div>
      {pagNode}
    </div>
  );
}

export const Table = React.forwardRef(TableInner);
Table.displayName = "Table";
Table.Summary = Summary;

/**
 * The bulk-action bar shown while rows are selected (Refined Enterprise): "N selected", a Clear
 * selection link and the caller's actions. Renders nothing for 0 rows. Not part of antd's API; the
 * screens that had their own selection bars move to it in 4c-4f.
 */
export function TableSelectionBar({ count, onClear, itemName = "selected", children, className }) {
  if (!count) return null;
  return (
    <div className={cx("ps-table-selection-bar", className)} role="region" aria-label="Selected rows" data-ps-density="compact">
      <span className="ps-table-selection-bar__count">
        {count} {itemName}
      </span>
      {onClear ? (
        <button type="button" className="ps-table-selection-bar__clear" onClick={onClear}>
          Clear selection
        </button>
      ) : null}
      {children ? <div className="ps-table-selection-bar__actions">{children}</div> : null}
    </div>
  );
}

export default Table;
