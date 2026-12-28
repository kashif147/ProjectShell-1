/**
 * Form and Form.Item with Ant Design 5's API (Phase 3h), drawn to the Refined standard (labels on top,
 * 13px medium, a red asterisk after a required label, the error under the control). Styles:
 * src/ui/styles/form.css (plain classes, so it works outside `.ps-ui`).
 *
 * The store, validation, dependencies, `useWatch`, `initialValues` / `initialValue`, reset and submit
 * are rc-field-form 2.7.1, the engine antd 5.29 uses (a retained, pinned dependency, owner decision
 * 2026-12-27). What antd adds on top, and this file mirrors (pinned by form.parity.test.jsx):
 * - Validation messages: antd's en_US defaults ("Please enter ${label}", ...). `${label}` is the
 *   item's label when it is text, else its name.
 * - The form instance (Form.useForm): rc's, plus `scrollToField(name, options)` (scrolls the field's
 *   element into view, block "nearest"; `focus: true` focuses it), `focusField`, `getFieldInstance`.
 * - Form: `layout` (vertical, inline, horizontal), `requiredMark` (true, false, "optional", or a
 *   render function), `colon`, `disabled` (given to the fields through antd's disabled context, so
 *   kit fields and the antd Buttons still inside forms are disabled as before), `component`
 *   (false: no <form> element), `name` (field ids become `${name}_${field}`), `scrollToFirstError`,
 *   and every rc-field-form prop (`form`, `initialValues`, `onFinish`, `onFinishFailed`,
 *   `onValuesChange`, `onFieldsChange`, `validateMessages`, `preserve`, `validateTrigger`).
 * - Form.Item: with a `name` the single child element gets `value` / `onChange` (or `valuePropName`
 *   / `trigger`), an `id` (unless it has one), `aria-required` / `aria-invalid` /
 *   `aria-describedby`, and the child's own handler for the same event still runs after the
 *   form's. Required when a rule says `required` (not `warningOnly`) or the `required` prop is set.
 *   A render-function child with `dependencies` / `shouldUpdate` re-renders as rc decides. Errors
 *   (debounced as antd: shown at once, cleared after 10 ms), `help`, `extra`, `validateStatus`,
 *   `hasFeedback` (an icon by status), `hidden`, `noStyle` (status and errors handed to the
 *   enclosing item), `label` (a <label htmlFor={id}> with the text as its title).
 * - The enclosing item's status reaches the fields through antd's own Form.Item status context
 *   (`Form.Item.useStatus.Context`), which the kit fields read until 3h-5 removes those reads.
 * Not implemented (no call site): Form.List, Form.Provider, Form.ErrorList, labelCol / wrapperCol
 * grids, label tooltips, size / variant contexts.
 */
import React from "react";
import FieldForm, { Field, FieldContext, useForm as useRcForm, useWatch } from "rc-field-form";
import { ConfigProvider, Form as AntForm } from "antd";
import { CircleAlert, CircleCheck, CircleX, LoaderCircle } from "lucide-react";
import "./styles/form.css";

// antd's Form.Item status context: the kit fields (and antd's) read their status and feedback icon
// from it, so the kit item fills it in the same shape antd's does
const AntItemStatusContext = AntForm.Item.useStatus.Context;

const cx = (...parts) => parts.filter(Boolean).join(" ");

/* ------------------------------------------------------------------ messages (antd en_US) */
// "${label}" here is a template rc-field-form fills in, not a JS template string (as antd's own source)
/* eslint-disable no-template-curly-in-string */
const typeTemplate = "${label} is not a valid ${type}";
export const defaultValidateMessages = {
  default: "Field validation error for ${label}",
  required: "Please enter ${label}",
  enum: "${label} must be one of [${enum}]",
  whitespace: "${label} cannot be a blank character",
  date: {
    format: "${label} date format is invalid",
    parse: "${label} cannot be converted to a date",
    invalid: "${label} is an invalid date",
  },
  types: {
    string: typeTemplate,
    method: typeTemplate,
    array: typeTemplate,
    object: typeTemplate,
    number: typeTemplate,
    date: typeTemplate,
    boolean: typeTemplate,
    integer: typeTemplate,
    float: typeTemplate,
    regexp: typeTemplate,
    email: typeTemplate,
    url: typeTemplate,
    hex: typeTemplate,
  },
  string: {
    len: "${label} must be ${len} characters",
    min: "${label} must be at least ${min} characters",
    max: "${label} must be up to ${max} characters",
    range: "${label} must be between ${min}-${max} characters",
  },
  number: {
    len: "${label} must be equal to ${len}",
    min: "${label} must be minimum ${min}",
    max: "${label} must be maximum ${max}",
    range: "${label} must be between ${min}-${max}",
  },
  array: {
    len: "Must be ${len} ${label}",
    min: "At least ${min} ${label}",
    max: "At most ${max} ${label}",
    range: "The amount of ${label} must be between ${min}-${max}",
  },
  pattern: { mismatch: "${label} does not match the pattern ${pattern}" },
};
/* eslint-enable no-template-curly-in-string */

