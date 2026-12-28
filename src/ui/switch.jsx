/**
 * Switch with Ant Design 5's API (Phase 3b), drawn to the Refined standard: a 40x24 track with a
 * 1.5px control border and a white knob, brand fill when on, focus outline (small: 28x16).
 * Styles: src/ui/styles/choice.css; colours follow tenant branding.
 *
 * Kept from antd (rc-switch):
 * - <button type="button" role="switch" aria-checked>, so Space / Enter toggle it.
 * - ArrowLeft sets false and ArrowRight sets true, and call onChange even when the value doesn't
 *   change (as rc-switch).
 * - Controlled from `checked` (any value; the next value is !checked), else from `defaultChecked`.
 * - onChange(checked, event) then onClick(checked, event); nothing while disabled or loading.
 * - `loading` disables it and shows a spinner in the knob; `size="small"`;
 *   checkedChildren / unCheckedChildren inside the track.
 * - className / style / id / title / tabIndex / aria-* / autoFocus on the button.
 */
import React from "react";
import { DisabledContext } from "./form-context";
import "./styles/choice.css";

// the kit's disabled context (an enclosing kit Form `disabled` or DisabledContextProvider) disables
// these, as antd's disabled context did antd's own controls (read from antd's context until 3h-5).

const cx = (...a) => a.filter(Boolean).join(" ");

export const Switch = React.forwardRef(function Switch(props, ref) {
  const {
    checked: checkedProp,
    defaultChecked,
    value,
    defaultValue,
    onChange,
    onClick,
    onKeyDown,
    disabled: disabledProp,
    loading = false,
    size,
    checkedChildren,
    unCheckedChildren,
    className,
    rootClassName,
    style,
    ...rest
  } = props;
  const controlledValue = checkedProp !== undefined ? checkedProp : value;
  const [inner, setInner] = React.useState(
    defaultChecked !== undefined ? defaultChecked : defaultValue !== undefined ? defaultValue : false,
  );
  const checked = controlledValue !== undefined ? controlledValue : inner;
  const componentDisabled = React.useContext(DisabledContext);
  // antd: (own disabled ?? context) || loading.
  const disabled = Boolean((disabledProp ?? componentDisabled) || loading);
  const buttonRef = React.useRef(null);
  React.useImperativeHandle(ref, () => {
    const el = buttonRef.current;
    if (el) {
      el.nativeElement = el;
    }
    return el;
  });

  const trigger = (next, event) => {
    let merged = checked;
    if (!disabled) {
      merged = next;
      setInner(merged);
      if (onChange) onChange(merged, event);
    }
    return merged;
  };

  const handleKeyDown = (e) => {
    if (e.key === "ArrowLeft") trigger(false, e);
    else if (e.key === "ArrowRight") trigger(true, e);
    if (onKeyDown) onKeyDown(e);
  };

  const handleClick = (e) => {
    const ret = trigger(!checked, e);
    if (onClick) onClick(ret, e);
  };

  const hasText = checkedChildren !== undefined || unCheckedChildren !== undefined;
  return (
    <button
      {...rest}
      ref={buttonRef}
      type="button"
      role="switch"
      aria-checked={Boolean(checked)}
      disabled={disabled}
      className={cx(
        "ps-switch",
        checked && "ps-switch--checked",
        size === "small" && "ps-switch--small",
        loading && "ps-switch--loading",
        disabled && "ps-switch--disabled",
        hasText && "ps-switch--text",
        className,
        rootClassName,
      )}
      style={style}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    >
      <span className="ps-switch__knob" aria-hidden="true">
        {loading && <span className="ps-switch__spinner" />}
      </span>
      {hasText && (
        <span className="ps-switch__text">{checked ? checkedChildren : unCheckedChildren}</span>
      )}
    </button>
  );
});

Switch.__ANT_SWITCH = true;
Switch.__PS_KIT = true;

export default Switch;
