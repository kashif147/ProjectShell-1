# Offline before/after comparison

`compare.cjs` mounts real CRM screens (`screens.entry.jsx`) from two trees, the "before" commit
and the "after" tree, and drives every select on them in Google Chrome. Each side is styled with
its **own minified production build CSS** (`npm run build`), not the dev stylesheets, so CSS
order and minification are what DEV will serve.

Caveat (found in 3h-2): every lazy CSS chunk is loaded at once, after `main.css`, in an order keyed
by each chunk's content. A rule that several stylesheets define with different values (e.g.
`.filter-card` in PermissionManagement.css, RoleManagement.css and UserManagement.css) is won by
whichever chunk sorts last, so editing one of those stylesheets can move its chunk and read as DIFF
on a screen the change does not touch. The app loads chunks by route, not in this order: check the
competing chunks' order before calling such a DIFF a regression.

```bash
# this working tree against develop, two screens, with screenshots
node browser-tests/compare/compare.cjs --before origin/develop --screens mydet,roster+rec --shots

# two commits
node browser-tests/compare/compare.cjs --before 49ff61d --after 9de90a2 --screens mydet
```

Per screen it prints `SAME` or `DIFF` for:

- **pre**: the clicks that open the drawer under test (`PRE` in `compare.cjs`, e.g. `roster+rec`
  opens New Event, then Recursion; a step is a button name, `text:<exact text>`, `css:<selector>`
  for the last match, `#tab2`, `sel:<option>`, `pick:<n>:<option>` (pick it in the n-th select,
  0-based, then Escape), `width:<px>` (the screen's container width), `fill:<css>:<text>` (type the
  text into the last match, replacing its value), `key:<key>` (press it in the focused element),
  `typek:<css>:<text>` (click the last match and type key by key), `scroll:<css>:<px>` (set its
  scrollTop), `probe:<css>` (record its value, focus, top and scrolling ancestors' offsets in the
  pre part; no `:` inside the selector), `usable:` (record every visible control that is not
  disabled) or `clickall:<css>` (click each match by mouse and press a key in it; record whether a
  list or calendar opened, what took focus and whether any value or check changed));
- **selects**: each select's box, text, border and arrow geometry (for antd, also the root's own
  rect and border when app CSS gives it one, e.g. a wrapper border around the box);