/* ------------------------------------------------------------------ helpers (as antd's form/util) */
const toArray = (candidate) => (candidate === undefined || candidate === false ? [] : Array.isArray(candidate) ? candidate : [candidate]);

export function getFieldId(namePath, formName) {
  if (!namePath.length) return undefined;
  const merged = namePath.join("_");
  if (formName) return `${formName}_${merged}`;
  return merged === "parentNode" ? `form_item_${merged}` : merged;
}

function getStatus(errors, warnings, meta, defaultStatus, hasFeedback, validateStatus) {
  if (validateStatus !== undefined) return validateStatus;
  if (meta.validating) return "validating";
  if (errors.length) return "error";
  if (warnings.length) return "warning";
  if (meta.touched || (hasFeedback && meta.validated)) return "success";
  return defaultStatus;
}

// children as antd reads them: fragments flattened, null / undefined dropped, keys kept
function flattenChildren(children, out = []) {
  const walk = (c) => {
    if (c === undefined || c === null) return;
    if (Array.isArray(c)) c.forEach(walk);
    else if (React.isValidElement(c) && c.type === React.Fragment) walk(c.props.children);
    else out.push(c);
  };
  walk(children);
  return out;
}
function useChildren(children) {
  if (typeof children === "function") return children;
  const list = flattenChildren(children);
  return list.length <= 1 ? list[0] : list;
}

const FORWARD_REF = Symbol.for("react.forward_ref");
const MEMO = Symbol.for("react.memo");
function supportRef(node) {
  if (!React.isValidElement(node)) return false;
  let type = node.type;
  if (type && type.$$typeof === MEMO) type = type.type;
  if (typeof type === "string") return true;
  if (type && type.$$typeof === FORWARD_REF) return true;
  return Boolean(type && type.prototype && type.prototype.render);
}
function fillRef(ref, node) {
  if (typeof ref === "function") ref(node);
  else if (ref && typeof ref === "object") ref.current = node;
}
const composeRef = (...refs) => (node) => refs.forEach((r) => r && fillRef(r, node));

function getDOM(node) {
  if (node && typeof node === "object" && typeof HTMLElement !== "undefined") {
    if (node instanceof HTMLElement) return node;
    if (node.nativeElement instanceof HTMLElement) return node.nativeElement;
    if (node.input instanceof HTMLElement) return node.input;
  }
  return null;
}

function useSafeState(initial) {
  const [state, setState] = React.useState(initial);
  const alive = React.useRef(true);
  React.useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );
  const safeSet = React.useCallback((v) => {
    if (alive.current) setState(v);
  }, []);
  return [state, safeSet];
}

// antd's useDebounce: a non-empty list shows at once (next tick), an empty one after 10 ms
function useDebounce(value) {
  const [cached, setCached] = React.useState(value);
  React.useEffect(() => {
    const t = setTimeout(() => setCached(value), value.length ? 0 : 10);
    return () => clearTimeout(t);
  }, [value]);
  return cached;
}

