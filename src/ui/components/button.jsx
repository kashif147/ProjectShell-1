import React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { cn } from "../lib/cn";

// shadcn/ui Button, ported to JS and to ProjectShell tokens. `variant="shell"` is for controls that
// sit on the shell's dark surfaces (top bar, side nav).
export const buttonVariants = cva(
  "tw-inline-flex tw-items-center tw-justify-center tw-gap-2 tw-whitespace-nowrap tw-rounded-control tw-font-medium tw-transition-colors focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-ring disabled:tw-pointer-events-none disabled:tw-opacity-50 [&_svg]:tw-pointer-events-none [&_svg]:tw-shrink-0",
  {
    variants: {
      variant: {
        default: "tw-bg-brand tw-text-brand-fg hover:tw-bg-brand-strong",
        outline: "tw-border tw-border-border-control tw-bg-surface tw-text-foreground hover:tw-bg-surface-3",
        secondary: "tw-bg-surface-3 tw-text-foreground hover:tw-bg-border",
        ghost: "tw-text-foreground-2 hover:tw-bg-surface-3 hover:tw-text-foreground",
        destructive: "tw-bg-danger tw-text-white hover:tw-bg-danger/90",
        link: "tw-text-brand-strong tw-underline-offset-4 hover:tw-underline",
        shell: "tw-text-shell-fg hover:tw-bg-shell-hover focus-visible:tw-outline-white aria-expanded:tw-bg-shell-chip",
      },
      size: {
        default: "tw-h-control tw-px-3 tw-text-ps-base",
        sm: "tw-h-control-sm tw-px-2.5 tw-text-ps-sm",
        lg: "tw-h-control-lg tw-px-4 tw-text-ps-base",
        icon: "tw-h-9 tw-w-9 tw-p-0 [&_svg]:tw-size-5",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
);

export const Button = React.forwardRef(function Button(
  { className, variant, size, asChild = false, type, ...props },
  ref
) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      ref={ref}
      type={asChild ? type : type || "button"}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
});
