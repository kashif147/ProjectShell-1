/**
 * InputNumber with Ant Design 5's API (Phase 3c-5), drawn to the Refined field standard (36px
 * control, 6px radius, control border, brand focus ring, danger border for an error, muted
 * disabled). Styles: src/ui/styles/input-number.css.
 *
 * The number behaviour is antd's own engine, rc-input-number 9.5.0 (a direct dependency, pinned to
 * the version antd 5.29.3 uses), wrapped the way antd wraps it. So value parsing, precision,
 * formatter / parser (with info.userTyping), min / max clamping, stepping, keyboard, caret and
 * onChange timing are unchanged; only the class prefix (ps-number), the step icons and the styles
 * are the kit's. Kept from antd's wrapper:
 * - disabled: the prop, else the kit's disabled context (kit Form `disabled`, DisabledContextProvider,
 *   ./form-context); size: the prop, else the context size;
 * - status: the prop, else the enclosing Form.Item's (with its feedback icon as the suffix);
 * - controls: boolean, or { upIcon, downIcon };
 * - className / style go to the outermost element (the group when there is an addon, the affix
 *   wrapper when there is a prefix); other props reach the engine and the native input;
 * - ref is the engine's ref (the input element, with focus({ cursor }) / blur / nativeElement).
 */
import React from "react";
import RcInputNumber from "rc-input-number";
import { ConfigProvider } from "antd";
import { DisabledContext, FormItemStatusContext } from "./form-context";
import { ChevronDown, ChevronUp } from "lucide-react";
import "./styles/input-number.css";

const cx = (...a) => a.flat().filter(Boolean).join(" ");
const P = "ps-number";

const statusCls = (base, status) =>
  status === "error" || status === "warning" ? `${base}--${status}` : null;

export const InputNumber = React.forwardRef(function InputNumber(props, ref) {
  const {
    className,
    rootClassName,
    size: customSize,
    disabled: customDisabled,
    addonBefore,
    addonAfter,
    prefix,
    suffix,
    bordered,
    readOnly,
    status: customStatus,
    controls,
    variant: customVariant,
    classNames: customClassNames,
    ...rest
  } = props;

  const { componentSize } = ConfigProvider.useConfig();
  const componentDisabled = React.useContext(DisabledContext);
  const formItem = React.useContext(FormItemStatusContext) || {};
  const status = customStatus || formItem.status || undefined;
  const hasFeedback = Boolean(formItem.hasFeedback);
  const size = customSize ?? componentSize;
  const disabled = customDisabled ?? componentDisabled;
  const variant = customVariant || (bordered === false ? "borderless" : "outlined");

  let upIcon = <ChevronUp className={`${P}-handler-up-inner`} aria-hidden="true" />;
  let downIcon = <ChevronDown className={`${P}-handler-down-inner`} aria-hidden="true" />;
  if (controls && typeof controls === "object") {
    if (controls.upIcon !== undefined) upIcon = <span className={`${P}-handler-up-inner`}>{controls.upIcon}</span>;
    if (controls.downIcon !== undefined) downIcon = <span className={`${P}-handler-down-inner`}>{controls.downIcon}</span>;
  }

  const sizeMod = size === "large" ? "lg" : size === "small" ? "sm" : null;
  const statusVariant = cx(
    variant !== "outlined" && `${P}--${variant}`,
    statusCls(P, status)
  );

  return (
    <RcInputNumber
      {...rest}
      ref={ref}
      prefixCls={P}
      disabled={disabled}
      readOnly={readOnly}
      controls={typeof controls === "boolean" ? controls : undefined}
      upHandler={upIcon}
      downHandler={downIcon}
      prefix={prefix}
      suffix={(hasFeedback && formItem.feedbackIcon) || suffix}
      addonBefore={addonBefore}
      addonAfter={addonAfter}
      className={cx(className, rootClassName)}
      classNames={{
        ...customClassNames,
        input: cx(sizeMod && `${P}--${sizeMod}`, customClassNames?.input),
        variant: statusVariant,
        affixWrapper: cx(
          sizeMod && `${P}-affix-wrapper--${sizeMod}`,
          (controls === false || disabled || readOnly) && `${P}-affix-wrapper--without-controls`,
          customClassNames?.affixWrapper
        ),
        groupWrapper: cx(
          sizeMod && `${P}-group-wrapper--${sizeMod}`,
          statusCls(`${P}-group-wrapper`, status),
          customClassNames?.groupWrapper
        ),
      }}
    />
  );
});

export default InputNumber;
