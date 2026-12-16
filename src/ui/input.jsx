/**
 * Input, Input.TextArea, Input.Password and Input.Search with Ant Design 5's API (Phase 3c),
 * drawn to the Refined field standard (36px control, 6px radius, control border, brand focus ring,
 * danger border for an error, muted disabled). Styles: src/ui/styles/input.css (plain classes, so
 * it works outside `.ps-ui`); colours come from the --ps-* tokens, which follow tenant branding.
 *
 * Kept from antd (rc-input 1.8, antd 5.29):
 * - Controlled when `value` is not undefined (null shows ""), otherwise from `defaultValue`.
 * - onChange gets a copy of the change event whose target is a clone of the input holding the new
 *   value (as rc-input), so e.target.value read later is what was typed. The clear button calls onChange with a copy of the event
 *   whose target is a clone of the input with value "" and `type` "click", then focuses the input.
 * - onPressEnter on Enter keydown, once until the key is released; then onKeyDown.
 * - className and style go to the outermost element: the input itself, or the affix wrapper when
 *   there is a prefix / suffix / allowClear, or the group when there is an addon.
 * - disabled: the prop, else antd's disabled context (Form `disabled`, ConfigProvider
 *   `componentDisabled`); status: the prop, else the enclosing Form.Item's (with its feedback icon).
 * - Other props (id, name, placeholder, maxLength, type, readOnly, autoFocus, aria-*, onClick...)
 *   go to the native input; ref exposes focus({ cursor }) / blur / select / setSelectionRange /
 *   input / nativeElement as antd's InputRef.
 * - Search: onSearch(value, event, { source: "input" }) on Enter (after onPressEnter, not while
 *   loading or composing) and on the button; ({ source: "clear" }) when cleared.
 * - Password: the eye toggles the type; `visibilityToggle={false}` hides it.
 * - TextArea: rows, autoSize ({ minRows, maxRows }), onPressEnter; ref has focus / blur /
 *   resizableTextArea.textArea.
 */
import React from "react";
import { ConfigProvider, Form } from "antd";
import { CircleX, Eye, EyeOff, Loader2, Search as SearchIcon } from "lucide-react";
import "./styles/input.css";

const cx = (...a) => a.flat().filter(Boolean).join(" ");

// The enclosing antd Form.Item's status (read through the context antd exposes for compatible
// components, so there is no "useStatus outside Form.Item" warning for inputs outside a form).
const FormItemStatusContext = Form.Item.useStatus.Context;

function useMergedValue(props) {
  const controlled = props.value !== undefined;
  const [inner, setInner] = React.useState(props.defaultValue);
  // As rc-util's useMergedState: when value goes back to undefined (controlled to uncontrolled),
  // the inner value resets, so the field does not show text typed before it was controlled.
  const mounted = React.useRef(false);
  React.useLayoutEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (props.value === undefined) setInner(undefined);
  }, [props.value]);
  const value = controlled ? props.value : inner;
  return [value === undefined || value === null ? "" : String(value), setInner];
}

function useFieldContext({ disabled, status, size }) {
  const { componentDisabled, componentSize } = ConfigProvider.useConfig();
  const formItem = React.useContext(FormItemStatusContext) || {};
  return {
    disabled: Boolean(disabled ?? componentDisabled),
    status: status || formItem.status || undefined,
    hasFeedback: Boolean(formItem.hasFeedback),
    feedbackIcon: formItem.feedbackIcon,
    size: size ?? componentSize,
  };
}

const sizeCls = (base, size) =>
  size === "small" ? `${base}--sm` : size === "large" ? `${base}--lg` : null;
const statusCls = (base, status) =>
  status === "error" || status === "warning" ? `${base}--${status}` : null;
const variantCls = (base, variant, bordered) =>
  variant === "borderless" || (!variant && bordered === false)
    ? `${base}--borderless`
    : variant === "filled"
      ? `${base}--filled`
      : null;

