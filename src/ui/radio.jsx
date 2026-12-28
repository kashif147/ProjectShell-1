/**
 * Radio, Radio.Group and Radio.Button with Ant Design 5's API (Phase 3b), drawn to the Refined
 * standard: an 18px dot (1.5px control border, brand ring and centre when selected) beside the
 * label; `optionType="button"` / Radio.Button render the segmented control (brand fill for
 * `buttonStyle="solid"`). Styles: src/ui/styles/choice.css; colours follow tenant branding.
 *
 * Kept from antd:
 * - Native <input type="radio"> inside a <label>: the label selects, and the arrow keys move the
 *   selection within a group (one `name` per group; generated when none is given).
 * - Group value controlled when `value` is passed, else from `defaultValue`. Selecting fires the
 *   radio's own onChange, then the group's onChange(e) with e.target.value, only when the value
 *   changes; clicking the selected radio fires nothing. Nothing fires while disabled.
 * - onChange event: { target: { ...props, checked: true }, stopPropagation, preventDefault,
 *   nativeEvent }.
 * - `options` as strings / numbers or { label, value, disabled, style, className, title, id }.
 * - className / style on the wrapper; other props (id, onClick, aria-*, title...) on the input.
 */
import React from "react";
import { DisabledContext } from "./form-context";
import "./styles/choice.css";
import useBubbleLock from "./useBubbleLock";

// the kit's disabled context (an enclosing kit Form `disabled` or DisabledContextProvider) disables
// these, as antd's disabled context did antd's own controls (read from antd's context until 3h-5).

const cx = (...a) => a.filter(Boolean).join(" ");

const RadioGroupContext = React.createContext(null);
const RadioOptionTypeContext = React.createContext(null);

function changeEvent(e, props) {
  return {
    target: { ...props, checked: true },
    stopPropagation: () => e.stopPropagation(),
    preventDefault: () => e.preventDefault(),
    nativeEvent: e.nativeEvent,
  };
}

const InternalRadio = React.forwardRef(function Radio(props, ref) {
  const {
    className,
    rootClassName,
    style,
    children,
    disabled: disabledProp,
    onMouseEnter,
    onMouseLeave,
    defaultChecked,
    checked: checkedProp,
    onChange,
    optionType: optionTypeProp,
    onClick,
    ...rest
  } = props;
  const group = React.useContext(RadioGroupContext);
  const [onLabelClick, onInputClick] = useBubbleLock(onClick);
  const groupOptionType = React.useContext(RadioOptionTypeContext);
  const isButton = optionTypeProp === "button" || groupOptionType === "button";
  const inputRef = React.useRef(null);
  const isControlled = Object.prototype.hasOwnProperty.call(props, "checked");
  const [inner, setInner] = React.useState(Boolean(defaultChecked));

  const componentDisabled = React.useContext(DisabledContext);
  // antd: own disabled ?? group disabled ?? context.
  const disabled = Boolean(disabledProp ?? (group ? group.disabled : undefined) ?? componentDisabled);
  const checked = Boolean(
    group ? group.value === rest.value : isControlled && checkedProp !== undefined ? checkedProp : inner,
  );

  React.useImperativeHandle(ref, () => ({
    focus: (o) => inputRef.current && inputRef.current.focus(o),
    blur: () => inputRef.current && inputRef.current.blur(),
    input: inputRef.current,
    nativeElement: inputRef.current,
  }));

  const handleChange = (e) => {
    if (disabled) return;
    if (!isControlled && !group) setInner(true);
    // antd sets the radio's name from its group (radioProps.name = groupContext.name), so forms that
    // key their state by e.target.name (AddNewGarda handleInputChange) get the group's name.
    const evt = changeEvent(e, { ...props, ...(group ? { name: group.name } : null), type: "radio" });
    if (onChange) onChange(evt);
    if (group) group.onChange(evt);
  };

  const solid = group && group.buttonStyle === "solid";
  const size = group && group.size;
  return (
    <label
      className={cx(
        isButton ? "ps-seg__item" : "ps-radio",
        checked && (isButton ? "ps-seg__item--checked" : "ps-radio--checked"),
        isButton && solid && "ps-seg__item--solid",
        isButton && size && size !== "middle" && `ps-seg__item--${size}`,
        disabled && (isButton ? "ps-seg__item--disabled" : "ps-radio--disabled"),
        className,
        rootClassName,
      )}
      style={style}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onClick={onLabelClick}
    >
      <input
        {...rest}
        ref={inputRef}
        type="radio"
        className={isButton ? "ps-seg__input" : "ps-radio__input"}
        name={group ? group.name : rest.name}
        checked={checked}
        disabled={disabled}
        onClick={onInputClick}
        onChange={handleChange}
      />
      {!isButton && <span className="ps-radio__dot" aria-hidden="true" />}
      {children !== undefined && children !== null && (
        <span className={isButton ? "ps-seg__label" : "ps-radio__label"}>{children}</span>
      )}
    </label>
  );
});