/* ------------------------------------------------------------------ form instance */
export function useForm(form) {
  const [rcForm] = useRcForm();
  const itemsRef = React.useRef({});
  const wrapForm = React.useMemo(() => {
    if (form) return form;
    const instance = {
      ...rcForm,
      __INTERNAL__: {
        itemRef: (name) => (node) => {
          const key = toArray(name).join("_");
          if (node) itemsRef.current[key] = node;
          else delete itemsRef.current[key];
        },
      },
      getFieldInstance: (name) => itemsRef.current[toArray(name).join("_")],
    };
    const fieldDom = (name) => {
      const dom = getDOM(instance.getFieldInstance(name));
      if (dom) return dom;
      const id = getFieldId(toArray(name), instance.__INTERNAL__.name);
      return id ? document.getElementById(id) : null;
    };
    instance.focusField = (name) => {
      const ref = instance.getFieldInstance(name);
      if (typeof ref?.focus === "function") ref.focus();
      else fieldDom(name)?.focus?.();
    };
    instance.scrollToField = (name, options = {}) => {
      const { focus, ...rest } = options;
      const node = fieldDom(name);
      if (node) {
        if (typeof node.scrollIntoView === "function") node.scrollIntoView({ block: "nearest", inline: "nearest", ...rest });
        if (focus) instance.focusField(name);
      }
    };
    return instance;
  }, [form, rcForm]);
  return [wrapForm];
}

/* ------------------------------------------------------------------ Form */
const KitFormContext = React.createContext({
  name: undefined,
  layout: "horizontal",
  colon: undefined,
  requiredMark: true,
  itemRef: () => () => {},
  form: undefined,
});
// a noStyle item hands its meta to the enclosing item
const NoStyleItemContext = React.createContext(null);

const InternalForm = React.forwardRef(function Form(props, ref) {
  const {
    className,
    rootClassName,
    style,
    disabled,
    form,
    colon,
    hideRequiredMark,
    layout = "horizontal",
    scrollToFirstError,
    requiredMark,
    onFinishFailed,
    name,
    validateMessages,
    children,
    ...rest
  } = props;

  const mergedRequiredMark = requiredMark !== undefined ? requiredMark : hideRequiredMark ? false : true;
  const [wrapForm] = useForm(form);
  wrapForm.__INTERNAL__.name = name;

  const contextValue = React.useMemo(
    () => ({ name, layout, colon, requiredMark: mergedRequiredMark, itemRef: wrapForm.__INTERNAL__.itemRef, form: wrapForm }),
    [name, layout, colon, mergedRequiredMark, wrapForm],
  );
  const messages = React.useMemo(() => ({ ...defaultValidateMessages, ...validateMessages }), [validateMessages]);

  const nativeRef = React.useRef(null);
  React.useImperativeHandle(ref, () => ({ ...wrapForm, nativeElement: nativeRef.current?.nativeElement }));

  const onInternalFinishFailed = (errorInfo) => {
    onFinishFailed?.(errorInfo);
    if (errorInfo.errorFields.length && scrollToFirstError) {
      const opts = typeof scrollToFirstError === "object" ? { block: "nearest", ...scrollToFirstError } : { block: "nearest" };
      wrapForm.scrollToField(errorInfo.errorFields[0].name, opts);
    }
  };

  const formNode = (
    <KitFormContext.Provider value={contextValue}>
      {/* a field inside the form but outside any item has no item status (as antd's NoFormStyle) */}
      <AntItemStatusContext.Provider value={{}}>
        <FieldForm
          id={name}
          {...rest}
          name={name}
          validateMessages={messages}
          onFinishFailed={onInternalFinishFailed}
          form={wrapForm}
          ref={nativeRef}
          style={style}
          className={cx(
            "ps-form",
            `ps-form--${layout}`,
            mergedRequiredMark === false && "ps-form--hide-required-mark",
            className,
            rootClassName,
          )}
        >
          {children}
        </FieldForm>
      </AntItemStatusContext.Provider>
    </KitFormContext.Provider>
  );
  // antd's Form `disabled` reaches its fields through the disabled context; the kit fields (and the
  // antd Buttons still in forms) read the same context until 3h-5
  return disabled === undefined ? formNode : <ConfigProvider componentDisabled={disabled}>{formNode}</ConfigProvider>;
});

/* ------------------------------------------------------------------ Form.Item */
const FEEDBACK_ICONS = { success: CircleCheck, warning: CircleAlert, error: CircleX, validating: LoaderCircle };