function cloneEventWithValue(e, target, value) {
  const copy = target.cloneNode(true);
  const event = Object.create(e, { target: { value: copy }, currentTarget: { value: copy } });
  copy.value = value;
  // As rc-input: the clone carries the caret, and setSelectionRange moves it in the real input.
  if (typeof target.selectionStart === "number" && typeof target.selectionEnd === "number") {
    copy.selectionStart = target.selectionStart;
    copy.selectionEnd = target.selectionEnd;
  }
  copy.setSelectionRange = (...args) => target.setSelectionRange(...args);
  return event;
}

function triggerFocus(el, option) {
  if (!el) return;
  el.focus(option);
  const cursor = option && option.cursor;
  if (cursor) {
    const len = el.value.length;
    if (cursor === "start") el.setSelectionRange(0, 0);
    else if (cursor === "end") el.setSelectionRange(len, len);
    else el.setSelectionRange(0, len);
  }
}

/**
 * Shared input body: the native control, then the affix wrapper and the addon group around it.
 * `renderControl` draws the native element; the rest is the antd layout.
 */
function InputFrame({
  base,
  className,
  rootClassName,
  style,
  styles,
  classNames,
  hidden,
  prefix,
  suffix,
  allowClear,
  onClear,
  addonBefore,
  addonAfter,
  disabled,
  readOnly,
  value,
  focused,
  status,
  size,
  variant,
  bordered,
  extraCls,
  inputRef,
  holderRef,
  onReset,
  control,
}) {
  const clearable = Boolean(allowClear);
  const hasAffix = Boolean(prefix || suffix || clearable);
  const hasAddon = Boolean(addonBefore || addonAfter);
  const look = [
    sizeCls("ps-input", size),
    statusCls("ps-input", status),
    variantCls("ps-input", variant, bordered),
  ];

  let element;
  if (!hasAffix) {
    element = React.cloneElement(control, {
      className: cx(control.props.className, disabled && "ps-input--disabled", look),
    });
  } else {
    const showClear = clearable && !disabled && !readOnly && value;
    const clearIcon =
      typeof allowClear === "object" && allowClear && allowClear.clearIcon ? (
        allowClear.clearIcon
      ) : (
        <CircleX aria-hidden="true" size={14} strokeWidth={2} />
      );
    element = (
      <span
        ref={holderRef}
        className={cx(
          "ps-input-affix",
          look,
          disabled && "ps-input-affix--disabled",
          focused && "ps-input-affix--focused",
          readOnly && "ps-input-affix--readonly",
          classNames && classNames.affixWrapper,
        )}
        style={styles && styles.affixWrapper}
        onClick={(e) => {
          if (holderRef.current && holderRef.current.contains(e.target)) {
            triggerFocus(inputRef.current);
          }
        }}
      >
        {prefix ? (
          <span className={cx("ps-input__prefix", classNames && classNames.prefix)}>{prefix}</span>
        ) : null}
        {control}
        {suffix || clearable ? (
          <span className={cx("ps-input__suffix", classNames && classNames.suffix)}>
            {clearable ? (
              <button
                type="button"
                tabIndex={-1}
                aria-label="Clear"
                className={cx("ps-input__clear", !showClear && "ps-input__clear--hidden")}
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  onReset(e);
                  if (onClear) onClear();
                }}
              >
                {clearIcon}
              </button>
            ) : null}
            {suffix}
          </span>
        ) : null}
      </span>
    );
  }

  if (hasAddon) {
    element = (
      <span
        className={cx(
          "ps-input-group",
          disabled && "ps-input-group--disabled",
          sizeCls("ps-input-group", size),
          variantCls("ps-input-group", variant, bordered),
        )}
      >
        {addonBefore ? <span className="ps-input-group__addon">{addonBefore}</span> : null}
        {element}
        {addonAfter ? <span className="ps-input-group__addon">{addonAfter}</span> : null}
      </span>
    );
  }

  return React.cloneElement(element, {
    className: cx(element.props.className, base, extraCls, className, rootClassName),
    style: { ...element.props.style, ...style },
    hidden,
  });
}

