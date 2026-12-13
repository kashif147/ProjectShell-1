# Ant Design → Tailwind migration tracker

Goal (owner mandate, 2026-12-11): **complete** the move of the CRM from Ant Design and Bootstrap to the
ProjectShell UI kit (`src/ui`: Tailwind 3.4 + shadcn/ui-style components on Radix; TanStack Table, React
Hook Form + Zod where appropriate, React DayPicker, Lucide, Sonner), with the approved Gate 3 designs
visibly implemented. Priorities: 1 existing functionality and data integrity, 2 stability and security,
3 Gate 3 UX, 4 Ant Design/Bootstrap removal, 5 speed. Progress is measured by visible UX and preserved
behaviour, not only by imports removed. This file is the single tracker.

## Approach

- Presentation-layer migration only: business logic, API calls and payloads, Redux, auth, permissions,
  routes and tenant isolation stay as they are. No new workflows because a prototype shows one.
- Parity before replacement: record the current behaviour (props, events, callbacks actually used),
  write tests against the Ant Design version first, swap, keep the tests green. Compatibility adapters
  are fine to keep existing call sites unchanged. No blind bulk import swaps.
- Apply the Gate 3 look while migrating (never port to the old look first).
- Where parity can't be reached safely yet, keep the Ant Design component, record the gap below and
  resolve it before Phase 7 (dependency removal).
- Phases: 1 shell · 2 shared interactive components · 3 form controls and containers · 4 tables,
  search and filters · 5 dashboards, records, headers, cards · 6 remaining modules · 7 remove
  Ant Design and Bootstrap · 8 final verification.
- One reviewable, reversible PR per increment; tests + production build + DEV check after the
  approved merge before the next increment. No UAT/production.

## Design direction (Gate 3 selection + owner decision, 2026-12-11)

