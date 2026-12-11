// Shared helpers for kit overlays that stand in for Ant Design ones (pop-confirm, tooltip, menus).

/** antd placement names -> Radix side / align. */
export const PLACEMENTS = {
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

export const placementToSide = (placement, fallback = "top") =>
  PLACEMENTS[placement] || PLACEMENTS[fallback];

/** Highest numeric z-index among an element and its ancestors (0 if none). */
export function ancestorZIndex(el) {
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

/**
 * z-index for an overlay opened from `el`: antd's value for that overlay (`base`) at page level,
 * and `offset` above the highest layer it opens from (antd nests Drawers/Modals at 1200, 1300...).
 */
export const stackedZIndex = (el, base, offset) =>
  Math.max(base, ancestorZIndex(el) + offset);

/**
 * Props for a cloned trigger child: event handlers in `extras` (ours, or handlers a wrapping
 * component passed down, as antd's triggers do) run after the child's own handler of the same
 * name. Anything else in `extras` is dropped: antd never copies a wrapper's other props (style,
 * className...) onto the child either.
 */
export function mergeHandlers(childProps, ...extras) {
  const merged = {};
  for (const extra of extras) {
    for (const [key, value] of Object.entries(extra || {})) {
      if (!/^on[A-Z]/.test(key) || typeof value !== "function") continue;
      const prev = merged[key] || childProps[key];
      merged[key] = prev
        ? (...args) => {
            prev(...args);
            value(...args);
          }
        : value;
    }
  }
  return merged;
}
