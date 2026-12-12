/**
 * Container for overlays (popovers, dialogs, menus) rendered through a portal.
 *
 * Tailwind utilities only apply inside an element with class `ps-ui` (tailwind.config.js), and a
 * portal renders outside the component tree's DOM - so every kit overlay portals into this one
 * `ps-ui` element at the end of <body>. Only kit components render into it.
 */
let container = null;

export function getPortalContainer() {
  if (typeof document === "undefined") return undefined;
  if (container && document.body.contains(container)) return container;
  container = document.createElement("div");
  container.className = "ps-ui";
  container.setAttribute("data-ps-portal", "");
  document.body.appendChild(container);
  return container;
}

/**
 * Container for kit overlays whose content is legacy markup (tooltip titles, custom dropdown
 * panels): antd components, Bootstrap-era HTML, inline-styled lists. It is deliberately NOT a
 * `ps-ui` scope, so the kit base reset (margins, list styles, heading sizes, button and border
 * resets) never reaches that content and it renders exactly as it did inside antd's popups. The
 * overlay box itself is styled by the `ps-legacy-*` rules in tailwind.css, not by tw- utilities.
 */
let legacyContainer = null;

export function getLegacyPortalContainer() {
  if (typeof document === "undefined") return undefined;
  if (legacyContainer && document.body.contains(legacyContainer)) return legacyContainer;
  legacyContainer = document.createElement("div");
  legacyContainer.setAttribute("data-ps-legacy-portal", "");
  document.body.appendChild(legacyContainer);
  return legacyContainer;
}