const OWN_PROPS = [
  "value",
  "defaultValue",
  "onChange",
  "onPressEnter",
  "onKeyDown",
  "onKeyUp",
  "onFocus",
  "onBlur",
  "prefix",
  "suffix",
  "allowClear",
  "onClear",
  "addonBefore",
  "addonAfter",
  "bordered",
  "variant",
  "size",
  "status",
  "disabled",
  "className",
  "rootClassName",
  "style",
  "styles",
  "classNames",
  "hidden",
  "htmlSize",
  "showCount",
  "count",
  "prefixCls",
  "_extraCls",
];

function omit(props, keys) {
  const out = {};
  for (const k of Object.keys(props)) if (!keys.includes(k)) out[k] = props[k];
  return out;
}

const InputBase = React.forwardRef(function Input(props, ref) {
  const {
    onChange,
    onPressEnter,
    onKeyDown,
    onKeyUp,
    onFocus,
    onBlur,
    suffix,
    type = "text",
    htmlSize,
    readOnly,
    styles,
    classNames,
    _extraCls,
  } = props;
  const ctx = useFieldContext(props);
  const [value, setInner] = useMergedValue(props);
  const [focused, setFocused] = React.useState(false);
  const inputRef = React.useRef(null);
  const holderRef = React.useRef(null);
  const keyLock = React.useRef(false);

  React.useImperativeHandle(ref, () => ({
    focus: (option) => triggerFocus(inputRef.current, option),
    blur: () => inputRef.current && inputRef.current.blur(),
    select: () => inputRef.current && inputRef.current.select(),
    setSelectionRange: (...a) => inputRef.current && inputRef.current.setSelectionRange(...a),
    input: inputRef.current,
    nativeElement: holderRef.current || inputRef.current,
  }));

  React.useEffect(() => {
    keyLock.current = false;
    if (ctx.disabled) setFocused(false);
  }, [ctx.disabled]);

  const onReset = (e) => {
    setInner("");
    triggerFocus(inputRef.current);
    if (onChange && inputRef.current) onChange(cloneEventWithValue(e, inputRef.current, ""));
  };

  const feedback = ctx.hasFeedback && ctx.feedbackIcon;
  const mergedSuffix =
    suffix || feedback ? (
      <>
        {suffix}
        {feedback || null}
      </>
    ) : null;

  const control = (
    <input
      {...omit(props, [...OWN_PROPS, "type", "readOnly"])}
      ref={inputRef}
      type={type}
      size={htmlSize}
      readOnly={readOnly}
      disabled={ctx.disabled}
      value={value}
      className={cx("ps-input", classNames && classNames.input)}
      style={styles && styles.input}
      onChange={(e) => {
        const next = e.target.value;
        setInner(next);
        // As rc-input: a copy of the event whose target is a clone holding the new value, so code
        // that reads e.target.value later (state updaters) sees what was typed.
        if (onChange) onChange(type === "file" ? e : cloneEventWithValue(e, e.target, next));
      }}
      onKeyDown={(e) => {
        if (onPressEnter && e.key === "Enter" && !keyLock.current) {
          keyLock.current = true;
          onPressEnter(e);
        }
        if (onKeyDown) onKeyDown(e);
      }}
      onKeyUp={(e) => {
        if (e.key === "Enter") keyLock.current = false;
        if (onKeyUp) onKeyUp(e);
      }}
      onFocus={(e) => {
        setFocused(true);
        if (onFocus) onFocus(e);
      }}
      onBlur={(e) => {
        keyLock.current = false;
        setFocused(false);
        if (onBlur) onBlur(e);
      }}
    />
  );

  return (
    <InputFrame
      {...props}
      base={null}
      extraCls={_extraCls}
      suffix={mergedSuffix}
      disabled={ctx.disabled}
      status={ctx.status}
      size={ctx.size}
      readOnly={readOnly}
      value={value}
      focused={focused}
      inputRef={inputRef}
      holderRef={holderRef}
      onReset={onReset}
      control={control}
    />
  );
});

/* ---------- Input.Password ---------- */

