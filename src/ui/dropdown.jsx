import React from "react";
import { createPortal } from "react-dom";
import * as MenuPrimitive from "@radix-ui/react-menu";
import * as PopperPrimitive from "@radix-ui/react-popper";
import { theme as antdTheme } from "antd";
import { cn } from "./lib/cn";
import { getLegacyPortalContainer, getPortalContainer } from "./lib/portal";
import { mergeHandlers, placementToSide, stackedZIndex } from "./lib/overlay";
import { MenuPanelContext } from "./lib/menuPanel";

/**
 * Dropdown: drop-in replacement for antd's <Dropdown menu={...}> (action menus), on Radix Menu.
 *
 * Supported antd API: `menu.items` ({ key, label, icon, danger, disabled, onClick, title },
 * { type: "divider" }, { type: "group", label, children }), `menu.onClick`, `trigger`
 * ("click" / "hover", antd's default is hover; [] = only `open` controls it), `placement`,
 * `open` / `onOpenChange`, `disabled`, `mouseEnterDelay` (0.15) / `mouseLeaveDelay` (0.1).
 * Custom panels (`popupRender` / `dropdownRender`) render in a plain positioned panel instead of a
 * menu (see DropdownPanel below): filters, column choosers and Save View hold antd form controls.
 *
 * Behaviour kept from antd: the child is cloned (any element can be the trigger, no ref needed)
 * and a click toggles the menu; clicking an item calls item.onClick then menu.onClick with
 * { key, keyPath, item, domEvent } and closes the menu (onOpenChange(false, { source: "menu" }));
 * disabled items do nothing and leave it open; clicks bubble through the React tree as before.
 * Near the viewport edge the menu (and a custom panel) flips to the trigger's other edge, as antd's
 * `autoAdjustOverflow` does, instead of only shifting to stay on screen.
 * A custom panel holding an antd-style <Menu> uses the compat Menu from ./menu (same import pair:
 * kit Dropdown + kit Menu); its item clicks close the panel as antd's did.
 *
 * Differences, deliberate (Gate 3 / accessibility):
 * - role=menu with arrow-key, Home/End and type-ahead navigation; a keyboard-opened menu focuses
 *   its first item; focus returns to the trigger when the menu closes (not after an outside click).
 * - Escape closes only the menu, not also a surrounding antd Drawer or Modal (as PopConfirm).
 * - Refined look: 8px radius, border, overlay shadow, 36px items, danger items in red. `arrow`,
 *   overlayStyle / overlayClassName / getPopupContainer are ignored (kit portal).
 *
 * z-index: 1050 (antd's Dropdown) at page level, 50 above the layer it opens from.
 */

const BASE_Z_INDEX = 1050;
const toArray = (v) => (Array.isArray(v) ? v : [v]);

function MenuItems({ items, onItemClick }) {
  return (items || []).filter(Boolean).map((item, index) => {
    const key = item.key ?? `ps-menu-${index}`;
    if (item.type === "divider") {
      return (
        <MenuPrimitive.Separator
          key={key}
          className="tw-my-1.5 tw-mx-1 tw-h-px tw-bg-border"
        />
      );
    }
    if (item.type === "group") {
      return (
        <MenuPrimitive.Group key={key}>
          {item.label != null ? (
            <MenuPrimitive.Label className="tw-px-2.5 tw-pb-1 tw-pt-2 tw-text-[11.5px] tw-font-semibold tw-uppercase tw-tracking-[0.05em] tw-text-foreground-2">
              {item.label}
            </MenuPrimitive.Label>
          ) : null}
          <MenuItems items={item.children} onItemClick={onItemClick} />
        </MenuPrimitive.Group>
      );
    }
    const disabled = item.disabled === true;
    return (
      <MenuPrimitive.Item
        key={key}
        disabled={disabled}
        title={item.title}
        data-menu-id={String(key)}
        data-tone={item.danger ? "danger" : undefined}
        // Runs before Radix's own select, which then closes the menu. No preventDefault, so a
        // link inside a label still navigates.
        onClick={(event) => {
          if (!disabled) onItemClick(item, String(key), event);
        }}
        className={cn(
          "tw-flex tw-min-h-9 tw-w-full tw-cursor-pointer tw-select-none tw-items-center tw-gap-2.5 tw-rounded-control tw-px-2.5 tw-py-[7px] tw-text-left tw-font-sans tw-text-ps-base tw-leading-[1.3] tw-outline-none",
          "data-[highlighted]:tw-bg-surface-3 focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring",
          item.danger ? "tw-text-danger" : "tw-text-foreground",
          // Disabled items keep pointer events, so a tooltip on the label still explains why.
          "data-[disabled]:tw-cursor-not-allowed data-[disabled]:tw-text-foreground-3 data-[disabled]:hover:tw-bg-transparent",
          item.className,
        )}
        style={item.style}
      >
        {item.icon ? (
          <span
            aria-hidden="true"
            className={cn(
              "tw-inline-grid tw-w-[18px] tw-flex-none tw-place-items-center",
              item.danger ? "tw-text-danger" : "tw-text-foreground-2",
              disabled && "tw-opacity-70",
            )}
          >
            {item.icon}
          </span>
        ) : null}
        <span className="tw-min-w-0 tw-flex-1">{item.label}</span>
        {item.extra != null ? (
          <span className="tw-ml-auto tw-text-ps-xs tw-text-foreground-2">
            {item.extra}
          </span>
        ) : null}
      </MenuPrimitive.Item>
    );
  });
}

