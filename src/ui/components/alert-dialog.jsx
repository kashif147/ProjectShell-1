import React from "react";
import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog";
import { Info, TriangleAlert, X } from "lucide-react";
import { cn } from "../lib/cn";
import { getPortalContainer } from "../lib/portal";

// shadcn/ui AlertDialog, ported to JS and to the Refined Enterprise modal standard (Gate 3):
// tone icon, title, description and close in the header; actions in a footer on surface-2 with
// Cancel then the primary action rightmost; widths S/M/L 400/560/720. Below 600px the icon is
// hidden and the buttons stack, primary first. Outside clicks never close an alert dialog.
//
// z-index 2000 matches Ant Design's confirm modals, so a kit confirm opened from an antd Modal or
// Drawer (z-index 1000) sits above it, as before.

export const AlertDialog = AlertDialogPrimitive.Root;
export const AlertDialogTrigger = AlertDialogPrimitive.Trigger;

const SIZES = { s: "tw-w-modal-s", m: "tw-w-modal-m", l: "tw-w-modal-l" };

export const AlertDialogContent = React.forwardRef(function AlertDialogContent(
  { className, size = "s", allowOverflow = false, children, ...props },
  ref
) {
  return (
    <AlertDialogPrimitive.Portal container={getPortalContainer()}>
      <AlertDialogPrimitive.Overlay
        className="tw-fixed tw-inset-0 tw-z-[2000] tw-bg-[rgba(16,24,40,0.44)] tw-animate-overlay-in motion-reduce:tw-animate-none"
      />
      {/* Centring wrapper: a flex box keeps transform free for the entry animation. */}
      <div className="tw-pointer-events-none tw-fixed tw-inset-0 tw-z-[2000] tw-flex tw-items-center tw-justify-center tw-p-4">
        <AlertDialogPrimitive.Content
          ref={ref}
          className={cn(
            "tw-pointer-events-auto tw-flex tw-max-h-[calc(100vh-32px)] tw-max-w-full tw-flex-col tw-rounded-card tw-border tw-border-border tw-bg-surface tw-font-sans tw-text-ps-base tw-text-foreground tw-shadow-overlay tw-outline-none tw-animate-pop motion-reduce:tw-animate-none",
            // allowOverflow: short content with a popup that renders inside it (a date picker's
            // calendar) shows over the dialog edge instead of being clipped by a scroll area.
            allowOverflow ? "tw-overflow-visible" : "tw-overflow-hidden",
            SIZES[size] || SIZES.s,
            className
          )}
          {...props}
        >
          {children}
        </AlertDialogPrimitive.Content>
      </div>
    </AlertDialogPrimitive.Portal>
  );
});

const TONE_ICONS = { danger: TriangleAlert, info: Info, default: Info };

/** Header: tone icon (optional), title, description/body, close button. Scrolls if content is long. */
export function AlertDialogHeader({ tone = "default", showIcon = true, title, children, onClose, closeLabel = "Close", allowOverflow = false }) {
  const Icon = TONE_ICONS[tone] || Info;
  return (
    <div className={cn("tw-flex tw-min-h-0 tw-flex-1 tw-items-start tw-gap-3.5 tw-pb-5 tw-pl-6 tw-pr-5 tw-pt-[22px] max-[599px]:tw-pl-5", allowOverflow ? "" : "tw-overflow-auto")}>
      {showIcon ? (
        <span
          aria-hidden="true"
          data-tone={tone}
          className={cn(
            "tw-inline-grid tw-size-10 tw-flex-none tw-place-items-center tw-rounded-full max-[599px]:tw-hidden",
            tone === "danger"
              ? "tw-bg-danger-soft tw-text-danger tw-ring-[6px] tw-ring-danger-soft/55"
              : "tw-bg-surface-3 tw-text-foreground-2"
          )}
        >
          <Icon className="tw-size-5" />
        </span>
      ) : null}
      <div className="tw-min-w-0 tw-flex-1 tw-pt-0.5">
        <AlertDialogPrimitive.Title className="tw-m-0 tw-font-display tw-text-[18px] tw-font-semibold tw-leading-[26px] tw-text-foreground">
          {title}
        </AlertDialogPrimitive.Title>
        {children}
      </div>
      {onClose ? (
        <button
          type="button"
          aria-label={closeLabel}
          onClick={onClose}
          className="-tw-mr-1 -tw-mt-1.5 tw-inline-grid tw-size-9 tw-flex-none tw-place-items-center tw-rounded-control tw-text-foreground-2 tw-transition-colors hover:tw-bg-surface-3 hover:tw-text-foreground focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-ring motion-reduce:tw-transition-none"
        >
          <X className="tw-size-5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

export const AlertDialogDescription = React.forwardRef(function AlertDialogDescription(
  { className, ...props },
  ref
) {
  return (
    <AlertDialogPrimitive.Description
      ref={ref}
      className={cn("tw-m-0 tw-mt-1 tw-text-ps-base tw-leading-normal tw-text-foreground-2", className)}
      {...props}
    />
  );
});

/** Footer: Cancel then primary, right-aligned; stacked full width (primary first) below 600px. */
export function AlertDialogFooter({ className, children }) {
  return (
    <div
      className={cn(
        "tw-flex tw-flex-none tw-items-center tw-justify-end tw-gap-2 tw-rounded-b-card tw-border-t tw-border-border tw-bg-surface-2 tw-px-6 tw-py-3.5",
        "max-[599px]:tw-flex-col-reverse max-[599px]:tw-items-stretch max-[599px]:tw-px-5",
        className
      )}
    >
      {children}
    </div>
  );
}
