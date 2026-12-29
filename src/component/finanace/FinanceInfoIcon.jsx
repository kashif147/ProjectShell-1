import React from "react";
import { Tooltip } from "../../ui/tooltip";
import { InfoCircleOutlined } from "@ant-design/icons";

/**
 * Small help icon with tooltip for finance labels and column headers.
 */
export default function FinanceInfoIcon({
  title,
  ariaLabel = "More information",
  style,
}) {
  if (!title) return null;
  return (
    <Tooltip title={title}>
      <InfoCircleOutlined
        aria-label={ariaLabel}
        onClick={(e) => e.stopPropagation()}
        style={{
          color: "var(--theme-text-muted)",
          fontSize: 12,
          flexShrink: 0,
          cursor: "help",
          ...style,
        }}
      />
    </Tooltip>
  );
}

export function FinanceLabelWithInfo({ label, help, labelStyle, style }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        minWidth: 0,
        maxWidth: "100%",
        ...style,
      }}
    >
      <span
        style={{
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          ...labelStyle,
        }}
      >
        {label}
      </span>
      <FinanceInfoIcon title={help} ariaLabel={`About ${label}`} />
    </span>
  );
}

// In a narrow column the label truncates with an ellipsis and the info icon stays whole (the table's
// title box clips its overflow, which used to cut the icon off at the right edge).
export function FinanceColumnTitle({ label, help }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, minWidth: 0, maxWidth: "100%" }}>
      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>
        {label}
      </span>
      <FinanceInfoIcon title={help} ariaLabel={`About column ${label}`} />
    </span>
  );
}