const Password = React.forwardRef(function Password(props, ref) {
  const {
    visibilityToggle = true,
    iconRender,
    suffix,
    action = "click",
    className,
    size,
    ...rest
  } = props;
  const { componentDisabled } = ConfigProvider.useConfig();
  const disabled = Boolean(props.disabled ?? componentDisabled);
  const controlledVisible =
    typeof visibilityToggle === "object" && visibilityToggle.visible !== undefined;
  const [visible, setVisible] = React.useState(() =>
    controlledVisible ? visibilityToggle.visible : false,
  );
  React.useEffect(() => {
    if (controlledVisible) setVisible(visibilityToggle.visible);
  }, [controlledVisible, visibilityToggle]);

  const toggle = () => {
    if (disabled) return;
    const next = !visible;
    setVisible(next);
    if (typeof visibilityToggle === "object" && visibilityToggle.onVisibleChange) {
      visibilityToggle.onVisibleChange(next);
    }
  };
  const icon = iconRender ? (
    iconRender(visible)
  ) : visible ? (
    <Eye aria-hidden="true" size={16} strokeWidth={2} />
  ) : (
    <EyeOff aria-hidden="true" size={16} strokeWidth={2} />
  );
  const trigger = action === "hover" ? "onMouseOver" : "onClick";
  const toggleNode = visibilityToggle ? (
    <button
      type="button"
      tabIndex={-1}
      aria-label={visible ? "Hide password" : "Show password"}
      className="ps-input-password__icon"
      onMouseDown={(e) => e.preventDefault()}
      onMouseUp={(e) => e.preventDefault()}
      {...{ [trigger]: toggle }}
    >
      {icon}
    </button>
  ) : null;

  return (
    <InputBase
      ref={ref}
      {...rest}
      size={size}
      type={visible ? "text" : "password"}
      className={className}
      _extraCls={cx("ps-input-password", size && `ps-input-password--${size}`)}
      suffix={
        <>
          {toggleNode}
          {suffix}
        </>
      }
    />
  );
});

/* ---------- Input.Search ---------- */

