import React from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { cn } from "../lib/cn";
import { getPortalContainer } from "../lib/portal";

// shadcn/ui Popover, ported to JS. Content portals into the kit's `.ps-ui` container.
export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverAnchor = PopoverPrimitive.Anchor;
export const PopoverClose = PopoverPrimitive.Close;

export const PopoverContent = React.forwardRef(function PopoverContent(
  { className, align = "center", sideOffset = 8, ...props },
  ref
) {
  return (
    <PopoverPrimitive.Portal container={getPortalContainer()}>
      <PopoverPrimitive.Content
        ref={ref}
        align={align}
        sideOffset={sideOffset}
        className={cn(
          "tw-z-[1050] tw-rounded-card tw-border tw-border-border tw-bg-surface tw-font-sans tw-text-ps-base tw-text-foreground tw-shadow-overlay tw-outline-none",
          className
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
});
