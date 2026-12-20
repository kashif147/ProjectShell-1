import React, { useState, useEffect, useRef } from 'react';
import { DatePicker } from "../../ui/date-picker";
import '../../styles/MySelect.css';
import dayjs from 'dayjs';
import { CalendarDays } from 'lucide-react';
import { FieldError, FieldLabelRow, fieldAria } from './fieldParts';

const MyDatePicker1 = ({
  label,
  name,
  value,
  onChange,
  required = false,
  hasError = false,
  errorMessage = 'Required',
  disabled = false,
  placeholder = 'DD/MM/YYYY',
  isMarginBtm = true,
  format = "DD/MM/YYYY",
  extra = null,
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [showCalendar, setShowCalendar] = useState(false);
  const datePickerRef = useRef(null);
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  // Initialize input value from prop
  useEffect(() => {
    if (value && dayjs.isDayjs(value) && value.isValid()) {
      setInputValue(value.format(format));
    } else {
      setInputValue('');
    }
  }, [value, format]);

  // Auto-format function for manual typing
  const autoFormatDate = (inputStr) => {
    const digits = inputStr.replace(/\D/g, '');
    if (digits.length === 0) return '';
    
    let result = '';
    for (let i = 0; i < digits.length && i < 8; i++) {
      if (i === 2 || i === 4) {
        result += '/';
      }
      result += digits[i];
    }
    return result;
  };

  // Handle manual input changes
  const handleInputChange = (e) => {
    if (disabled) return;
    
    const rawValue = e.target.value;
    const formatted = autoFormatDate(rawValue);
    setInputValue(formatted);
    
    if (formatted.length === 10) {
      const parsed = dayjs(formatted, format, true);
      if (parsed.isValid()) {
        onChange(parsed);
      } else {
        onChange(null);
      }
    } else {
      onChange(null);
    }
  };

  // Handle date selection from calendar
  const handleDatePickerChange = (date) => {
    onChange(date);
    if (date) {
      setInputValue(date.format(format));
    } else {
      setInputValue('');
    }
    setShowCalendar(false);
  };

  // Handle input focus
  const handleInputFocus = () => {
    setIsFocused(true);
  };

  // Handle input blur
  const handleInputBlur = (e) => {
    setTimeout(() => {
      if (containerRef.current && !containerRef.current.contains(document.activeElement)) {
        setIsFocused(false);
        setShowCalendar(false);
        if (inputValue && inputValue.length < 10) {
          setInputValue('');
          onChange(null);
        }
      }
    }, 100);
  };

  // Handle calendar icon click
  const handleCalendarClick = () => {
    if (disabled) return;
    if (!showCalendar) {
      // The icon does not take focus (mouse down is prevented): move it into this field, so the
      // calendar's Escape and outside-focus handling apply even when another field had focus.
      // Otherwise Escape reached the drawer from that field, closing it and leaving the calendar
      // open on the page (3e-1a DEV check).
      if (inputRef.current && document.activeElement !== inputRef.current) inputRef.current.focus();
      setShowCalendar(true);
    }
  };

  // Handle key events
  const handleKeyDown = (e) => {
    if (!/[\d]|Backspace|Delete|Tab|Escape|Enter|Arrow/.test(e.key)) {
      e.preventDefault();
    }
    
    if (e.key === 'ArrowDown' || (e.altKey && e.key === 'ArrowDown')) {
      e.preventDefault();
      handleCalendarClick();
    }
    
    if (e.key === 'Escape' && showCalendar) {
      // The calendar (opened from the icon while focus stays here) takes this Escape: mark it
      // handled so a drawer or modal around the field stays open; the next Escape closes it.
      e.preventDefault();
      e.stopPropagation();
      setShowCalendar(false);
    }
  };

  // Custom popup container to position calendar properly
  const getPopupContainer = () => {
    return containerRef.current || document.body;
  };

  // Custom calendar placement to reduce gap
  const calendarPopupStyle = {
    position: 'absolute',
    top: '100%', // Position directly below the input
    left: 0,
    marginTop: '4px', // Small gap instead of default large gap
    zIndex: 1050,
  };

  const showError = hasError && !disabled;
  const errorId = `${name || 'date'}-error`;
  const aria = fieldAria({ errorId, showError, required });
  const inputClassName = [
    'my-date-input',
    showError && 'is-error',
    isFocused && !disabled && 'is-focused',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className="ps-field"
      style={{ marginBottom: isMarginBtm ? '16px' : '0' }}
      ref={containerRef}
    >
      <FieldLabelRow
        htmlFor={name}
        label={label}
        required={required}
        extra={extra}
        labelClassName="mb-0"
        always
      />
      <div className="my-date-control">
        {/* Manual Input Field */}
        <input
          ref={inputRef}
          type="text"
          name={name}
          id={name}
          value={inputValue}
          onChange={handleInputChange}
          onFocus={handleInputFocus}
          onBlur={handleInputBlur}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          placeholder={placeholder}
          className={inputClassName}
          maxLength={10}
          autoComplete="off"
          {...aria}
        />
        
        {/* Calendar Icon */}
        <span
          className="my-date-input__icon"
          onClick={handleCalendarClick}
          onMouseDown={(e) => e.preventDefault()}
          role="button"
          tabIndex={-1}
          aria-label="Open calendar"
          aria-disabled={disabled || undefined}
        >
          <CalendarDays size={16} aria-hidden="true" />
        </span>

        {/* DatePicker for calendar functionality - Positioned properly */}
        <DatePicker
          ref={datePickerRef}
          style={{ 
            position: 'absolute',
            top: '100%',
            left: 0,
            opacity: 0,
            pointerEvents: 'none',
            width: '1px',
            height: '1px',
          }}
          value={value && dayjs.isDayjs(value) ? value : null}
          onChange={handleDatePickerChange}
          format={format}
          allowClear={false}
          open={showCalendar}
          onOpenChange={(open) => {
            setShowCalendar(open);
            if (!open) {
              inputRef.current?.focus();
            }
          }}
          getPopupContainer={getPopupContainer}
          inputReadOnly={true}
          // Custom dropdown alignment
          dropdownAlign={{
            points: ['tl', 'bl'], // top-left of popup to bottom-left of target
            offset: [0, 4], // No horizontal offset, 4px vertical gap
            overflow: { adjustX: true, adjustY: true }
          }}
        />
      </div>
      {showError && <FieldError id={errorId}>{errorMessage}</FieldError>}
    </div>
  );
};

export default MyDatePicker1;