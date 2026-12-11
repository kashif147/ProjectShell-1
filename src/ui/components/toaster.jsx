import React from "react";
import { Toaster } from "sonner";

// One toaster for the app (mounted in App.js). Toasts come from `message` / `notification` in
// src/ui/feedback.js: messages top-centre, notifications top-right by default, both below the top
// bar so they never cover its controls. Refined notice styling: 8px radius, one border, overlay
// shadow. Sonner turns its own slide/fade off under prefers-reduced-motion; the loading spinner
// uses motion-reduce:.
const TOAST_CLASSES = {
  toast:
    "tw-pointer-events-auto tw-flex tw-w-full tw-items-start tw-gap-2.5 tw-rounded-menu tw-border tw-border-border tw-bg-surface tw-px-3.5 tw-py-3 tw-font-sans tw-text-ps-base tw-text-foreground tw-shadow-overlay",
  icon: "tw-mt-0.5 tw-flex tw-shrink-0 tw-items-center",
  content: "tw-flex tw-min-w-0 tw-flex-1 tw-flex-col tw-gap-0.5",
  title: "tw-break-words tw-leading-5",
  description: "tw-break-words tw-text-ps-sm tw-leading-5 tw-text-foreground-2",
  closeButton:
    "tw-order-last -tw-my-1 -tw-mr-1.5 tw-flex tw-size-7 tw-shrink-0 tw-cursor-pointer tw-items-center tw-justify-center tw-rounded-control tw-bg-transparent tw-text-foreground-3 hover:tw-bg-surface-3 hover:tw-text-foreground focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-ring [&_svg]:tw-size-3.5",
};

export function AppToaster() {
  return (
    <div className="ps-ui">
      <Toaster
        position="top-center"
        offset={{ top: "calc(var(--ps-top, 56px) + 8px)", right: 16, left: 16 }}
        mobileOffset={{ top: "calc(var(--ps-top, 56px) + 8px)", right: 12, left: 12 }}
        visibleToasts={12}
        expand
        gap={8}
        containerAriaLabel="Notifications"
        toastOptions={{ unstyled: true, classNames: TOAST_CLASSES }}
      />
    </div>
  );
}
