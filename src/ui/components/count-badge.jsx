import React from "react";
import { cn } from "../lib/cn";

/** Small unread/count badge pinned to the top-right of its (relative) parent. Hidden at 0. */
export function CountBadge({ count, max = 99, className }) {
  if (!count) return null;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "tw-pointer-events-none tw-absolute -tw-right-0.5 -tw-top-0.5 tw-grid tw-h-4 tw-min-w-4 tw-place-items-center tw-rounded-full tw-bg-danger tw-px-1 tw-text-[10px] tw-font-semibold tw-leading-none tw-text-white tw-ring-2 tw-ring-white/80",
        className
      )}
    >
      {count > max ? `${max}+` : count}
    </span>
  );
}