function StatusProvider({ children, errors, warnings, hasFeedback, validateStatus, meta, noStyle, name }) {
  const status = getStatus(errors, warnings, meta, null, !!hasFeedback, validateStatus);
  const parent = React.useContext(AntItemStatusContext);
  const value = React.useMemo(() => {
    let feedbackIcon;
    if (hasFeedback && status && FEEDBACK_ICONS[status]) {
      const Icon = FEEDBACK_ICONS[status];
      feedbackIcon = (
        <span className={cx("ps-form-item__feedback-icon", `ps-form-item__feedback-icon--${status}`)}>
          <Icon size={14} aria-hidden="true" className={status === "validating" ? "ps-form-item__spin" : undefined} />
        </span>
      );
    }
    const ctx = { status: status || "", errors, warnings, hasFeedback: !!hasFeedback, feedbackIcon, isFormItemInput: true, name };
    if (noStyle) {
      ctx.status = (status ?? parent.status) || "";
      ctx.isFormItemInput = parent.isFormItemInput;
      ctx.hasFeedback = !!(hasFeedback ?? parent.hasFeedback);
      ctx.feedbackIcon = hasFeedback !== undefined ? ctx.feedbackIcon : parent.feedbackIcon;
      ctx.name = name ?? parent.name;
    }
    return ctx;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, hasFeedback, noStyle, parent.isFormItemInput, parent.status]);
  return <AntItemStatusContext.Provider value={value}>{children}</AntItemStatusContext.Provider>;
}

function ErrorList({ fieldId, help, helpStatus, errors, warnings, minHeight }) {
  const debErrors = useDebounce(errors);
  const debWarnings = useDebounce(warnings);
  const entries =
    help !== undefined && help !== null
      ? [{ key: "help", text: help, status: helpStatus }]
      : [
          ...debErrors.map((e, i) => ({ key: `error-${i}`, text: e, status: "error" })),
          ...debWarnings.map((w, i) => ({ key: `warning-${i}`, text: w, status: "warning" })),
        ];
  if (!entries.length) return null;
  return (
    <div className="ps-form-item__explain" id={fieldId ? `${fieldId}_help` : undefined} style={minHeight ? { minHeight } : undefined}>
      {entries.map((e) => (
        <div key={e.key} className={cx("ps-form-item__explain-item", e.status && `ps-form-item__explain-item--${e.status}`)}>
          {(e.status === "error" || e.status === "warning") && (
            <CircleAlert size={14} aria-hidden="true" className="ps-form-item__explain-icon" />
          )}
          <span>{e.text}</span>
        </div>
      ))}
    </div>
  );
}

function ItemLabel({ label, htmlFor, required, colon, layout }) {
  const { requiredMark, colon: formColon } = React.useContext(KitFormContext);
  if (!label) return null;
  const vertical = layout === "vertical";
  const computedColon = colon === true || (formColon !== false && colon !== false);
  const haveColon = computedColon && !vertical;
  let children = label;
  if (haveColon && typeof label === "string" && label.trim()) children = label.replace(/[:|：]\s*$/, "");
  const optional = requiredMark === "optional";
  const render = typeof requiredMark === "function";
  if (render) children = requiredMark(children, { required: !!required });
  else if (optional && !required) children = (
    <>
      {children}
      <span className="ps-form-item__optional" title="">
        (optional)
      </span>
    </>
  );
  const markHidden = requiredMark === false || optional || render;
  return (
    <div className="ps-form-item__label">
      <label
        htmlFor={htmlFor}
        title={typeof label === "string" ? label : ""}
        className={cx(
          "ps-form-item__label-text",
          required && !markHidden && "ps-form-item__label-text--required",
          haveColon && "ps-form-item__label-text--colon",
        )}
      >
        {children}
      </label>
    </div>
  );
}

