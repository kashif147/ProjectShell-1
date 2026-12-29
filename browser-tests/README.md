# Real-browser tests

`npm run test:browser` runs `run.cjs`: it compiles the app's Tailwind CSS, bundles
`drawer-popups.entry.jsx` (the kit Drawer with antd Select, searchable and multi-select,
DatePicker, TimePicker, a table column filter and a nested drawer) and clicks through it with
real mouse clicks in Google Chrome (`playwright-core`, no browser download; set
`PS_CHROME_PATH` for another Chrome or Chromium).

When the tree has the kit Select (`src/ui/select.jsx`, Phase 3d), it also bundles
`kit-select.entry.jsx` and checks the kit Select in every overlay it opens from: on the page, a kit
Drawer and a nested one, a kit Modal, a kit Dropdown panel, a kit Popover, and the legacy antd
Modal and Drawer (mouse picks, typed search, multiple picks, ArrowDown + Enter, and Escape closing
only the list, not the overlay around it). Escape after typed search text is compared with antd in a kit drawer
(single, multiple and tags) and checked in the kit and antd modals: the text clears first, then the
list closes, and only then does Escape reach the overlay.

When the tree has the kit AutoComplete (`src/ui/auto-complete.jsx`, Phase 3f), it also bundles
`kit-member-search.entry.jsx`: the real `MemberSearch` in a kit Drawer, a kit Modal and the top
bar's layout, with its data modules (Redux, router, axios, the profile and subscription slices, the
unsaved-form guard) replaced by `stubs/member-search-stubs.js` (fictional members). It checks the
search request, a mouse pick above the drawer and modal (focus kept, overlay open), Enter picking
the first result, Escape (list open: clears, the drawer stays; list closed: the drawer closes, as
antd), Add Member from the no-match row, and the top bar's 36px field and navigation.

When the tree has the kit Upload (`src/ui/upload.jsx`, Phase 3g), it also bundles
`kit-upload.entry.jsx`: a kit `Upload.Dragger` (multiple, `accept=".pdf,image/png"`) and a kit
`Upload` with a button child (`maxCount` 1) in a kit Drawer, nothing sent (`beforeUpload` returns
false). It checks that a real click opens the browser's file chooser through the drawer root, the
files `beforeUpload` gets, `LIST_IGNORE`, the remove button, a real drag-over and drop (filtered by
`accept`), `maxCount` 1, and that a disabled upload opens no chooser.
When the tree has the possible-duplicate confirmation (`src/utils/possibleDuplicate.js`, Option C),
it also bundles `possible-duplicate.entry.jsx`: the real confirmation opened from inside a kit Drawer
(as Manual Payment Entry and Create Batch Payment open it). It checks that the dialog opens above the
drawer with the warning text, that Cancel has the focus (Enter declines), that real clicks on both
buttons resolve, and that Escape closes the dialog only, never the drawer. The test pages declare
UTF-8, as `public/index.html` does.
`PS_BROWSER_DEBUG=1` prints progress and that page's errors as it runs.

It guards the #98 regression fixed in #130: antd popups mounted in the kit drawer's root
inherited `pointer-events: none`, so clicks on options fell through. Jest runs in jsdom, which
does no hit-testing, so it cannot catch this.

Pass another checkout to test that tree instead, for example an older commit in a worktree:
`npm run test:browser -- ../some-worktree`. Before #130 the select, search, multi-select,
column filter and nested-drawer checks fail.

These files are outside `src/`, so the app build and Jest ignore them.

## Before/after comparison

`compare/` holds the offline comparison harness used for each migration increment: real CRM
screens from two trees, each with its own production build CSS, every select driven by mouse and
keyboard, and SAME / DIFF per screen. See `compare/README.md`. It is run by hand, not by
`npm run test:browser`.
