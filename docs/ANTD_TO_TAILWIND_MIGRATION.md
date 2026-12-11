# Ant Design → Tailwind migration tracker

Goal: a modern, consistent CRM UI built on the ProjectShell UI kit (`src/ui`: Tailwind + shadcn/ui-style
components on Radix; TanStack Table, React Hook Form + Zod, React DayPicker, Lucide and Sonner as
components need them). Success = better UX, visual consistency, stability and new features shipped,
not the number of Ant Design imports removed.

## Approach (owner, 2026-12-11)

- New reusable components and new business features use the kit.
- Existing Ant Design components stay where replacing them would mean significant effort or
  regression risk; modernise their look instead of rewriting their behaviour.
- Keep existing form management, validation, data bindings, table behaviour and business logic.
- Standardise slide-out drawers, modals and full-page forms.
- Replace Ant Design and Bootstrap gradually where there is a clear benefit; their removal is not a
  prerequisite for new features.
- Each increment is tested and shipped on its own; no merge or deploy without approval.

## Design direction (Gate 3 selection + owner decision, 2026-12-11)

| Area | Direction | How the kit applies it |
|---|---|---|
| Whole app (dashboards, search & filter, records, forms, headers & tabs, cards & status, tables) | Refined Enterprise is the single visual identity: Inter, one palette, 6/8/12 radius, light elevation | `:root` tokens in `src/ui/styles/tokens.css`; Inter self-hosted via `@fontsource/inter` (400/500/600) |
| Tables | Compact Productivity density only: 32px rows, 30px controls, 13px base, tighter gaps. Same font, colours and radius as everything else | Tables set `data-ps-density="compact"` |
| App shell (launcher, top bar, side nav) | Concept A layout and behaviour; current classic CRM look (owner, 2026-12-10) | `--ps-shell-*` tokens, `tw-font-shell` (Roboto) |

Token-driven classes: `tw-rounded-control|menu|card`, `tw-shadow-card|overlay`, `tw-h-control(-sm|-lg)`,
`tw-h-row`, `tw-gap-field`, `tw-gap-section`, `tw-text-ps-xs…ps-2xl`, `tw-font-sans|display|num`,
`tw-w-drawer-s|m|l`, `tw-w-modal-s|m|l`.

Gate 3 interaction standards (Refined): top-aligned labels, 2 columns from 540px of form width, titled
sections separated by hairlines, inline errors on blur plus an error summary on submit; drawers
480/640/880, modals 400/560/720. Tables (Compact layout): sticky header and first column, hairline
rows, tabular figures for IDs and money, row actions on hover, a selection bar replacing the top edge.

## Ground rules while Ant Design and the kit coexist

| Rule | Why |
|---|---|
| Kit classes use the `tw-` prefix (`tw-flex`, `hover:tw-bg-surface-3`) | Bootstrap 5 is loaded globally from `public/index.html`; its utilities (`.border`, `.rounded`, `.p-3`, `.shadow`…) are `!important` and share Tailwind's names. |
| Utilities apply only inside an element with class `ps-ui` | `tailwind.config.js` `important: ".ps-ui"`. Put `ps-ui` on the root of migrated UI only, never around unmigrated screens. The `ps-ui` element can't use utilities itself: style a child. |
| Legacy class names are not Tailwind | ~60 legacy files use class names like `flex`/`items-center` (no CSS behind them) and Bootstrap classes like `mt-4`, `p-3`, `border`, `rounded` (live, Bootstrap's scale: `mt-4` = 1.5rem). When porting a screen, re-express spacing with `tw-` classes; don't copy the old class names across. |
| Kit components set their own typography and spacing | Bootstrap's reboot styles `p`, headings, `a`, `label`, lists with element selectors. The kit reset neutralises these inside `.ps-ui`, but components should still set margins, font size and weight explicitly. |
| Overlays portal into the kit container | `src/ui/lib/portal.js`. Kit `Popover` already does this; new overlay components must pass `container={getPortalContainer()}`. |
| Preflight is off | A zero-specificity reset for `.ps-ui` lives in `src/ui/styles/tailwind.css`. |
| Colours come from tokens only | `src/ui/styles/tokens.css` (`--ps-*`), fed by the tenant's `--primary-color` / `--app-*` variables. Shell look = the `--ps-shell-*` tokens. |
| Tailwind 3.4, not 4 | CRA 5 wires Tailwind 3 by itself; v4 needs a PostCSS/build change (separate decision). |
| Radix: Jest mapping in `package.json` | CRA's Jest 27 can't read package `exports`; `@radix-ui/primitive/is-development` is mapped explicitly. Add a mapping if a new Radix package fails the same way. |
| New kit components: hand-ported shadcn/ui, JavaScript, relative imports, `cn()` from `src/ui/lib/cn.js` | No TypeScript or path aliases (CRA). |

## Kit components

| Component | File | Used by |
|---|---|---|
| Tokens: Refined identity + compact density layer + shell skin | `src/ui/styles/tokens.css` | everything |
| `Button` (variants default/outline/secondary/ghost/destructive/link/shell) | `src/ui/components/button.jsx` | shell |
| `Popover` | `src/ui/components/popover.jsx` | app launcher |
| `CountBadge` | `src/ui/components/count-badge.jsx` | notifications bell |

## Migrated

| Increment | Scope | Ant Design removed | Status |
|---|---|---|---|
| 1 Foundation + shell | Tailwind wiring, Refined tokens + compact density layer, Inter, kit base; top bar, app launcher, side nav and rail ported to the kit with Lucide icons; `src/styles/AppShell.css` deleted | `Badge` in the header | Local branch `feat/tailwind-foundation`, not merged |

## Remaining Ant Design dependencies

Regenerate with:

```bash
grep -rlE "from ['\"]antd['\"]|from ['\"]antd/" src | wc -l    # files importing antd
grep -rlE "@ant-design/icons" src | wc -l                      # files using antd icons
```

As of increment 1 (2026-12-11): **252** files import `antd` (264 import statements), **130** use
`@ant-design/icons`, 1 uses `antd-img-crop`, 50 use `react-icons`. Files importing each of the main
components: Table 37, Message 44, Drawer 20, Modal 19, Select 17, Dropdown 12, Notification 9,
Form 7, DatePicker 6, Tabs 6, Upload 4, Popover 1.

## Known gaps / still Ant Design inside migrated areas

- **Top-bar member search** is still `MemberSearch` (antd `AutoComplete`), styled by App.css
  `.app-top-nav__search`. Port with the searchable-select component.
- **Notifications and account panels** are still antd `Popover`s, because their content
  (`NotificationPopover`, `UserProfilePopover`) is antd. Port them together with their content.
- **Bootstrap 5 (CDN)** must go before the `tw-` prefix can be dropped.
- `react-icons` is still used outside the shell; switch to Lucide as each screen is migrated.
- Legacy screens still use Roboto; they pick up Inter as they are modernised.

## Next (after the foundation is approved)

Visible UX improvements and new features first:
1. Standard containers: `Sheet` (slide-out drawer), `Dialog` (modal) and a full-page form layout,
   with the Gate 3 header/footer/button conventions. Existing drawers and modals can adopt the
   standard look while keeping their antd form contents and logic.
2. A consistent Refined look applied over the Ant Design components that stay (theme tokens for
   buttons, inputs, selects, tables), so existing screens improve without rewrites.
3. New kit components only when a feature needs them (Combobox, DatePicker, DataTable on TanStack
   Table with compact density, Sonner toasts), each reusing existing data, state and API code.
