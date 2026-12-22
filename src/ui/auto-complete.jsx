import React from "react";
import { createPortal } from "react-dom";
import * as PopperPrimitive from "@radix-ui/react-popper";
import { Input } from "./input";
import { getLegacyPortalContainer } from "./lib/portal";
import { stackedZIndex } from "./lib/overlay";

/**
 * AutoComplete: stand-in for antd 5's <AutoComplete> (Phase 3f, MemberSearch), a free-text field
 * with a list of suggestions. The list uses the kit Select's list styles (`ps-select__popup`,
 * `ps-select__option`).
 *
 * Behaviour is pinned by src/ui/auto-complete.parity.test.jsx and
 * src/component/profile/MemberSearch.parity.test.jsx, which run unchanged against antd
 * (AUTOCOMPLETE_IMPL=antd) and this component. Kept from antd (rc-select 14 "combobox" mode):
 * - The text is the value: controlled `value` / uncontrolled `defaultValue`. Typing calls
 *   onChange(text); picking an option calls onChange(option.value, option) (only when it differs
 *   from the current value), then onSelect(option.value, option), and closes the list. The text
 *   stays when the field is left.
 * - The list opens on typing, on mouse down in the field and on most keys in it (not Escape, Tab,
 *   Backspace, modifiers, F-keys; even a key the field's own handler stops); it
 *   shows when open and there are options (`notFoundContent={null}` shows nothing for none). It
 *   closes on a pick, Escape and leaving the field.
 * - Keys reach the field's own onKeyDown first (a custom input child's handlers run before the
 *   list's, as rc-select composes them), then bubble to the list's handler on the root; a child
 *   that stops propagation keeps the key from the list. ArrowDown / ArrowUp move the active option
 *   (none active at first: `defaultActiveFirstOption` false); Enter picks the active one or just
 *   closes the list; Escape closes an open list and stops there (so a drawer around it stays open),
 *   with the list closed it goes on to the drawer.
 * - Option click picks it (a click a control inside the label stops does not); mouse move makes
 *   an option active; mouse down in the list keeps focus in the field.
 * - The custom input child (`children`, an antd-API input such as the kit Input) gets the value,
 *   onChange, combobox ARIA and autoComplete="off"; its own handlers, className and style are
 *   kept. Without a child a kit Input is rendered with `placeholder`.
 * - Popup width: `popupMatchSelectWidth` true = the field's width, a number = that width, false
 *   (MemberSearch's default) = at least the field's width. `styles.popup.root`,
 *   `classNames.popup.root` / `popupClassName` style the list (position / zIndex are the kit's).
 * - The list portals into the legacy container above the layer it opens from (labels are legacy
 *   markup, so the kit reset does not reach them); `getPopupContainer` is ignored.
 * Not supported (not used in the app): `backfill`, `filterOption` other than false,
 * `defaultActiveFirstOption`, `open` / `onDropdownVisibleChange`, option groups, `dropdownRender`.
 */

const BASE_Z_INDEX = 1050;
// rc-select opens the list on any key in the field except these (rc-select keyUtil, rc-util codes):
// Escape, Shift, Backspace, Tab, Meta / Windows keys, Alt, Ctrl, ; and =, Caps Lock, context menu, F1-F12.
const NO_OPEN_KEYS = new Set([27, 16, 8, 9, 224, 18, 91, 92, 17, 186, 187, 20, 93, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123]);
const cx = (...a) => a.flat().filter(Boolean).join(" ");
let uid = 0;

const OMIT_POPUP_STYLE = ["position", "zIndex", "top", "left", "right", "bottom", "inset"];
function popupRootStyle(style) {
  if (!style) return undefined;
  const out = { ...style };
  OMIT_POPUP_STYLE.forEach((k) => delete out[k]);
  return out;
}

function setRef(ref, node) {
  if (typeof ref === "function") ref(node);
  else if (ref) ref.current = node;
}

