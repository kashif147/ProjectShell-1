import React from "react";
import { cn } from "../lib/cn";

/** Initials of a name or label: "Dana Doyle" -> "DD". */
export function initialsOf(text, max = 2) {
  return String(text || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, max)
    .map((w) => w[0].toUpperCase())
    .join("");
}

const SIZES = {
  sm: "tw-size-7 tw-text-[11px]",
  default: "tw-size-8 tw-text-ps-xs",
  lg: "tw-size-14 tw-text-[18px]",
};

/** Round initials avatar (Refined Enterprise). `tone="brand"` uses the tenant's soft brand fill. */
export function Avatar({ name, initials, size = "default", tone = "neutral", className, ...props }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "tw-inline-grid tw-flex-none tw-place-items-center tw-rounded-full tw-border tw-font-semibold tw-leading-none",
        SIZES[size] || SIZES.default,
        tone === "brand"
          ? "tw-border-brand-line tw-bg-brand-soft tw-text-brand-strong"
          : "tw-border-border tw-bg-surface-3 tw-text-foreground",
        className
      )}
      {...props}
    >
      {initials || initialsOf(name) || "?"}
    </span>
  );
}
