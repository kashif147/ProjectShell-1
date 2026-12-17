import React from 'react';
import { Select } from '../../ui/select';

function MySelect({ placeholder, options, defaultValue, value, onChange, isMenu, isSimple, width, disabled }) {
  const { Option } = Select;
  return (
    <Select
      showSearch
      placeholder={placeholder}
      className={`${isMenu === true ? "d" : ""}`}
      defaultValue={defaultValue}
      value={value}
      optionFilterProp="children" // Use "children" if filtering by the displayed text
      filterOption={(input, option) =>
        option?.children?.toLowerCase().includes(input.toLowerCase())
      }
      filterSort={(optionA, optionB) =>
        (optionA.children ?? '').toLowerCase().localeCompare((optionB.children ?? '').toLowerCase())
      }
      // Only the width: with antd the border / radius here sat on the wrapper (antd draws the box on
      // an inner element), so they never showed; on the kit Select the root is the box itself.
      style={
        isMenu
          ? { width: "100%" }
          : isSimple
          ? { width: "100%" }
          : width
          ? { width: width }
          : {}
      }
      onChange={onChange}
      onClick={(e) => e.stopPropagation()}
      disabled={disabled}
    >
      {options?.map(option => (
        <Option key={option.value} value={option.label}>
          {option.label}
        </Option>
      ))}
    </Select>
  );
}

export default MySelect;