const Search = React.forwardRef(function Search(props, ref) {
  const {
    className,
    enterButton = false,
    addonAfter,
    loading,
    disabled,
    onSearch,
    onChange,
    onCompositionStart,
    onCompositionEnd,
    onPressEnter,
    variant,
    ...rest
  } = props;
  const inputRef = React.useRef(null);
  const composing = React.useRef(false);
  const setRefs = React.useCallback(
    (node) => {
      inputRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );

  const fire = (e) => {
    if (onSearch) {
      const el = inputRef.current && inputRef.current.input;
      onSearch(el ? el.value : undefined, e, { source: "input" });
    }
  };
  const onMouseDown = (e) => {
    if (inputRef.current && document.activeElement === inputRef.current.input) e.preventDefault();
  };

  let button;
  const asElement = React.isValidElement(enterButton) ? enterButton : null;
  if (asElement && asElement.type === "button") {
    button = React.cloneElement(asElement, {
      onMouseDown,
      onClick: (e) => {
        if (asElement.props.onClick) asElement.props.onClick(e);
        fire(e);
      },
      key: "enterButton",
    });
  } else {
    const primary = Boolean(enterButton);
    button = (
      <button
        type="button"
        key="enterButton"
        aria-label={typeof enterButton === "string" ? undefined : "Search"}
        className={cx(
          "ps-input-search__button",
          primary && "ps-input-search__button--primary",
          loading && "ps-input-search__button--loading",
        )}
        disabled={disabled}
        onMouseDown={onMouseDown}
        onClick={(e) => {
          if (loading) return;
          fire(e);
        }}
      >
        {loading ? (
          <Loader2 aria-hidden="true" size={15} strokeWidth={2} className="ps-input__spin" />
        ) : typeof enterButton === "boolean" ? (
          <SearchIcon aria-hidden="true" size={15} strokeWidth={2} />
        ) : null}
        {typeof enterButton === "boolean" ? null : asElement ? asElement : enterButton}
      </button>
    );
  }

  return (
    <InputBase
      ref={setRefs}
      {...rest}
      type="search"
      variant={variant}
      disabled={disabled}
      className={className}
      _extraCls={cx("ps-input-search", enterButton && "ps-input-search--with-button")}
      addonAfter={
        addonAfter ? (
          <>
            {button}
            {addonAfter}
          </>
        ) : (
          button
        )
      }
      onCompositionStart={(e) => {
        composing.current = true;
        if (onCompositionStart) onCompositionStart(e);
      }}
      onCompositionEnd={(e) => {
        composing.current = false;
        if (onCompositionEnd) onCompositionEnd(e);
      }}
      onChange={(e) => {
        if (e && e.target && e.type === "click" && onSearch) {
          onSearch(e.target.value, e, { source: "clear" });
        }
        if (onChange) onChange(e);
      }}
      onPressEnter={(e) => {
        if (composing.current || loading) return;
        if (onPressEnter) onPressEnter(e);
        fire(e);
      }}
    />
  );
});

/* ---------- Input.TextArea ---------- */

function autoSizeBounds(el, autoSize) {
  const cs = window.getComputedStyle(el);
  const line = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.45 || 20;
  const pad = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
  const border = (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
  const minRows = (typeof autoSize === "object" && autoSize.minRows) || 1;
  const maxRows = typeof autoSize === "object" ? autoSize.maxRows : undefined;
  return {
    min: minRows * line + pad + border,
    max: maxRows ? maxRows * line + pad + border : Infinity,
    border,
  };
}

const TextArea = React.forwardRef(function TextArea(props, ref) {
  const {
    className,
    rootClassName,
    style,
    styles,
    classNames,
    hidden,
    bordered,
    variant,
    size,
    status,
    disabled,
    autoSize,
    rows,
    onChange,
    onPressEnter,
    onKeyDown,
    onResize,
    showCount,
    allowClear,
    onClear,
    count,
    prefixCls,
    value: _v,
    defaultValue: _d,
    ...rest
  } = props;
  const ctx = useFieldContext({ disabled, status, size });
  const [value, setInner] = useMergedValue(props);
  const areaRef = React.useRef(null);

  React.useImperativeHandle(ref, () => ({
    focus: (option) => triggerFocus(areaRef.current, option),
    blur: () => areaRef.current && areaRef.current.blur(),
    resizableTextArea: { textArea: areaRef.current },
    nativeElement: areaRef.current,
  }));

  const [autoStyle, setAutoStyle] = React.useState(null);
  React.useLayoutEffect(() => {
    const el = areaRef.current;
    if (!autoSize || !el) return;
    const { min, max, border } = autoSizeBounds(el, autoSize);
    // Measure at zero height (as antd's autosize does): with "auto" an empty textarea keeps its
    // default two rows, so minRows: 1 would open two lines tall.
    const prev = el.style.height;
    const prevOverflow = el.style.overflowY;
    el.style.height = "0px";
    el.style.overflowY = "hidden";
    const needed = el.scrollHeight + border;
    el.style.height = prev;
    el.style.overflowY = prevOverflow;
    const height = Math.min(Math.max(needed, min), max);
    setAutoStyle({
      height,
      minHeight: min,
      maxHeight: max === Infinity ? undefined : max,
      overflowY: needed > max ? "auto" : "hidden",
      resize: "none",
    });
  }, [autoSize, value]);

  return (
    <textarea
      {...rest}
      ref={areaRef}
      rows={rows}
      disabled={ctx.disabled}
      value={value}
      hidden={hidden}
      className={cx(
        "ps-input",
        "ps-input--textarea",
        ctx.disabled && "ps-input--disabled",
        sizeCls("ps-input", ctx.size),
        statusCls("ps-input", ctx.status),
        variantCls("ps-input", variant, bordered),
        classNames && classNames.textarea,
        className,
        rootClassName,
      )}
      style={{ ...(autoStyle || {}), ...(styles && styles.textarea), ...style }}
      onChange={(e) => {
        const next = e.target.value;
        setInner(next);
        if (onChange) onChange(cloneEventWithValue(e, e.target, next));
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && onPressEnter) onPressEnter(e);
        if (onKeyDown) onKeyDown(e);
      }}
    />
  );
});

const Input = InputBase;
Input.Password = Password;
Input.Search = Search;
Input.TextArea = TextArea;

export { Input, Password, Search, TextArea };
export default Input;
