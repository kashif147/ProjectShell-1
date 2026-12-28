/**
 * Checkbox and Checkbox.Group with Ant Design 5's API (Phase 3b), drawn to the Refined standard
 * (18px box, 1.5px control border, 4px radius, brand fill with a check or a dash, focus outline).
 * Styles: src/ui/styles/choice.css (plain classes, so it works outside `.ps-ui`); colours come
 * from the --ps-* tokens, which follow the tenant's branding.
 *
 * Kept from antd (rc-checkbox):
 * - A native <input type="checkbox"> inside a <label>, so the label text toggles it and the
 *   keyboard (Space) and screen readers work as before.
 * - Controlled when the `checked` key is passed at all (even `checked={undefined}`: the box then
 *   never toggles itself, as rc-checkbox), otherwise uncontrolled from `defaultChecked`.
 * - onChange({ target: { ...props, checked }, stopPropagation, preventDefault, nativeEvent });
 *   nothing fires while disabled.
 * - `indeterminate` shows the dash and sets the input's DOM `indeterminate` (read as "mixed").
 * - Other props (id, name, value, onClick, onFocus, onBlur, aria-*, title, tabIndex...) go to
 *   the input; className and style go to the wrapper.
 * - In a Checkbox.Group: checked = value includes this value, disabled from the group too, and the
 *   group's onChange gets the new value list, ordered as the options.
 */
import React from "react";
import { DisabledContext } from "./form-context";
import "./styles/choice.css";
import useBubbleLock from "./useBubbleLock";

// the kit's disabled context (an enclosing kit Form `disabled` or DisabledContextProvider) disables
// these, as antd's disabled context did antd's own controls (read from antd's context until 3h-5).

const cx = (...a) => a.filter(Boolean).join(" ");

export const CheckboxGroupContext = React.createContext(null);

function changeEvent(e, props, checked) {
  return {
    target: { ...props, checked },
    stopPropagation: () => e.stopPropagation(),
    preventDefault: () => e.preventDefault(),
    nativeEvent: e.nativeEvent,
  };
}

