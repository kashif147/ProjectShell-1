import React, { useId, useMemo, useState } from "react";
import { Select } from "../../ui/select";
import "../../styles/MySelect.css";
import { FieldError, FieldLabelRow, fieldAria } from "./fieldParts";

function sortSelectOptions(options = []) {
  return [...options].sort((a, b) =>
    String(a?.label ?? "").localeCompare(String(b?.label ?? ""), undefined, {
      sensitivity: "base",
    }),
  );
}

function getOptionValue(opt, isIDs) {
  if (isIDs) return opt.key ?? opt.value ?? opt.label;
  return opt.label ?? opt.value ?? opt.key;
}

function resolveDisplayedValue(value, isObjectValue) {
  if (value == null || value === "") return "";
  if (isObjectValue && typeof value === "object") {
    return value.label ?? value.name ?? value.value ?? "";
  }
  return value;
}

const CustomSelect = ({
  label,
  id,
  name,
  value,
  onChange,
  options = [],
  required = false,
  hasError = false,
  errorMessage = "Required",
  disabled = false,
  placeholder = "Select...",
  isMarginBtm = true,
  extra = null,
  isIDs = false,
  isObjectValue = false,
  showSearch = false,
  sortOptions = false,
  allowClear = true,
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const autoId = useId().replace(/:/g, "");
  const selectId = id ?? (name ? String(name) : `select-${autoId}`);
  const canClear = allowClear && !disabled;
  const useAntSelect = showSearch || canClear;

  const preparedOptions = useMemo(() => {
    const list = sortOptions ? sortSelectOptions(options) : options;
    return list.map((opt, index) => ({
      ...opt,
      optionValue: getOptionValue(opt, isIDs),
      optionKey: opt.key || opt.value || opt.label || index,
    }));
  }, [options, sortOptions, isIDs]);

  const emitChange = (selectedValue, sourceEvent = null) => {
    if (isObjectValue) {
      const selectedOption = preparedOptions.find(
        (opt) => String(opt.optionValue) === String(selectedValue),
      );
      if (selectedOption) {
        onChange({
          ...(sourceEvent || {}),
          target: {
            ...(sourceEvent?.target || {}),
            value: selectedOption,
          },
        });
        return;
      }
    }

    if (sourceEvent) {
      onChange(sourceEvent);
      return;
    }

    onChange({
      target: {
        name: name || "Select",
        value: selectedValue,
      },
    });
  };

  const handleNativeSelectChange = (e) => {
    emitChange(e.target.value, e);
  };

  const handleAntSelectChange = (selectedValue) => {
    if (selectedValue === undefined || selectedValue === null) {
      emitChange("");
      return;
    }
    emitChange(selectedValue);
  };

  const normalizedValue = resolveDisplayedValue(value, isObjectValue);
  const antSelectValue =
    normalizedValue === "" ? undefined : normalizedValue;

  const showError = hasError && !disabled;
  const errorId = `${selectId}-error`;
  const aria = fieldAria({ errorId, showError, required });

  const antSelectOptions = preparedOptions.map((opt) => ({
    value: opt.optionValue,
    label: opt.label,
    key: opt.optionKey,
  }));

  return (
    <div className={`ps-field${isMarginBtm ? " my-input-wrapper" : ""}`}>
      <FieldLabelRow
        htmlFor={selectId}
        label={label}
        required={required}
        extra={extra}
        labelClassName="mb-0"
        always
      />

      <div
        className={`my-input-container ${hasError ? "error" : ""} ${
          isFocused ? "focused" : ""
        } ${disabled ? "disabled" : ""}`}
      >
        {useAntSelect ? (
          <Select
            id={selectId}
            variant="borderless"
            showSearch={showSearch}
            allowClear={canClear}
            placeholder={placeholder}
            value={antSelectValue}
            disabled={disabled}
            className="my-input-ant-select"
            classNames={{ popup: "my-input-ant-select-dropdown" }}
            optionFilterProp="label"
            filterOption={
              showSearch
                ? (input, option) =>
                    String(option?.label ?? "")
                      .toLowerCase()
                      .includes(String(input ?? "").toLowerCase())
                : undefined
            }
            options={antSelectOptions}
            onChange={handleAntSelectChange}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            {...aria}
          />
        ) : (
          <select
            id={selectId}
            name={name || "Select"}
            value={normalizedValue}
            onChange={handleNativeSelectChange}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            className={`my-input-field-select ${hasError ? "error" : ""} ${
              disabled ? "disabled-select" : ""
            }`}
            disabled={disabled}
            {...aria}
          >
            <option value="" className={hasError ? "placeholder-error" : ""}>
              {placeholder}
            </option>
            {preparedOptions.map((opt) => (
              <option key={opt.optionKey} value={opt.optionValue}>
                {opt.label}
              </option>
            ))}
          </select>
        )}
      </div>
      {showError && <FieldError id={errorId}>{errorMessage}</FieldError>}
    </div>
  );
};

export default CustomSelect;