const RadioButton = React.forwardRef(function RadioButton(props, ref) {
  return (
    <RadioOptionTypeContext.Provider value="button">
      <InternalRadio ref={ref} {...props} />
    </RadioOptionTypeContext.Provider>
  );
});

function normaliseOptions(options) {
  return (options || []).map((o) => (typeof o === "string" || typeof o === "number" ? { label: String(o), value: o } : o));
}

const RadioGroup = React.forwardRef(function RadioGroup(props, ref) {
  const {
    options,
    value: valueProp,
    defaultValue,
    onChange,
    disabled,
    name,
    optionType = "default",
    buttonStyle = "outline",
    size,
    block,
    className,
    rootClassName,
    style,
    children,
    onMouseEnter,
    onMouseLeave,
    onFocus,
    onBlur,
    id,
  } = props;
  const isControlled = Object.prototype.hasOwnProperty.call(props, "value");
  const [inner, setInner] = React.useState(defaultValue);
  // antd passes data-* and aria-* attributes through to the group element (pickAttrs).
  const passAttrs = {};
  Object.keys(props).forEach((k) => {
    if (k.startsWith("data-") || k.startsWith("aria-") || k === "role") passAttrs[k] = props[k];
  });
  // useMergedState: an explicit `value={undefined}` shows defaultValue and never updates it.
  const value = isControlled && valueProp !== undefined ? valueProp : inner;
  const autoName = React.useId();
  const mergedName = name || `ps-radio-${autoName.replace(/:/g, "")}`;

  const ctx = {
    value,
    disabled,
    name: mergedName,
    buttonStyle,
    size,
    onChange: (evt) => {
      const last = value;
      const next = evt.target.value;
      if (!isControlled) setInner(next);
      if (onChange && next !== last) onChange(evt);
    },
  };

  const opts = normaliseOptions(options);
  // Radio.Button children make it a button group too (antd styles them as one).
  const isButton =
    optionType === "button" ||
    (!opts.length && React.Children.toArray(children).some((c) => c && c.type === RadioButton));
  return (
    <div
      ref={ref}
      id={id}
      role="radiogroup"
      {...passAttrs}
      className={cx(
        isButton ? "ps-seg" : "ps-radio-group",
        isButton && block && "ps-seg--block",
        className,
        rootClassName,
      )}
      style={style}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onFocus={onFocus}
      onBlur={onBlur}
    >
      <RadioGroupContext.Provider value={ctx}>
        <RadioOptionTypeContext.Provider value={optionType}>
          {opts.length
            ? opts.map((o) => (
                <InternalRadio
                  key={`radio-group-value-options-${String(o.value)}`}
                  value={o.value}
                  disabled={o.disabled}
                  className={o.className}
                  style={o.style}
                  title={o.title}
                  id={o.id}
                  required={o.required}
                >
                  {o.label}
                </InternalRadio>
              ))
            : children}
        </RadioOptionTypeContext.Provider>
      </RadioGroupContext.Provider>
    </div>
  );
});

export const Radio = InternalRadio;
Radio.Group = RadioGroup;
Radio.Button = RadioButton;
Radio.__PS_KIT = true;

export default Radio;
