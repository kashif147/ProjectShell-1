/**
 * Ant Design-compatible `Drawer` in the Refined Enterprise drawer standard (Phase 2f).
 *
 *   import { Drawer } from "../../ui/drawer";      // was: import { Drawer } from "antd"
 *   <Drawer open title onClose extra footer width placement closable closeIcon mask maskClosable
 *           keyboard push zIndex destroyOnClose destroyOnHidden forceRender afterOpenChange
 *           className rootClassName style styles loading>
 *
 * Look (Gate 3, Refined): a panel on the right edge, full height. Header: title (20/28, display
 * font, optional kit-only `subtitle`), the header `extra` content, then a 36px close button on the
 * right; hairline below. Body scrolls on its own. Footer (when `footer` is given) stays in view at
 * the bottom: hairline above, content right-aligned (Cancel then the primary action). Widths:
 * S/M/L 480/640/880 (see drawerWidth); wider content keeps its width, never wider than the
 * viewport; full width below 600px. Slides in (.22s) over a dimmed page; no motion under Reduce
 * motion.
 *
 * The body has no padding of its own: drawer contents are still legacy markup that brings its own
 * padding (the app removed antd's drawer padding globally), so they keep exactly the room they had.
 * Ported contents add the Refined 24px with `className="ps-drawer__pad"` on their wrapper.
 *
 * Behaviour kept from Ant Design (pinned by src/ui/drawer.parity.test.jsx, run against both):
 * - onClose(event) from the close button, Escape (`keyboard`) and a mask click (`maskClosable`);
 *   the parent decides whether to close (controlled `open`), so unsaved-changes guards in
 *   onClose keep working.
 * - Content stays mounted (keeps its state) after closing unless destroyOnClose / destroyOnHidden;
 *   nothing renders before the first open unless forceRender.
 * - Focus moves into the panel on open, Tab and Shift+Tab cycle inside, and focus returns to the
 *   element that had it before opening. Escape closes only the innermost drawer, and is left to a
 *   control or kit overlay inside that already used it.
 * - Page scroll is locked while open (mask); zIndex 1000 at page level and 100 above an antd /
 *   kit drawer or modal it is opened from, or `zIndex`.
 * - A drawer opened from inside another pushes its parent 180px aside (`push`, as antd).
 * - Ant Design popups (Select, DatePicker...) opened from the content render inside the drawer's
 *   layer, so they sit above it, also in nested drawers.
 * Differences: the close button is on the right of the header (Refined), widths follow the
 * standard sizes, `loading` shows a spinner instead of antd's skeleton, afterOpenChange runs
 * straight after opening / closing (no slide-out wait).
 */
import React from "react";
import { createPortal } from "react-dom";
import { ConfigProvider, theme as antdTheme } from "antd";
import { LoaderCircle, X } from "lucide-react";
import { getLegacyPortalContainer } from "./lib/portal";
import { stackedZIndex } from "./lib/overlay";
import { lockScroll, trapTab, unlockScroll } from "./lib/scroll-lock";

const BASE_Z_INDEX = 1000;
const NEST_OFFSET = 100;
const PUSH_DISTANCE = 180;
export const DRAWER_WIDTHS = { s: 480, m: 640, l: 880 };
/** Percent widths are mapped by their size on this reference screen width. */
const REFERENCE_SCREEN = 1440;

/**
 * antd width -> Refined S / M / L (approved mapping): up to 560 -> 480, up to 760 -> 640, up to
 * 960 -> 880. Anything wider (grids, comparison and merge views, multi-column forms) and CSS
 * expressions such as `min(96vw, 1100px)` are kept as given (justified exceptions).
 * Percent widths are mapped by their size on a 1440px screen; wider ones are kept.
 */
export function drawerWidth(width) {
  if (width === undefined || width === null || width === "") return DRAWER_WIDTHS.s; // antd default 378
  let n;
  if (typeof width === "number") n = width;
  else {
    const text = String(width).trim();
    if (/^\d+(\.\d+)?(px)?$/.test(text)) n = parseFloat(text);
    else if (/^\d+(\.\d+)?%$/.test(text)) {
      n = (parseFloat(text) / 100) * REFERENCE_SCREEN;
      if (n > 960) return text;
    } else return text;
  }
  if (Number.isNaN(n)) return width;
  if (n <= 560) return DRAWER_WIDTHS.s;
  if (n <= 760) return DRAWER_WIDTHS.m;
  if (n <= 960) return DRAWER_WIDTHS.l;
  return n;
}