function ItemHolder(props) {
  const { className, style, help, errors, warnings, validateStatus, meta, hasFeedback, hidden, children, fieldId, required, isRequired, onSubItemMetaChange, layout: itemLayout, name, label, colon, extra } = props;
  const { layout: formLayout } = React.useContext(KitFormContext);
  const layout = itemLayout || formLayout;
  const debErrors = useDebounce(errors);
  const debWarnings = useDebounce(warnings);
  const hasHelp = help !== undefined && help !== null;
  const status = getStatus(meta.errors, meta.warnings, meta, "", !!hasFeedback, validateStatus);
  // antd 5's margin offset: with an error the item's own bottom margin (a screen may override it)
  // is measured; the error area is given that height (the extra line follows it) and a last child
  // with the negative margin cancels it, so the error line takes the margin's place
  const itemRef = React.useRef(null);
  const hasError = !!(hasHelp || errors.length || warnings.length);
  const showing = !!(hasHelp || debErrors.length || debWarnings.length);
  const [marginBottom, setMarginBottom] = React.useState(null);
  React.useLayoutEffect(() => {
    if (hasError && itemRef.current) setMarginBottom(Number.parseInt(getComputedStyle(itemRef.current).marginBottom, 10) || 0);
  }, [hasError]);
  React.useEffect(() => {
    if (!showing) setMarginBottom(null);
  }, [showing]);
  return (
    <div
      ref={itemRef}
      className={cx(
        "ps-form-item",
        `ps-form-item--${layout}`,
        (hasHelp || debErrors.length || debWarnings.length) && "ps-form-item--with-help",
        status && hasFeedback && "ps-form-item--has-feedback",
        status === "success" && "ps-form-item--has-success",
        status === "warning" && "ps-form-item--has-warning",
        status === "error" && "ps-form-item--has-error",
        status === "validating" && "ps-form-item--is-validating",
        hidden && "ps-form-item--hidden",
        className,
      )}
      style={style}
    >
      <div className="ps-form-item__row">
        <ItemLabel label={label} htmlFor={fieldId} required={required ?? isRequired} colon={colon} layout={layout} />
        <div className="ps-form-item__control">
          <div className="ps-form-item__control-input">
            <NoStyleItemContext.Provider value={onSubItemMetaChange}>
              <StatusProvider meta={meta} errors={meta.errors} warnings={meta.warnings} hasFeedback={hasFeedback} validateStatus={status} name={name}>
                {children}
              </StatusProvider>
            </NoStyleItemContext.Provider>
          </div>
          {/* mounted only while there is something to show (as antd), so it starts with the errors */}
          {hasHelp || debErrors.length || debWarnings.length ? (
            <ErrorList fieldId={fieldId} help={help} helpStatus={status} errors={debErrors} warnings={debWarnings} minHeight={marginBottom || null} />
          ) : null}
          {extra ? (
            <div className="ps-form-item__extra" id={fieldId ? `${fieldId}_extra` : undefined}>
              {extra}
            </div>
          ) : null}
        </div>
      </div>
      {marginBottom && showing ? <div className="ps-form-item__margin-offset" style={{ marginBottom: -marginBottom }} /> : null}
    </div>
  );
}

// antd's MemoInput: the field's child re-renders only when its control, the element or the aria
// props change (functions in the control count as equal)
function isSimilarControl(a, b) {
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => a[k] === b[k] || typeof a[k] === "function" || typeof b[k] === "function");
}
const MemoInput = React.memo(
  ({ children }) => children,
  (prev, next) =>
    isSimilarControl(prev.control, next.control) &&
    prev.update === next.update &&
    prev.childProps.length === next.childProps.length &&
    prev.childProps.every((v, i) => v === next.childProps[i]),
);

const emptyMeta = () => ({ errors: [], warnings: [], touched: false, validating: false, name: [], validated: false });

function useItemRef() {
  const { itemRef } = React.useContext(KitFormContext);
  const cache = React.useRef({});
  return (name, child) => {
    const childRef = child && typeof child === "object" ? child.ref : undefined;
    const key = name.join("_");
    if (cache.current.name !== key || cache.current.originRef !== childRef) {
      cache.current.name = key;
      cache.current.originRef = childRef;
      cache.current.ref = composeRef(itemRef(name), childRef);
    }
    return cache.current.ref;
  };
}