const AutoComplete = React.forwardRef(function AutoComplete(props, ref) {
  const {
    options = [],
    value: valueProp,
    defaultValue,
    onChange,
    onSelect,
    onSearch,
    onFocus,
    onBlur,
    notFoundContent,
    popupMatchSelectWidth = true,
    dropdownMatchSelectWidth,
    styles = {},
    classNames = {},
    popupClassName,
    dropdownStyle,
    className,
    style,
    placeholder,
    disabled,
    children,
    // accepted for antd compatibility, not needed by the kit
    filterOption, // eslint-disable-line no-unused-vars
    getPopupContainer, // eslint-disable-line no-unused-vars
    defaultActiveFirstOption, // eslint-disable-line no-unused-vars
    backfill, // eslint-disable-line no-unused-vars
    ...rest
  } = props;

  const controlled = valueProp !== undefined;
  const [inner, setInner] = React.useState(defaultValue);
  const value = controlled ? valueProp : inner;
  const text = value === undefined || value === null ? "" : String(value);

  const [openState, setOpen] = React.useState(false);
  // As rc-select's combobox: with no options and no notFoundContent the list counts as closed (for
  // keys too: Escape then goes on to a drawer around it), though it opens once options arrive.
  const open = openState && !(!notFoundContent && options.length === 0);
  const [activeIndex, setActiveIndex] = React.useState(-1);
  const [zIndex, setZIndex] = React.useState(BASE_Z_INDEX);
  const rootRef = React.useRef(null);
  const inputRef = React.useRef(null);
  const [listId] = React.useState(() => `ps-autocomplete-list-${++uid}`);

  // As rc-select: no option is active when the list opens or its options change.
  React.useEffect(() => {
    setActiveIndex(-1);
  }, [options, open]);

  React.useLayoutEffect(() => {
    if (open && rootRef.current) setZIndex(stackedZIndex(rootRef.current, BASE_Z_INDEX, 50));
  }, [open]);

  const inputNode = () => {
    const node = inputRef.current;
    if (!node) return null;
    if (node.tagName === "INPUT") return node;
    return node.input || (node.nativeElement && node.nativeElement.querySelector("input")) || null;
  };

  const commitText = (next, option) => {
    if (!controlled) setInner(next);
    if (next !== text && onChange) onChange(next, option);
  };

  const pick = (option) => {
    if (!option || option.disabled) return;
    commitText(option.value, option);
    if (onSelect) onSelect(option.value, option);
    setOpen(false);
  };

  const handleInputChange = (event) => {
    const next = event && event.target ? event.target.value : event;
    commitText(next, {});
    if (onSearch) onSearch(next);
    if (!openState) setOpen(true);
  };

  const enabledFrom = (from, step) => {
    const n = options.length;
    for (let i = 0; i < n; i += 1) {
      const idx = (((from + step * i) % n) + n) % n;
      if (!options[idx].disabled) return idx;
    }
    return -1;
  };

  // On the field itself, after its own handler (so even a key the field stops): as rc-select,
  // most keys open the list.
  const handleInputKeyDown = (event) => {
    const code = event.keyCode || event.which;
    if (code && !NO_OPEN_KEYS.has(code) && !openState) setOpen(true);
  };

  // The list's keys, on the root: a key the field's own handler stopped never gets here.
  const handleRootKeyDown = (event) => {
    if (rest.onKeyDown) rest.onKeyDown(event);
    const k = event.key;
    if (k === "ArrowDown" || k === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (!options.length) return;
      // rc-select's index arithmetic: from none (-1), ArrowDown goes to the first option and
      // ArrowUp to the one before the last (-2, wrapped); moving wraps and skips disabled ones.
      const step = k === "ArrowDown" ? 1 : -1;
      setActiveIndex(enabledFrom(activeIndex + step, step));
      return;
    }
    if (k === "Enter") {
      if (!open) {
        setOpen(true);
        return;
      }
      event.preventDefault();
      const option = activeIndex >= 0 ? options[activeIndex] : null;
      if (option && !option.disabled) pick(option);
      else setOpen(false);
      return;
    }
    if (k === "Escape") {
      if (open) {
        event.preventDefault();
        event.stopPropagation();
      }
      setOpen(false);
    }
  };

  const handleRootMouseDown = (event) => {
    if (rest.onMouseDown) rest.onMouseDown(event);
    // a mouse down from the list (portalled, but a React child of the root) is the list's own
    if (rootRef.current && !rootRef.current.contains(event.target)) return;
    if (event.target !== inputNode()) event.preventDefault();
    if (!open) setOpen(true);
  };

  const handleRootClick = (event) => {
    if (rest.onClick) rest.onClick(event);
    if (rootRef.current && !rootRef.current.contains(event.target)) return;
    const node = inputNode();
    if (node && document.activeElement !== node && !node.disabled) node.focus();
  };

  const handleFocus = (event) => {
    if (onFocus) onFocus(event);
  };

  const handleBlur = (event) => {
    setOpen(false);
    if (onBlur) onBlur(event);
  };

  const activeOption = open && activeIndex >= 0 ? options[activeIndex] : null;
  const comboProps = {
    value: text,
    autoComplete: "off",
    role: "combobox",
    "aria-expanded": open,
    "aria-haspopup": "listbox",
    "aria-controls": listId,
    "aria-autocomplete": "list",
    "aria-activedescendant": activeOption ? `${listId}-${activeIndex}` : undefined,
  };

  let field;
  if (React.isValidElement(children)) {
    const childProps = children.props;
    const chain = (ours, theirs) =>
      theirs
        ? (...args) => {
            theirs(...args);
            ours(...args);
          }
        : ours;
    field = React.cloneElement(children, {
      ...comboProps,
      ref: (node) => {
        inputRef.current = node;
        setRef(children.ref, node);
        setRef(ref, node);
      },
      onChange: chain(handleInputChange, childProps.onChange),
      onKeyDown: chain(handleInputKeyDown, childProps.onKeyDown),
      onFocus: chain(handleFocus, childProps.onFocus),
      onBlur: chain(handleBlur, childProps.onBlur),
    });
  } else {
    field = (
      <Input
        {...comboProps}
        ref={(node) => {
          inputRef.current = node;
          setRef(ref, node);
        }}
        placeholder={placeholder}
        disabled={disabled}
        onChange={handleInputChange}
        onKeyDown={handleInputKeyDown}
        onFocus={handleFocus}
        onBlur={handleBlur}
      />
    );
  }

  const widthMatch = dropdownMatchSelectWidth !== undefined ? dropdownMatchSelectWidth : popupMatchSelectWidth;
  const widthStyle =
    widthMatch === true
      ? { width: "var(--radix-popper-anchor-width)" }
      : typeof widthMatch === "number"
        ? { width: widthMatch }
        : { minWidth: "var(--radix-popper-anchor-width)" };
  const showPopup = open;

  const { onKeyDown, onMouseDown, onClick, ...rootRest } = rest; // eslint-disable-line no-unused-vars

  return (
    <PopperPrimitive.Root>
      <PopperPrimitive.Anchor asChild>
        <div
          {...rootRest}
          ref={rootRef}
          className={cx("ps-autocomplete", open && "ps-autocomplete--open", className)}
          style={style}
          onKeyDown={handleRootKeyDown}
          onMouseDown={handleRootMouseDown}
          onClick={handleRootClick}
        >
          {field}
          {showPopup
            ? createPortal(
                <PopperPrimitive.Content
                  side="bottom"
                  align="start"
                  sideOffset={4}
                  collisionPadding={8}
                  avoidCollisions
                  className="ps-select__popper ps-autocomplete__popper"
                  style={{ zIndex }}
                >
                  <div
                    id={listId}
                    role="listbox"
                    className={cx(
                      "ps-select__popup ps-autocomplete__popup",
                      popupClassName,
                      classNames.popup && classNames.popup.root,
                    )}
                    style={{
                      ...widthStyle,
                      ...popupRootStyle(dropdownStyle),
                      ...popupRootStyle(styles.popup && styles.popup.root),
                    }}
                    onMouseDown={(e) => e.preventDefault()}
                  >
                    {options.length ? (
                      options.map((option, index) => (
                        <div
                          key={`${String(option.value)}-${index}`}
                          id={`${listId}-${index}`}
                          role="option"
                          aria-selected={index === activeIndex}
                          aria-disabled={option.disabled || undefined}
                          title={typeof option.label === "string" ? option.label : undefined}
                          className={cx(
                            "ps-select__option ps-autocomplete__option",
                            index === activeIndex && "ps-select__option--active",
                            option.disabled && "ps-select__option--disabled",
                          )}
                          onMouseMove={() => {
                            if (!option.disabled && index !== activeIndex) setActiveIndex(index);
                          }}
                          onClick={() => pick(option)}
                        >
                          <span className="ps-select__option-label">
                            {option.label !== undefined ? option.label : option.value}
                          </span>
                        </div>
                      ))
                    ) : (
                      <div className="ps-select__empty">{notFoundContent}</div>
                    )}
                  </div>
                </PopperPrimitive.Content>,
                getLegacyPortalContainer(),
              )
            : null}
        </div>
      </PopperPrimitive.Anchor>
    </PopperPrimitive.Root>
  );
});

export { AutoComplete };
export default AutoComplete;