- **act**: open by mouse (the first 10 options, or with a value the selected option and whether
  it is in view: antd's virtual list draws only the rows in view; plus the open list's left offset
  and width relative to the select, e.g. a `dropdownStyle` width), pick the 2nd option (or the
  selected one's neighbour) by mouse, and on a searchable
  select type two letters (`zz` on an empty list) and press Escape twice (text, list, shown value
  and open overlays after each step), then type `ir`, wait past a search debounce, pick the first
  option by mouse and leave the field by blur, never a click outside, which could close a drawer or
  modal (the options and what the box shows after each: covers async
  searches whose options come from the server and may be cleared at the pick); a multiple or tags
  select also gets `w1,w2,` (comma separators) and `w3` + Enter; a picker that replaces itself
  with the pick (GroupPicker's tag) reads `removed after pick`; a select inside a `<form>` is also driven by keyboard only
  (focus, Enter on the closed field, ArrowDown twice + Enter, ArrowDown + Escape) with the form's
  submit events counted (an Enter that submits the form shows here). A select under a drawer or
  modal mask is skipped;
- **msearch** (3f): each member search field (antd `AutoComplete` or the kit's; antd's is left out
  of **selects**): its box, text start, border, radius, font and placeholder, then from a fresh load
  type `ex` (the fixture answers three fictional members; the list's texts, offset and width
  against the field), ArrowDown twice + Enter, and from another fresh load a mouse pick of the
  second result followed by Escape twice (what the field shows, focus, the list and the overlays
  still open after each);
- **upload** (3g): each upload (antd `Upload` or the kit's), from a fresh load: the trigger or drop
  area (size, border, radius, background, padding), a drop area's content box and the outer
  wrapper (place and size against the area, padding, border, radius, background), the hidden input (accept, multiple, disabled)
  and the listed files (names, row heights); then fictional files set on the input (a PDF, and for
  a multiple input also an `.exe` the call site may refuse) and the same again after 800 ms. The
  `tenantbrand` screen is a saved fictional tenant on the Branding tab, so its uploads are enabled;
  its asset upload is answered from the fixtures. For an enabled image upload (3g-2), from fresh
  loads: a real 320x180 PNG drawn in the page is set on the input; a crop dialog (antd-img-crop) is
  recorded (title, width, buttons, whether OK is on top), then OK, and from another load Cancel, by
  real clicks (the event image upload is answered from the fixtures);
- **form** (3h): every form item (antd `Form.Item` or the kit's) as the steps left it: its top in
  its form, size and bottom margin, the label (place, height, font, weight, colour, line height, where its text starts,
  and the required mark and colon as drawn: content, colour, size, margins), the control row's box,
  the field's border colour and height (an item's status reaches it), the error / help lines (text,
  font size, colour, height); plus the first form's height, the drawer body's scroll height and the
  first grid rows' heights.
  The label text is shown, not compared;
- **reqs**: requests made after load (method, path, and the body of anything but GET; a multipart
  body by its parts' names, file names, types and values, without the random boundary or file
  content; during the upload part, a request's host too; a relative URL, from an API base URL that is unset offline, is shown from the side's
  folder on, so both sides read alike);
- **errs**: page errors.

The geometry and actions are compared without the implementation's name, so an antd select
swapped for the kit with the same behaviour reads `SAME`. Approved visual changes (36px height,
6px corners, Inter) show as `selects DIFF`; read those lines.

## Tables (4b-2b)

Every table on a screen (antd `Table` or the kit's) is also driven from a fresh load after the
steps. `tables` and `tableLook` (added with 4b-2): the header texts, row count, first rows, the first
sorter twice, a row checkbox, a row click, each filter's values and the first filter applied; the
look (header and row heights, font, padding, colours; the approved Compact density reads DIFF).
4b-2b adds, on the first table with rows:

- **deep**: every sortable header (up to 6) clicked on its title text three times (ascending,
  descending, cleared), every column filter picked + OK, Reset, Escape (a custom `filterDropdown`
  with checkboxes is driven through its first label), select-all and clear (with any "selected"
  text on the page and any `TableSelectionBar`), the smallest page size then the next page (never
  "All", the known NaN size), the screen's `ROWACT` row buttons (each from a fresh load, closed with
  Escape: only actions that open a local drawer, menu or confirmation, or navigate inside the app),
  a plain data cell of the second row (the router location from `window.__loc` and any overlay), an
  expandable row opened and closed, the scroll container scrolled right and to the bottom (header
  against body column edges, the sticky header, the last row against the container and footer), and
  in infinite mode the footer and rows after each scroll to the bottom. Compared by step name;
- **a11y**: table roles and headers, `aria-sort`, filter trigger and pager button attributes, row
  checkbox labels, the selection bar's `aria-label`, real Tab presses from the top of the page (what
  in the table and its pager takes focus), Enter on the first sorter and Space on the first row box;
- **axe**: `axe-core` (already in `node_modules`, not an app dependency) WCAG 2.x A/AA violations
  inside the table's host, as `[rule, impact, nodes]`.

Before the parts, each screen prints `tables n/n [rows ... | rows ...]`, or `NO TABLE` / `EMPTY`:
a part that reads SAME because nothing rendered is no evidence. `--only tables` skips the select,
time, date, member search, upload and form parts (about a minute a screen instead of several).

Rows are counted by row class (`ps-table__row` / `ant-table-row`), not `data-row-key`: antd leaves
that attribute out when a row has no key. The row click takes the second data row by index, since
antd's hidden measure row is the first child of `tbody`. A row click on the centre of the last cell
can land on a button on one side only when column widths differ: check the matching `ROWACT`
step (it clicks that button directly) before reading a request difference as a behaviour change.

The 32 `MyTable` importers have a screen each (`dupapp`, `apptabs` (Applications tab), `commhist`,
`docs`, `ccrhist` (the inline Category Changes table), `pevents`, `finance` (the ledger, infinite
mode, in a bounded flex column), `dupmem`, `pdup`, `remind` (and `remind0`, the empty state),
`transfer`, `casesid`, `commbatch`, `corrdash`, `inapp`, `eventdet`, `cheque`, `deduct`, `ddauth`,
`ddsum`, `import`, `sorders`, `history`, `newgrad`, `newjoin`, `raf`, `permmgmt`, `prodtypes`,
`rolemgmt`, `templates`, `tenantmgmt`, `usermgmt`), with about two dozen fictional rows from
`fixtures.cjs` where the screen loads its rows (static screens keep their own rows). A fixture
function gets the query string too (`(pathname, search)`), e.g. the batch list answers by
`batchType`.

```bash
node browser-tests/compare/compare.cjs --before a1c3eda --after d6a62c4 --screens finance,eventdet --only tables --shots
```

With `--shots` the deep part also saves `<side>-<screen>-filtered.png` (first filter applied) and
`<side>-<screen>-selected.png` (all rows selected).

## Data and network

There is no backend. `fixtures.cjs` answers known API paths with **fictional** data and aborts
every other request, so nothing leaves the machine except Chrome loading Bootstrap from the same
CDN file `public/index.html` uses. Never put DEV, UAT or production records, ids, names, URLs or
tokens in `fixtures.cjs` or `screens.entry.jsx`; the repository is public.

## Generated files

Everything generated goes under `<os tmpdir>/ps-compare/`:

- `trees/<sha>`: a git worktree per "before" commit (it uses this repo's `node_modules`);
- `sides/<key>`: each side's bundle (always rebuilt) and copied production CSS (built once per
  commit; the working tree's is rebuilt unless `--reuse`);
- `runs/<time>`: `result.json` and the screenshots.

Building the working tree's production CSS writes its own `build/` folder (gitignored). Remove
old worktrees with `git worktree remove <path>` (or delete the folder and `git worktree prune`).

## Adding screens

Import the component in `screens.entry.jsx` and add a `case`; add its opening clicks to `PRE` and
its key to `ALL` in `compare.cjs`, and any API data it needs to `fixtures.cjs`. Imports must
exist in both trees. A screen that needs a route gives its path in `screens.entry.jsx`'s `MemoryRouter` (e.g.
`casedet`: `CasesDetails` at `/CasesDetails?issueId=I1`, a fictional case).
`hdrcases` / `hdrfilter` render the page header (`HeaderDetails`) at `/CasesSummary`: `hdrcases`
selects two fictional grid rows through `CasesEditContext` and opens ... › Edit Issues;
`hdrfilter` opens the toolbar's Priority filter panel, `hdrfilter+date` the Date Received panel.
Each state also counts the open grid filter panels (`panels`), so a pick that closes the panel
around the select shows as a difference. `campaign` needs the communication-service base URL,
which the harness bundle sets to a fictional host (answered by `fixtures.cjs`).
`history` renders the member audit history (`HistoryByID`) with 4 attributes and 3 users picked in
its `maxTagCount="responsive"` selects; `history+narrow` then narrows the screen to 760px. For a
multiple select, "selects" also records the tags shown (hidden overflow tags left out), how many
lines they take, each tag's width and the width they share. With `--shots`, `<side>-<screen>-pre.png`
is the screen as the selects are read, `<side>-<screen>.png` after the act steps.
`paysdf` (3g-3) is the salary deduction form with "Authorisation on file" chosen, so its scan upload
shows; the evidence uploads (`upload-paper` / `upload-signed`) are answered from the fixtures.
The finance screens (3d-7): `payso` / `paysd` / `paydd` open the payment form drawer on a fictional
standing order, salary deduction and direct debit form, each holding a bank, work location or
country that is not in its select's list; `+save` clicks Save draft and `payso+picks` picks a bank
and a frequency first, so `reqs` compares the PATCH body each side sends (never answered).
`ddrun` is the direct debit run form, `yearend` the year-end renewal page (subscription-service,
fictional years) and `batchmem` a fictional pending payment batch at `/batch/HB1`
(account-service). The harness bundle sets fictional subscription- and account-service hosts.
`dashstat` / `dashwp` render the page header at `/StatisticsReport` and `/WorkplaceBreakdownReport`
(the Month / Year, and Rolling / Audience, chip selects in the toolbar; on `/MembershipDashboard`
the header does not render this toolbar).

`campaign+err` (3h-1) clicks Create campaign with every field empty: the required messages show and
validation fails before any request. `ccsumm` (3h-1) is `TableComponent` on the Change Category grid
with two fictional rows (each grid row is a `component={false}` Form); `ccsumm+edit` opens a cell's
editor, `ccsumm+err` empties it and presses Enter (the required message; the grid is local, nothing
is saved).

Known check (2026-12-18): `--before 49ff61d` (antd) against `--after 9de90a2` reads `act SAME` on
`mydet` and `roster+rec`; against `--after 08b853c` (before the Escape fix #140) it reads
`act DIFF` on both.

Date fields (3e): every antd `.ant-picker` or kit `.ps-date` on a screen is recorded too (`dates`:
box, text, placeholder, font, border; `dateAct`: open by mouse with the calendar caption and the
selected cell, pick the 15th of the shown month, and for a visible field Enter / Enter / Enter /
Escape with form submits counted). MyDatePicker1's calendar-only picker is read through its own
field and driven through its calendar icon. The PRE step `date:<n>:<day>` opens the n-th date field
and clicks that day. `creditnote` renders the credit note drawer (MyDatePicker1 effective date);
its submit posts the payload to a fixture address, so `creditnote+submit` records the exact
submitted `date` among the requests.