// Parent drawer, so a nested one can push it aside (antd's DrawerContext).
const PushContext = React.createContext(null);

let uid = 0;

export function Drawer({
  open: openProp,
  visible,
  title,
  subtitle,
  children,
  onClose,
  extra,
  footer,
  width,
  placement = "right",
  closable = true,
  closeIcon,
  mask = true,
  maskClosable = true,
  keyboard = true,
  push = true,
  zIndex: zIndexProp,
  destroyOnClose = false,
  destroyOnHidden = false,
  forceRender = false,
  afterOpenChange,
  afterVisibleChange,
  className,
  rootClassName,
  style,
  rootStyle,
  styles = {},
  headerStyle,
  bodyStyle,
  footerStyle,
  maskStyle,
  loading = false,
  // Ignored (API compatibility): own portal and animation, right / left only.
  getContainer, // eslint-disable-line no-unused-vars
  size, // eslint-disable-line no-unused-vars
  height, // eslint-disable-line no-unused-vars
  autoFocus = true,
  ...rest
}) {
  const open = !!(openProp !== undefined ? openProp : visible);
  const destroy = destroyOnClose || destroyOnHidden;
  const { token } = antdTheme.useToken();
  const parent = React.useContext(PushContext);
  const [rendered, setRendered] = React.useState(open || forceRender);
  const [zIndex, setZIndex] = React.useState(BASE_Z_INDEX);
  const [pushedBy, setPushedBy] = React.useState(0);
  const anchorRef = React.useRef(null);
  const rootRef = React.useRef(null);
  const panelRef = React.useRef(null);
  const returnFocusRef = React.useRef(null);
  const wasOpenRef = React.useRef(false);
  const idRef = React.useRef(null);
  if (idRef.current === null) idRef.current = `ps-drawer-${(uid += 1)}`;
  const titleId = `${idRef.current}-title`;

  if (open && !rendered) setRendered(true);

  const pushApi = React.useMemo(
    () => ({
      push: () => setPushedBy((n) => n + 1),
      pull: () => setPushedBy((n) => Math.max(0, n - 1)),
    }),
    [],
  );

  // Opening: z-index from where the drawer sits in the page, the element to give focus back to,
  // the scroll lock, and pushing the parent drawer aside.
  React.useLayoutEffect(() => {
    if (!open) return undefined;
    if (zIndexProp === undefined && anchorRef.current)
      setZIndex(stackedZIndex(anchorRef.current, BASE_Z_INDEX, NEST_OFFSET));
    const active = document.activeElement;
    returnFocusRef.current =
      active && active !== document.body && !(rootRef.current && rootRef.current.contains(active)) ? active : null;
    if (mask) lockScroll();
    const pushes = !!parent && push !== false;
    if (pushes) parent.push();
    return () => {
      if (mask) unlockScroll();
      if (pushes) parent.pull();
    };
  }, [open, mask, zIndexProp]); // eslint-disable-line react-hooks/exhaustive-deps

  // After open: focus the panel unless the content already took focus (autoFocus fields).
  React.useEffect(() => {
    if (!open || !autoFocus) return;
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) {
      try {
        panel.focus({ preventScroll: true });
      } catch (e) {
        panel.focus();
      }
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  React.useEffect(() => {
    if (open === wasOpenRef.current) return;
    wasOpenRef.current = open;
    if (!open) {
      const target = returnFocusRef.current;
      returnFocusRef.current = null;
      if (target && target.isConnected && !(panelRef.current && panelRef.current.contains(target))) {
        try {
          target.focus({ preventScroll: true });
        } catch (e) {
          // not focusable
        }
      }
      if (destroy) setRendered(false);
    }
    if (afterOpenChange) afterOpenChange(open);
    if (afterVisibleChange) afterVisibleChange(open);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleClose = (event) => {
    if (onClose) onClose(event);
  };

  const onKeyDown = (event) => {
    if (event.key === "Escape" || event.keyCode === 27) {
      // A kit overlay or control inside (pop-confirm, menu, nested dialog) already used it.
      if (event.defaultPrevented || (event.nativeEvent && event.nativeEvent.defaultPrevented)) return;
      if (!keyboard || !onClose) return;
      event.stopPropagation(); // only the innermost drawer closes
      // An open antd date/time picker closes on this Escape without marking it handled, so the
      // drawer would close with it and drop what was typed (antd Drawer did the same; DEV 2f-1).
      // Let the picker take this Escape; the next one closes the drawer. Only when the Escape
      // reaches the picker (focus in it): a picker opened from an icon while focus stays in another
      // field (MyDatePicker1) never sees the key, so the drawer closes as before (DEV 2f-2).
      const target = event.target;
      const inPicker =
        target && target.closest && target.closest(".ant-picker, .ant-picker-dropdown");
      const root = panelRef.current && panelRef.current.closest("[data-ps-drawer]");
      if (inPicker && root && root.querySelector(".ant-picker-dropdown:not(.ant-picker-dropdown-hidden)")) return;
      handleClose(event);
      return;
    }
    trapTab(event, panelRef.current);
  };

  const anchor = <span ref={anchorRef} hidden data-ps-drawer-anchor="" style={{ display: "none" }} />;
  if (!rendered) return anchor;

  const resolvedWidth = drawerWidth(width);
  const side = placement === "left" ? "left" : "right";
  const pushOffset = pushedBy > 0 ? (side === "right" ? -PUSH_DISTANCE : PUSH_DISTANCE) : 0;
  const hasTitle = title !== undefined && title !== null && title !== "";
  const hasHeader = hasTitle || closable || extra;

  const panel = (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal={mask ? "true" : undefined}
      aria-labelledby={hasTitle ? titleId : undefined}
      tabIndex={-1}
      className={["ps-drawer", className].filter(Boolean).join(" ")}
      data-side={side}
      style={{
        width: typeof resolvedWidth === "number" ? `${resolvedWidth}px` : resolvedWidth,
        transform: pushOffset ? `translateX(${pushOffset}px)` : undefined,
        "--ps-drawer-font": token.fontFamily,
        "--ps-drawer-font-size": `${token.fontSize}px`,
        "--ps-drawer-line-height": token.lineHeight,
        "--ps-drawer-text": token.colorText,
        ...styles.wrapper,
        ...style,
        ...styles.content,
      }}
      onKeyDown={onKeyDown}
      {...rest}
    >
      {hasHeader ? (
        <div className="ps-drawer__header" style={{ ...headerStyle, ...styles.header }}>
          <div className="ps-drawer__heading">
            {hasTitle ? (
              <div className="ps-drawer__title" id={titleId}>
                {title}
              </div>
            ) : null}
            {subtitle ? <div className="ps-drawer__subtitle">{subtitle}</div> : null}
          </div>
          {extra ? <div className="ps-drawer__extra">{extra}</div> : null}
          {closable ? (
            <button type="button" className="ps-drawer__close" aria-label="Close" onClick={handleClose}>
              {closeIcon && closeIcon !== true ? closeIcon : <X aria-hidden="true" />}
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="ps-drawer__body" style={{ ...bodyStyle, ...styles.body }}>
        {loading ? (
          <div className="ps-drawer__loading" role="status" aria-label="Loading">
            <LoaderCircle aria-hidden="true" />
          </div>
        ) : (
          children
        )}
      </div>
      {footer !== undefined && footer !== null && footer !== false ? (
        <div className="ps-drawer__footer" style={{ ...footerStyle, ...styles.footer }}>
          {footer}
        </div>
      ) : null}
    </div>
  );

  return (
    <>
      {anchor}
      {createPortal(
        <div
          ref={rootRef}
          data-ps-drawer=""
          data-state={open ? "open" : "closed"}
          hidden={!open}
          className={rootClassName}
          style={{ zIndex: zIndexProp ?? zIndex, ...rootStyle }}
        >
          {mask ? (
            <div
              className="ps-drawer-mask"
              style={{ ...maskStyle, ...styles.mask }}
              aria-hidden="true"
              onClick={(event) => {
                if (maskClosable) handleClose(event);
              }}
            />
          ) : null}
          <PushContext.Provider value={pushApi}>
            <ConfigProvider getPopupContainer={() => rootRef.current || document.body}>{panel}</ConfigProvider>
          </PushContext.Provider>
        </div>,
        getLegacyPortalContainer(),
      )}
    </>
  );
}

export default Drawer;