| Area | Direction | How the kit applies it |
|---|---|---|
| Whole app (dashboards, search & filter, records, forms, headers & tabs, cards & status, tables) | Refined Enterprise is the single visual identity: Inter, one palette, 6/8/12 radius, light elevation | `:root` tokens in `src/ui/styles/tokens.css`; Inter self-hosted via `@fontsource/inter` (400/500/600) |
| Tables | Compact Productivity density only: 32px rows, 30px controls, 13px base, tighter gaps. Same font, colours and radius as everything else | Tables set `data-ps-density="compact"` |
| App shell (launcher, top bar, side nav) | Concept A layout and behaviour, Refined Enterprise look (white surfaces, hairlines, brand-soft selection, Inter); off-canvas nav at <= 900px, search behind a button at < 640px | Same semantic tokens as the rest of the app |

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
| Colours come from tokens only | `src/ui/styles/tokens.css` (`--ps-*`), fed by the tenant's `--primary-color` / `--app-*` variables. `--brand-strong` / `--brand-focus` are computed in `applyTenantBranding` so brand text stays >= 4.5:1 (focus >= 3.2:1) on white for any tenant colour. |
| Tailwind scans all of `src` | Only `tw-`-prefixed names generate CSS, so legacy class strings are ignored. |
| Tailwind 3.4, not 4 | CRA 5 wires Tailwind 3 by itself; v4 needs a PostCSS/build change (separate decision). |
| Radix versions are pinned exactly, one copy of each internal | `npm ls @radix-ui/react-dismissable-layer` (and `-focus-scope`, `-popper`, `-presence`, `-portal`) must show one version. Two copies break nested Escape / outside-click handling. Pick new Radix packages at the version that matches. |
| Reduced motion is per element, never global | Each moving kit class carries `motion-reduce:tw-animate-none` / `tw-transition-none` (enforced by `src/ui/styles/reducedMotion.guard.test.js`). No blanket rules over `.ps-ui` descendants (#86). |
| Tests that assert toast text render `<AppToaster />` | Toasts only appear through the app-level toaster, as in `App.js`. |
| Confirmations use `dialog.confirm` from `src/ui/dialogs.jsx`, not `Modal.confirm` | Same options and handle (`update`, `destroy`). It mounts its own root, so no host is needed. Find dialogs in tests by role (`alertdialog`), not antd class names. Closing is immediate (no exit animation), so a test that relied on antd's close delay must wait for the real condition. |
| Pop-confirms use `PopConfirm` from `src/ui/popconfirm.jsx`, not antd `Popconfirm` | Same props (`title`, `description`, `okText`, `cancelText`, `okButtonProps.danger`, `onConfirm`, `onCancel`, `placement`, `disabled`). Any antd or DOM element can be the trigger (it is cloned with an `onClick`, as antd does). Mark destructive actions with `okButtonProps={{ danger: true }}`; for `MyConfirm`, pass `danger: true`. |
| Tooltips use `Tooltip` from `src/ui/tooltip.jsx`, not antd `Tooltip` (recharts `Tooltip` is unrelated and stays) | Same props (`title`, `placement`, `trigger`, `open` / `onOpenChange`, `mouseEnterDelay` / `mouseLeaveDelay`). Any element can be the child; text is wrapped in a span. `color` sets the background (as antd); other styling props (`overlayStyle`, `overlayClassName`, `styles`) are ignored. Overlays whose content is legacy markup (tooltip titles, custom dropdown panels) render outside `.ps-ui` via `getLegacyPortalContainer`, so the kit base reset never reaches that content. Wrapping overlays (pop-confirm, menus) forward only event handlers to their child, never `style` / `className`. |
| Action menus use `Dropdown` from `src/ui/dropdown.jsx`, not antd `Dropdown` with `menu` | Same props (`menu.items` with `key` / `label` / `icon` / `danger` / `disabled` / `onClick`, `{ type: "divider" }`, `{ type: "group" }`; `menu.onClick`; `trigger`; `placement`; `open` / `onOpenChange`; `disabled`). Handlers receive `{ key, keyPath, item, domEvent }`. Custom panels (`popupRender` / `dropdownRender`) stay on antd until 2d-3. Print stylesheets that hide `.ant-dropdown` must also hide `[data-ps-menu]`. |
| Custom-content dropdowns (`popupRender` / `dropdownRender`) use the same kit `Dropdown` | Same props (`trigger`, `placement`, controlled `open` / `onOpenChange`, `overlayStyle`, `disabled`); `getPopupContainer` / `overlayClassName` are ignored (kit portal). The panel content is legacy markup, so it renders outside `.ps-ui` (`getLegacyPortalContainer`). Clicks in antd Select / DatePicker popups and kit overlays opened from inside count as inside. A panel whose content is an antd-style `Menu` imports `Menu` from `src/ui/menu.jsx` together with the kit `Dropdown` (never mix antd and kit halves): same `Menu.Item` / `ItemGroup` / `Divider` / `items` API, item clicks close the panel, same `ant-dropdown-menu*` class names for existing CSS |
| Kit elements that Radix measures keep plain ids and class names | Radix `Presence` calls `getComputedStyle` on overlay content; jsdom throws on `:`, `[` or `.` in that element's id or classes when a `:focus-visible` rule is loaded (antd Radio). Put arbitrary-value classes on an inner element (see `popconfirm.jsx`). Tests only; browsers are unaffected. |
| Radix: Jest mapping in `package.json` | CRA's Jest 27 can't read package `exports`; `@radix-ui/primitive/is-development` is mapped explicitly. Add a mapping if a new Radix package fails the same way. |
| New kit components: hand-ported shadcn/ui, JavaScript, relative imports, `cn()` from `src/ui/lib/cn.js` | No TypeScript or path aliases (CRA). |

## Kit components

| Component | File | Used by |
|---|---|---|
| Tokens: Refined identity + compact density layer | `src/ui/styles/tokens.css` | everything |
| `Button` (default/outline/secondary/ghost/destructive/link; ghost shows `aria-expanded` state) | `src/ui/components/button.jsx` | shell, panels |
| `Popover` | `src/ui/components/popover.jsx` | app launcher, notifications, account |
| `CountBadge` | `src/ui/components/count-badge.jsx` | notifications bell |
| `Avatar`, `initialsOf` | `src/ui/components/avatar.jsx` | top bar, account panel |
| `AppToaster` + `message` / `notification` adapter (Sonner) | `src/ui/components/toaster.jsx`, `src/ui/feedback.js` | whole app (mounted once in `App.js`) |
| `AlertDialog` (Refined modal: tone icon, title, description, close; footer Cancel then primary; S/M/L) | `src/ui/components/alert-dialog.jsx` | confirmation dialogs |
| `dialog.confirm` / `dialog.info` / `dialog.destroyAll` adapter (Ant Design `Modal.confirm` API) | `src/ui/dialogs.jsx` | 13 files incl. `MyConfirm` and the unsaved-changes guard |
| `PopConfirm` (antd `Popconfirm` API on the kit Popover; Refined: 8px radius, tone icon, small Cancel then OK, danger OK in red) | `src/ui/popconfirm.jsx` | 9 files plus `CommonPopConfirm` (4 callers) |
| `Tooltip` (antd `Tooltip` API on Radix Popper; Refined: dark surface, 13px, 6px radius, max 250px) | `src/ui/tooltip.jsx` | 33 files |
| `Dropdown` action menu (antd `Dropdown menu` API on Radix Menu; Refined: 8px radius, min 216px, 36px items, danger red) | `src/ui/dropdown.jsx` | 9 files (12 menus) |
| `Dropdown` custom-content panel (antd `popupRender` / `dropdownRender` on Radix Popper; legacy container, antd text style, alignment flip) | `src/ui/dropdown.jsx` | `SaveViewMenu`, `MultiFilterDropdown`, `AssociateMemberModal` and the 2d-3b panels |
| Compat `Menu` for custom panels (antd `Menu` subset; antd dropdown-menu look from theme tokens, scoped `ps-legacy-menu` rules) | `src/ui/menu.jsx`, `src/ui/lib/menuPanel.js` | `SimpleMenu`, `Gridmenu`, `TextFilter`, `NumberFilter`, `DateRang`, `CreateClaim`, `MyMenu`, `JiraLikeMenu` |
| Overlay helpers (antd placements, stacked z-index, handler forwarding) | `src/ui/lib/overlay.js` | `PopConfirm`, `Tooltip`, `Dropdown` |

## Increments

| # | Phase | Components / screens | Gate 3 visible | Ant Design removed | Verification | PR / DEV |
|---|---|---|---|---|---|---|
| 0 | Foundation | Tailwind wiring, tokens, Inter, kit base; shell ported (old look) | - | header `Badge` | 179 tests, build, browser | #84 merged `2c120e9`, DEV verified |
| 1 | Shell | Top bar, launcher, side nav, rail, mobile drawer; notification panel + `NotificationRow` (also used by the notifications page); account panel; top-bar search restyled | Concept A in Refined look | `List`, `Typography`, `Button`, `Avatar`, `Divider`, `Popover` + 6 icons in 4 files; `UserProfilePopover.css` deleted | 13 parity tests written against the antd panels first, green before and after; contrast + logo tests; 368 tests; build; browser at 1920/768/400 incl. keyboard focus and Escape; stubbed notification rows in panel and page | #85 merged `825e77f`; DEV verified 2026-12-11 (logo, tenant colour, nav, favourites, recents, launcher, panels, record/applications/dashboard pages). **Closed** |
| 1a | Shell fix | Member search list off-screen with OS "Reduce motion" on (blanket `.ps-ui *` reduced-motion rule broke antd popup alignment; live since #84). Rule removed; kit uses `motion-reduce:` variants; guard test | - | - | guard test fails on the old CSS; local check with Reduce motion on + stub search | #86 merged `037a896`; DEV verified 2026-12-11 with Reduce motion on (top-bar search list under the box, result opens the right record; same search inside the credit-note drawer; launcher animation off). Reduce motion off not browser-tested: no reduced-motion rule applies then, so behaviour is as before #84. **Closed; Phase 1 closed** |
| 2a | Phase 2: toasts | All `message` / `notification` callers (94 files, plus `MyAlert`) move to `src/ui/feedback.js`, an antd-compatible adapter on Sonner, shown by `<AppToaster />` in `App.js`. Messages top-centre, notifications top-right with close, both below the top bar. `App.js` notification mutation during render removed | Refined notices (8px radius, border, overlay shadow, Lucide tone icons) | `message`, `notification` (0 imports left), `notification.useNotification` | 9 parity tests written against antd first (durations in seconds, 0 = open, `loading` 3s default, `key` replaces in place, `destroy(key)`/`destroy()`, hide function, several at once, config objects, close, `MyAlert`), green on antd then on the kit; 5 kit tests (positions, close buttons, callbacks, icon switch, live region); reduced-motion guard (every moving `tw-` class needs a `motion-reduce:` pair; Sonner CSS scoped and motion-off under Reduce motion); 487 tests; build; browser with Reduce motion on | #87 merged `d74b517`; DEV verified 2026-12-11 with Reduce motion on, read-only triggers only (success: bookmark-field refresh; warning: empty AI filter; error: empty view name; warning notification with close: empty Add Permission form, closed without saving). All below the top bar (top 64px vs 56px bar), clear of search, bell and drawer/modal buttons; close removes the toast and leaves the drawer open; motion off. Info, loading and in-place update have no read-only trigger on DEV, so they were checked in headless Chrome against the shipped adapter with Reduce motion emulated off and on (see Known test coverage gaps). **Closed** |

| 2b | Phase 2: confirmation dialogs | `Modal.confirm` (21 calls in 13 files, including `MyConfirm` with its 19 callers), `Modal.info` (1) and the unsaved-changes guard (`UnsavedFormContext`) move to `dialog.confirm` / `dialog.info` on the kit `AlertDialog`; `Modal.destroyAll` in `Configuration.js` and `MyConfirm` to `dialog.destroyAll`. Call sites change `Modal.` to `dialog.` only. `HeaderDetails` (two confirms with an antd DatePicker, `modalRef.update`, a confirm nested in one, `Modal.destroyAll`) stays on antd until modals (2e) | Refined modal: tone icon (danger for `okType: "danger"` / `okButtonProps.danger`), 18px title, description, close button, footer on surface-2 with Cancel then primary, 400/560/720 widths, 12px radius; below 600px no icon and stacked buttons (primary first). All centred: `MyConfirm`'s bottom placement and the custom confirm classes no longer apply; the batch-delete message is left-aligned (was justified) | `Modal.confirm` / `Modal.info` in 13 files (3 left in `HeaderDetails`) | 17 parity tests written against antd first, green on both (focus on OK so Enter confirms, `autoFocusButton: null`, sync/async `onOk`, rejection keeps it open, repeat clicks ignored, Cancel / Escape / close call `onCancel` once, outside click ignored, Cancel while pending, `update` object/function, `destroy`, `destroyAll`, stacked confirms and Escape on the top one, `info`, JSX content); `MyConfirm` (3) and unsaved-changes navigation guard (4) tests run on the antd original and the kit; 14 kit tests (tone, sizes, close button, focus return incl. stacked and close-then-open in one tick, busy state, one host, motion classes, closing does not wait on animation with Reduce motion off or on); headless Chrome over an antd Drawer and Modal with Reduce motion off and on (z-order, focus trap, Escape closes only the confirm, focus back to the opener, antd Select works before and after, error toast's close button clickable while the confirm is open, 390px layout, real contents with antd `Input.TextArea`; no swapped confirm holds an antd control with a body popup); 525 tests; build (no new warnings) | #88 merged `b11adf9`; DEV verified 2026-12-11 with Reduce motion on, closing only with No / Escape / close (permission delete confirm, nothing deleted; lookup delete confirm inside the Configuration drawer: on top of the drawer, Escape closed only the confirm, rows intact; unsaved-changes prompt on a member's inline profile edit: No and Escape stay with the edit kept, focus back to the nav link, test edit then cleared and edit cancelled, nothing saved). Owner approved the four visual changes. **Closed** |
| 2c | Phase 2: pop-confirms, destructive tone | All 12 `Popconfirm` uses (9 files) and `CommonPopConfirm` (4 callers, incl. the `Radio` trigger in `MyDrawer`) move to the kit `PopConfirm`; call sites change the tag and import only. `MyConfirm` gains an explicit `danger` flag, set on its 26 destructive callers (delete, deactivate, cancel / unpublish event, user deactivation), plus `okType: "danger"` on "Remove additional days?" | Refined pop-confirm: 8px radius, border, overlay shadow, warning or danger icon, 14px title, 13px description, small Cancel (outline) then OK (red when destructive). Destructive `MyConfirm` dialogs show the danger tone (red Yes, warning icon); buttons, focus and callbacks unchanged. Deliberate behaviour changes: focus moves to Cancel when a pop-confirm opens (antd left it on the trigger) and returns to the trigger on close; Escape closes only the pop-confirm, not also a surrounding antd Drawer or Modal | `Popconfirm` (0 left) | 17 parity tests written against antd first, green on both (open/close, default OK/Cancel, Cancel then `onCancel`, sync and promise `onConfirm` with the click event, busy then close, rejection keeps it open and is re-raised as an unhandled rejection exactly as antd does (so the `src/index.js` chunk-reload handler and console reporting still see it; callers' own error messages are untouched), repeat clicks ignored, no `onConfirm`, Escape and outside click without `onCancel`, trigger toggles, loading / disabled antd Button triggers and `disabled` do not open, Tooltip-wrapped span, icon, `Radio` in a `Radio.Group` (value still changes), clicks reaching table-row handlers as before, inside an antd `Dropdown` as in `SaveViewMenu`); 13 kit tests (labelled dialog, focus on Cancel, focus back to the trigger after Cancel / Escape / OK, Escape inside an antd Drawer leaves it open (fails without the fix), danger and neutral tone, `icon={null}`, disabled OK, placement, z-index 1060 by default and above a 1200 layer, motion classes, closing does not wait on animation with Reduce motion off or on); `MyConfirm` danger test; headless Chrome with real mouse and keys, Reduce motion off and on (identical apart from animation): table row, antd Dropdown (Yes and No keep the menu open), antd Drawer (on top, Escape leaves the drawer open, busy OK then close, Tooltip and Radio triggers, antd Select still opens), antd Modal (on top, Tab stays in the pop-confirm, Escape leaves the modal open), a Drawer and a Modal nested inside a Drawer (antd stacks them at 1200; the pop-confirm opens 60 above the trigger's highest layer, here 1260, and confirm runs), outside click; 375px layout; 556 tests; build (one warning fewer) | #89 merged `fbe72f1` (before merge, the owner asked that failed actions keep their error reporting: a rejected `onConfirm` is re-raised as antd does, so withdrawn change 3). DEV verified 2026-12-11 with Reduce motion on, closing only with Cancel / Escape / outside click: draft reminder batch delete (z 1060 over the table, focus on Cancel, red Delete + danger icon, focus back to the delete icon, 12 batches intact, no row navigation); attendee registration Reject inside the Attendee drawer (on top of the drawer, Escape and Cancel close only the pop-confirm, drawer stays open, registration still Pending, focus back to Reject); permission delete `MyConfirm` in the danger tone (red Yes, warning icon, focus on Yes as before), No, 141 permissions intact; animations off. The Save View delete pop-confirm needs a user-saved view and none exists on DEV (creating one is a write), so it is covered by the parity test and headless Chrome only. Owner approved the six changes. **Closed** |
| 2d-1 | Phase 2: tooltips | All antd `Tooltip` uses (33 files; recharts Tooltips untouched) move to the kit `Tooltip` (`src/ui/tooltip.jsx`, Radix Popper); import change only. Shared helpers in `src/ui/lib/overlay.js` (placements, stacked z-index, handler merging); `PopConfirm` now forwards event handlers from a wrapping component, as antd did (only handlers: a wrapper's style / className never reach the child) | Refined tooltip: dark surface, 13px, 6px radius, max 250px. Deliberate: Escape hides a showing tooltip (antd kept it) without consuming the key; `aria-describedby` while shown | `Tooltip` (0 left) | 8 parity tests green on antd and kit (delays, hover onto tip, no title / title 0, text child, focus triggers, click keeps tip, click trigger + onOpenChange, inside a pop-confirm); 11 kit tests (role/description, Escape, Escape inside pop-confirm, no child remount, handler forwarding, z 1070 / 1270, placement, motion); headless Chrome vs antd: identical timing, disabled button shows tip (pointer events), in Drawer on top and one Escape closes tooltip + drawer, animation off under Reduce motion; 500-row render 52ms vs antd 420ms; 574 tests; build no new warnings | #91 merged `9103bd5`. DEV verified 2026-12-12 with Reduce motion on: Role Management row icons (kit tooltip, Refined style, z 1070 over the table, linked to its icon, hides on leave, no fade); member Finance summary help (wraps at 250px inside the viewport; its blank lines collapse, as with antd); an active member's status badge shows no tooltip (empty title, as antd). Not reachable on DEV data: a disabled button's tooltip and a tooltip inside a drawer (the attendee drawer had no blocked Approve or duplicate check); both covered by headless Chrome. Regression found afterwards and fixed in the 2d-1 fix row. **Closed** |
| 2d-2 | Phase 2: action-menu dropdowns | The 12 `Dropdown menu={...}` action menus (9 files: grid row menus in `TableColumnsContext`, ledger row actions and finance actions in `FinanceByID`, member "More actions" in `AppTabs`, `ActionDropdown`, `ThreeDotsMenu`, `MyDrowpDown`, `ReportExportMenu`, issue print menu in `CasesDetails`, batch header menu in `BatchMemberSummary`) move to the kit `Dropdown` (`src/ui/dropdown.jsx`, Radix Menu); import change only. `@radix-ui/react-menu` 2.1.24 listed explicitly (already installed). Shared `mergeHandlers` now forwards only event handlers (antd never copies a wrapper's other props onto the child) | Refined menu: 8px radius, border, overlay shadow, min 216px, 36px items, danger items red, disabled items grey (pointer events kept so label tooltips still explain why). Deliberate: role=menu with arrow / Home / End / type-ahead; a keyboard-opened menu focuses its first item (antd left focus on the trigger and had no arrow navigation); focus returns to the trigger after Escape or a choice unless the choice moved focus elsewhere; Escape closes only the menu (antd also closed a surrounding Drawer and left the menu showing); `arrow` ignored | `Dropdown` with `menu` (0 left; 11 custom-content dropdowns remain for 2d-3, including `AssociateMemberModal` member search and Save View) | 12 parity tests green on antd and kit (items / dividers / icons, item.onClick then menu.onClick with `{ key, keyPath, domEvent }` then close with `onOpenChange(false, {source:"menu"})`, `domEvent.stopPropagation` (HeaderDetails), clicks bubbling to row handlers as before, disabled item, toggle / outside click / Escape, controlled ledger row menus, disabled dropdown, span trigger, trigger onClick still runs, hover trigger, Tooltip labels, only handlers reach the trigger); 15 kit tests (aria, keyboard, focus return, focus kept when a choice opens something, Escape inside a Drawer, danger / disabled, z 1050 / 1250, placement, hover-open keeps focus, motion); headless Chrome antd vs kit, Reduce motion off and on: table row kebab (same right edge, z 1050, row-click behaviour identical), disabled item, Delete, outside click both closes and activates the target, keyboard, inside a Drawer (on top); 598 tests; build no new warnings | Branch `feat/phase2d2-dropdown-menus`, stacked on #91 (merge #91 first). Also: `MembershipReportPrint.css` hides `[data-ps-menu]` wherever it hid `.ant-dropdown` (the workplace breakdown report prints synchronously from the Export menu). Chrome: a menu item opening an antd Drawer, an antd Modal and a kit `dialog.confirm` via `setTimeout(…, 0)` (the `BatchMemberSummary` pattern), mouse and keyboard, Reduce motion off and on: identical to antd (layer on top, focus never pulled back to the trigger, one Escape closes it). The antd menu overrides in `Theme.css` (`.ant-dropdown-menu`, ~148-249), `App.css` (~1378, ~1579) and `MyMenu.jsx` no longer style the migrated menus; they stay for the antd dropdowns and menus not yet migrated and go with antd. No stylesheet targeted antd trigger classes (`ant-dropdown-open`, `ant-tooltip-open`). DEV verified 2026-12-12 (`main.155b63d6`, Reduce motion on; open / close only, the one item used opened an editor that was closed unsaved): Events row menu (z 1050 over the grid, 216px, 36px items, disabled Delete keeps the menu open, arrow keys skip it, Escape returns focus to the row kebab, keyboard Edit opens the Edit Event drawer without pulling focus back); member "More actions" (inside the viewport, danger red); tabs overflow (Audit History switches the tab); ledger row menu (row not selected, Escape returns focus to the row); report Export (Escape returns focus to Export). Batch header menu not reachable (no batches on DEV). **Closed** |
| 2d-1 fix | Phase 2: tooltip regression | Found during 2d-3 preparation: a tooltip title is legacy content, but the kit portal is a `.ps-ui` scope whose base reset strips list bullets, paragraph / heading margins and sizes, and the kit ignored antd `color`. The `BatchMemberSummary` row-notes tooltip (`color="#fff"`, dark text, bulleted list) rendered dark text on the dark kit surface. Tooltips now render into a non-`.ps-ui` container (`getLegacyPortalContainer`, `src/ui/lib/portal.js`) with the box styled by scoped `ps-legacy-*` rules in `tailwind.css` (own Reduce motion rule), and `color` sets the background as in antd | White notes tooltip: white background, dark text, bullets and spacing as with antd. Default tooltips unchanged (Refined dark, 13px) | - | 2 new kit tests (fail on the merged version); headless Chrome antd vs kit, Reduce motion off and on (notes tooltip identical in background, text colour, bullets, padding; default tooltip unchanged; fade off under Reduce motion); 603 tests; build no new warnings | #93 merged `4f9819b`. DEV verified 2026-12-12: ordinary tooltip ("View Details", User Management) renders in the legacy container, Refined style unchanged; the role permissions tooltip inside the Assign Roles drawer keeps its own multi-line content and inline scroll box (37 lines, max 200px, scrolls), z 1070 over the drawer (this also covers the earlier tooltip-in-drawer gap). The batch row-notes tooltip is not reachable (no batches on DEV); covered by the kit tests and headless Chrome. **Closed** |
| 2d-3a | Phase 2: custom-content dropdowns (panel) | Kit `Dropdown` panel mode (`popupRender` / `dropdownRender`) and the first three screens: `SaveViewMenu`, `MultiFilterDropdown` (grid and report multi-select filters), `AssociateMemberModal` member search. The panel renders in the legacy container (outside `.ps-ui`), at least as wide as its trigger, with antd's text style from the app theme, antd's alignment flip at the viewport edge, stays mounted after closing, and treats antd Select / DatePicker popups and kit overlays opened from inside as inside | Animation: short fade (off under Reduce motion). Otherwise the panels look as before: their own content styles are untouched | - | Panel parity tests on antd and kit (7) + kit tests; real-component parity tests on antd and kit: `MultiFilterDropdown` (tick, operator Select, Reset, outside / Escape close, reopen state; identical `onApply` payloads) and `AssociateMemberModal` (debounced search, focus kept in the input, result fills the number and closes, drawer stays open, owner-controlled outside click); headless Chrome antd vs kit with Reduce motion off and on (real `MultiFilterDropdown`: identical geometry, styles, z-index and payloads; Save View-style panel flips to right-aligned at the edge, as antd); compatibility check (antd Select / DatePicker / RangePicker / InputNumber / Checkbox / Radio / Input inside, page level and in a Drawer); 626 tests; build no new warnings | #94 merged `2ab0842`. DEV verified 2026-12-12 (`main.1ec3d842`, Reduce motion on; filter state only, put back by reloading): Workplace report Save View (240px, right edge flush with its trigger at the screen edge, z 1050, legacy container, Roboto 14px); Membership Status filter (250px, white, 6px radius, 10px padding, Roboto 14/22, z 1050, 4px under the trigger; tick and untick update the badge and the report's filter line and keep it open; Reset clears and stays open; Escape and outside click close; reopening keeps the ticks and operator); header action menu still 216px with a narrow trigger (the anchor-width minimum only affects wider triggers). Associate Member search not reachable (see coverage gaps). **Closed** |
| 2d-3b | Phase 2: custom-content dropdowns (menus) | Compat `Menu` (`src/ui/menu.jsx`: antd `Menu` subset for custom panels: `items`, `Menu.Item` / `ItemGroup` / `Divider`, `onClick`, `className` / `style`) and the eight Menu-based panels: `SimpleMenu` ("More" filters, grid row actions, Export), `Gridmenu` (column chooser), `TextFilter`, `NumberFilter`, `DateRang`, `CreateClaim`, `MyMenu`, `JiraLikeMenu`; import change only (kit `Dropdown` + kit `Menu` as a pair). A Menu item click closes the panel (`onOpenChange(false, {source:"menu"})`), as antd's Dropdown did. Same markup and `ant-dropdown-menu*` class names as antd, so the app's existing CSS for them (App.css radius 0 and 4px item padding, Theme.css hover / background, `.filter-dropdown-menu` 300px cap, MyMenu, print CSS, Bootstrap `my-3`) applies as before; the base look is scoped `ps-legacy-menu` rules fed by the app's antd theme tokens. Also: the edge flip now applies to action menus too (approved), and triggers get `ps-dropdown-trigger` (antd's 12px ▾ icon in a Button trigger) | Panels look as before (antd dropdown-menu look; the contents are still legacy). Short fade on open, off under Reduce motion. Action menus (2d-2) by the right viewport edge now flip to the trigger's right edge, as antd did, instead of shifting. Deliberate (for approval): arrow / Home / End keys in a text box inside these menus move the caret; antd's menu swallowed them (in Chrome, typing "abc", Left, "X", Home, "Y" gives "abcXY" on antd, "YabXc" on the kit) | `Dropdown` (0 left outside tests); `Menu` inside dropdowns (0 left; `SideNav`'s antd `Menu` is unmounted legacy navigation) | 12 compat Menu parity tests on antd and kit (item then menu `onClick` with `{ key, keyPath, domEvent }` then close; controlled close; a child's `stopPropagation` keeps it open and skips the item; `domEvent.stopPropagation()` still closes; disabled item; group / plain content never closes; markup and classes; keys through fragments and mapped arrays; Enter in a search box inside an item takes the item's click path, as rc-menu, also in a disabled item (column chooser search: Enter closes it on both); caret keys in inputs (antd prevents, kit does not); hover panel). 4 real-filter parity tests (`TextFilter` mode + Enter / reopen / Escape / outside / Reset; `NumberFilter` value and range Apply / reopen / Reset; `DateRang` unit Select popup and DatePicker popup inside the panel keep it open, Apply / reopen / Reset; identical `onApply` payloads). 8 real-component parity tests with stubbed contexts ("More": search, tick, Reset keep it open, leave closes; row actions: plain item calls `actions` and closes, drawer items stay open; Export keys; column chooser search / untick / outside close clears search / Escape; `CreateClaim` item opens its drawer once, checkbox in an item toggles once, search click closes; `MyMenu`; `JiraLikeMenu`). 3 kit tests (edge flip for menu and panel, trigger class). Headless Chrome antd vs kit with App.css / Theme.css, Reduce motion off and on: 9 panels, 400+ computed values identical (box, menu, items, group, divider, icon, hover colours, z 1050, item heights, scroll); differences only ≤1px sub-pixel rounding (antd floors, Radix rounds); `CreateClaim` by the right edge flips to right-aligned in both; `JiraLikeMenu` identical. Action menus: by the right edge the menu's right edge equals the trigger's, a keyboard-opened one still focuses its first item and Escape returns focus to the trigger; mid-page stays left-aligned. 651 tests; build no new warnings | #95 merged `aa6f12f`. DEV 2026-12-12 (`main.69eb3be2`): Credit Notes "More" list matches the baseline (220px, radius 0, 4px padding, 34px search row, Roboto 14/22, z 1050, legacy container). **Regression found:** ticking a filter adds it to the toolbar in front of "More", the kit panel followed the moving trigger out from under the pointer and the hover list closed (antd keeps an open popup in place until scroll, resize or a size change). Fix PR `fix/panel-anchor-layout-shift`: the panel anchor keeps its position through pure trigger moves and re-aligns on antd's events; headless Chrome with a growing toolbar now matches antd (panel stays at its place, stays open after moving the pointer; scroll re-aligns to the trigger). 653 tests, no new build warnings. Rest of the DEV checks on `main.69eb3be2` (filter state only, put back by reloading; nothing saved): Credit Notes Amount (320px, 16px padding, radius 0, 300px cap with scroll, 4px under, z 1050; 5 → Apply closes, badge 1, one credit-notes refetch; reopen shows "5.00" and keeps the scroll position; Reset closes, clears and refetches), Reason (typing with spaces, caret keys move the caret (approved), Enter applies, closes and refetches; reopen keeps mode and text; Escape and outside click close), Created At date filter (350px; a DatePicker day keeps it open; Apply closes, badge 1, trigger active, refetch; reopen keeps the date; Reset closes, clears and refetches; next reopen empty), Profiles row menu (hover, 220px, 32px items; View closes it; NFC not clicked), column chooser (220px, bottomRight; untick hides the column, moves it to the bottom and keeps it open; outside click closes; reload restored), member "More actions" (216px, right edge now flush with the trigger at the screen edge, 1705 = 1705; Escape returns focus to the trigger), Claims Create (200px, 42 / 72px items, 12px ▾; an item opens the "Garda Life Assurance Claim" drawer once and closes the menu; drawer closed with ×). Headless Chrome on the fix build: all 11 panels identical to before the fix (only ≤1px sub-pixel differences from antd); a window resize while open re-aligns the panel to its trigger as antd does. Fix #96 merged `ef9a02b`; DEV re-check 2026-12-12 (`main.e970a133`): two real-mouse ticks in the Credit Notes "More" list keep it open; Profiles Grade tick keeps it open with the badge, reload restored. Owner accepted the scroll-related dismissal difference and the hidden date-filter reset behaviour. **Closed** |
| 2e | Phase 2: modals | Kit `Modal` (`src/ui/modal.jsx`): antd `Modal` API (`open`/`visible`, `title`, `onOk`/`onCancel` with the event, `okText`/`cancelText`, `okType`, `okButtonProps`/`cancelButtonProps`, `confirmLoading`, `footer` (default / function / custom / null), `width`, `closable`, `closeIcon`, `mask`, `maskClosable`, `keyboard`, `destroyOnClose`/`destroyOnHidden`, `forceRender`, `zIndex`, `afterClose`, `afterOpenChange`, `focusTriggerAfterClose`, `modalRender`, `className`/`style`/`styles`/`bodyStyle`/`maskStyle`). Renders in the legacy container (antd content inside keeps its look) with antd popups inside it (`ConfigProvider getPopupContainer`), body scroll lock, focus in on open and back to the opener, Tab trap, Escape skipped when a child already handled it (an open Select takes the first Escape, as antd). All 21 files with antd `Modal` swapped (import change only). `HeaderDetails`: the Executive Council approval confirm, the processing-date bulk-approval confirm and its nested delayed-pricing confirm move to `dialog.confirm`, `Modal.destroyAll` to `dialog.destroyAll`; kit-only `allowOverflow` option on `dialog.confirm` / `AlertDialog` lets the date picker's calendar extend past the dialog | Refined modal: title 18/26, body 16/24/20 padding, footer bar on surface-2 with a hairline above, 12px radius, overlay shadow; widths map to 400/560/720 (antd ≤420 → 400, ≤600 → 560, ≤760 → 720; wider kept: `ChangeCategoryDrawer` 1000, `TemplateConfiguration` 45%); always centred (`style.top` ignored); at most viewport height − 32px with the body scrolling and the footer in view; below 600px buttons stack full width, primary first. Mask fade + .18s pop, none under Reduce motion. Legacy CSS that no longer applies: Theme.css `.ant-modal*` theming, the template-preview modal's hidden scrollbar, `Utilites.css` `.bulk-approval-modal .ant-modal-confirm-btns` (the kit primary already uses the tenant brand colour, darker on hover; disabled is 50% opacity instead of grey, as every kit confirm). Custom footers keep their antd Buttons until Phase 3 | `Modal` (0 left outside `src/ui` and tests); `Modal.confirm` / `destroyAll` (0 left) | 12 Modal parity tests on antd and kit (open/close callbacks with the event for OK, Cancel, close, Escape, mask; drag from inside to the mask keeps it; `maskClosable` / `keyboard` false; texts, `confirmLoading`, disabled OK; footer null / custom; `closable` false; content kept after close, `destroyOnClose` resets; focus in and back; antd Select inside; Escape with a Select open closes only the Select; kit pop-confirm inside); 2 date-picker confirm parity tests (`MyDatePicker1` in a confirm: pick, rejected `onOk` stays open, retry closes, Escape with the calendar open); 6 call-site parity tests on antd and kit (`DisconnectEntraDialog` incl. busy state, `UndoCancellationModal` request / failure / cancel, `IdleModal` prompt / Continue / Logout); headless Chrome kit vs antd with Reduce motion off and on: Select, DatePicker and AutoComplete inside a modal, kit pop-confirm and nested `dialog.confirm` (focus returns), antd Drawer nested in a modal and a modal opened from a Drawer, Tab trap, Escape + focus return, scroll lock released; approval confirm with `MyDatePicker1`: calendar on top and clickable, same value and `onOk` order on both, not clipped. 673 tests; build 845 warnings (baseline, none new) | #97 merged `c6299ad`. DEV verified 2026-12-13 (`main.13c00a52`, Reduce motion on; nothing approved, saved or processed): Applications bulk **Process** confirm (centred 560px, radius 12, footer Cancel / Process in view; `MyDatePicker1` calendar opens on top, reaches past the dialog unclipped, picking 15/12 sets the field and keeps Process enabled; Escape with the calendar open cancels the whole confirm, as antd (parity test), with the existing "Processing was cancelled" message); **Executive Council Approval** confirm (same layout, decision date field; Tab stays inside; Cancel closes without a request, row selection kept, page scroll restored); Save View **Save Current View** modal (centred 560px, focus inside, page scroll locked; a click inside closes the Save View panel; Escape closes; scroll restored); template **Preview** modal (45% width kept, tenant header colour kept via `styles.header`, 856px tall with the body scrolling 1851px of content, page not scrolled; Escape closes and focus returns to the Preview button). When the opener was a menu or panel item that closes, focus falls back to the page, as with antd. **Closed** |
| 2f-1 | Phase 2: drawers (shared drawer + `MyDrawer`) | Kit `Drawer` (`src/ui/drawer.jsx`): antd `Drawer` API (`open`/`visible`, `title`, `onClose` with the event, `extra`, `footer`, `width`, `placement`, `closable`, `closeIcon`, `mask`, `maskClosable`, `keyboard`, `push`, `zIndex`, `destroyOnClose`/`destroyOnHidden`, `forceRender`, `afterOpenChange`, `className`/`rootClassName`/`style`/`styles`, `loading`) plus kit-only `subtitle`. Legacy container (content keeps its look), antd popups inside the drawer's layer, body scroll lock (shared with the kit Modal: `src/ui/lib/scroll-lock.js`), focus in on open and back to the opener, Tab trap, Escape closes only the innermost drawer and is left to a control / kit overlay that used it, nested drawers 100 above their parent and push it 180px aside (antd). `MyDrawer` (≈69 call sites) and its four inner drawers move to it; `MyDrawer`'s primary action (Submit / Update / Add, same handlers and loading state) moves to the footer after a new **Cancel** that calls the same `onClose` (so unsaved-changes guards in `onClose` still run); header tools (Add Member, Payment, Approvals, Recursion, Process / Reject, member search, Bulk Registration, Prev / Next) stay in the header; a caller's own `extra` still replaces the whole action area (those drawers, e.g. journal adjustment Save draft / Approve, keep their actions in the header until their own increment) | Refined drawer: header with title 20/28 (display font), optional subtitle, header tools, 36px close button on the **right** (antd: left), hairline below; body scrolls on its own; sticky footer (hairline above, actions right-aligned); widths 480 / 640 / 880 by the approved mapping (table below), wider kept; never wider than the viewport, full width below 600px; .22s slide and mask fade, none under Reduce motion. Body padding stays 0 for legacy contents (the app already removed antd's drawer padding; contents bring their own), `ps-drawer__pad` gives the Refined 24px to ported contents. Global `.ant-drawer*` theming (Theme.css section background, `Utilites.css` footer tint) no longer applies to these drawers | `Drawer` in `MyDrawer` (0 left); 41 files with a direct antd `Drawer` follow in 2f-2+ | 9 Drawer parity tests on antd and kit (nothing before first open; close / Escape / mask call `onClose` with the event; `maskClosable` / `keyboard` false; `extra` / `footer` / `closable`; state kept, `destroyOnClose` resets; focus back to the trigger (focus-in checked on the kit, antd does not move focus in jsdom); nested drawer: Escape closes only the inner; antd Select inside; kit pop-confirm inside: Escape closes only it); 6 real `MyDrawer` parity tests on antd and kit (Submit → `add`, Update → `update`, loading disables, Add → `disableFtn(false)`, own `extra` replaces actions, Process and pagination still work; kit: footer Cancel → `onClose`, order Cancel / Submit); 26 kit tests (width mapping table, structure, nested z 1100 + 180px push and release, scroll lock, no mask, loading). 714 tests; build 845 warnings (baseline) | PR #98. Narrowed widths measured on DEV 2026-12-13 before merge, on the antd build, by setting the new width in the page only (open / measure / close; nothing saved): all fit except Reassign Payment, kept wider (880) as a recorded exception. See the width table |

## Remaining Ant Design dependencies


Regenerate with:

```bash
grep -rlE "from ['\"]antd['\"]|from ['\"]antd/" src | wc -l    # files importing antd
grep -rlE "@ant-design/icons" src | wc -l                      # files using antd icons
```

| After increment | Files importing `antd` | Files using `@ant-design/icons` | `react-icons` files | Files with Bootstrap classes* |
|---|---|---|---|---|
| 0 (baseline) | 252 | 130 | 50 | - |
| 1 | 248 | 128 | 50 | 139 |
| 2a | 240 | 128 | 50 | 139 |
| 2b | 236 | 128 | 50 | 139 |
| 2c | 237† | 129† | 50 | 139 |
| 2d-1 | 237† | 129† | 50 | 139 |
| 2d-2 | 238† | 129† | 50 | 139 |
| 2d-3a | 239‡ | 129† | 50 | 139 |
| 2d-3b | 240‡ | 129† | 50 | 139 |
| 2e | 242‡ | 129† | 50 | 139 |
| 2f-1 | 244‡ | 129† | 50 | 139 |

\* `grep -rlE "className=[\"'{][^\"'}]*\b(d-flex|d-none|d-block|row|col-[a-z0-9-]+|btn|btn-[a-z]+|form-control|form-label|m[tbsexy]?-[0-5]|p[tbsexy]?-[0-5]|justify-content-[a-z]+|align-items-[a-z]+|text-center|w-100|gap-[0-5])\b" src | grep -v '^src/ui/' | wc -l`
(kit files are excluded: `tw-px-6` matches the pattern);
† counts include test files: 2c removed antd from `CommonPopConfirm` but added two kit tests that render antd triggers (+2).
‡ `src/ui/dropdown.jsx` reads antd's theme tokens (`theme.useToken`) so legacy panel text keeps the tenant-branded antd text style; compatibility only, removed when the panel contents migrate. The three 2d-3a screens still import other antd components. 2d-3b: `src/ui/menu.jsx` reads the same tokens (+1); `MyMenu` no longer imports antd (-1); the new parity tests import antd controls (+1); the other seven panels still import other antd components. 2e: `src/ui/modal.jsx` uses antd `ConfigProvider` so antd popups open inside the modal (+1); the modal parity test imports antd controls (+1); the 21 swapped files still import other antd components. 2f-1: `src/ui/drawer.jsx` uses antd `ConfigProvider` (+1); the drawer parity test imports antd (+1); `MyDrawer` still imports other antd components.
plus the Bootstrap 5.0.2 CSS/JS CDN links in `public/index.html`.

Most-used Ant Design components (import count, baseline): Button 150, message 85, Row/Col 85, Space 82,
Card 69, Tag 69, Input 61, Spin 57, Table 54, Checkbox 42, Select 41, Drawer 38, Modal 35, Tooltip 33,
Alert 32, Typography 31, Divider 26, DatePicker 21, Dropdown 20, Switch 19, Radio 18, Form 13, Tabs 13.

## Compatibility gaps (Ant Design kept for now)

- **Ant Design inside kit areas:** don't apply blanket kit rules (reset, motion) to every `.ps-ui`
  descendant in a way that changes antd behaviour; antd overlays need their animations (see 1a).
- **Member search** (`MemberSearch`, antd `AutoComplete`): shared by the top bar and ~20 finance,
  case, application and event forms. Restyled to Refined in the top bar (App.css
  `.app-top-nav__search`); replaced in Phase 3 with the async searchable select, with request and
  selection parity tests.
- **Notifications page** (`UserNotifications`) still wraps the kit `NotificationRow` in antd
  `Card`/`List`/`Spin`; ported with Phase 5 page layouts.
- ~~**`HeaderDetails` bulk-approval confirms**~~ moved to the kit confirm in 2e (`allowOverflow` keeps the antd date picker usable; parity tests and headless Chrome).
- **Bootstrap 5 (CDN)** must go before the `tw-` prefix can be dropped.
- `react-icons` is still used outside the shell; switch to Lucide as each screen is migrated.
- Legacy screens still use Roboto; they pick up Inter as they are modernised.

## Outstanding items before Ant Design removal

Items deliberately left on Ant Design. Each must be migrated (and ticked here) before Phase 7.

| Item | Where | Waiting on | Planned in |
|---|---|---|---|
| ~~Executive Council approval confirm (antd DatePicker inside, `modalRef.update`)~~ **done in 2e** | `src/component/common/HeaderDetails.jsx` (`Modal.confirm`, ~line 686) | date pickers working inside kit modals | 2e |
| ~~Processing-date bulk approval confirm (antd DatePicker inside, `modalRef.update`) and its nested delayed-pricing confirm~~ **done in 2e** | `HeaderDetails.jsx` (~lines 881 and 967) | same | 2e |
| ~~`Modal.destroyAll()` in the bulk-approval flows~~ **done in 2e** | `HeaderDetails.jsx` (~lines 797, 1104, 1112) | moves with the two confirms | 2e |
| Permission delete icon is a bare SVG (not focusable), so focus can't return to it after its confirm closes (pre-existing; accessibility, not a migration regression) | `src/pages/permission-management/components/PermissionManagement.jsx` actions column | table cell actions as real buttons | Phase 4 (tables) |

## 2d-3 implementation baseline (DEV, antd, 2026-12-12)

Captured on DEV before the swap (open / look / close; changes made to check behaviour were undone).
Values the kit must keep:

- **Multi-select filter** (`MultiFilterDropdown`, report and grid toolbars): bottomLeft under the
  trigger, z 1050, own box (`.filter-dropdown-menu`: white, 6px radius, 10px padding, injected by the
  component) with antd text 14px / Roboto. Ticking applies immediately and keeps it open, the badge
  updates; Escape and outside click close; the panel stays mounted.
- **Save View** (`SaveViewMenu`): 240px, own box (4px radius, shadow), "Select View" / "Manage Views"
  13px grey headings. At the right edge antd flips it to right-aligned (`bottomRight`).
- **Date range** (`DateRang`, 2d-3b): antd Menu box (dropdown-menu styling, 350px, 16px padding,
  shadow). Choosing a date in its DatePicker keeps it open; Apply closes, marks the trigger active
  with a "1" badge and refetches; reopening keeps the choice; Reset closes, clears the badge and
  refetches. While closed, antd's popup skips re-rendering, so its hidden input kept the old date;
  the kit's hidden panel re-renders and shows it empty. Not visible either way: reopening shows an
  empty date on both (parity test).
- **Column chooser** (`Gridmenu`, 2d-3b): antd Menu box (dropdown-menu styling, 220px, 4px padding,
  shadow), bottomRight; ticking keeps it open and hides / shows the column at once; unticked columns
  move to the bottom of the list; outside click closes; "Update Template" disabled until a change.
- **"More" filters** (`SimpleMenu`, 2d-3b): hover-opened antd Menu box (dropdown-menu styling, 220px,
  33px search row, "Filters (page)" group); ticking adds / removes the toolbar filter and keeps it
  open; leaving it closes it.
- **Text filter** (`TextFilter`, 2d-3b; Credit Notes "Reason"): antd Menu box, 320px, 16px padding,
  radius 0 (App.css), 300px max height with scroll (`.filter-dropdown-menu`), bottomLeft 4px under the
  trigger, z 1050. Typing (spaces included) keeps it open; Enter or Apply applies, closes, marks the
  trigger active with a "1" badge and refetches the grid (GET credit-notes); reopening keeps the mode
  and text; Escape and outside click close; Reset clears, closes and refetches. Focus stays on the page.
- **Number filter** (`NumberFilter`, 2d-3b; Credit Notes "Amount"): same box; Apply sends the number
  and closes (badge, refetch); reopening shows it ("5.00") and keeps the scroll position; Reset clears,
  closes and refetches.
- **Row actions / Export** (`SimpleMenu`, 2d-3b; Profiles grid kebab): hover-opened antd Menu, 220px,
  32px items; a plain item click runs `actions` and closes it; Transfer Requests / Career Break /
  Category Changes / Assign IRO / NFC stop the click and stay open (never click NFC on DEV: it calls
  `alert()`).
- **Create claim** (`CreateClaim`, 2d-3b; Claims Summary, static data): 200px, flips to right-aligned
  by the screen edge; an item opens its drawer and closes the menu; clicking its search box also
  closes it (existing quirk, kept).
- **`MyMenu` and `JiraLikeMenu`** (2d-3b): not mounted anywhere (their drawers are never opened, the
  cards that host them are not routed); migrated and covered by parity tests and headless Chrome.
- **Associate Member search**: not reachable on DEV (no refunds; Online Payments mounts the drawer but
  never opens it). Baseline from the code: owner-controlled (`trigger={[]}`), opens with 2+
  characters after a 300ms search, `onMouseDown` keeps focus in the input, choosing fills the number.
- Existing quirk seen while capturing (not caused by the migration, left alone): after changing a
  toolbar filter and changing it back, the toolbar shows "Save" as if the view had changed.

## Known test coverage gaps

- **Reduce motion off, on DEV.** The owner's browser runs with Reduce motion on and it can't be
  switched from the automation session, so DEV checks run with it on. Covered instead by headless
  Chrome with `prefers-reduced-motion` emulated (CDP `Emulation.setEmulatedMedia`) against a bundle of
  the shipped kit code: for 2a, with it off toasts slide in (0.4s transitions) and the loading spinner
  spins; with it on there is no transition and no spin; positions, icons, in-place update, close and
  the 3s auto-close are the same in both. The same emulated check is run for each animated kit
  component (dialogs, drawers, menus, tooltips) as they land.
- **Save View delete pop-confirm** (`SaveViewMenu`) needs a user-saved view; none exists on DEV and
  creating one is a write, so it is covered by the antd-Dropdown parity test and headless Chrome.
- **Associate Member search** and the **batch row-notes tooltip** can't be reached with DEV data
  (no refunds, no batches); covered by real-component parity tests (antd and kit) and headless Chrome.
- **Action menus near the viewport edge** (2d-2): Radix shifted a menu to stay inside the viewport
  where antd flipped its alignment. Fixed in 2d-3b (approved): menus and panels flip as antd did.
- **`MyMenu`, `JiraLikeMenu`** (2d-3b) are not mounted on any route; covered by parity tests and
  headless Chrome only.
- **No regression from the ▾ icon size in closed increments:** antd's 12px rule only applies to a ▾
  icon directly inside an antd Button trigger; the only such triggers (`CreateClaim`, `JiraLikeMenu`)
  move in 2d-3b.
- **antd's hidden measuring copy** of Menu children (rc-menu renders them twice, the copy hidden) is
  not reproduced: components inside a menu now mount once. No panel relies on the copy.
- **Toasts that need a write to trigger** (loading and in-place updates in batch, approval and
  assignment flows) are not triggered on DEV; covered by the parity tests and the emulated check.

## Next increment

Phase 2f continues in increments: **2f-1** shared drawer + `MyDrawer` (above); then the 41 files with a direct antd `Drawer`, grouped by area (finance / applications / events / configuration and administration), one PR each.

## Drawer widths (2f)

Approved mapping (`drawerWidth` in `src/ui/drawer.jsx`): ≤ 560 → 480, ≤ 760 → 640, ≤ 960 → 880; wider and CSS expressions (`min(96vw, …)`) kept as justified exceptions (grids, comparison / merge views, multi-column forms), capped at the viewport; percentages mapped by their size on a 1440px screen (wider kept). Exceptions kept wider than the mapping: **Reassign Payment 880** (allocation table). Rows that get narrower are measured on DEV before merging (content at the new width: no clipped fields, no new horizontal scroll); a row that fails keeps the next standard size up and is listed as an exception.

### `MyDrawer` call sites (2f-1; `MyDrawer` default width is 900)

| Call site | Title | Was | Now | Check |
|---|---|---|---|---|
| `component/CareerBreakDrawer.jsx:58` | Career Break | 578px | 640 | wider |
| `component/cases/CreateCasesDrawer.jsx:584` | Create issue | 900 | 880 | 20px narrower |
| `component/claim/CreateClaim.jsx:262` | - | 785px | 880 | wider |
| `component/claim/CreateClaim.jsx:408` | - | 725px | 640 | Same content as `MyDeatails.jsx:2224` (Garda Reviews), checked there |
| `component/claim/CreateClaim.jsx:466` | - | 837px | 880 | wider |
| `component/claim/CreateClaim.jsx:682` | - | 837px | 880 | wider |
| `component/claim/CreateClaim.jsx:908` | Garda Legal Aid Scheme | 800px | 880 | wider |
| `component/common/HeaderDetails.jsx:2189` | - | 600 | 640 | wider |
| `component/common/HeaderDetails.jsx:2375` | Add New Events | default 900 | 880 | 20px narrower (default 900) |
| `component/common/HeaderDetails.jsx:2474` | - | 33% | 480 | DEV (Reminders → Create): fits at 480 (was 634 on a 1920 screen) |
| `component/common/HeaderDetails.jsx:2597` | Create Direct Debit Run | 33% | 480 | DEV (Direct Debit → Create): fits at 480 (was 634 on a 1920 screen): run fields, two date pickers side by side, creditor table |
| `component/common/HeaderDetails.jsx:2669` | Direct Debit Authorization | 40% | 640 | Never opened (no code sets it open); 640 kept by the mapping |
| `component/common/HeaderDetails.jsx:3130` | Refund Entry Drawer | 500 | 480 | Same refund form as `RefundDrawer`, fits at 480 |
| `component/common/MyDeatails.jsx:1573` | Partnership | default 900 | 880 | 20px narrower (default 900) |
| `component/common/MyDeatails.jsx:1802` | Children | default 900 | 880 | 20px narrower (default 900) |
| `component/common/MyDeatails.jsx:1900` | Transfer Screen | default 900 | 880 | 20px narrower (default 900) |
| `component/common/MyDeatails.jsx:2086` | Critical Illness Scheme | 785px | 880 | wider |
| `component/common/MyDeatails.jsx:2224` | Garda Reviews | 725px | 640 | DEV (Add New Profile → Garda Review): fits at 640; banner text sits on the edge at 725 too (existing layout) |
| `component/common/MyDeatails.jsx:2287` | Committees | 576px | 640 | wider |
| `component/common/MyDeatails.jsx:2312` | Partner Life Assurance Claim | 837px | 880 | wider |
| `component/common/MyDeatails.jsx:2584` | Garda Life Assurance Claim | 837px | 880 | wider |
| `component/common/MyDeatails.jsx:2863` | Garda Legal Aid Scheme | 800px | 880 | wider |
| `component/common/ResizableComp.js:38` | - | default 900 | 880 | 20px narrower (default 900) |
| `component/common/TableComponent.js:1467` | Manual Payment Entry | 850 | 880 | wider |
| `component/configuration/LookupRecordDrawer.jsx:137` | typeLabel | default 900 | 880 | 20px narrower (default 900) |
| `component/corespondence/New.jsx:224` | - | default 900 | 880 | 20px narrower (default 900) |
| `component/details/AddNewGarda.jsx:796` | - | 1500px | 1500 | unchanged |
| `component/details/ChangeCategoryDrawer.jsx:203` | - | 1000px | 1000 | unchanged |
| `component/event/CostsFeesDrawer.jsx:35` | Costs & Fees | 600 | 640 | wider |
| `component/event/CreateEventDrawer.jsx:1251` | eventId ? "Edit Event" : cloneFromEventI | 1200 | 1200 | unchanged |
| `component/event/ScheduleManagementDrawer.jsx:85` | Schedule Management | 600 | 640 | wider |
| `component/finanace/ApplyMemberCreditDrawer.jsx:59` | Apply member credit | 560 | 480 | DEV: fits at 480 |
| `component/finanace/AssociateMemberModal.jsx:338` | drawerTitle | 700 | 640 | Opened from a Refunds row (no refund rows on DEV); single-column form, member picker panel min 420 fits in 640. Online Payments mounts it but never opens it |
| `component/finanace/CreditNoteDrawer.jsx:128` | title | 520 | 480 | DEV: fits at 480 (8 fields, no clipping or sideways scroll) |
| `component/finanace/JournalAdjustmentDrawer.jsx:235` | New journal adjustment | 520 | 480 | DEV: fits at 480 (15 fields) |
| `component/finanace/ReallocationDrawer.jsx:96` | Reallocation | 700 | 640 | Not rendered anywhere in the app (no call site); same single-column form as Write-off |
| `component/finanace/ReassignPaymentDrawer.jsx:479` | Reassign Payment | 720 | 880 | **Exception: 880, not 640.** DEV: at 640 the allocation table (6 fixed columns) wraps the date and clips the row; at 720 and 880 it reads on one line |
| `component/finanace/RefundDrawer.jsx:199` | drawerTitle | 700 | 640 | DEV: fits at 640, single and bulk entry (also fits at 480) |
| `component/finanace/WriteOffDrawer.jsx:123` | Write-off Entry Drawer | 700 | 640 | DEV: fits at 640 |
| `component/profile/Reminder.jsx:81` | Reminder History | default 900 | 880 | 20px narrower (default 900) |
| `pages/Configuration.js:4387` | Membership | default 900 | 880 | 20px narrower (default 900) |
| `pages/Configuration.js:4484` | Partnership | default 900 | 880 | 20px narrower (default 900) |
| `pages/Configuration.js:4582` | Dummy | default 900 | 880 | 20px narrower (default 900) |
| `pages/Configuration.js:4614` | Subscriptions | default 900 | 880 | 20px narrower (default 900) |
| `pages/Configuration.js:4712` | Profile | 1000px | 1000 | unchanged |
| `pages/Configuration.js:4719` | Add profile | default 900 | 880 | 20px narrower (default 900) |
| `pages/Configuration.js:4900` | Profile | 1000px | 1000 | unchanged |
| `pages/Configuration.js:4907` | Add Regiontype | default 900 | 880 | 20px narrower (default 900) |
| `pages/Configuration.js:4997` | Profile | 1000px | 1000 | unchanged |
| `pages/Configuration.js:5004` | Add ContactType | default 900 | 880 | 20px narrower (default 900) |
| `pages/Configuration.js:5093` | Countries | 1100px | 1100 | unchanged |
| `pages/Configuration.js:5219` | Branch | default 900 | 880 | 20px narrower (default 900) |
| `pages/Configuration.js:5422` | Regions | default 900 | 880 | 20px narrower (default 900) |
| `pages/Configuration.js:5614` | Regions | default 900 | 880 | 20px narrower (default 900) |
| `pages/Configuration.js:5794` | Work Location | default 900 | 880 | 20px narrower (default 900) |
| `pages/Configuration.js:6154` | Study Location | default 900 | 880 | 20px narrower (default 900) |
| `pages/Configuration.js:6517` | Venue | default 900 | 880 | 20px narrower (default 900) |
| `pages/Configuration.js:6792` | Contact Types | default 900 | 880 | 20px narrower (default 900) |
| `pages/Configuration.js:6924` | Lookup Type | default 900 | 880 | 20px narrower (default 900) |
| `pages/Configuration.js:7085` | Region Type | default 900 | 880 | 20px narrower (default 900) |
| `pages/Configuration.js:7235` | Lookup | default 900 | 880 | 20px narrower (default 900) |
| `pages/Configuration.js:7489` | Bookmarks | default 900 | 880 | 20px narrower (default 900) |
| `pages/Configuration.js:7677` | - | 1020px | 1020 | unchanged |
| `pages/Correspondences/CorspndncDetail.js:882` | New Call | default 900 | 880 | 20px narrower (default 900) |
| `pages/finance/BatchMemberSummary.js:2754` | isEditBatchDetails ? "Edit batch details | 1200 | 1200 | unchanged |
| `pages/product-management/ProductTypesManagement.jsx:663` | editingProductType ? "Edit Product Type" | 800 | 880 | wider |
| `pages/product-management/ProductTypesManagement.jsx:732` | editingProduct ? "Edit Product" : "Add N | 800 | 880 | wider |
| `pages/product-management/ProductTypesManagement.jsx:797` | editingPricing ? "Edit Pricing" : "Add N | 900 | 880 | 20px narrower |
| `pages/roster/RosterDetails.js:186` | - | default 900 | 880 | 20px narrower (default 900) |

PR #90 (2b confirm dialogs re-raise a rejected `onOk` / `onCancel`, as antd does) merged `5b51611`.
DEV 2026-12-12: lookup delete confirm in the Configuration Title drawer, danger tone, focus on Yes,
No and Escape close only the confirm, 3 rows intact. The failure path itself needs a failing write
and is covered by the parity tests only.
