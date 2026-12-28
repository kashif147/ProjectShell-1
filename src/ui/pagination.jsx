/**
 * Pagination with Ant Design 5's API (Phase 4a), drawn to the Refined Enterprise standard at the
 * Compact Productivity density of tables: 30px items and controls, 13px text, 6px radius, the active
 * page filled with the tenant brand. The root carries data-ps-density="compact", so the kit Select
 * used as the size changer is 30px as well. Styles: src/ui/styles/pagination.css.
 *
 * Behaviour is pinned by src/ui/pagination.parity.test.jsx, which runs unchanged against antd
 * (PAGINATION_IMPL=antd) and this component. Kept from antd 5.29 / rc-pagination 5.1.0:
 * - current / defaultCurrent and pageSize / defaultPageSize (10), controlled or not; the page shown
 *   is clamped to 1..pages (a total of 0 shows one disabled "1" and the range [0, 0]).
 * - Page window: every page up to 7 pages (5 with showLessItems), else first, current +/- 2, last,
 *   and the "previous / next 5 pages" jumps (+/- 3 with showLessItems), with antd's edge rules.
 * - onChange(page, pageSize) only for another page and never while disabled; a size change calls
 *   onShowSizeChange(current, size) and then onChange(page, size), page clamped to the new count.
 * - Size changer: shown when `showSizeChanger` (default: total > 50); options are
 *   pageSizeOptions (default 10 / 20 / 50 / 100) converted with Number(), as antd does (so a
 *   non-numeric option such as "All" becomes NaN, labelled "NaN / page" - antd's behaviour, kept;
 *   see the migration tracker); the current size is added when missing; labels "N / page".
 * - Quick jumper (`showQuickJumper`, shown only when total > pageSize): "Go to [ ] Page", goes on
 *   Enter or on leaving the field (not when focus moves to a page item).
 * - showTotal(total, [first, last]); simple mode (an input "n / pages" between prev and next, Enter /
 *   ArrowUp / ArrowDown / blur); size "small"; disabled; hideOnSinglePage; align; showTitle titles.
 * - Keyboard: page items, jumps, prev and next are focusable list items; Enter activates them. A
 *   disabled prev / next has its button disabled (antd's extra aria-disabled on the <li> is left out:
 *   not valid on a list item).
 * - className / style / data-* / aria-* on the root <ul>; English texts as antd's en_US locale.
 * Not supported (not used in the app): itemRender, custom icons, locale, responsive, the
 * showSizeChanger / showQuickJumper object forms (goButton), selectComponentClass.
 */
import React from "react";
import { LuChevronLeft, LuChevronRight, LuChevronsLeft, LuChevronsRight } from "react-icons/lu";
import { Select } from "./select";
import "./styles/pagination.css";

const cx = (...a) => a.filter(Boolean).join(" ");

const LOCALE = {
  items_per_page: "/ page",
  jump_to: "Go to",
  page: "Page",
  prev_page: "Previous Page",
  next_page: "Next Page",
  prev_5: "Previous 5 Pages",
  next_5: "Next 5 Pages",
  prev_3: "Previous 3 Pages",
  next_3: "Next 3 Pages",
  page_size: "Page Size",
};
const DEFAULT_PAGE_SIZE_OPTIONS = [10, 20, 50, 100];
const ENTER = 13;
const UP = 38;
const DOWN = 40;

function isInteger(v) {
  const value = Number(v);
  return typeof value === "number" && !Number.isNaN(value) && Number.isFinite(value) && Math.floor(value) === value;
}
function calculatePage(p, pageSize, total) {
  const size = typeof p === "undefined" ? pageSize : p;
  return Math.floor((total - 1) / size) + 1;
}
const isEnter = (e) => e.key === "Enter" || e.charCode === ENTER || e.keyCode === ENTER;
const pickAttrs = (props) =>
  Object.fromEntries(Object.entries(props).filter(([k]) => k.startsWith("data-") || k.startsWith("aria-") || k === "role"));

function SizeAndJumper({ pageSize, pageSizeOptions, changeSize, quickGo, disabled, showSizeChanger, small }) {
  const [goText, setGoText] = React.useState("");
  const validGo = () => (!goText || Number.isNaN(goText) ? undefined : Number(goText));
  if (!showSizeChanger && !quickGo) return null;

  const options = (() => {
    const list = pageSizeOptions;
    if (list.some((o) => String(o) === String(pageSize))) return list;
    return list.concat([pageSize]).sort((a, b) => {
      const na = Number.isNaN(Number(a)) ? 0 : Number(a);
      const nb = Number.isNaN(Number(b)) ? 0 : Number(b);
      return na - nb;
    });
  })().map((opt) => ({ label: `${opt} ${LOCALE.items_per_page}`, value: opt }));
  const selected = options.find((o) => String(o.value) === String(pageSize))?.value;

  const go = (e) => {
    if (goText === "") return;
    if (e.keyCode === ENTER || e.type === "click") {
      setGoText("");
      quickGo?.(validGo());
    }
  };
  const onBlur = (e) => {
    if (goText === "") return;
    setGoText("");
    const to = e.relatedTarget;
    if (to && typeof to.className === "string" && /(^|\s)ps-pagination__(item|link)(\s|$)/.test(to.className)) return;
    quickGo?.(validGo());
  };

  return (
    <li className="ps-pagination__options">
      {showSizeChanger ? (
        <Select
          className="ps-pagination__size-changer"
          aria-label={LOCALE.page_size}
          size={small ? "small" : "middle"}
          disabled={disabled}
          showSearch
          popupMatchSelectWidth={false}
          options={options}
          value={selected}
          onChange={(next) => changeSize(Number(next))}
        />
      ) : null}
      {quickGo ? (
        <div className="ps-pagination__jumper">
          {LOCALE.jump_to}
          <input
            className="ps-pagination__jumper-input"
            type="text"
            disabled={disabled}
            value={goText}
            onChange={(e) => setGoText(e.target.value)}
            onKeyUp={go}
            onBlur={onBlur}
            aria-label={LOCALE.page}
          />
          {LOCALE.page}
        </div>
      ) : null}
    </li>
  );
}