function FormItem(props) {
  const { name, noStyle, className, dependencies, shouldUpdate, rules, children, required, label, messageVariables, trigger = "onChange", validateTrigger, hidden, help } = props;
  const { name: formName } = React.useContext(KitFormContext);
  const merged = useChildren(children);
  const isRenderProps = typeof merged === "function";
  const notifyParent = React.useContext(NoStyleItemContext);
  const { validateTrigger: contextValidateTrigger } = React.useContext(FieldContext);
  const mergedValidateTrigger = validateTrigger !== undefined ? validateTrigger : contextValidateTrigger;
  const hasName = !(name === undefined || name === null);

  const [subFieldErrors, setSubFieldErrors] = useSafeState({});
  const [meta, setMeta] = useSafeState(emptyMeta);
  const onMetaChange = (next) => {
    setMeta(next.destroy ? emptyMeta() : next);
    if (noStyle && help !== false && notifyParent) notifyParent(next, next.name);
  };
  const onSubItemMetaChange = (subMeta, keys) =>
    setSubFieldErrors((prev) => {
      const clone = { ...prev };
      const key = [...subMeta.name.slice(0, -1), ...keys].join("__SPLIT__");
      if (subMeta.destroy) delete clone[key];
      else clone[key] = subMeta;
      return clone;
    });
  const [mergedErrors, mergedWarnings] = React.useMemo(() => {
    const e = [...meta.errors];
    const w = [...meta.warnings];
    Object.values(subFieldErrors).forEach((s) => {
      e.push(...(s.errors || []));
      w.push(...(s.warnings || []));
    });
    return [e, w];
  }, [subFieldErrors, meta.errors, meta.warnings]);
  const getItemRef = useItemRef();

  const renderLayout = (base, fieldId, isRequired) => {
    if (noStyle && !hidden) {
      return (
        <StatusProvider hasFeedback={props.hasFeedback} validateStatus={props.validateStatus} meta={meta} errors={mergedErrors} warnings={mergedWarnings} noStyle name={name}>
          {base}
        </StatusProvider>
      );
    }
    return (
      <ItemHolder
        {...props}
        className={className}
        fieldId={fieldId}
        isRequired={isRequired}
        errors={mergedErrors}
        warnings={mergedWarnings}
        meta={meta}
        onSubItemMetaChange={onSubItemMetaChange}
      >
        {base}
      </ItemHolder>
    );
  };

  if (!hasName && !isRenderProps && !dependencies) return renderLayout(merged);

  let variables = {};
  if (typeof label === "string") variables.label = label;
  else if (name) variables.label = String(name);
  if (messageVariables) variables = { ...variables, ...messageVariables };

  return (
    <Field {...props} messageVariables={variables} trigger={trigger} validateTrigger={mergedValidateTrigger} onMetaChange={onMetaChange}>
      {(control, renderMeta, context) => {
        const mergedName = toArray(name).length && renderMeta ? renderMeta.name : [];
        const fieldId = getFieldId(mergedName, formName);
        const isRequired =
          required !== undefined
            ? required
            : !!rules?.some((rule) => {
                if (rule && typeof rule === "object" && rule.required && !rule.warningOnly) return true;
                if (typeof rule === "function") {
                  const entity = rule(context);
                  return entity?.required && !entity?.warningOnly;
                }
                return false;
              });
        const mergedControl = { ...control };
        let childNode = null;
        if (Array.isArray(merged) && hasName) {
          childNode = merged;
        } else if (isRenderProps && (!(shouldUpdate || dependencies) || hasName)) {
          childNode = null;
        } else if (dependencies && !isRenderProps && !hasName) {
          childNode = null;
        } else if (React.isValidElement(merged)) {
          const childProps = { ...merged.props, ...mergedControl };
          if (!childProps.id) childProps.id = fieldId;
          if (help || mergedErrors.length > 0 || mergedWarnings.length > 0 || props.extra) {
            const by = [];
            if (help || mergedErrors.length > 0) by.push(`${fieldId}_help`);
            if (props.extra) by.push(`${fieldId}_extra`);
            childProps["aria-describedby"] = by.join(" ");
          }
          if (mergedErrors.length > 0) childProps["aria-invalid"] = "true";
          if (isRequired) childProps["aria-required"] = "true";
          if (supportRef(merged)) childProps.ref = getItemRef(mergedName, merged);
          const triggers = new Set([...toArray(trigger), ...toArray(mergedValidateTrigger)]);
          triggers.forEach((eventName) => {
            childProps[eventName] = (...args) => {
              mergedControl[eventName]?.(...args);
              merged.props[eventName]?.(...args);
            };
          });
          const watching = [childProps["aria-required"], childProps["aria-invalid"], childProps["aria-describedby"]];
          childNode = (
            <MemoInput control={mergedControl} update={merged} childProps={watching}>
              {React.cloneElement(merged, childProps)}
            </MemoInput>
          );
        } else if (isRenderProps && (shouldUpdate || dependencies) && !hasName) {
          childNode = merged(context);
        } else {
          childNode = merged;
        }
        return renderLayout(childNode, fieldId, isRequired);
      }}
    </Field>
  );
}

function useFormInstance() {
  return React.useContext(KitFormContext).form;
}

export const Form = InternalForm;
Form.Item = FormItem;
Form.useForm = useForm;
Form.useWatch = useWatch;
Form.useFormInstance = useFormInstance;
export { FormItem, useWatch, useFormInstance };
export default Form;
