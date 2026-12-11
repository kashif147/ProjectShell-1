import React from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { CircleAlert, LoaderCircle, TriangleAlert } from "lucide-react";
import { cn } from "./lib/cn";
import { getPortalContainer } from "./lib/portal";
import { Button } from "./components/button";

/**
 * PopConfirm: drop-in replacement for antd's <Popconfirm>, on the kit Popover (Radix, non-modal).
 *
 * Behaviour kept from antd (see antd/es/popconfirm and _util/ActionButton):
 * - Clicking the child toggles the panel. The child is cloned with a merged onClick, as antd does,
 *   so a disabled or loading antd Button does not open it, and Tooltip / Radio children work.
 * - OK calls onConfirm(event). A non-promise result closes the panel. A promise shows a busy OK
 *   button, closes on resolve and stays open on reject. The rejection is re-raised as antd does (an
 *   unhandled rejection), so the global handler in src/index.js (chunk-load reload) and console
 *   error reporting still see it; callers' own error messages are untouched. Repeat
 *   clicks while busy are ignored. No onConfirm: OK just closes.
 * - Cancel closes, then calls onCancel(event). Escape and outside clicks close without onCancel.
 * - Props: title, description, okText ("OK"), cancelText ("Cancel"), okType, okButtonProps
 *   {danger, disabled, loading}, cancelButtonProps {disabled}, showCancel, icon (null hides it),
 *   placement (antd names), disabled, open / onOpenChange. Button classNames and styles are
 *   ignored: buttons follow the kit standard.
 *
 * Differences, deliberate:
 * - Focus moves to Cancel on open (antd left it on the trigger), so Enter never confirms by
 *   accident; it returns to the trigger on close unless the user clicked elsewhere.
 * - Escape closes only this panel; it does not also reach an antd Drawer or Modal around it.
 * - Danger (okType "danger" or okButtonProps.danger) shows a red OK button and a warning icon.
 *
 * z-index: at least 1060 (antd's Popconfirm), and 60 above the highest z-index among the trigger's
 * ancestors when it opens, so it stays on top inside nested antd Drawers/Modals (antd stacks those
 * at 1200, 1300...). Kit and antd confirm dialogs (2000) stay above it.
 */

const PLACEMENTS = {
  top: ["top", "center"],
  topLeft: ["top", "start"],
  topRight: ["top", "end"],
  bottom: ["bottom", "center"],
  bottomLeft: ["bottom", "start"],
  bottomRight: ["bottom", "end"],
  left: ["left", "center"],
  leftTop: ["left", "start"],
  leftBottom: ["left", "end"],
  right: ["right", "center"],
  rightTop: ["right", "start"],
  rightBottom: ["right", "end"],
};

const isThenable = (v) => !!v && typeof v.then === "function";

const BASE_Z_INDEX = 1060;

/** Highest numeric z-index among an element's ancestors (0 if none). */
function ancestorZIndex(el) {
  let max = 0;
  for (
    let node = el;
    node && node.nodeType === 1 && node !== document.body;
    node = node.parentElement
  ) {
    try {
      const z = parseInt(window.getComputedStyle(node).zIndex, 10);
      if (!Number.isNaN(z) && z > max) max = z;
    } catch (e) {
      // jsdom can throw on unusual class names; browsers do not.
    }
  }
  return max;
}

