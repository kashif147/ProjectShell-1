/**
 * Ant Design-compatible `Modal` (component form) in the Refined Enterprise modal standard (Phase 2e).
 *
 *   import { Modal } from "../../ui/modal";      // was: import { Modal } from "antd"
 *   <Modal open title onOk onCancel okText cancelText okButtonProps cancelButtonProps
 *          confirmLoading footer width centered closable maskClosable keyboard className style
 *          styles destroyOnClose destroyOnHidden zIndex afterClose afterOpenChange forceRender>
 *
 * Look (Gate 3, Refined): header with the title and a close button, a body that scrolls inside
 * a box at most the viewport height, and a footer bar (surface-2, hairline above) with Cancel then
 * the primary action on the right; stacked full width, primary first, below 600px. Always centred,
 * 16px from the viewport edge. Widths: S/M/L 400/560/720 (antd's default 520 is M); a width wider
 * than L is kept (complex content), never forced into a standard size.
 *
 * Behaviour kept from Ant Design (pinned by src/ui/modal.parity.test.jsx, run against both):
 * - onCancel(event) from the close button, Cancel, Escape (`keyboard`) and a mask click
 *   (`maskClosable`; press and release both on the mask); onOk(event) from OK. The parent decides
 *   whether to close (controlled `open`). `confirmLoading` shows a spinner on OK and ignores
 *   clicks on it.
 * - Content stays mounted (and keeps its state) after closing unless destroyOnClose /
 *   destroyOnHidden; nothing renders before the first open unless forceRender.
 * - Focus moves into the dialog on open (unless something inside already has it), Tab and
 *   Shift+Tab cycle inside, and focus returns to the element that had it before opening.
 *   Escape is handled where antd handles it (keydown bubbling to the dialog), so a control that
 *   stops it (or a kit overlay that already used it) keeps the modal open.
 * - Page scroll is locked while open; zIndex 1000 at page level, 100 above an antd Drawer / Modal
 *   or kit modal it is opened from (antd's nesting), or `zIndex`.
 * - Ant Design popups (Select, DatePicker, AutoComplete...) opened from the content render inside
 *   the modal's layer (ConfigProvider getPopupContainer), so they always sit above it and are not
 *   clipped by the scrolling body; components that set their own container keep it.
 * Differences: no open / close zoom (a short fade and rise, none under Reduce motion), so
 * afterClose runs straight after closing; className / style go on the dialog box (`style.top` and
 * `borderRadius` are ignored: always centred, Refined radius); custom `footer` content (antd
 * buttons) is rendered as given inside the footer bar; button className / style props are ignored
 * on the default buttons (kit Buttons).
 *
 * The content is legacy markup, so the modal portals into the legacy container (outside `.ps-ui`,
 * see lib/portal.js) and its chrome is styled by the `ps-modal*` rules in styles/tailwind.css;
 * only the default footer buttons are kit components (wrapped in their own `.ps-ui`).
 */
import React from "react";
import { createPortal } from "react-dom";
import { ConfigProvider, theme as antdTheme } from "antd";
import { LoaderCircle, X } from "lucide-react";
import { Button } from "./components/button";
import { getLegacyPortalContainer } from "./lib/portal";
import { stackedZIndex } from "./lib/overlay";

const BASE_Z_INDEX = 1000;
const NEST_OFFSET = 100;
const WIDTHS = { s: 400, m: 560, l: 720 };

/** antd width -> Refined S / M / L; wider than L (or a non-pixel width) is kept as given. */
export function modalWidth(width) {
  if (width === undefined || width === null || width === "") return WIDTHS.m;
  const n = typeof width === "number" ? width : /^\d+(\.\d+)?(px)?$/.test(String(width).trim()) ? parseFloat(width) : NaN;
  if (Number.isNaN(n)) return width;
  if (n <= 420) return WIDTHS.s;
  if (n <= 600) return WIDTHS.m;
  if (n <= 760) return WIDTHS.l;
  return n;
}

const TABBABLE =
  'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

function tabbables(root) {
  return [...root.querySelectorAll(TABBABLE)].filter(
    (el) => !el.closest("[hidden]") && (el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length > 0),
  );
}

