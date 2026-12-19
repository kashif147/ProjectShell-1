import React, { useState } from 'react';
import { DatePicker } from "../../ui/date-picker";
import dayjs from "dayjs";
import '../../styles/MySelect.css';
import { FieldError, FieldLabelRow, fieldAria } from './fieldParts';

// ✅ ADD THESE TWO LINES BELOW
import customParseFormat from "dayjs/plugin/customParseFormat";
dayjs.extend(customParseFormat);


const MyDatePicker = ({
  label,
  name,
  value,
  onChange,
  required = false,
  hasError = false,
  errorMessage = 'Required',
  disabled = false,
  placeholder = 'Select date',
  isMarginBtm = true,
  extra = null,
  picker = 'date',
  format = "DD/MM/YYYY",
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const showError = hasError && !disabled;
  const errorId = `${name || 'date'}-error`;
  const aria = fieldAria({ errorId, showError, required });

  return (
    <div className={`ps-field${isMarginBtm ? ' my-input-wrapper' : ''}`}>
      <FieldLabelRow
        htmlFor={name}
        label={label}
        required={required}
        extra={extra}
        labelClassName="mb-0"
        always
      />

      <div
        className={`my-input-container ${hasError ? 'error' : ''} ${isFocused ? 'focused' : ''
          } ${disabled ? 'disabled' : ''}`}
      >
        <DatePicker
          name={name}
          onChange={onChange}
          // ✅ check if value is already a valid dayjs object to prevent reference instability
          value={value ? (dayjs.isDayjs(value) ? value : dayjs(value)) : null}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          disabled={disabled}
          className="my-input-field-select"
          placeholder={placeholder}
          format={format}
          picker={picker}
          allowClear
          id={name}
          {...aria}
        />
      </div>
      {showError && <FieldError id={errorId}>{errorMessage}</FieldError>}
    </div>
  );
};

export default MyDatePicker;