const CheckboxBase = React.forwardRef(function Checkbox(props, ref) {
  const {
    className,
    rootClassName,
    style,
    children,
    indeterminate = false,
    disabled: disabledProp,
    onMouseEnter,
    onMouseLeave,
    skipGroup = false,
    defaultChecked,
    checked: checkedProp,
    onChange,
    type = "checkbox",
    onClick,
    ...rest
  } = props;
  const group = React.useContext(CheckboxGroupContext);
  const [onLabelClick, onInputClick] = useBubbleLock(onClick);
  const inGroup = group && !skipGroup;
  const inputRef = React.useRef(null);
  const isControlled = Object.prototype.hasOwnProperty.call(props, "checked");
  const [inner, setInner] = React.useState(Boolean(defaultChecked));

  const componentDisabled = React.useContext(DisabledContext);
  // antd: (group disabled || own disabled) ?? context, so an explicit disabled={false} wins.
  const disabled = Boolean(((inGroup && group.disabled) || disabledProp) ?? componentDisabled);
  // useMergedState: an explicit `checked={undefined}` shows defaultChecked and never updates it.
  let checked = isControlled && checkedProp !== undefined ? checkedProp : inner;
  if (inGroup) checked = group.value.includes(rest.value);
  checked = Boolean(checked);

  React.useImperativeHandle(ref, () => ({
    focus: (o) => inputRef.current && inputRef.current.focus(o),
    blur: () => inputRef.current && inputRef.current.blur(),
    input: inputRef.current,
    nativeElement: inputRef.current,
  }));

  // As antd: the DOM property, which assistive tech reads as "mixed".
  React.useEffect(() => {
    if (inputRef.current) inputRef.current.indeterminate = Boolean(indeterminate);
  }, [indeterminate]);

  // Register with the group so its onChange keeps only values it knows (as antd).
  const value = rest.value;
  React.useEffect(() => {
    if (!inGroup || value === undefined) return undefined;
    group.registerValue(value);
    return () => group.cancelValue(value);
  }, [inGroup, value]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleChange = (e) => {
    if (disabled) return;
    const next = e.target.checked;
    if (!isControlled && !inGroup) setInner(next);
    // antd sets a grouped checkbox's name from its group, so e.target.name is the group's name.
    const evt = changeEvent(e, { ...props, ...(inGroup && group.name ? { name: group.name } : null), type }, next);
    if (onChange) onChange(evt);
    if (inGroup) group.toggleOption({ label: children, value });
  };

  return (
    <label
      className={cx(
        "ps-check",
        checked && "ps-check--checked",
        indeterminate && "ps-check--indeterminate",
        disabled && "ps-check--disabled",
        inGroup && "ps-check-group__item",
        className,
        rootClassName,
      )}
      style={style}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onClick={onLabelClick}
    >
      <span className="ps-check__control">
        <input
          {...rest}
          ref={inputRef}
          type={type}
          className="ps-check__input"
          name={inGroup && group.name ? group.name : rest.name}
          checked={checked}
          disabled={disabled}
          onClick={onInputClick}
          onChange={handleChange}
        />
        <span className="ps-check__box" aria-hidden="true">
          {indeterminate ? (
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none">
              <path d="M3.5 8h9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          ) : (
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none">
              <path
                d="M3.5 8.5l3 3 6-7"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </span>
      </span>
      {children !== undefined && children !== null && <span className="ps-check__label">{children}</span>}
    </label>
  );
});

function normaliseOptions(options) {
  return (options || []).map((o) => (typeof o === "string" || typeof o === "number" ? { label: o, value: o } : o));
}

const CheckboxGroup = React.forwardRef(function CheckboxGroup(props, ref) {
  const {
    options,
    value: valueProp,
    defaultValue,
    onChange,
    disabled,
    name,
    className,
    rootClassName,
    style,
    children,
    ...rest
  } = props;
  // As antd: the `value` key makes it controlled (an undefined value counts as []).
  const isControlled = Object.prototype.hasOwnProperty.call(props, "value");
  const [inner, setInner] = React.useState(defaultValue || []);
  const value = (isControlled ? valueProp : inner) || [];
  const [registered, setRegistered] = React.useState([]);
  const opts = React.useMemo(() => normaliseOptions(options), [options]);

  const ctx = {
    value,
    disabled,
    name,
    registerValue: (v) => setRegistered((prev) => [...prev, v]),
    cancelValue: (v) => setRegistered((prev) => prev.filter((x) => x !== v)),
    toggleOption: (option) => {
      const at = value.indexOf(option.value);
      const next = [...value];
      if (at === -1) next.push(option.value);
      else next.splice(at, 1);
      if (!isControlled) setInner(next);
      const order = (v) => opts.findIndex((o) => o.value === v);
      if (onChange) onChange(next.filter((v) => registered.includes(v)).sort((a, b) => order(a) - order(b)));
    },
  };

  return (
    <div {...rest} ref={ref} className={cx("ps-check-group", className, rootClassName)} style={style}>
      <CheckboxGroupContext.Provider value={ctx}>
        {opts.length
          ? opts.map((o) => (
              <CheckboxBase
                key={String(o.value)}
                value={o.value}
                disabled={"disabled" in o ? o.disabled : disabled}
                onChange={o.onChange}
                className={o.className}
                style={o.style}
                title={o.title}
                id={o.id}
                required={o.required}
              >
                {o.label}
              </CheckboxBase>
            ))
          : children}
      </CheckboxGroupContext.Provider>
    </div>
  );
});

export const Checkbox = CheckboxBase;
Checkbox.Group = CheckboxGroup;
Checkbox.__PS_KIT = true;

export default Checkbox;
