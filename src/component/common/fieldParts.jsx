/**
 * Shared field presentation for the form wrappers (`MyInput`, `CustomSelect`, `MyDatePicker`,
 * `MyDatePicker1`), Refined Enterprise standard (Phase 3a): label on top (13px medium), red
 * asterisk for required, inline error under the control with an icon. Styles: `FieldRefined.css`.
 *
 * The label row keeps the legacy `d-flex justify-content-between align-items-center` class names
 * (and `label-extra` on the extra slot) because screen stylesheets (membership form, application
 * form) select on them. The application form lays a field out as a two-row grid (label row, then
 * control), so a wrapper that always rendered the row before (`CustomSelect`, the date pickers)
 * passes `always` and keeps rendering it, empty, when there is no label.
 */
import React from "react";
import { CircleAlert } from "lucide-react";
import "../../styles/FieldRefined.css";

export function FieldLabelRow({ htmlFor, label, required, extra, labelClassName = "", always = false }) {
  const empty = !label && !required && !extra;
  if (empty && !always) return null;
  return (
    <div
      className={`my-input-label-row${empty ? " my-input-label-row--empty" : ""} d-flex justify-content-between align-items-center`}
    >
      {empty ? null : label || required ? (
        <label htmlFor={htmlFor} className={`my-input-label ${labelClassName}`.trim()}>
          {label}
          {required && (
            <span className="required-star" aria-hidden="true">
              *
            </span>
          )}
        </label>
      ) : (
        <span />
      )}
      {extra && <div className="label-extra my-input-label-extra">{extra}</div>}
    </div>
  );
}

export function FieldError({ id, children }) {
  if (!children) return null;
  return (
    <p className="my-input-error" id={id}>
      <CircleAlert aria-hidden="true" size={14} className="my-input-error__icon" />
      <span>{children}</span>
    </p>
  );
}

/** aria props for a control: invalid + described by its error, required. */
export function fieldAria({ errorId, showError, required }) {
  return {
    "aria-invalid": showError ? true : undefined,
    "aria-describedby": showError ? errorId : undefined,
    "aria-required": required ? true : undefined,
  };
}
