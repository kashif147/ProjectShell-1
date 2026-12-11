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