/**
 * antd flips the alignment when the overlay would overflow the viewport (a bottomLeft overlay by
 * the right edge opens right-aligned to its trigger, e.g. Save View, row menus in the last
 * column); Radix would only shift it along the edge. Returns the Radix `align` to use.
 */
function useEdgeAlignment(open, alignment, enabled, triggerRef, panelRef, deps) {
  const [alignOverride, setAlignOverride] = React.useState(null);
  React.useLayoutEffect(() => {
    if (!open || !enabled) {
      setAlignOverride(null);
      return;
    }
    const t = triggerRef.current;
    const p = panelRef.current;
    const w = p ? p.offsetWidth : 0;
    // Not laid out (no layout engine, or display: none): leave Radix's placement alone.
    if (!t || !w) {
      setAlignOverride(null);
      return;
    }
    const r = t.getBoundingClientRect();
    const vw = document.documentElement.clientWidth || window.innerWidth;
    if (alignment === "start" && r.left + w > vw - 8 && r.right - w >= 8)
      setAlignOverride("end");
    else if (alignment === "end" && r.right - w < 8 && r.left + w <= vw - 8)
      setAlignOverride("start");
    else setAlignOverride(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, alignment, enabled, ...deps]);
  return alignOverride || alignment;
}

/**
 * antd adds `ant-dropdown-trigger` to the trigger child; its only visual effect is a 12px ▾ icon in
 * a Button trigger. The kit adds `ps-dropdown-trigger` for the same rule (tailwind.css).
 */
const triggerClassName = (child) =>
  [child.props && child.props.className, "ps-dropdown-trigger"]
    .filter(Boolean)
    .join(" ");

const TABBABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Custom-content dropdown (antd `popupRender` / `dropdownRender`), positioned with Radix Popper.
 *
 * Kept from antd 5.29 (rc-trigger / rc-dropdown):
 * - The panel mounts on first open and stays mounted (hidden) after closing, so state inside it
 *   (typed search text, uncontrolled antd inputs, scroll position) survives, as antd's does.
 * - Clicks inside the panel never close it, including clicks in antd Select / DatePicker popups and
 *   kit overlays opened from it: "inside" follows the React tree, so portals count as inside.
 * - An outside click closes it only when `trigger` includes "click" (hover panels close on leave;
 *   `trigger={[]}` panels are closed by their owner). Escape closes it from anywhere.
 * - `popupRender(menuNode)` is called with null: no call site uses the rendered antd menu.
 * - `overlayStyle` (width, padding, radius...) applies to the panel box, which is at least as wide
 *   as the trigger (rc-dropdown's default `minOverlayWidthMatchTrigger`).
 * - Text in the panel inherits antd's popup text style from the app's antd theme (font family,
 *   14px, line height, colour), because the panels still hold legacy content. Compatibility
 *   only: it goes when the panel contents move to kit components.
 *
 * Deliberate (accessibility, consistent with the kit pop-confirm and menus):
 * - Escape closes only the panel (not a surrounding antd Drawer / Modal) and returns focus to the
 *   trigger; an open antd Select inside keeps Escape for itself.
 * - A keyboard-opened panel (Enter / Space on the trigger), or Tab on the trigger while open,
 *   moves focus to the first control in the panel. A mouse-opened panel leaves focus alone (antd).
 */
function DropdownPanel({
  render,
  trigger,
  placement,
  open: openProp,
  onOpenChange,
  disabled,
  mouseEnterDelay,
  mouseLeaveDelay,
  overlayStyle,
  autoAdjustOverflow = true,
  children,
  rest,
}) {
  const { token } = antdTheme.useToken();
  const controlled = openProp !== undefined;
  const [innerOpen, setInnerOpen] = React.useState(false);
  const open = (controlled ? !!openProp : innerOpen) && !disabled;
  const [mounted, setMounted] = React.useState(open);
  const [zIndex, setZIndex] = React.useState(BASE_Z_INDEX);
  const triggerRef = React.useRef(null);
  const panelRef = React.useRef(null);
  const timerRef = React.useRef(null);
  const insideRef = React.useRef(false);
  const focusFirstRef = React.useRef(false);
  const triggers = toArray(trigger);
  const hover = triggers.includes("hover");
  const clickToHide =
    triggers.includes("click") || triggers.includes("contextMenu");
  // antd re-aligns an open popup on scroll, window resize and a change in the trigger's or the
  // popup's size, but not when the trigger merely moves (e.g. a toolbar filter added in front of
  // it). Floating UI follows every move, which slid hover panels ("More") out from under the
  // pointer. So the anchor rect is kept until one of antd's re-align events happens.
  const anchorRef = React.useRef({ el: null, rect: null, w: 0, h: 0, stale: true });
  const virtualRef = React.useRef({
    getBoundingClientRect: () => {
      const el = triggerRef.current;
      if (!el) return new DOMRect();
      const live = el.getBoundingClientRect();
      const a = anchorRef.current;
      const panel = panelRef.current;
      const w = panel ? panel.offsetWidth : 0;
      const h = panel ? panel.offsetHeight : 0;
      if (
        a.stale ||
        !a.rect ||
        a.el !== el ||
        !openRef.current ||
        a.rect.width !== live.width ||
        a.rect.height !== live.height ||
        a.w !== w ||
        a.h !== h
      ) {
        anchorRef.current = { el, rect: live, w, h, stale: false };
        return live;
      }
      return a.rect;
    },
    get contextElement() {
      return triggerRef.current || undefined;
    },
  });
  React.useEffect(() => {
    // Registered at mount, so these run before Floating UI's own listeners.
    const markStale = () => {
      anchorRef.current.stale = true;
    };
    window.addEventListener("scroll", markStale, true);
    window.addEventListener("resize", markStale);
    return () => {
      window.removeEventListener("scroll", markStale, true);
      window.removeEventListener("resize", markStale);
    };
  }, []);
  const openRef = React.useRef(open);
  openRef.current = open;
  if (!open) anchorRef.current.stale = true;

  const clearTimer = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  };
  React.useEffect(() => clearTimer, []);

  if (open && !mounted) setMounted(true);

  const setOpen = (value, source = "trigger") => {
    clearTimer();
    if (value === openRef.current) return;
    if (value && triggerRef.current)
      setZIndex(stackedZIndex(triggerRef.current, BASE_Z_INDEX, 50));
    if (!controlled) setInnerOpen(value);
    if (onOpenChange) onOpenChange(value, { source });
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
  const focusTrigger = () => {
    if (triggerRef.current && triggerRef.current.isConnected) {
      try {
        triggerRef.current.focus({ preventScroll: true });
      } catch (e) {
        // not focusable
      }
    }
  };
  const focusFirst = () => {
    const first = panelRef.current && panelRef.current.querySelector(TABBABLE);
    if (first) first.focus();
  };
  // Escape from inside the panel: an expanded antd Select / combobox closes itself first.
  const escapeTargetsOwnPopup = (target) =>
    target instanceof Element &&
    !!target.closest('[aria-expanded="true"]') &&
    !(triggerRef.current && triggerRef.current.contains(target));

  // Outside click (click-triggered panels only) and Escape while focus is outside the panel.
  React.useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (insideRef.current) {
        insideRef.current = false;
        return;
      }
      if (
        triggerRef.current &&
        event.target instanceof Node &&
        triggerRef.current.contains(event.target)
      )
        return;
      if (clickToHide) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key !== "Escape" || escapeTargetsOwnPopup(event.target)) return;
      setOpen(false);
      if (
        triggerRef.current &&
        triggerRef.current.contains(document.activeElement)
      )
        focusTrigger();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  });

  React.useEffect(() => {
    if (open && focusFirstRef.current) {
      focusFirstRef.current = false;
      const id = requestAnimationFrame(focusFirst);
      return () => cancelAnimationFrame(id);
    }
    return undefined;
  }, [open]);

  const ours = {};
  if (triggers.includes("click")) {
    ours.onClick = (event) => {
      if (disabled) return;
      remember(event);
      if (!openRef.current) focusFirstRef.current = event.detail === 0;
      setOpen(!openRef.current);
    };
  }
  if (hover) {
    const enter = (event) => {
      if (disabled) return;
      remember(event);
      later(true, mouseEnterDelay);
    };
    const leave = () => later(false, mouseLeaveDelay);
    ours.onMouseEnter = enter;
    ours.onPointerEnter = enter;
    ours.onMouseLeave = leave;
    ours.onPointerLeave = leave;
  }
  ours.onKeyDown = (event) => {
    if (!openRef.current) return;
    if (event.key === "Escape") {
      // Only the panel closes, not a surrounding antd Drawer / Modal.
      event.stopPropagation();
      setOpen(false);
    } else if (
      event.key === "Tab" &&
      !event.shiftKey &&
      panelRef.current &&
      panelRef.current.querySelector(TABBABLE)
    ) {
      event.preventDefault();
      focusFirst();
    }
  };

  const child = React.isValidElement(children) ? (
    children
  ) : (
    <span>{children}</span>
  );
  const cloned = React.cloneElement(child, {
    ...mergeHandlers(child.props, rest, ours),
    // Any element can be the trigger; remember it even when it opens from `open` alone.
    ref: (node) => {
      if (node instanceof Element) triggerRef.current = node;
      const { ref } = child;
      if (typeof ref === "function") ref(node);
      else if (ref && typeof ref === "object") ref.current = node;
    },
    "aria-expanded": open,
    className: triggerClassName(child),
  });

  // Controlled panels opened from outside (AssociateMemberModal): stack them when they open.
  React.useLayoutEffect(() => {
    if (open && triggerRef.current)
      setZIndex(stackedZIndex(triggerRef.current, BASE_Z_INDEX, 50));
  }, [open]);

  const [side, alignment] = placementToSide(placement, "bottomLeft");

  const align = useEdgeAlignment(
    open,
    alignment,
    autoAdjustOverflow,
    triggerRef,
    panelRef,
    [mounted],
  );

  // A compat Menu (ui/menu.jsx) in the panel closes it on an item click, as antd's Dropdown does.
  const setOpenRef = React.useRef(setOpen);
  setOpenRef.current = setOpen;
  const menuPanel = React.useMemo(
    () => ({ onMenuClick: () => setOpenRef.current(false, "menu") }),
    [],
  );

  return (
    <>
      {cloned}
      {mounted ? (
        <PopperPrimitive.Root>
          <PopperPrimitive.Anchor virtualRef={virtualRef} />
          {createPortal(
            <PopperPrimitive.Content
              side={side}
              align={align}
              sideOffset={4}
              collisionPadding={8}
              data-ps-dropdown-panel=""
              data-state={open ? "open" : "closed"}
              // Plain class names only on the element Radix measures (jsdom selector bug, tests only).
              className="ps-dropdown-panel"
              style={{ zIndex, display: open ? undefined : "none" }}
              onPointerDownCapture={() => {
                insideRef.current = true;
              }}
              onKeyDown={(event) => {
                if (
                  event.key !== "Escape" ||
                  escapeTargetsOwnPopup(event.target)
                )
                  return;
                event.stopPropagation();
                setOpen(false);
                focusTrigger();
              }}
              onMouseEnter={hover ? clearTimer : undefined}
              onPointerEnter={hover ? clearTimer : undefined}
              onMouseLeave={
                hover ? () => later(false, mouseLeaveDelay) : undefined
              }
              onPointerLeave={
                hover ? () => later(false, mouseLeaveDelay) : undefined
              }
            >
              <div
                ref={panelRef}
                // Styled in tailwind.css (`ps-legacy-panel`): the panel lives outside `.ps-ui`.
                className="ps-legacy-panel"
                style={{
                  minWidth: "var(--radix-popper-anchor-width)",
                  fontFamily: token.fontFamily,
                  fontSize: token.fontSize,
                  lineHeight: token.lineHeight,
                  color: token.colorText,
                  ...overlayStyle,
                }}
              >
                <MenuPanelContext.Provider value={menuPanel}>
                  {render(null)}
                </MenuPanelContext.Provider>
              </div>
            </PopperPrimitive.Content>,
            // Panel content is legacy markup (antd controls, Bootstrap-era HTML): keep it out of
            // the kit's `.ps-ui` reset, as tooltips do.
            getLegacyPortalContainer(),
          )}
        </PopperPrimitive.Root>
      ) : null}
    </>
  );
}

