import React from "react";
import { createPortal } from "react-dom";
import * as PopperPrimitive from "@radix-ui/react-popper";
import { getLegacyPortalContainer } from "./lib/portal";
import { mergeHandlers, placementToSide, stackedZIndex } from "./lib/overlay";

/**
 * Tooltip: drop-in replacement for antd's <Tooltip>, positioned with Radix Popper.
 *
 * Behaviour kept from antd (measured in Chrome against antd 5.29):
 * - Hover shows it after mouseEnterDelay (0.1s) and hides it mouseLeaveDelay (0.1s) after the
 *   pointer leaves; moving onto the tooltip keeps it open. Disabled buttons still show it.
 * - trigger "hover" (default), "focus", "click" or an array of them; "hover" alone does not open
 *   on keyboard focus. Clicking a hovered child keeps the tooltip and runs the child's onClick.
 * - No title (empty, null, undefined; 0 counts as a title): the child renders without a tooltip.
 *   A string or fragment child is wrapped in a <span>, as antd does.
 * - Props passed by a wrapping component (e.g. a pop-confirm's onClick) reach the child.
 * - open / defaultOpen / onOpenChange.
 *
 * Differences, deliberate:
 * - Refined look (dark surface, 13px, 6px radius). `color` sets the background, as in antd (the
 *   title's own text colour then applies, e.g. dark notes on a white tooltip); overlayStyle /
 *   classNames are ignored.
 * - Titles are legacy content, so the tooltip renders outside the kit's `.ps-ui` scope
 *   (getLegacyPortalContainer): lists, paragraphs and inline styles inside keep their antd look.
 * - Escape hides a showing tooltip without consuming the key, so the same press still closes a
 *   surrounding pop-confirm, dialog or drawer. It has no dismiss layer of its own.
 * - The tooltip is linked to its trigger with aria-describedby while shown.
 *
 * z-index: 1070 (antd's Tooltip) at page level, 70 above the layer it opens from inside nested
 * antd Drawers/Modals.
 */

const BASE_Z_INDEX = 1070;
const toArray = (v) => (Array.isArray(v) ? v : [v]);

export function Tooltip({
  title,
  overlay,
  placement = "top",
  trigger = "hover",
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  mouseEnterDelay = 0.1,
  mouseLeaveDelay = 0.1,
  children,
  color,
  // antd styling / container props: accepted and ignored (kit look, kit portal).
  overlayStyle,
  overlayInnerStyle,
  overlayClassName,
  rootClassName,
  classNames,
  styles,
  getPopupContainer,
  getTooltipContainer,
  arrow,
  destroyTooltipOnHide,
  destroyOnHidden,
  autoAdjustOverflow,
  align,
  zIndex: _zIndex,
  afterOpenChange,
  fresh,
  ...rest
}) {
  const content = title === 0 ? title : overlay || title;
  const noTitle = !title && !overlay && title !== 0;
  const controlled = openProp !== undefined;
  const [innerOpen, setInnerOpen] = React.useState(defaultOpen);
  const open = (controlled ? !!openProp : innerOpen) && !noTitle;
  const [zIndex, setZIndex] = React.useState(BASE_Z_INDEX);
  const triggerRef = React.useRef(null);
  const timerRef = React.useRef(null);
  const id = `ps-tooltip-${React.useId().replace(/:/g, "")}`;
  const triggers = toArray(trigger);
  // Stable: Radix re-reads the anchor after every render.
  const virtualRef = React.useRef({
    getBoundingClientRect: () =>
      triggerRef.current
        ? triggerRef.current.getBoundingClientRect()
        : new DOMRect(),
    get contextElement() {
      return triggerRef.current || undefined;
    },
  });

  const clearTimer = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  };
  React.useEffect(() => clearTimer, []);

  const setOpen = (value) => {
    clearTimer();
    if (noTitle) return;
    if (value && triggerRef.current)
      setZIndex(stackedZIndex(triggerRef.current, BASE_Z_INDEX, 70));
    if (!controlled) setInnerOpen(value);
    if (onOpenChange && value !== open) onOpenChange(value);
  };
  const later = (value, seconds) => {
    clearTimer();
    timerRef.current = setTimeout(
      () => setOpen(value),
      Math.max(0, seconds * 1000),
    );
  };
  const remember = (event) => {
    if (event && event.currentTarget instanceof Element)
      triggerRef.current = event.currentTarget;
  };

  // Escape hides it but stays available to whatever else listens (no stopPropagation).
  React.useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    // Capture phase: overlays that stop Escape from reaching an antd Drawer (pop-confirm) must
    // not leave a tooltip showing.
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  });

  const ours = {};
  if (triggers.includes("hover")) {
    // Pointer events too, as antd's trigger does: Chrome sends them to disabled buttons, where
    // mouse events never arrive (a disabled Approve explains why through its tooltip).
    const enter = (e) => {
      remember(e);
      later(true, mouseEnterDelay);
    };
    const leave = () => later(false, mouseLeaveDelay);
    ours.onMouseEnter = enter;
    ours.onPointerEnter = enter;
    ours.onMouseLeave = leave;
    ours.onPointerLeave = leave;
  }
  if (triggers.includes("focus")) {
    ours.onFocus = (e) => {
      remember(e);
      setOpen(true);
    };
    ours.onBlur = () => setOpen(false);
  }
  if (triggers.includes("click")) {
    ours.onClick = (e) => {
      remember(e);
      setOpen(!open);
    };
  }

  const child =
    React.isValidElement(children) && children.type !== React.Fragment ? (
      children
    ) : (
      <span>{children}</span>
    );
  const describedBy = open
    ? [child.props["aria-describedby"], id].filter(Boolean).join(" ")
    : child.props["aria-describedby"];
  const cloned = React.cloneElement(child, {
    ...mergeHandlers(child.props, rest, ours),
    "aria-describedby": describedBy,
  });

  const [side, alignment] = placementToSide(placement);

  // Same tree shape open or closed, so the child never remounts when the tooltip appears.
  return (
    <>
      {cloned}
      {open ? (
        <PopperPrimitive.Root>
          <PopperPrimitive.Anchor virtualRef={virtualRef} />
          {createPortal(
            <PopperPrimitive.Content
              side={side}
              align={alignment}
              sideOffset={6}
              collisionPadding={8}
              id={id}
              role="tooltip"
              data-ps-tooltip=""
              // Plain class names only on the element Radix measures (jsdom selector bug, tests only).
              className="ps-tooltip"
              style={{ zIndex }}
              onMouseEnter={triggers.includes("hover") ? clearTimer : undefined}
              onMouseLeave={
                triggers.includes("hover")
                  ? () => later(false, mouseLeaveDelay)
                  : undefined
              }
            >
              <div
                className="ps-legacy-tooltip"
                style={color ? { background: color } : undefined}
              >
                {typeof content === "function" ? content() : content}
              </div>
            </PopperPrimitive.Content>,
            getLegacyPortalContainer(),
          )}
        </PopperPrimitive.Root>
      ) : null}
    </>
  );
}

export default Tooltip;
