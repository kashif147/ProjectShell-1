// Tailwind for the ProjectShell UI kit (src/ui) and screens migrated off Ant Design.
//
// Tailwind 3.4 on purpose: Create React App 5 wires Tailwind 3 automatically when this file exists;
// Tailwind 4 would need a custom PostCSS setup (craco/eject), which is a separate decision.
//
// Coexistence with Ant Design and the legacy stylesheets while the migration runs:
// - `prefix: "tw-"` avoids clashing with Bootstrap 5's !important utilities (loaded globally from
//   public/index.html) and with legacy class names.
// - `important: ".ps-ui"` scopes every utility to descendants of an element with class `ps-ui`
//   (e.g. `.ps-ui .tw-flex`). About 60 legacy files carry utility-looking class names. Some are
//   inert today (`flex`, `items-center`); others are live Bootstrap classes on Bootstrap's own scale
//   (`mt-4` = 1.5rem, `border`, `rounded`). Prefix + scope keep the kit from changing either.
//   Put `ps-ui` only on the root of migrated UI - never around unmigrated screens - and note the
//   `ps-ui` element itself cannot use utilities (style it with a child).
// - Preflight is off: it would restyle every Ant Design and legacy element. A small reset for
//   `.ps-ui` subtrees lives in src/ui/styles/tailwind.css.
// - `content` lists only migrated code, so nothing else generates classes.
// When Ant Design is gone and every screen is migrated, drop `important` (and, once Bootstrap is
// gone, the prefix), re-enable preflight and widen `content` (see docs/ANTD_TO_TAILWIND_MIGRATION.md).

/** Colour from a CSS variable that holds any colour value (hex, rgb, color-mix...), with opacity support. */
const v = (name) => `color-mix(in srgb, var(${name}) calc(<alpha-value> * 100%), transparent)`;

/** @type {import('tailwindcss').Config} */
module.exports = {
  // Bootstrap 5 is loaded globally (public/index.html) and its utilities (.border, .rounded, .p-3,
  // .shadow, ...) are !important and share Tailwind's names, so kit classes carry a `tw-` prefix.
  prefix: "tw-",
  important: ".ps-ui",
  corePlugins: { preflight: false },
  content: [
    "./src/ui/**/*.{js,jsx}",
    "./src/component/shell/**/*.{js,jsx}",
    "./src/component/common/Header.jsx",
  ],
  theme: {
    extend: {
      colors: {
        // Semantic tokens (src/ui/styles/tokens.css). Tenant brand flows in via --app-brand-*.
        background: v("--ps-bg"),
        surface: { DEFAULT: v("--ps-surface"), 2: v("--ps-surface-2"), 3: v("--ps-surface-3") },
        border: { DEFAULT: v("--ps-line"), strong: v("--ps-line-strong"), control: v("--ps-line-control") },
        foreground: { DEFAULT: v("--ps-text"), 2: v("--ps-text-2"), 3: v("--ps-text-3") },
        brand: { DEFAULT: v("--ps-brand"), strong: v("--ps-brand-strong"), soft: v("--ps-brand-soft"), fg: v("--ps-brand-fg") },
        ring: v("--ps-ring"),
        success: { DEFAULT: v("--ps-success"), soft: v("--ps-success-bg") },
        warning: { DEFAULT: v("--ps-warning"), soft: v("--ps-warning-bg") },
        danger: { DEFAULT: v("--ps-danger"), soft: v("--ps-danger-bg") },
        info: { DEFAULT: v("--ps-info"), soft: v("--ps-info-bg") },
        // Shell skin: top bar and side nav. Today these carry the classic CRM look (brand gradient,
        // dark side nav); a different skin only changes the variables.
        shell: {
          fg: v("--ps-shell-fg"),
          "fg-2": v("--ps-shell-fg-2"),
          "fg-3": v("--ps-shell-fg-3"),
          hover: v("--ps-shell-hover"),
          line: v("--ps-shell-line"),
          chip: v("--ps-shell-chip"),
          selected: v("--ps-shell-selected"),
          "selected-fg": v("--ps-shell-selected-fg"),
        },
      },
      backgroundImage: {
        "shell-top": "var(--ps-shell-top-bg)",
        "shell-nav": "var(--ps-shell-nav-bg)",
        "launcher": "var(--ps-launcher-bg)",
      },
      // Refined Enterprise shape scale: 6px controls, 8px menus, 12px cards and overlays.
      // Tailwind's own rounded-sm/md/lg keep their default values.
      borderRadius: {
        control: "var(--ps-radius-control)",
        menu: "var(--ps-radius-menu)",
        card: "var(--ps-radius-card)",
      },
      boxShadow: {
        card: "var(--ps-shadow-card)",
        overlay: "var(--ps-shadow-overlay)",
        // shell (classic look)
        pop: "var(--ps-shell-shadow-pop)",
        tile: "0 3px 9px rgba(0, 0, 0, 0.15)",
        "tile-hover": "0 8px 25px rgba(0, 0, 0, 0.15)",
        selected: "0 4px 12px color-mix(in srgb, var(--theme-color-secondary, #475569) 30%, transparent)",
      },
      fontFamily: {
        sans: "var(--ps-font)",
        display: "var(--ps-font-display)",
        num: "var(--ps-font-num)",
        shell: "var(--ps-shell-font)",
      },
      fontSize: {
        "ps-xs": "var(--ps-fs-xs)",
        "ps-sm": "var(--ps-fs-sm)",
        "ps-base": "var(--ps-fs-base)",
        "ps-md": "var(--ps-fs-md)",
        "ps-lg": "var(--ps-fs-lg)",
        "ps-xl": "var(--ps-fs-xl)",
        "ps-2xl": "var(--ps-fs-2xl)",
      },
      // Density: comfortable by default; tables set [data-ps-density="compact"] (Compact Productivity)
      height: {
        topbar: "var(--ps-top)",
        control: "var(--ps-control-h)",
        "control-sm": "var(--ps-control-h-sm)",
        "control-lg": "var(--ps-control-h-lg)",
        row: "var(--ps-row-h)",
      },
      minHeight: { control: "var(--ps-control-h)", row: "var(--ps-row-h)" },
      spacing: { field: "var(--ps-field-gap)", section: "var(--ps-section-gap)" },
      width: {
        nav: "var(--ps-nav-w)",
        rail: "var(--ps-rail-w)",
        "drawer-s": "var(--ps-drawer-s)",
        "drawer-m": "var(--ps-drawer-m)",
        "drawer-l": "var(--ps-drawer-l)",
        "modal-s": "var(--ps-modal-s)",
        "modal-m": "var(--ps-modal-m)",
        "modal-l": "var(--ps-modal-l)",
      },
      keyframes: {
        "ps-fade-in": { from: { opacity: "0", transform: "translateY(-10px)" }, to: { opacity: "1", transform: "translateY(0)" } },
      },
      animation: { "fade-in": "ps-fade-in 0.3s ease-out" },
    },
  },
  plugins: [],
};