function MenuDropdown({
  menu = {},
  trigger = "hover",
  placement = "bottomLeft",
  open: openProp,
  onOpenChange,
  disabled = false,
  mouseEnterDelay = 0.15,
  mouseLeaveDelay = 0.1,
  children,
  // antd styling / container props: accepted and ignored (kit look, kit portal).
  arrow,
  overlayStyle,
  overlayClassName,
  rootClassName,
  getPopupContainer,
  destroyPopupOnHide,
  destroyOnHidden,
  autoAdjustOverflow = true,
  autoFocus,
  forceRender,
  align,
  ...rest
}) {
  const controlled = openProp !== undefined;
  const [innerOpen, setInnerOpen] = React.useState(false);
  const open = controlled ? !!openProp : innerOpen;
  const [zIndex, setZIndex] = React.useState(BASE_Z_INDEX);
  const triggerRef = React.useRef(null);
  const timerRef = React.useRef(null);
  const openedBy = React.useRef("pointer");
  const outsideRef = React.useRef(false);
  const closeSourceRef = React.useRef(null);
  const triggers = toArray(trigger);
  const hover = triggers.includes("hover");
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

  const setOpen = (value, source) => {
    clearTimer();
    if (value === open) return;
    if (value) {
      if (triggerRef.current)
        setZIndex(stackedZIndex(triggerRef.current, BASE_Z_INDEX, 50));
      outsideRef.current = false;
      closeSourceRef.current = null;
    }
    if (!controlled) setInnerOpen(value);
    if (onOpenChange) onOpenChange(value, { source });
  };
  const remember = (event) => {
    if (event && event.currentTarget instanceof Element)
      triggerRef.current = event.currentTarget;
  };
  const later = (value, seconds) => {
    clearTimer();
    timerRef.current = setTimeout(
      () => setOpen(value, "trigger"),
      Math.max(0, seconds * 1000),
    );
  };

  const ours = {};
  if (triggers.includes("click")) {
    ours.onClick = (event) => {
      if (disabled) return;
      remember(event);
      // A click from the keyboard (Enter / Space on a button) has detail 0.
      openedBy.current = event.detail === 0 ? "keyboard" : "pointer";
      setOpen(!open, "trigger");
    };
  }
  if (hover) {
    const enter = (event) => {
      if (disabled) return;
      remember(event);
      openedBy.current = "hover";
      later(true, mouseEnterDelay);
    };
    const leave = () => later(false, mouseLeaveDelay);
    ours.onMouseEnter = enter;
    ours.onPointerEnter = enter;
    ours.onMouseLeave = leave;
    ours.onPointerLeave = leave;
  }

  const child = React.isValidElement(children) ? (
    children
  ) : (
    <span>{children}</span>
  );
  const cloned = React.cloneElement(child, {
    ...mergeHandlers(child.props, rest, ours),
    "aria-haspopup": "menu",
    "aria-expanded": open,
    className: triggerClassName(child),
  });

  const handleItemClick = (item, key, domEvent) => {
    const info = { key, keyPath: [key], item, domEvent };
    if (item.onClick) item.onClick(info);
    if (menu.onClick) menu.onClick(info);
    // Radix closes the menu right after this; report it the way antd does.
    closeSourceRef.current = "menu";
  };

  const [side, alignment] = placementToSide(placement, "bottomLeft");
  const contentRef = React.useRef(null);
  const [measured, setMeasured] = React.useState(0);
  const setContentNode = React.useCallback((node) => {
    contentRef.current = node;
    setMeasured(node ? 1 : 0);
  }, []);
  const menuAlign = useEdgeAlignment(
    open && !disabled,
    alignment,
    autoAdjustOverflow,
    triggerRef,
    contentRef,
    [measured],
  );

  return (
    <>
      {cloned}
      {/* Mounted only while open: grids render hundreds of row menus. */}
      {open && !disabled ? (
        <MenuPrimitive.Root
          open
          modal={false}
          onOpenChange={(value) => {
            if (!value) setOpen(false, closeSourceRef.current || "trigger");
          }}
        >
          <MenuPrimitive.Anchor virtualRef={virtualRef} />
          <MenuPrimitive.Portal container={getPortalContainer()}>
            <MenuPrimitive.Content
              data-ps-menu=""
              // Plain class names only on the element Radix measures (jsdom selector bug, tests only).
              className="ps-menu"
              style={{ zIndex }}
              side={side}
              align={menuAlign}
              sideOffset={4}
              collisionPadding={8}
              loop
              onOpenAutoFocus={(event) => {
                if (openedBy.current === "hover") {
                  event.preventDefault();
                  return;
                }
                if (openedBy.current === "keyboard") {
                  event.preventDefault();
                  const first = event.currentTarget.querySelector(
                    "[role=menuitem]:not([data-disabled])",
                  );
                  if (first) first.focus();
                }
              }}
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                if (outsideRef.current || openedBy.current === "hover") return;
                // Something the item opened (a drawer, an input) already took focus: leave it there.
                const active = document.activeElement;
                if (
                  active &&
                  active !== document.body &&
                  !event.currentTarget.contains(active)
                )
                  return;
                if (triggerRef.current && triggerRef.current.isConnected) {
                  try {
                    triggerRef.current.focus({ preventScroll: true });
                  } catch (e) {
                    // not focusable
                  }
                }
              }}
              onInteractOutside={(event) => {
                const target = event.target;
                if (
                  triggerRef.current &&
                  target instanceof Node &&
                  triggerRef.current.contains(target)
                ) {
                  // The trigger's own click toggles it.
                  event.preventDefault();
                  return;
                }
                outsideRef.current = true;
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") event.stopPropagation();
              }}
              onMouseEnter={hover ? clearTimer : undefined}
              onPointerEnter={hover ? clearTimer : undefined}
              onMouseLeave={
                hover ? () => later(false, mouseLeaveDelay) : undefined
              }
              onPointerLeave={
                hover ? () => later(false, mouseLeaveDelay) : undefined
              }
            >
              <div
                ref={setContentNode}
                className="tw-max-h-[min(440px,calc(100vh-24px))] tw-min-w-[max(216px,var(--radix-popper-anchor-width))] tw-max-w-[min(340px,calc(100vw-16px))] tw-overflow-auto tw-rounded-menu tw-border tw-border-border tw-bg-surface tw-p-1.5 tw-font-sans tw-text-foreground tw-shadow-overlay tw-animate-overlay-in motion-reduce:tw-animate-none">
                <MenuItems items={menu.items} onItemClick={handleItemClick} />
              </div>
            </MenuPrimitive.Content>
          </MenuPrimitive.Portal>
        </MenuPrimitive.Root>
      ) : null}
    </>
  );
}

export function Dropdown(props) {
  if (!(props.popupRender || props.dropdownRender))
    return <MenuDropdown {...props} />;
  const {
    popupRender,
    dropdownRender,
    menu,
    trigger = "hover",
    placement = "bottomLeft",
    open,
    onOpenChange,
    disabled = false,
    mouseEnterDelay = 0.15,
    mouseLeaveDelay = 0.1,
    overlayStyle,
    children,
    // antd styling / container props: accepted and ignored (kit portal).
    arrow,
    overlayClassName,
    rootClassName,
    getPopupContainer,
    destroyPopupOnHide,
    destroyOnHidden,
    autoAdjustOverflow,
    autoFocus,
    forceRender,
    align,
    ...rest
  } = props;
  return (
    <DropdownPanel
      render={popupRender || dropdownRender}
      trigger={trigger}
      placement={placement}
      open={open}
      onOpenChange={onOpenChange}
      disabled={disabled}
      mouseEnterDelay={mouseEnterDelay}
      mouseLeaveDelay={mouseLeaveDelay}
      overlayStyle={overlayStyle}
      autoAdjustOverflow={autoAdjustOverflow}
      rest={rest}
    >
      {children}
    </DropdownPanel>
  );
}

export default Dropdown;
