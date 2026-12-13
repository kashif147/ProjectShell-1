// Page scroll lock shared by every open kit modal and drawer (antd locks <body> the same way:
// overflow hidden plus the scrollbar width, so the page does not shift). Reference-counted.
let lockCount = 0;
let savedBodyStyle = null;

export function lockScroll() {
  lockCount += 1;
  if (lockCount > 1 || typeof document === "undefined") return;
  const body = document.body;
  const scrollbar = window.innerWidth - document.documentElement.clientWidth;
  savedBodyStyle = { overflowY: body.style.overflowY, width: body.style.width };
  body.style.overflowY = "hidden";
  if (scrollbar > 0) body.style.width = `calc(100% - ${scrollbar}px)`;
}

export function unlockScroll() {
  if (lockCount === 0) return;
  lockCount -= 1;
  if (lockCount > 0 || !savedBodyStyle) return;
  document.body.style.overflowY = savedBodyStyle.overflowY;
  document.body.style.width = savedBodyStyle.width;
  savedBodyStyle = null;
}

const TABBABLE =
  'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

/** Visible keyboard-focusable elements inside `root`, in DOM order. */
export function tabbables(root) {
  return [...root.querySelectorAll(TABBABLE)].filter(
    (el) => !el.closest("[hidden]") && (el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length > 0),
  );
}

/** Keep Tab / Shift+Tab inside `box` (antd's focus sentinels do the same). */
export function trapTab(event, box) {
  if (event.key !== "Tab" || !box || !box.contains(event.target)) return;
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