export function PopConfirm({
  title,
  description,
  onConfirm,
  onCancel,
  okText = "OK",
  cancelText = "Cancel",
  okType = "primary",
  okButtonProps = {},
  cancelButtonProps = {},
  showCancel = true,
  icon,
  placement = "top",
  disabled = false,
  open: openProp,
  onOpenChange,
  children,
}) {
  const controlled = openProp !== undefined;
  const [innerOpen, setInnerOpen] = React.useState(false);
  const open = controlled ? !!openProp : innerOpen;
  const [busy, setBusy] = React.useState(false);
  const [zIndex, setZIndex] = React.useState(BASE_Z_INDEX);
  const pendingRef = React.useRef(false);
  const triggerRef = React.useRef(null);
  const cancelRef = React.useRef(null);
  const contentRef = React.useRef(null);
  const interactedOutsideRef = React.useRef(false);
  // Ids without ":" (React's useId format): jsdom's selector engine throws on them when a
  // stylesheet has a :focus-visible rule, which broke tests of screens using antd Radio.
  const baseId = `ps-popconfirm-${React.useId().replace(/:/g, "")}`;
  const titleId = `${baseId}-title`;
  const descId = `${baseId}-desc`;

  // Anchor on the element that was clicked, through a virtual reference: the child does not need
  // to forward a DOM ref (antd Tooltip and Radio do not).
  const virtualRef = React.useRef({
    getBoundingClientRect: () =>
      triggerRef.current
        ? triggerRef.current.getBoundingClientRect()
        : new DOMRect(),
    get contextElement() {
      return triggerRef.current || undefined;
    },
  });

  const setOpen = (value, event) => {
    if (!controlled) setInnerOpen(value);
    if (onOpenChange) onOpenChange(value, event);
  };

  const close = (event) => setOpen(false, event);

  const handleOk = (event) => {
    if (pendingRef.current) return;
    if (!onConfirm) {
      close(event);
      return;
    }
    const result = onConfirm(event);
    if (!isThenable(result)) {
      close(event);
      return;
    }
    pendingRef.current = true;
    setBusy(true);
    result.then(
      () => {
        pendingRef.current = false;
        setBusy(false);
        close();
      },
      (error) => {
        pendingRef.current = false;
        setBusy(false);
        // Re-raise like antd's ActionButton: reaches window "unhandledrejection" listeners.
        return Promise.reject(error);
      },
    );
  };

  const handleCancel = (event) => {
    close(event);
    if (onCancel) onCancel(event);
  };

  const child = React.Children.only(children);
  const trigger = React.cloneElement(child, {
    onClick: (event) => {
      if (child.props.onClick) child.props.onClick(event);
      if (disabled) return;
      triggerRef.current =
        event.currentTarget instanceof Element
          ? event.currentTarget
          : event.target;
      if (!open)
        setZIndex(
          Math.max(BASE_Z_INDEX, ancestorZIndex(triggerRef.current) + 60),
        );
      setOpen(!open, event);
    },
  });

  const danger = okType === "danger" || okButtonProps.danger === true;
  const side = PLACEMENTS[placement] || PLACEMENTS.top;
  const okLoading = busy || okButtonProps.loading === true;
  const showIcon = icon !== null;
  const ToneIcon = danger ? TriangleAlert : CircleAlert;

  return (
    <PopoverPrimitive.Root
      open={open}
      onOpenChange={(value) => {
        if (!value) close();
      }}
      modal={false}
    >
      <PopoverPrimitive.Anchor virtualRef={virtualRef} />
      {trigger}
      <PopoverPrimitive.Portal container={getPortalContainer()}>
        <PopoverPrimitive.Content
          ref={contentRef}
          id={baseId}
          side={side[0]}
          align={side[1]}
          sideOffset={8}
          collisionPadding={8}
          aria-labelledby={title ? titleId : undefined}
          aria-describedby={description ? descId : undefined}
          data-ps-popconfirm=""
          // Only plain class names on this element: Radix reads its computed style, and jsdom's
          // selector engine throws on "[", "." or ":" in an id or class there (tests only).
          className="tw-outline-none"
          style={{ zIndex }}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            interactedOutsideRef.current = false;
            const target = cancelRef.current || contentRef.current;
            if (target) target.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (
              !interactedOutsideRef.current &&
              triggerRef.current &&
              triggerRef.current.isConnected
            ) {
              triggerRef.current.focus({ preventScroll: true });
            }
          }}
          onInteractOutside={(event) => {
            // A press on the trigger itself: let its click toggle the panel instead.
            const target = event.target;
            if (
              triggerRef.current &&
              target instanceof Node &&
              triggerRef.current.contains(target)
            ) {
              event.preventDefault();
              return;
            }
            interactedOutsideRef.current = true;
          }}
          onKeyDown={(event) => {
            // Radix already closed the panel; keep the key from closing an antd Drawer/Modal too.
            if (event.key === "Escape") event.stopPropagation();
          }}
          tabIndex={-1}
        >
          <div className="tw-w-max tw-min-w-[220px] tw-max-w-[min(320px,calc(100vw-16px))] tw-rounded-menu tw-border tw-border-border tw-bg-surface tw-p-3.5 tw-font-sans tw-text-ps-base tw-text-foreground tw-shadow-overlay tw-animate-pop motion-reduce:tw-animate-none">
            <div className="tw-flex tw-items-start tw-gap-2.5">
              {showIcon ? (
                <span
                  aria-hidden="true"
                  data-tone={danger ? "danger" : "warning"}
                  className={cn(
                    "tw-mt-0.5 tw-flex-none",
                    danger ? "tw-text-danger" : "tw-text-warning",
                  )}
                >
                  {icon || <ToneIcon className="tw-size-4" />}
                </span>
              ) : null}
              <div className="tw-min-w-0 tw-flex-1">
                {title ? (
                  <div
                    id={titleId}
                    className="tw-text-ps-base tw-font-semibold tw-leading-5 tw-text-foreground"
                  >
                    {title}
                  </div>
                ) : null}
                {description ? (
                  <div
                    id={descId}
                    className="tw-mt-1 tw-text-ps-sm tw-leading-[18px] tw-text-foreground-2"
                  >
                    {description}
                  </div>
                ) : null}
              </div>
            </div>
            <div className="tw-mt-3 tw-flex tw-justify-end tw-gap-2">
              {showCancel ? (
                <Button
                  ref={cancelRef}
                  variant="outline"
                  size="sm"
                  disabled={cancelButtonProps.disabled === true}
                  onClick={handleCancel}
                >
                  {cancelText}
                </Button>
              ) : null}
              <Button
                variant={danger ? "destructive" : "default"}
                size="sm"
                disabled={okButtonProps.disabled === true}
                aria-busy={okLoading || undefined}
                onClick={okLoading ? undefined : handleOk}
              >
                {okLoading ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="tw-size-3.5 tw-animate-spin motion-reduce:tw-animate-none"
                  />
                ) : null}
                {okText}
              </Button>
            </div>
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

export default PopConfirm;