export function Pagination(props) {
  const {
    current: currentProp,
    defaultCurrent = 1,
    total = 0,
    pageSize: pageSizeProp,
    defaultPageSize = 10,
    onChange,
    onShowSizeChange,
    showSizeChanger: showSizeChangerProp,
    pageSizeOptions: pageSizeOptionsProp,
    showQuickJumper,
    showTotal,
    showLessItems,
    showTitle = true,
    showPrevNextJumpers = true,
    hideOnSinglePage,
    simple,
    disabled,
    size,
    align,
    className,
    rootClassName,
    style,
  } = props;

  const [innerSize, setInnerSize] = React.useState(defaultPageSize);
  const pageSize = pageSizeProp !== undefined ? pageSizeProp : innerSize;
  const clamp = (c) => Math.max(1, Math.min(c, calculatePage(undefined, pageSize, total)));
  const [innerCurrent, setInnerCurrent] = React.useState(defaultCurrent);
  const current = clamp(currentProp !== undefined ? currentProp : innerCurrent);
  const [inputVal, setInputVal] = React.useState(current);
  React.useEffect(() => setInputVal(current), [current]);

  const small = size === "small";
  const allPages = calculatePage(undefined, pageSize, total);
  const showSizeChanger = showSizeChangerProp === undefined ? total > 50 : Boolean(showSizeChangerProp);
  const pageSizeOptions = React.useMemo(
    () => (pageSizeOptionsProp ? pageSizeOptionsProp.map((o) => Number(o)) : DEFAULT_PAGE_SIZE_OPTIONS),
    [pageSizeOptionsProp],
  );
  const buffer = showLessItems ? 1 : 2;
  const jumpPrevPage = Math.max(1, current - (showLessItems ? 3 : 5));
  const jumpNextPage = Math.min(allPages, current + (showLessItems ? 3 : 5));
  const hasPrev = current > 1;
  const hasNext = current < allPages;

  const isValid = (page) => isInteger(page) && page !== current && isInteger(total) && total > 0;
  const handleChange = (page) => {
    if (isValid(page) && !disabled) {
      let next = page;
      if (page > allPages) next = allPages;
      else if (page < 1) next = 1;
      if (next !== inputVal) setInputVal(next);
      setInnerCurrent(next);
      onChange?.(next, pageSize);
      return next;
    }
    return current;
  };
  const changePageSize = (nextSize) => {
    const newCurrent = calculatePage(nextSize, pageSize, total);
    const nextCurrent = current > newCurrent && newCurrent !== 0 ? newCurrent : current;
    setInnerSize(nextSize);
    setInputVal(nextCurrent);
    onShowSizeChange?.(current, nextSize);
    setInnerCurrent(nextCurrent);
    onChange?.(nextCurrent, nextSize);
  };
  const prevHandle = () => hasPrev && handleChange(current - 1);
  const nextHandle = () => hasNext && handleChange(current + 1);

  // simple mode input (as rc-pagination)
  const simpleValue = (e) => {
    const v = e.target.value;
    if (v === "") return v;
    if (Number.isNaN(Number(v))) return inputVal;
    if (v >= allPages) return allPages;
    return Number(v);
  };
  const simpleKeyUp = (e) => {
    const v = simpleValue(e);
    if (v !== inputVal) setInputVal(v);
    if (e.keyCode === ENTER) handleChange(v);
    else if (e.keyCode === UP) handleChange(v - 1);
    else if (e.keyCode === DOWN) handleChange(v + 1);
  };

  if (hideOnSinglePage && total <= pageSize) return null;

  const pager = (page, { active, extra, key } = {}) => (
    <li
      key={key ?? page}
      title={showTitle ? String(page) : null}
      className={cx("ps-pagination__item", active && "is-active", !page && "is-disabled", extra)}
      aria-current={active ? "page" : undefined}
      onClick={() => handleChange(page)}
      onKeyDown={(e) => isEnter(e) && handleChange(page)}
      tabIndex={0}
    >
      <span className="ps-pagination__page">{page}</span>
    </li>
  );
  const jump = (dir) => {
    const prev = dir === "prev";
    const Icon = prev ? LuChevronsLeft : LuChevronsRight;
    const onActivate = () => handleChange(prev ? jumpPrevPage : jumpNextPage);
    return (
      <li
        key={dir === "prev" ? "jump-prev" : "jump-next"}
        title={showTitle ? (prev ? (showLessItems ? LOCALE.prev_3 : LOCALE.prev_5) : showLessItems ? LOCALE.next_3 : LOCALE.next_5) : null}
        className={cx("ps-pagination__jump", prev ? "ps-pagination__jump-prev" : "ps-pagination__jump-next")}
        onClick={onActivate}
        onKeyDown={(e) => isEnter(e) && onActivate()}
        tabIndex={0}
      >
        <span className="ps-pagination__link">
          <Icon className="ps-pagination__jump-icon" aria-hidden="true" />
          <span className="ps-pagination__ellipsis">•••</span>
        </span>
      </li>
    );
  };

  let pagers = [];
  if (!simple) {
    if (allPages <= 3 + buffer * 2) {
      if (!allPages) pagers.push(pager(1, { key: "noPager", extra: "is-disabled" }));
      for (let i = 1; i <= allPages; i += 1) pagers.push(pager(i, { active: current === i }));
    } else {
      let left = Math.max(1, current - buffer);
      let right = Math.min(current + buffer, allPages);
      if (current - 1 <= buffer) right = 1 + buffer * 2;
      if (allPages - current <= buffer) left = allPages - buffer * 2;
      for (let i = left; i <= right; i += 1) pagers.push(pager(i, { active: current === i }));
      if (showPrevNextJumpers && current - 1 >= buffer * 2 && current !== 1 + 2) {
        pagers = [jump("prev"), ...pagers];
      }
      if (showPrevNextJumpers && allPages - current >= buffer * 2 && current !== allPages - 2) {
        pagers = [...pagers, jump("next")];
      }
      if (left !== 1) pagers = [pager(1), ...pagers];
      if (right !== allPages) pagers = [...pagers, pager(allPages)];
    }
  }

  const prevDisabled = !hasPrev || !allPages;
  const nextDisabled = simple ? !hasNext : !hasNext || !allPages;
  const nextTabIndex = simple ? (hasPrev ? 0 : null) : nextDisabled ? null : 0;
  const isReadOnly = typeof simple === "object" ? simple.readOnly : !simple;

  return (
    <ul
      className={cx(
        "ps-pagination",
        small && "ps-pagination--small",
        simple && "ps-pagination--simple",
        disabled && "is-disabled",
        align && `ps-pagination--${align}`,
        className,
        rootClassName,
      )}
      style={style}
      data-ps-density="compact"
      {...pickAttrs(props)}
    >
      {showTotal ? (
        <li className="ps-pagination__total">
          {showTotal(total, [total === 0 ? 0 : (current - 1) * pageSize + 1, current * pageSize > total ? total : current * pageSize])}
        </li>
      ) : null}
      <li
        title={showTitle ? LOCALE.prev_page : null}
        className={cx("ps-pagination__prev", prevDisabled && "is-disabled")}
        onClick={prevHandle}
        onKeyDown={(e) => isEnter(e) && prevHandle()}
        tabIndex={prevDisabled ? null : 0}
      >
        <button type="button" className="ps-pagination__link" tabIndex={-1} disabled={!hasPrev} aria-label="prev page">
          <LuChevronLeft aria-hidden="true" />
        </button>
      </li>
      {simple ? (
        <li title={showTitle ? `${current}/${allPages}` : null} className="ps-pagination__simple">
          {isReadOnly ? (
            inputVal
          ) : (
            <input
              className="ps-pagination__simple-input"
              type="text"
              aria-label={LOCALE.jump_to}
              value={inputVal}
              disabled={disabled}
              onKeyDown={(e) => {
                if (e.keyCode === UP || e.keyCode === DOWN) e.preventDefault();
              }}
              onKeyUp={simpleKeyUp}
              onChange={simpleKeyUp}
              onBlur={(e) => handleChange(simpleValue(e))}
              size={3}
            />
          )}
          <span className="ps-pagination__slash">/</span>
          {allPages}
        </li>
      ) : (
        pagers
      )}
      <li
        title={showTitle ? LOCALE.next_page : null}
        className={cx("ps-pagination__next", nextDisabled && "is-disabled")}
        onClick={nextHandle}
        onKeyDown={(e) => isEnter(e) && nextHandle()}
        tabIndex={nextTabIndex}
      >
        <button type="button" className="ps-pagination__link" tabIndex={-1} disabled={!hasNext} aria-label="next page">
          <LuChevronRight aria-hidden="true" />
        </button>
      </li>
      <SizeAndJumper
        pageSize={pageSize}
        pageSizeOptions={pageSizeOptions}
        changeSize={changePageSize}
        quickGo={total > pageSize && showQuickJumper ? handleChange : null}
        disabled={disabled}
        showSizeChanger={showSizeChanger}
        small={small}
      />
    </ul>
  );
}

export default Pagination;