// Page scroll lock shared by all open kit modals (antd locks <body> the same way).
let lockCount = 0;
let savedBodyStyle = null;
function lockScroll() {
  lockCount += 1;
  if (lockCount > 1 || typeof document === "undefined") return;
  const body = document.body;
  const scrollbar = window.innerWidth - document.documentElement.clientWidth;
  savedBodyStyle = { overflowY: body.style.overflowY, width: body.style.width };
  body.style.overflowY = "hidden";
  if (scrollbar > 0) body.style.width = `calc(100% - ${scrollbar}px)`;
}
function unlockScroll() {
  if (lockCount === 0) return;
  lockCount -= 1;
  if (lockCount > 0 || !savedBodyStyle) return;
  document.body.style.overflowY = savedBodyStyle.overflowY;
  document.body.style.width = savedBodyStyle.width;
  savedBodyStyle = null;
}

let uid = 0;

function Spinner() {
  return <LoaderCircle aria-hidden="true" className="tw-size-4 tw-animate-spin motion-reduce:tw-animate-none" />;
}

export function Modal({
  open: openProp,
  visible,
  title,
  children,
  onOk,
  onCancel,
  okText,
  cancelText,
  okType,
  okButtonProps = {},
  cancelButtonProps = {},
  confirmLoading = false,
  footer,
  width,
  closable = true,
  closeIcon,
  mask = true,
  maskClosable = true,
  keyboard = true,
  className,
  style,
  styles = {},
  bodyStyle,
  maskStyle,
  destroyOnClose = false,
  destroyOnHidden = false,
  forceRender = false,
  zIndex: zIndexProp,
  afterClose,
  afterOpenChange,
  focusTriggerAfterClose = true,
  // Ignored (kept for API compatibility): always centred, own portal, own animation.
  centered, // eslint-disable-line no-unused-vars
  getContainer, // eslint-disable-line no-unused-vars
  wrapClassName, // eslint-disable-line no-unused-vars
  rootClassName, // eslint-disable-line no-unused-vars
  transitionName, // eslint-disable-line no-unused-vars
  maskTransitionName, // eslint-disable-line no-unused-vars
  modalRender,
  ...rest
}) {
  const open = !!(openProp !== undefined ? openProp : visible);
  const destroy = destroyOnClose || destroyOnHidden;
  const { token } = antdTheme.useToken();
  const [rendered, setRendered] = React.useState(open || forceRender);
  const [zIndex, setZIndex] = React.useState(BASE_Z_INDEX);
  const anchorRef = React.useRef(null);
  const wrapRef = React.useRef(null);
  const boxRef = React.useRef(null);
  const returnFocusRef = React.useRef(null);
  const maskDownRef = React.useRef(false);
  const wasOpenRef = React.useRef(false);
  const idRef = React.useRef(null);
  if (idRef.current === null) idRef.current = `ps-modal-${(uid += 1)}`;
  const titleId = `${idRef.current}-title`;

  if (open && !rendered) setRendered(true);

  // Opening: z-index from where the modal sits in the page (antd nests by React context), the
  // element to give focus back to, and the scroll lock.
  React.useLayoutEffect(() => {
    if (!open) return undefined;
    if (zIndexProp === undefined && anchorRef.current)
      setZIndex(stackedZIndex(anchorRef.current, BASE_Z_INDEX, NEST_OFFSET));
    const active = document.activeElement;
    returnFocusRef.current = active && active !== document.body && !(wrapRef.current && wrapRef.current.contains(active)) ? active : null;
    if (mask) lockScroll();
    return () => {
      if (mask) unlockScroll();
    };
  }, [open, mask, zIndexProp]);

  // After open: focus the dialog unless the content already took focus (autoFocus).
  React.useEffect(() => {
    if (!open) return;
    const box = boxRef.current;
    if (box && !box.contains(document.activeElement)) {
      try {
        box.focus({ preventScroll: true });
      } catch (e) {
        box.focus();
      }
    }
  }, [open]);

  // Open / close side effects that antd runs after its animation.
  React.useEffect(() => {
    if (open === wasOpenRef.current) return;
    wasOpenRef.current = open;
    if (!open) {
      const target = returnFocusRef.current;
      returnFocusRef.current = null;
      if (mask && focusTriggerAfterClose && target && target.isConnected) {
        try {
          target.focus({ preventScroll: true });
        } catch (e) {
          // not focusable
        }
      }
      if (destroy) setRendered(false);
      if (afterClose) afterClose();
    }
    if (afterOpenChange) afterOpenChange(open);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCancel = (event) => {
    if (onCancel) onCancel(event);
  };
  const handleOk = (event) => {
    if (confirmLoading || okButtonProps.loading) return;
    if (onOk) onOk(event);
  };

  const onKeyDown = (event) => {
    const box = boxRef.current;
    if (!box) return;
    if (event.key === "Escape" || event.keyCode === 27) {
      // A kit overlay inside (pop-confirm, menu, nested dialog) already handled this Escape.
      if (event.defaultPrevented || (event.nativeEvent && event.nativeEvent.defaultPrevented)) return;
      if (!keyboard) return;
      event.stopPropagation();
      handleCancel(event);
      return;
    }
    if (event.key === "Tab" && box.contains(event.target)) {
      const items = tabbables(box);
      if (!items.length) {
        event.preventDefault();
        box.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === box)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  const okDanger = !!okButtonProps.danger || okType === "danger";
  const okBusy = !!(confirmLoading || okButtonProps.loading);
  let footerNode;
  if (footer === null || footer === false) footerNode = null;
  else if (footer === undefined || typeof footer === "function") {
    const defaults = (
      <div className="ps-ui ps-modal__actions">
        <Button variant="outline" disabled={cancelButtonProps.disabled} onClick={handleCancel}>
          {cancelText ?? "Cancel"}
        </Button>
        <Button
          variant={okDanger ? "destructive" : "default"}
          disabled={okButtonProps.disabled}
          aria-busy={okBusy || undefined}
          onClick={handleOk}
        >
          {okBusy ? <Spinner /> : null}
          {okText ?? "OK"}
        </Button>
      </div>
    );
    footerNode = typeof footer === "function" ? footer(defaults, { OkBtn: () => null, CancelBtn: () => null }) : defaults;
  } else footerNode = footer;

  const hasHeader = (title !== undefined && title !== null && title !== "") || closable;
  const { top, borderRadius, ...boxStyle } = style || {}; // eslint-disable-line no-unused-vars
  const resolvedWidth = modalWidth(width);

  const box = (
    <div
      ref={boxRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : undefined}
      tabIndex={-1}
      className={["ps-modal", className].filter(Boolean).join(" ")}
      style={{
        width: typeof resolvedWidth === "number" ? `${resolvedWidth}px` : resolvedWidth,
        "--ps-modal-font": token.fontFamily,
        "--ps-modal-font-size": `${token.fontSize}px`,
        "--ps-modal-line-height": token.lineHeight,
        "--ps-modal-text": token.colorText,
        ...boxStyle,
        ...styles.content,
      }}
      {...rest}
    >
      {hasHeader ? (
        <div className="ps-modal__header" style={styles.header}>
          <div className="ps-modal__title" id={titleId}>
            {title}
          </div>
          {closable ? (
            <button type="button" className="ps-modal__close" aria-label="Close" onClick={handleCancel}>
              {closeIcon && closeIcon !== true ? closeIcon : <X aria-hidden="true" />}
            </button>
          ) : null}
        </div>
      ) : null}
      <div
        className={["ps-modal__body", hasHeader ? "" : "ps-modal__body--headless"].join(" ").trim()}
        style={{ ...bodyStyle, ...styles.body }}
      >
        {children}
      </div>
      {footerNode ? (
        <div className="ps-modal__footer" style={styles.footer}>
          {footerNode}
        </div>
      ) : null}
    </div>
  );

  const anchor = <span ref={anchorRef} hidden data-ps-modal-anchor="" style={{ display: "none" }} />;
  if (!rendered) return anchor;

  return (
    <>
      {anchor}
      {createPortal(
        <div
          data-ps-modal=""
          data-state={open ? "open" : "closed"}
          hidden={!open}
          style={{ zIndex: zIndexProp ?? zIndex }}
        >
          {mask ? <div className="ps-modal-mask" style={{ ...maskStyle, ...styles.mask }} aria-hidden="true" /> : null}
          <div
            ref={wrapRef}
            className="ps-modal-wrap"
            style={styles.wrapper}
            onKeyDown={onKeyDown}
            onMouseDown={(event) => {
              maskDownRef.current = event.target === event.currentTarget;
            }}
            onClick={(event) => {
              const fromMask = maskDownRef.current && event.target === event.currentTarget;
              maskDownRef.current = false;
              if (fromMask && mask && maskClosable) handleCancel(event);
            }}
          >
            <ConfigProvider getPopupContainer={() => wrapRef.current || document.body}>
              {modalRender ? modalRender(box) : box}
            </ConfigProvider>
          </div>
        </div>,
        getLegacyPortalContainer(),
      )}
    </>
  );
}

export default Modal;
