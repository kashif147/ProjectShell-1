#!/usr/bin/env node
/*
 * Offline before/after comparison of real CRM screens in Chrome, each side with its OWN minified
 * production build CSS (not the dev stylesheets), for migration increments.
 *
 *   node browser-tests/compare/compare.cjs --before <git ref> [--after <git ref | path>]
 *        [--screens mydet,roster+rec] [--shots] [--reuse]
 *
 *   --before   commit to compare against, usually origin/develop (checked out as a worktree in the
 *              system temp folder; never in this repo).
 *   --after    default: this working tree (uncommitted changes included).
 *   --screens  screen keys (see SCREENS below); "<screen>+<steps>" runs the PRE steps first.
 *   --shots    save a screenshot per screen and side.
 *   --only tables  only the table parts (4b-2b), requests and errors.
 *   --reuse    reuse the working tree's production CSS from an earlier run (a commit's is always
 *              reused once built; the bundles are always rebuilt).
 *
 * For every select on the screen (antd `.ant-select` or kit `.ps-select`, in page order) it records
 * the box, text and arrow geometry, then: open by mouse (the first 10 options, or the selected one
 * and whether it is in view), pick the 2nd option (or the selected one's neighbour) by mouse, and when it is searchable type two letters ("zz" on an empty list) and press Escape twice (text, list, value and
 * open overlays after each); inside a <form>, also keyboard only (Enter on the closed field,
 * ArrowDown twice + Enter, ArrowDown + Escape) with the form submit events counted. Date fields
 * (antd `.ant-picker` or kit `.ps-date`, 3e) the same way: geometry, open by mouse (caption,
 * selected cell), pick the 15th, keyboard Enter / Escape. Requests made after load are recorded (method, path, body); nothing
 * reaches a server: fixtures.cjs answers known paths and the rest is aborted. Each screen prints
 * SAME or DIFF per part; all results go to a JSON file in the run folder.
 *
 * Everything generated (worktrees, bundles, copied CSS, screenshots, JSON) goes under
 * <os tmpdir>/ps-compare/. Nothing is written to the repo except the after tree's own `build/`
 * (gitignored) when its production CSS is built.
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { execFileSync } = require("child_process");
const { fixture } = require("./fixtures.cjs");

const REPO = path.resolve(__dirname, "../..");
const NM = path.join(REPO, "node_modules");
const ROOT = path.join(os.tmpdir(), "ps-compare");
process.env.BABEL_ENV = process.env.BABEL_ENV || "development";

// ---- arguments ---------------------------------------------------------------------------------
const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : dflt;
};
const flag = (name) => args.includes(`--${name}`);
const BEFORE = opt("before");
const AFTER = opt("after", ".");
const SHOTS = flag("shots");
// --axe-detail: also record every violating node (target, and for colour contrast its colours and ratio)
const AXE_DETAIL = flag("axe-detail");
const REUSE = flag("reuse");
// --only tables (4b-2b): skip the select, time, date, member search, upload and form parts; the
// load, the PRE steps, the table parts, requests and errors are still recorded
const TABLES_ONLY = opt("only") === "tables";
if (!BEFORE) {
  console.error("usage: compare.cjs --before <git ref> [--after <ref|path>] [--screens a,b] [--shots] [--reuse]");
  process.exit(2);
}

// Steps clicked before the selects are read: a button name, "text:<exact text>", "#tab2" (second
// tab), "css:<selector>" (the last match), "sel:<option>" (pick that option in the screen's first
// select), "pick:<n>:<option>" (pick it in the n-th select, 0-based, then Escape), "date:<n>:<day>"
// (open the n-th date field, or MyDatePicker1's calendar icon, and click that day of the shown
// month), "width:<px>" (the screen's container width), "fill:<css>:<text>" (type the text into the
// last match, replacing its value), "key:<key>" (press it in the focused element), "typek:<css>:<text>"
// (click the last match and type the text key by key, 80ms apart), "scroll:<css>:<px>" (set the last
// match's scrollTop) or "probe:<css>" (record the last match's input value, whether it has focus,
// its top and its scrolling ancestors' offsets, in the pre part), or "drag:<from>:<to>" (4c: drag the
// from-th draggable header cell onto the to-th by mouse, 0-based; the header order before and after
// goes in the pre part), "viewport:<px>" (4d: the window width) or "reach:<css>" (4d: whether a pointer
// reaches each match in the table rows, where it is and after scrolling it into view; pre part). No ":" inside
// <css>.
const IBAN_CSS = "input.payment-form-drawer__iban-input, .payment-form-drawer__iban-input input";
const FB_CSS = ".ant-form-item-feedback-icon, .ps-form-item__feedback-icon";
// 3h-5: the controls of a read-only payment form / tenant tab (file and colour inputs left out: a
// click would open a native chooser)
const RO_CTL = "input:not([type=file]):not([type=color]), textarea, select, button, [role=combobox], [role=switch], [role=checkbox], [role=radio], [role=spinbutton], .my-input-container, .ps-select, .ant-select, .my-date-control";
const RO_FORM = RO_CTL.split(", ").map((c) => `.payment-form-drawer__panel form ${c}`).join(", ");
const RO_TENANT = RO_CTL.split(", ").map((c) => `.tenant-readonly-scope ${c}`).join(", ");
const BIC_CSS = "input.payment-form-drawer__bic-input, .payment-form-drawer__bic-input input";
const PRE = {
  // 4c: TableComponent's column drag reorder (dnd-kit header cells), forwards and back
  "tcmembers+drag": ["drag:0:2"],
  "tcprof+drag": ["drag:2:0"],
  // 4b-2b: the profile page's Applications tab (AppTabs' own MyTable)
  apptabs: [`css:[role="tab"]:has-text("Applications")`],
  // 3e: pick the 20th in the effective date's calendar, then Add and Submit (the first press only turns the button into Submit; the payload is posted to the sink)
  "creditnote+submit": ["date:0:20", "Add", "Submit"],
  claim: ["Create", "text:Critical Illness Scheme"],
  "claim+partner": ["Create", "text:Life Assurance (Partner)"],
  corrnew: ["sel:New Call"],
  corsdet: ["sel:New Call"],
  "mydet+legal": ["text:Legal Assistance", "Approvals"],
  roster: ["New Event"],
  "roster+rec": ["New Event", "Recursion"],
  tcancal: ["#tab2", "+ Add Member"],
  trem: ["#tab2", "+ Add Member"],
  prov: ["Edit provisioning"],
  // the empty Create: both selects in their error state
  "permform+err": ["Create"],
  // the case create drawer's group picker: Create new group, Dynamic (the six criteria tag
  // fields); Save Group is never clicked
  "cases+dyn": ["text:Create new group", "text:Dynamic (criteria, resolved live)"],
  "casedet+dyn": ["text:Create new group", "text:Dynamic (criteria, resolved live)"],
  // the "New ..." action selects themselves, nothing opened first (the screens above pick an action)
  "corrnew+bare": [],
  "corsdet+bare": [],
  "roster+bare": [],
  // the member audit history filters: 4 attributes and 3 users picked (multi-selects with
  // maxTagCount="responsive"), at 1280px and at 760px
  history: ["pick:1:Forename(s)", "pick:1:Surname", "pick:1:Date of Birth", "pick:1:Mobile Number", "pick:2:Ann Example", "pick:2:Bob Sample", "pick:2:Cara Test"],
  "history+narrow": ["pick:1:Forename(s)", "pick:1:Surname", "pick:1:Date of Birth", "pick:1:Mobile Number", "pick:2:Ann Example", "pick:2:Bob Sample", "pick:2:Cara Test", "width:760"],
  // the issues grid header: ... menu, Edit Issues (the bulk-edit drawer; Save never clicked)
  hdrcases: ["css:.gray-btn.ant-btn-icon-only", "text:Edit Issues"],
  // the issues grid toolbar: the Priority filter panel (its operator select)
  hdrfilter: ["text:Priority"],
  // the Date Received filter panel, "Within the last" (its unit select)
  "hdrfilter+date": ["text:Date Received", "text:Within the last"],
  // 3e-3 time pickers: the Date Received filter's Between (its start and end times); the event
  // schedule drawer (a start date picked in the create event drawer opens it); the roster
  // "Add New Events" drawer from the page header (its time range)
  "hdrfilter+time": ["text:Date Received"],
  "ced+sched": ["date:0:20"],
  hdrroster: ["Create"],
  // 3e-4a: the batch year filters, and Create's batch form (its batch date)
  "hdrremind+create": ["Create"],
  "hdrcancb+create": ["Create"],
  // 3e-4b: the campaign's scheduled send, enabled by turning "Send immediately" off (Create
  // campaign and Send test email are never clicked)
  "campaign+sched": ['css:button[role="switch"]'],
  // 3h-1: Create campaign with every field empty: the required messages (validation fails before
  // any request)
  "campaign+err": ["Create campaign"],
  // 3h-2: the kit Form fixture (both trees' own ui/form) validated empty: the required messages on
  // items with the default 24px foot
  "kitform+err": ["Check"],
  // 3h-3: Year-End's inline form with the batch name emptied (its required message; nothing sent);
  // the batch payment form on its default route (batchpay) and on Deductions (batchded); the manual payment drawer
  "yearend+err": ["fill:input#name:"],
  // 3h-1: the grid's editable cell (TableComponent rows are a Form each): open a cell's editor;
  // then empty it and press Enter (the required message; nothing is saved, the grid is local)
  "ccsumm+edit": ["text:CC-0001"],
  "ccsumm+err": ["text:CC-0001", "fill:td input.ps-input:", "key:Enter"],
  // payment forms: Save draft with the stored values (a bank, work location and country not in the
  // lists), and after picks (bank, frequency); the PATCH body is recorded, never answered
  "payso+save": ["Save draft"],
  "payso+picks": ["pick:0:Ulster Bank", "pick:1:Monthly", "Save draft"],
  "paysd+save": ["Save draft"],
  "paydd+save": ["Save draft"],
  // 3e-5: the payment form dates picked, then Save draft (the PATCH body is recorded, never
  // answered): another start or commencing day, an empty signature date (today's month), the DD
  // signed date
  "payso+dates": ["date:0:11", "date:1:15", "Save draft"],
  "paysd+dates": ["date:0:11", "date:1:15", "Save draft"],
  "paydd+dates": ["date:0:15", "Save draft"],
  // 3h-4: IBAN / BIC typed key by key into an emptied field (the recorded focus-loss defect: what
  // the field holds and whether it still has focus); Save draft with the IBAN emptied and the drawer
  // scrolled to the bottom (the error state; the IBAN is still in view there, so these two do not
  // test the scroll: paydd+scrolltop does); validation fails, nothing is sent
  "payso+typeiban": [`fill:${IBAN_CSS}:`, `typek:${IBAN_CSS}:IE29`, `probe:${IBAN_CSS}`],
  "payso+typebic": [`fill:${BIC_CSS}:`, `typek:${BIC_CSS}:AIBK`, `probe:${BIC_CSS}`],
  "paydd+typeiban": [`fill:${IBAN_CSS}:`, `typek:${IBAN_CSS}:IE29`, `probe:${IBAN_CSS}`],
  "payso+scroll": [`fill:${IBAN_CSS}:`, "key:Tab", "scroll:.ps-drawer__body:3000", `probe:${IBAN_CSS}`, "Save draft", `probe:${IBAN_CSS}`],
  "paydd+scroll": [`fill:${IBAN_CSS}:`, "key:Tab", "scroll:.ps-drawer__body:3000", `probe:${IBAN_CSS}`, "Save draft", `probe:${IBAN_CSS}`],
  // the font of the non-field text in each form (intro, titles, hints, the creditor table, the
  // payment type label, the authorisation choices)
  "payso+fonts": ["fonts:.payment-form-drawer__panel form"],
  "paysd+fonts": ["fonts:.payment-form-drawer__panel form"],
  "paydd+fonts": ["fonts:.payment-form-drawer__panel form"],
  // the IBAN feedback icon: success (stored IBAN), then error (a short IBAN filled at once)
  "paydd+icons": [`style:${FB_CSS}`, `fill:${IBAN_CSS}:IE29 AIBK`, `style:${FB_CSS}`],
  // the font of the IBAN's required message
  "paydd+errfont": [`fill:${IBAN_CSS}:`, "key:Tab", "style:.ant-form-item-explain-error, .ps-form-item__explain-item"],
  // "Authorisation on file" ticked without a scan, the drawer scrolled to the bottom, Save draft:
  // the guard's scrollToField on the authorisation item (nothing is sent)
  "payso+onfile": ["text:Standing order authorisation on file (signed scan attached).", "scroll:.ps-drawer__body:3000", "probe:.payment-form-drawer__auth-item", "Save draft", "probe:.payment-form-drawer__auth-item"],
  // 3h-5: read-only forms. usable: records every control a user can still reach (not disabled);
  // clickall: clicks each control in the form by mouse and presses a key in it, recording whether a
  // list or calendar opened, what has focus and whether any value or check changed (none may)
  "paysoa": ["usable:", `clickall:${RO_FORM}`, "usable:"],
  "paysda": ["usable:", `clickall:${RO_FORM}`, "usable:"],
  "paydda": ["usable:", `clickall:${RO_FORM}`, "usable:"],
  "tenantro": ["usable:", `clickall:${RO_TENANT}`, "usable:"],
  "tenantro+life": ["text:Lifecycle Automation", "usable:", `clickall:${RO_TENANT}`, "usable:"],
  "tenantro+org": ["text:Organisation Profile", "usable:", `clickall:${RO_TENANT}`, "usable:"],
  "tenantro+brand": ["text:Branding", "usable:", `clickall:${RO_TENANT}`, "usable:"],
  // the direct debit IBAN sits below the visible area when the drawer is scrolled to the top
  "paydd+scrolltop": [`fill:${IBAN_CSS}:`, "key:Tab", "scroll:.ps-drawer__body:0", `probe:${IBAN_CSS}`, "Save draft", `probe:${IBAN_CSS}`],
  // 4d: MyDrawer's Add Member opens the Solicitors (IRO contacts) table
  dtsolic: ["Add Member"],
  // 4d (owner 2027-01-01): every row's edit / delete reachable at narrower windows (the drawer is 1040px wide)
  "dtsolic+reach": ["Add Member", "reach:td:last-child svg"],
  "dtsolic+w1024": ["Add Member", "viewport:1024", "reach:td:last-child svg"],
  "dtsolic+w800": ["Add Member", "viewport:800", "reach:td:last-child svg"],
  "dtsolic+w600": ["Add Member", "viewport:600", "reach:td:last-child svg"],
  "dtsolic+w400": ["Add Member", "viewport:400", "reach:td:last-child svg"],
};
const ALL = ["dtsolic", "dtsolic+reach", "dtsolic+w1024", "dtsolic+w800", "dtsolic+w600", "dtsolic+w400", "dtcareer", "dtlookup", "dtcontact", "app", "appedit", "member", "ccr", "ced", "att", "tenant", "tenantbrand", "office", "transfer", "cases", "cases+dyn", "role", "corn", "cancel", "undo",
  "claim", "claim+partner", "corrnew", "mydet", "mydet+legal", "tcancal", "trem", "corsdet", "roster+rec",
  "casedet", "casedet+dyn", "corrnew+bare", "corsdet+bare", "roster+bare", "campaign", "campaign+sched", "hdrcases", "hdrfilter", "hdrfilter+date", "history", "history+narrow", "permform", "permform+err", "permformedit", "permmgmt", "rolemgmt", "usermgmt", "prov",
  "payso", "payso+save", "payso+picks", "paysd", "paysd+save", "paydd", "paydd+save", "payso+dates", "paysd+dates", "paydd+dates", "payso+typeiban", "payso+typebic", "paydd+typeiban", "payso+scroll", "paydd+scroll", "paydd+scrolltop", "payso+fonts", "paysd+fonts", "paydd+fonts", "paydd+icons", "paydd+errfont", "payso+onfile", "paysoa", "paysda", "paydda", "tenantro", "tenantro+life", "tenantro+org", "tenantro+brand", "ddrun", "yearend", "batchmem", "dashstat", "dashwp", "creditnote", "creditnote+submit",
  "rjoin", "rleave", "rnew", "rresign", "rsusp", "rcancel", "ced+sched", "officehours", "hdrroster", "hdrfilter+time",
  "hdrremind", "hdrremind+create", "hdrcancb", "hdrcancb+create", "campaign+err", "ccsumm", "ccsumm+edit", "ccsumm+err", "kitform", "kitform+err", "yearend+err", "batchpay", "batchded", "manpay", "mytable", "mytableinf",
  // 4b-2b: the MyTable importers (permmgmt, rolemgmt, usermgmt, transfer and history are above)
  "dupapp", "apptabs", "commhist", "docs", "ccrhist", "pevents", "finance", "dupmem", "pdup", "remind", "remind0", "casesid", "commbatch", "corrdash", "inapp", "eventdet",
  "cheque", "deduct", "ddauth", "ddsum", "import", "sorders", "newgrad", "newjoin", "raf", "prodtypes", "templates", "tenantmgmt",
  // 4c: the TableComponent importers, each page at its real route (CasesSummary on its six)
  "tccases", "tccasesclosed", "tccompl", "tcftp", "tcir", "tcdp", "tcchcat", "tcclaim", "tccorr", "tcnotes", "tcsms", "tcprof", "tctrans", "tcapps", "tcpayforms", "tccorn", "tcatt", "tcevents", "tccredit", "tcgl", "tcjadj", "tconline", "tcrecon", "tcrefund", "tcwoff", "tcmembers", "tccredlist", "tcdebtlist", "tcmlr", "tcroster", "tcsubs", "tcreports"];
// 4b-2b: row action buttons clicked in the first row by the "deep" table part ("css:<selector>" or
// "text:<exact text>"); only actions that open a local drawer, menu or confirmation, never one that
// submits or deletes at once
const ROWACT = {
  // edit / view icons open the record's drawer; delete opens a confirmation (Escape closes it)
  tenantmgmt: ["css:td:last-child .ant-space-item:first-child svg", "css:td:last-child .ant-space-item:last-child svg"],
  rolemgmt: ["css:td:last-child .ant-space-item:first-child svg", "css:td:last-child .ant-space-item:nth-child(2) span"],
  usermgmt: ["css:td:last-child .ant-space-item:first-child *", "css:td:last-child .ant-space-item:nth-child(2) *"],
  permmgmt: ["css:td:last-child .ant-space-item:first-child *"],
  templates: ['css:button[title="Preview"]', 'css:button[title="Delete"]'],
  prodtypes: ["css:td:last-child .ant-space-item:nth-child(2) *", "css:td:last-child .ant-space-item:last-child *"],
  // Tag (a confirmation) and Merge (the merge drawer); View Details opens a new browser tab and is left out
  dupapp: ["css:.duplicate-review-actions .ant-space-item:nth-child(2) button", "css:.duplicate-review-actions .ant-space-item:nth-child(3) button"],
  // the batch name links (navigation inside the app)
  deduct: ['css:span[style*="underline"]'],
  sorders: ['css:span[style*="underline"]'],
  import: ['css:span[style*="underline"]'],
  newgrad: ["css:a"],
  newjoin: ["css:a"],
  raf: ["css:a"],
  cheque: ["css:a"],
  ddsum: ["css:span[style*='cursor: pointer']"],
  // Review & Merge opens the merge drawer; the batch name in-app link navigates; the "more" button
  // (no menu wired) is clicked to show it opens nothing and stops the row click
  dupmem: ["text:Review & Merge"],
  inapp: ['css:div[style*="cursor: pointer"]', "css:button"],
  corrdash: ["css:button"],
  casesid: ["text:View", "text:Edit"],
  // the PDF download button (its GET is recorded and aborted offline)
  docs: ["css:td:last-child button"],
  // Merge this Profile (the merge drawer)
  pdup: ["css:td:last-child .ant-space-item:nth-child(2) button"],
  // the registration status tag opens the registration drawer
  eventdet: ['css:.ant-tag[style*="cursor: pointer"]'],
};
const SCREENS = opt("screens") ? opt("screens").split(",") : ALL;

// ---- trees -------------------------------------------------------------------------------------
const git = (...a) => execFileSync("git", a, { cwd: REPO, encoding: "utf8" }).trim();
function tree(ref) {
  if (ref === "." || fs.existsSync(path.resolve(ref))) return { dir: path.resolve(ref), key: "worktree-" + crypto.createHash("sha1").update(path.resolve(ref)).digest("hex").slice(0, 8), fixed: false };
  const sha = git("rev-parse", "--verify", `${ref}^{commit}`);
  const dir = path.join(ROOT, "trees", sha.slice(0, 12));
  if (!fs.existsSync(path.join(dir, "package.json"))) {
    fs.mkdirSync(path.dirname(dir), { recursive: true });
    git("worktree", "add", "--detach", dir, sha);
  }
  // the worktree uses this repo's installed packages
  if (!fs.existsSync(path.join(dir, "node_modules"))) fs.symlinkSync(NM, path.join(dir, "node_modules"), "dir");
  return { dir, key: sha.slice(0, 12), fixed: true };
}

// ---- bundle and production CSS -----------------------------------------------------------------
function bundle(appDir, out) {
  const webpack = require(path.join(NM, "webpack"));
  fs.mkdirSync(out, { recursive: true });
  return new Promise((resolve, reject) => {
    webpack(
      {
        mode: "development",
        devtool: false,
        entry: path.join(__dirname, "screens.entry.jsx"),
        output: { path: out, filename: "bundle.js" },
        resolve: { extensions: [".js", ".jsx"], alias: { APP: path.join(appDir, "src") }, modules: ["node_modules", NM] },
        resolveLoader: { modules: [NM] },
        module: {
          rules: [
            {
              test: /\.(js|jsx)$/,
              exclude: /node_modules/,
              use: {
                loader: "babel-loader",
                options: { presets: [[require.resolve(path.join(NM, "babel-preset-react-app")), { runtime: "automatic" }]], babelrc: false, configFile: false },
              },
            },
            { test: /\.css$/, use: ["style-loader", { loader: "css-loader", options: { url: { filter: (u) => !u.startsWith("/") } } }] },
            { test: /\.(woff2?|svg|png|jpe?g|gif|ttf|eot)$/, type: "asset/inline" },
          ],
        },
        plugins: [new webpack.DefinePlugin({ "process.env.NODE_ENV": JSON.stringify("development"), "process.env": JSON.stringify({ NODE_ENV: "development", REACT_APP_COMMUNICATION_SERVICE_URL: "https://comm.harness.test/api", REACT_APP_AUDIT_SERVICE_URL: "https://audit.harness.test/api", REACT_APP_USER_SERVICE_URL: "https://user.harness.test/api", REACT_APP_SUBSCRIPTION_SERVICE_URL: "https://subscription.harness.test/api", REACT_APP_ACCOUNT_SERVICE_URL: "https://account.harness.test/api" }) })],
      },
      (err, stats) => {
        if (err) return reject(err);
        if (stats.hasErrors()) return reject(new Error(stats.toJson({ all: false, errors: true }).errors.slice(0, 3).map((e) => e.message).join("\n")));
        // Bootstrap from the same CDN file the app's public/index.html loads.
        fs.writeFileSync(
          path.join(out, "index.html"),
          '<!doctype html><html><head><meta charset="utf-8"><link href="https://cdn.jsdelivr.net/npm/bootstrap@5.0.2/dist/css/bootstrap.min.css" rel="stylesheet"></head><body style="background:#f3f4f6;margin:0"><div id="root"></div><script src="bundle.js"></script></body></html>',
        );
        resolve();
      },
    );
  });
}

function prodCss(appDir, out) {
  const dst = path.join(out, "prodcss");
  fs.rmSync(dst, { recursive: true, force: true });
  fs.mkdirSync(dst, { recursive: true });
  console.log(`  production build of ${appDir} ...`);
  execFileSync("npm", ["run", "build"], { cwd: appDir, stdio: "ignore" });
  const src = path.join(appDir, "build/static/css");
  for (const f of fs.readdirSync(src).filter((f) => f.endsWith(".css"))) fs.copyFileSync(path.join(src, f), path.join(dst, f));
}

// main.css first (as the app loads it), then the lazy chunks in a content-keyed order, the same
// on both sides when a chunk is unchanged
function cssText(out) {
  const dir = path.join(out, "prodcss");
  const h = (t) => crypto.createHash("sha1").update(t).digest("hex");
  const files = fs.readdirSync(dir).map((f) => ({ f, t: fs.readFileSync(path.join(dir, f), "utf8") }));
  return [...files.filter((x) => x.f.startsWith("main.")), ...files.filter((x) => !x.f.startsWith("main.")).sort((a, b) => h(a.t).localeCompare(h(b.t)))]
    .map((x) => x.t)
    .join("\n");
}

async function prepare(label, ref) {
  const t = tree(ref);
  const out = path.join(ROOT, "sides", t.key);
  // the bundle is always rebuilt (quick; the screens may have changed); the production CSS build
  // is slow, so it is reused for a fixed commit, and for the working tree with --reuse
  console.log(`${label}: ${t.dir}`);
  await bundle(t.dir, out);
  if (!(fs.existsSync(path.join(out, "prodcss")) && (t.fixed || REUSE))) prodCss(t.dir, out);
  else console.log(`  reusing its production CSS (${out})`);
  return { label, dir: t.dir, out, css: cssText(out) };
}

// ---- driving a screen --------------------------------------------------------------------------
const ASSET = /\.(js|css|html|woff2?|png|svg|ttf)(\?|$)/;
const SEL = {
  // antd's AutoComplete is an .ant-select too: member search fields are driven separately (3f)
  roots: ".ant-select:not(.ant-select-auto-complete), .ps-select",
  openList: ".ant-select-dropdown:not(.ant-select-dropdown-hidden), .ps-select__popup",
  option: ".ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option, .ps-select__popup .ps-select__option",
};

async function runScreen(browser, side, screen, runDir) {
  const p = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  p.setDefaultTimeout(3000);
  const reqs = [];
  const errs = [];
  let phase = "load";
  p.on("pageerror", (e) => errs.push(e.message.slice(0, 120)));
  await p.addInitScript(() => {
    Date.now = () => 1765800000000;
    Math.random = () => 0.42;
    // every form submit event (an implicit submit from Enter included); the page is not navigated
    window.__submits = 0;
    document.addEventListener("submit", (e) => { window.__submits += 1; e.preventDefault(); }, true);
  });
  await p.route("**/*", (r) => {
    const q = r.request();
    const u = q.url();
    if ((u.startsWith("file:") && ASSET.test(u)) || u.startsWith("https://cdn.jsdelivr.net/npm/bootstrap@")) return r.continue().catch(() => {});
    const url = new URL(u);
    // a relative URL (an unset base URL) resolves under the side's own folder: keep what follows it
    const where = (u.startsWith("file:") ? `file:${url.pathname.slice(side.out.length)}` : url.pathname.split("/").slice(-3).join("/")) +
      // the member search text is in the query (3f)
      (/\/profile\/search$/.test(url.pathname) ? url.search : "") +
      // an upload's destination host (3g; the API base URLs are unset offline, so a host here is
      // one the call site names itself)
      (phase.startsWith("upload") && !u.startsWith("file:") ? ` @${url.host}` : "");
    // a multipart body (an upload, 3g) has a random boundary: keep its parts' names, file names,
    // types and values (a file's content is left out), plus the X-Requested-With header
    const body = () => {
      const ct = q.headers()["content-type"] || "";
      if (!/multipart\/form-data/.test(ct)) return (q.postData() || "").slice(0, 300);
      const raw = (q.postDataBuffer() || Buffer.alloc(0)).toString("latin1");
      const parts = [...raw.matchAll(/Content-Disposition: form-data; name="([^"]*)"(?:; filename="([^"]*)")?\r\n(?:Content-Type: ([^\r]*)\r\n)?\r\n([^\r]*)/g)]
        .map(([, n, fn, t, v]) => (fn !== undefined ? `${n}=<file ${fn} ${t || ""}>` : `${n}=${v.slice(0, 40)}`));
      return `multipart[${parts.join(", ")}]${q.headers()["x-requested-with"] ? " xrw" : ""}`;
    };
    if (q.method() !== "OPTIONS" && phase !== "load") reqs.push(`${phase}: ${q.method()} ${where}${q.method() === "GET" ? "" : " " + body()}`);
    const f = fixture(q.method(), url.pathname, url.search);
    return f ? r.fulfill(f) : r.abort();
  });
  const loadPage = async () => {
    await p.goto(`file://${side.out}/index.html?s=${screen.split("+")[0]}`);
    await p.waitForTimeout(3000);
    // drop the dev stylesheets (style-loader), keep antd's runtime styles, add the production CSS
    await p.evaluate(() => document.querySelectorAll("style:not([data-css-hash]):not([data-rc-order]):not([data-token-hash])").forEach((s) => s.remove()));
    await p.addStyleTag({ content: side.css });
    await p.waitForTimeout(500);
  };
  await loadPage();

  const out = { screen, pre: [], selects: [], act: [], reshown: [] };
  // the screen's steps; run again (record = false) when a field the steps showed has been closed
  // by an earlier field's keys (3e-3: antd's Escape in the date filter's time field closes the panel)
  const runPre = async (record = true) => {
  for (const step of PRE[screen] || PRE[screen.split("+")[0]] || []) {
    phase = record ? "pre" : "re-pre";
    let extra;
    try {
      if (step.startsWith("sel:")) {
        await p.locator(SEL.roots).first().click();
        await p.waitForTimeout(500);
        await p.locator(SEL.option).filter({ hasText: step.slice(4) }).first().click();
      } else if (step.startsWith("pick:")) {
        // pick:<n>:<option>: open the n-th select (page order, 0-based), pick the option by its
        // exact text, close the list with Escape
        const [, n, ...rest] = step.split(":");
        await p.evaluate(([sel, n]) => {
          const tops = [...document.querySelectorAll(sel)].filter((el) => !el.closest(".ant-select-dropdown, .ps-select__popup") && !el.parentElement.closest(".ant-select, .ps-select"));
          document.querySelectorAll("[data-pre]").forEach((el) => el.removeAttribute("data-pre"));
          tops[Number(n)].setAttribute("data-pre", "1");
        }, [SEL.roots, n]);
        // near the right end, left of the arrow: the middle may be a tag, which does not open the list
        const box = await p.locator('[data-pre="1"]').boundingBox();
        await p.locator('[data-pre="1"]').click({ position: { x: Math.max(4, box.width - 44), y: box.height / 2 } });
        await p.waitForTimeout(500);
        await p.locator(SEL.option).filter({ hasText: new RegExp(`^${rest.join(":").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) }).first().click();
        await p.waitForTimeout(300);
        await p.keyboard.press("Escape");
      } else if (step.startsWith("date:")) {
        const [, n, day] = step.split(":");
        await p.evaluate((n) => {
          const roots = [...document.querySelectorAll(".ant-picker, .ps-date")].filter((el) => !el.closest(".ant-picker-dropdown, .ps-date__popup"));
          const r = roots[Number(n)];
          document.querySelectorAll("[data-pre]").forEach((el) => el.removeAttribute("data-pre"));
          const el = r.style.opacity === "0" ? r.closest(".my-date-control").querySelector(".my-date-input__icon") : r.querySelector("input");
          el.setAttribute("data-pre", "1");
        }, n);
        await p.locator('[data-pre="1"]').click();
        await p.waitForTimeout(500);
        const dd = String(day).padStart(2, "0");
        await p.locator(`.ant-picker-dropdown:not(.ant-picker-dropdown-hidden) td.ant-picker-cell-in-view[title$="-${dd}"] .ant-picker-cell-inner, .ps-date__popup td[data-day$="-${dd}"]:not([data-outside]) button`).first().click();
      } else if (step.startsWith("fill:")) {
        const [, css, ...rest] = step.split(":");
        await p.locator(css).last().fill(rest.join(":"));
      } else if (step.startsWith("key:")) {
        await p.keyboard.press(step.slice(4));
      } else if (step.startsWith("typek:")) {
        const [, css, ...rest] = step.split(":");
        await p.locator(css).last().click();
        await p.keyboard.type(rest.join(":"), { delay: 80 });
      } else if (step.startsWith("scroll:")) {
        const [, css, px] = step.split(":");
        await p.locator(css).last().evaluate((e, px) => { e.scrollTop = px; }, Number(px));
      } else if (step.startsWith("fonts:")) {
        // the font of the text inside the last match that is not a field's own (labels, values,
        // errors excluded): one entry per element with its own text
        extra = await p.locator(step.slice(6)).last().evaluate((root) => {
          const skip = "input, textarea, .ps-select, .ant-select, .ps-date, .ant-picker, .ps-form-item__label, .ant-form-item-label, .ps-form-item__explain, .ant-form-item-explain, .ps-input, .ant-input-affix-wrapper";
          const rows = [];
          for (const el of root.querySelectorAll("*")) {
            if (el.closest(skip)) continue;
            const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(" ").trim();
            if (!own) continue;
            const cs = getComputedStyle(el);
            rows.push([own.slice(0, 28), cs.fontFamily.split(",")[0].replace(/"/g, ""), cs.fontSize, cs.fontWeight, cs.color, cs.lineHeight]);
          }
          return rows;
        });
      } else if (step.startsWith("style:")) {
        // each match's size and colour, and its svg's
        extra = await p.evaluate((css) => [...document.querySelectorAll(css)].map((e) => {
          const r = e.getBoundingClientRect();
          const svg = e.querySelector("svg");
          const sr = svg && svg.getBoundingClientRect();
          return { cls: e.className.baseVal ?? e.className, box: [Math.round(r.width), Math.round(r.height)], color: getComputedStyle(e).color, font: getComputedStyle(e).fontFamily.split(",")[0].replace(/"/g, ""), svg: svg && [Math.round(sr.width), Math.round(sr.height), getComputedStyle(svg).color, getComputedStyle(svg).fill] };
        }), step.slice(6));
      } else if (step.startsWith("probe:")) {
        extra = await p.locator(step.slice(6)).last().evaluate((e) => {
          const scrolls = [];
          for (let a = e.parentElement; a; a = a.parentElement) if (a.scrollHeight > a.clientHeight + 1 && getComputedStyle(a).overflowY !== "visible") scrolls.push(Math.round(a.scrollTop));
          return { value: e.value, focused: document.activeElement === e, top: Math.round(e.getBoundingClientRect().top), scrolls };
        });
      } else if (step === "usable:") {
        extra = await p.evaluate(() => {
          const sel = "input, textarea, select, button, a[href], [role='button'], [role='switch'], [role='checkbox'], [role='radio'], [role='combobox'], [role='spinbutton'], [tabindex]:not([tabindex='-1'])";
          return [...document.querySelectorAll(sel)]
            .filter((c) => { const b = c.getBoundingClientRect(); return b.width > 0 && b.height > 0; })
            .filter((c) => !(c.matches(":disabled") || c.getAttribute("aria-disabled") === "true" || c.closest("[class*='--disabled'], [class*='-disabled'], .disabled")))
            .filter((c) => c.getAttribute("role") !== "dialog" && c.getAttribute("role") !== "tabpanel")
            .map((c) => `${c.tagName.toLowerCase()}${c.getAttribute("role") ? `[${c.getAttribute("role")}]` : ""} ${(c.getAttribute("aria-label") || c.textContent || c.getAttribute("placeholder") || "").trim().slice(0, 32)}`);
        });
      } else if (step.startsWith("clickall:")) {
        const css = step.slice(9);
        const snap = () => p.evaluate((css) => [...document.querySelectorAll(css)].map((c) => `${c.value ?? ""}|${c.checked ?? ""}|${c.getAttribute("aria-checked") ?? ""}`).join(";"), css);
        const popups = () => p.evaluate(() => [...document.querySelectorAll("[role='listbox'], .ps-select__popup, .ps-date__popup, .ps-time__popup, .ant-select-dropdown, .ant-picker-dropdown, .react-datepicker-popper, .react-datepicker")]
          .filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(e).visibility !== "hidden" && getComputedStyle(e).opacity !== "0"; }).length);
        const before = await snap();
        const n = await p.evaluate((css) => { const all = [...document.querySelectorAll(css)]; all.forEach((e, i) => e.setAttribute("data-ca", String(i))); return all.length; }, css);
        const res = [];
        for (let i = 0; i < n; i++) {
          const el = p.locator(`[data-ca="${i}"]`);
          const box = await el.boundingBox().catch(() => null);
          if (!box || box.width === 0) continue;
          await el.scrollIntoViewIfNeeded().catch(() => {});
          const b2 = await el.boundingBox();
          await p.mouse.click(b2.x + Math.min(8, b2.width / 2), b2.y + b2.height / 2);
          await p.waitForTimeout(250);
          await p.keyboard.press("a");
          await p.waitForTimeout(150);
          const open = await popups();
          const focus = await p.evaluate(() => { const a = document.activeElement; return a && a !== document.body ? `${a.tagName.toLowerCase()}${a.disabled ? " (disabled)" : ""}` : "body"; });
          if (open || focus !== "body") res.push([i, open ? `opened ${open}` : "", focus]);
          await p.mouse.click(2, 2);
          await p.waitForTimeout(150);
        }
        extra = { controls: n, changed: (await snap()) !== before, reached: res };
      } else if (step.startsWith("drag:")) {
        // drag:<from>:<to> (4c): a real mouse drag of a draggable header cell (TableComponent's dnd-kit
        // `.custom-header`, 0-based) onto another; records the header order before and after
        const [, from, to] = step.split(":").map(Number);
        const order = () => p.locator("thead .custom-header").evaluateAll((els) => els.filter((e) => e.getClientRects().length).map((e) => e.textContent.trim()));
        const before = await order();
        const cells = p.locator("thead .custom-header");
        const a = await cells.nth(from).boundingBox();
        const b = await cells.nth(to).boundingBox();
        await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
        await p.mouse.down();
        for (let i = 1; i <= 12; i += 1) {
          await p.mouse.move(a.x + a.width / 2 + ((b.x - a.x + (to > from ? b.width / 2 : -b.width / 4)) * i) / 12, a.y + a.height / 2, { steps: 2 });
          await p.waitForTimeout(30);
        }
        await p.mouse.up();
        await p.waitForTimeout(400);
        extra = { before, after: await order() };
      } else if (step.startsWith("viewport:")) {
        // viewport:<px> (4d): the window width (a fixed-width drawer wider than it runs off the left edge)
        await p.setViewportSize({ width: Number(step.slice(9)), height: 1000 });
        await p.waitForTimeout(400);
      } else if (step.startsWith("reach:")) {
        // reach:<css> (4d): for every match in a table body row, whether a pointer reaches it where it is
        // (its centre inside the window, and the topmost element there is it or inside it), and if not, after
        // scrolling it into view; [row, where it is, after scrolling]. Nothing is clicked.
        const css = step.slice(6);
        const at = async () => p.evaluate((css) => Array.from(document.querySelectorAll("tbody tr")).flatMap((tr, row) =>
          Array.from(tr.querySelectorAll(css)).filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; }).map((e) => {
            const b = e.getBoundingClientRect();
            // a pointer aims at the centre: it must be inside the window and the element must be on top there
            const cx = b.left + b.width / 2;
            const cy = b.top + b.height / 2;
            const inWin = cx >= 0 && cy >= 0 && cx < window.innerWidth && cy < window.innerHeight;
            const hit = inWin ? document.elementFromPoint(cx, cy) : null;
            return [row, Boolean(hit && (hit === e || e.contains(hit)))];
          })), css);
        const here = await at();
        await p.evaluate((css) => document.querySelectorAll(`tbody tr ${css}`).forEach((e) => e.scrollIntoView({ block: "nearest", inline: "nearest" })), css);
        await p.waitForTimeout(300);
        const scrolled = await at();
        extra = here.map(([row, ok], i) => [row, ok, scrolled[i] ? scrolled[i][1] : null]);
      } else if (step.startsWith("width:")) {
        // width:<px>: narrow the screen's container (the selects re-lay out; nothing is picked)
        await p.evaluate((w) => { document.getElementById("hw").style.width = `${w}px`; }, Number(step.slice(6)));
      } else {
        const el = step === "#tab2" ? p.locator('[role="tab"]').nth(1)
          : step.startsWith("css:") ? p.locator(step.slice(4)).last()
          : step.startsWith("text:") ? p.getByText(step.slice(5), { exact: true }).last()
          : p.getByRole("button", { name: step }).last();
        if (step === "Create") {
          await el.hover();
          await p.waitForTimeout(500);
        }
        await el.click();
      }
      await p.waitForTimeout(900);
      if (record) out.pre.push(extra ? [step, "ok", extra] : [step, "ok"]);
    } catch (e) {
      if (record) out.pre.push([step, e.message.split("\n")[0].slice(0, 80)]);
    }
  }
  };
  await runPre();
  // the pickers the steps left visible
  const markShown = () => p.evaluate(() => {
    for (const r of document.querySelectorAll(".ant-picker, .ps-date")) {
      if (r.closest(".ant-picker-dropdown, .ps-date__popup, .ps-time__popup")) continue;
      const my = r.style.opacity === "0" && r.closest(".my-date-control");
      const el = my ? my.querySelector("input.my-date-input") : r;
      const b = el && el.getBoundingClientRect();
      if (b && b.width > 0 && b.height > 0) r.setAttribute("data-shown0", "1");
    }
  });
  await markShown();
  const shownNow = (attr, i) => p.evaluate(([attr, i]) => {
    const r = document.querySelector(`[${attr}="${i}"]`);
    if (!r) return false;
    const el = r.style.opacity === "0" ? r.closest(".my-date-control").querySelector("input.my-date-input") : r;
    const b = el.getBoundingClientRect();
    return b.width > 0 && b.height > 0;
  }, [attr, i]);
  /** a field shown after the steps but hidden now: the steps once more (not recorded as a difference) */
  const reshow = async (attr, i) => {
    const wasShown = await p.evaluate(([attr, i]) => { const r = document.querySelector(`[${attr}="${i}"]`); return !!r && r.hasAttribute("data-shown0"); }, [attr, i]);
    if (!wasShown || (await shownNow(attr, i))) return false;
    // recorded and compared: an earlier field's keys closed the container this field sits in
    out.reshown.push(`${attr === "data-tcmp" ? "time" : "date"} ${i}`);
    await runPre(false);
    return true;
  };

  // 3h: every form item (antd Form.Item or the kit's) as the steps left it: its box, margin, label
  // (text start, font, colour, the required mark and colon as drawn), the control's box and border
  // colour (an item status reaches it), the error and help lines (texts, font, colour, height), and
  // the drawer body's scroll height. The label text is shown but compared through the rest.
  out.form = await p.evaluate(() => {
    const R = Math.round;
    const items = [...document.querySelectorAll(".ant-form-item, .ps-form-item")].filter(
      (el) => el.getClientRects().length > 0 && !el.closest(".ant-select-dropdown, .ps-select__popup, .ant-picker-dropdown, .ps-date__popup"),
    );
    const pseudo = (el, which) => {
      const cs = getComputedStyle(el, which);
      if (cs.content === "none" || cs.content === "normal" || cs.display === "none") return null;
      return [cs.content, cs.color, cs.fontSize, cs.marginLeft, cs.marginRight];
    };
    const forms = items.map((it) => {
      const ib = it.getBoundingClientRect();
      const ics = getComputedStyle(it);
      const lab = it.querySelector("label");
      const lb = lab && lab.getBoundingClientRect();
      const lcs = lab && getComputedStyle(lab);
      // the text's own start: a mark drawn before it moves it
      const range = lab && document.createRange();
      let tx = null;
      if (lab) {
        const t = [...lab.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
        if (t) { range.selectNodeContents(t); const rb = range.getBoundingClientRect(); tx = [R(rb.left - ib.left), R(rb.top - ib.top)]; }
      }
      const ctl = it.querySelector(".ant-form-item-control-input, .ps-form-item__control-input");
      const cb = ctl && ctl.getBoundingClientRect();
      const field = ctl && ctl.querySelector(".ps-input-affix-wrapper, .ps-input, .ps-select, .ps-date, .ps-textarea, textarea, input:not([type=hidden]), .ant-select-selector, .ant-picker");
      const fcs = field && getComputedStyle(field);
      const lines = [...it.querySelectorAll(".ant-form-item-explain > div, .ps-form-item__explain > div")].map((d) => {
        const cs = getComputedStyle(d);
        return [d.textContent.trim(), cs.fontSize, cs.color, R(d.getBoundingClientRect().height)];
      });
      const formEl = it.closest("form, .ps-form, .ant-form");
      return {
        label: lab ? lab.textContent.trim().slice(0, 30) : "",
        // the item's top in its form (its place, with the items and gaps above it)
        top: formEl ? R(ib.top - formEl.getBoundingClientRect().top) : null,
        box: [R(ib.width), R(ib.height)],
        mb: ics.marginBottom,
        lab: lab ? [R(lb.left - ib.left), R(lb.top - ib.top), R(lb.height), lcs.fontSize, lcs.fontWeight, lcs.color, lcs.lineHeight] : null,
        text: tx,
        mark: lab ? [pseudo(lab, "::before"), pseudo(lab, "::after")] : null,
        ctl: cb ? [R(cb.left - ib.left), R(cb.top - ib.top), R(cb.width), R(cb.height)] : null,
        field: fcs ? [fcs.borderTopColor, R(field.getBoundingClientRect().height)] : null,
        lines,
      };
    });
    const body = document.querySelector(".ps-drawer__body, .ant-drawer-body");
    const rows = [...document.querySelectorAll(".ant-table-tbody > tr")].slice(0, 3).map((tr) => R(tr.getBoundingClientRect().height));
    const firstForm = document.querySelector("form.ps-form, form.ant-form");
    return { items: forms, formH: firstForm ? R(firstForm.getBoundingClientRect().height) : null, body: body ? R(body.scrollHeight) : null, rows, inTd: !!document.querySelector("td form") };
  });

  // with --shots, the screen as the selects are read (the act steps below change it)
  // (4c: full-page shots of long grids need more than the page's 3 s default; a failed shot is logged, not fatal)
  if (SHOTS) await p.screenshot({ path: path.join(runDir, `${side.label}-${screen}-pre.png`), fullPage: true, timeout: 20000 }).catch((e) => console.log(`  shot ${side.label}-${screen}: ${e.message.split("\n")[0]}`));
  if (TABLES_ONLY) {
    out.dates = [];
    out.form = null;
  } else {

  // mark the selects (outside popups) in page order
  const n = await p.evaluate((sel) => {
    let i = 0;
    for (const el of document.querySelectorAll(sel)) {
      el.removeAttribute("data-cmp");
      if (el.closest(".ant-select-dropdown, .ps-select__popup") || el.parentElement.closest(".ant-select, .ps-select")) continue;
      el.setAttribute("data-cmp", String(i++));
    }
    return i;
  }, SEL.roots);
  const info = (i) => p.evaluate((i) => {
    const r = document.querySelector(`[data-cmp="${i}"]`);
    if (!r) return null;
    const kit = r.classList.contains("ps-select");
    const box = kit ? r : r.querySelector(".ant-select-selector") || r;
    const text = r.querySelector(kit ? ".ps-select__value, .ps-select__placeholder" : ".ant-select-selection-item, .ant-select-selection-placeholder");
    const arrow = r.querySelector(kit ? ".ps-select__arrow" : ".ant-select-arrow");
    const input = r.querySelector("input");
    const R = Math.round;
    const vis = r.getClientRects().length > 0 && getComputedStyle(r).visibility !== "hidden";
    const rb = box.getBoundingClientRect();
    const bs = getComputedStyle(box);
    const holder = r.closest(".drawer-inpts-container, .inpt-con, .ant-form-item, .ps-form-item, .my-input-wrapper, .form-group, label");
    const lab = holder && holder.querySelector("label, p");
    const ts = text && getComputedStyle(text);
    const rt = text && text.getBoundingClientRect();
    return {
      impl: kit ? "kit" : "antd",
      vis,
      label: ((lab && lab.textContent) || r.getAttribute("aria-label") || "").trim().slice(0, 30),
      text: text ? text.textContent : "",
      disabled: /disabled/.test(r.className),
      // antd's multiple-select input is read-only until focused, so for antd go by its show-search class
      searchable: !!input && !input.disabled && (kit ? !input.readOnly : r.classList.contains("ant-select-show-search")),
      inForm: !!r.closest("form"),
      box: [R(rb.left), R(rb.top), R(rb.width), R(rb.height)],
      // antd draws the box on an inner element: its root's own rect and border when app CSS gives
      // the root a border too (e.g. a wrapper border around the box)
      outer: box === r ? null : (() => {
        const ob = r.getBoundingClientRect();
        const os = getComputedStyle(r);
        return os.borderTopStyle === "none" || os.borderTopWidth === "0px" ? null : [R(ob.left), R(ob.top), R(ob.width), R(ob.height), os.borderTopWidth, os.borderTopColor, os.borderTopLeftRadius];
      })(),
      border: [bs.borderTopWidth, bs.borderTopStyle, bs.borderTopColor, bs.borderTopLeftRadius, bs.backgroundColor],
      txt: text ? [R(rt.left - rb.left), R(rt.top + rt.height / 2 - rb.top - rb.height / 2), ts.fontSize, ts.fontWeight, ts.fontFamily.split(",")[0].replace(/"/g, ""), ts.color] : null,
      arrow: arrow ? [R(arrow.getBoundingClientRect().right - rb.right), R(arrow.getBoundingClientRect().width), getComputedStyle(arrow).color] : null,
      // a multiple select's tags as shown (hidden overflow tags left out) and how many lines they take
      tags: /multiple/.test(r.className) ? (() => {
        const t = [...r.querySelectorAll(kit ? ".ps-select__tag" : ".ant-select-selection-item")].filter((e) => !e.closest('[aria-hidden="true"]') && e.getClientRects().length && getComputedStyle(e).opacity !== "0");
        // with each tag's width and the width the tags share (antd: its overflow row; kit: the control)
        const row = r.querySelector(kit ? ".ps-select__control" : ".ant-select-selection-overflow");
        return [t.map((e) => e.textContent.trim()), new Set(t.map((e) => R(e.getBoundingClientRect().top))).size, t.map((e) => R(e.getBoundingClientRect().width)), row ? R(row.clientWidth) : null];
      })() : undefined,
    };
  }, i);
  const state = (i) => p.evaluate(([i, sel]) => {
    const r = document.querySelector(`[data-cmp="${i}"]`);
    const kit = r && r.classList.contains("ps-select");
    const shown = r ? [...r.querySelectorAll(kit ? ".ps-select__value, .ps-select__tag-text" : ".ant-select-selection-item-content, .ant-select-single .ant-select-selection-item")].filter((e) => !e.closest('[aria-hidden="true"]'))
      .filter((e) => e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== "hidden" && getComputedStyle(e).opacity !== "0").map((e) => e.textContent) : null;
    const overlays = [...document.querySelectorAll('[role="dialog"], .ant-drawer-open, .ant-modal-wrap')].filter((d) => d.getClientRects().length && getComputedStyle(d).display !== "none").length;
    // open grid filter panels (a pick in the select's list must not close the panel around it)
    const panels = [...document.querySelectorAll(".filter-dropdown-menu")].filter((d) => d.getClientRects().length && !d.closest(".ant-dropdown-hidden, [data-state='closed']")).length;
    return { input: r && r.querySelector("input") ? r.querySelector("input").value : null, list: !!document.querySelector(sel), shown, overlays, panels };
  }, [i, SEL.openList]);
  const options = () => p.evaluate((sel) => [...document.querySelectorAll(sel)].map((o) => o.textContent), SEL.option);
  // the drawn option marked selected, and whether it is inside the list's visible area
  const selectedInList = () => p.evaluate(([sel, listSel]) => {
    const o = [...document.querySelectorAll(sel)].find((x) => x.getAttribute("aria-selected") === "true" || /option-selected|option--selected/.test(x.className));
    const list = document.querySelector(listSel);
    if (!o || !list) return null;
    const a = o.getBoundingClientRect();
    const b = list.getBoundingClientRect();
    return { text: o.textContent, inView: a.top >= b.top - 1 && a.bottom <= b.bottom + 1 };
  }, [SEL.option, SEL.openList]);
  // leave the field without a click (a click outside can land on a drawer or modal mask and close it)
  const blur = () => p.evaluate(() => document.activeElement && document.activeElement.blur());
  const clickAt = async (loc) => {
    await loc.evaluate((e) => e.scrollIntoView({ block: "center" }));
    await p.waitForTimeout(150);
    const b = await loc.boundingBox();
    await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await p.waitForTimeout(400);
  };

  for (let i = 0; i < n; i++) out.selects.push(await info(i));
  for (let i = 0; i < n; i++) {
    const g = out.selects[i];
    if (!g || g.disabled || !g.vis) {
      out.act.push([i, g && g.label, g ? (g.disabled ? "disabled" : "hidden") : "gone"]);
      continue;
    }
    const st = [];
    try {
      const root = p.locator(`[data-cmp="${i}"]`);
      await root.evaluate((e) => e.scrollIntoView({ block: "center" }));
      // a select under a drawer or modal mask is not clicked (the click would land on the mask)
      const covered = await root.evaluate((e) => {
        const b = e.getBoundingClientRect();
        const top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
        return !top || !e.contains(top);
      });
      if (covered) {
        out.act.push([i, g.label, "covered"]);
        continue;
      }
      phase = `s${i}:open`;
      await clickAt(root);
      const opts = await options();
      const sel = await selectedInList();
      // antd's virtual list draws only the rows in view (10 in a 256px list, scrolled to the
      // selected option) while the kit draws up to 100: with nothing selected the first 10 are
      // compared, with a value the selected option (drawn and in view)
      // the open list's box relative to the select: "select width" when it follows the select (antd
      // draws it 1px inside the select's border, the kit flush with the box: both read the same),
      // else its left offset and width, e.g. a dropdownStyle width. The select's own size is
      // compared under "selects".
      const popupBox = await p.evaluate(([listSel, i]) => {
        const l = document.querySelector(listSel);
        const r = document.querySelector(`[data-cmp="${i}"]`);
        if (!l || !r) return null;
        const a = l.getBoundingClientRect();
        const b = r.getBoundingClientRect();
        const left = Math.round(a.left - b.left);
        const width = Math.round(a.width);
        if (Math.abs(left) <= 1 && Math.abs(width - b.width) <= 2) return "select width";
        return [Math.abs(left) <= 1 ? 0 : left, width];
      }, [SEL.openList, i]);
      st.push(["open", (await state(i)).list, sel ? { selected: sel } : opts.slice(0, 10), popupBox]);
      if (opts.length) {
        // the option after the selected one (before it, when last), else the 2nd
        const at = sel ? opts.indexOf(sel.text) : -1;
        const target = at >= 0 ? opts[at + 1 < opts.length ? at + 1 : Math.max(0, at - 1)] : opts[Math.min(1, opts.length - 1)];
        phase = `s${i}:pick`;
        await clickAt(p.locator(SEL.option).filter({ hasText: new RegExp(`^${target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) }).first());
        st.push(["pick", target, await state(i)]);
      }
      // a picker that replaces itself with the pick (e.g. GroupPicker shows the group as a tag)
      if (!(await root.count())) {
        st.push(["removed after pick"]);
        out.act.push([i, g.label, st]);
        continue;
      }
      if ((await state(i)).list) {
        await p.keyboard.press("Escape");
        await p.waitForTimeout(300);
      }
      if (g.searchable) {
        // two letters of the first option, or "zz" on an empty list (the empty list still shows
        // what Escape does with the text)
        phase = `s${i}:search`;
        await clickAt(root);
        await p.keyboard.type(opts.length ? opts[0].slice(0, 2) : "zz");
        await p.waitForTimeout(300);
        const esc = [await state(i)];
        for (let k = 0; k < 2; k++) {
          await p.keyboard.press("Escape");
          await p.waitForTimeout(400);
          esc.push(await state(i));
        }
        st.push(["search+escape", esc]);
      }
      if (g.searchable && (await root.count())) {
        // an async search (options from the server after typing, debounced): type "ir", wait
        // past the debounce, pick the first option by mouse, then leave the field (blur); records
        // the options, the shown value after the pick (options may be cleared at the pick) and
        // after the blur
        phase = `s${i}:typepick`;
        const multi = await root.evaluate((e) => e.classList.contains("ps-select--multiple") || e.classList.contains("ant-select-multiple"));
        if (multi) {
          // a multiple / tags field: "w1,w2," (comma separators) then "w3" + Enter, then blur
          phase = `s${i}:tokens`;
          await clickAt(root);
          await p.keyboard.type("w1,w2,");
          await p.waitForTimeout(400);
          const tk = [await state(i)];
          await p.keyboard.type("w3");
          await p.keyboard.press("Enter");
          await p.waitForTimeout(400);
          tk.push(await state(i));
          await blur();
          await p.waitForTimeout(400);
          tk.push(await state(i));
          st.push(["tokens", tk]);
          phase = `s${i}:typepick`;
        }
        await clickAt(root);
        await p.keyboard.type("ir");
        await p.waitForTimeout(1200);
        const found = await options();
        const tp = [found.slice(0, 10)];
        if (found.length) {
          await clickAt(p.locator(SEL.option).first());
          await p.waitForTimeout(600);
          tp.push(await state(i));
        }
        if ((await state(i)).list) {
          await p.keyboard.press("Escape");
          await p.waitForTimeout(300);
        }
        await blur();
        await p.waitForTimeout(400);
        tp.push(await state(i));
        st.push(["type+pick", tp]);
      }
      if (g.inForm) {
        // keyboard inside a <form>, no click: focus the field, Enter (closed); ArrowDown twice and
        // Enter (pick); ArrowDown and Escape. Records the list, value, overlays and submit events.
        phase = `s${i}:keys`;
        const keys = [];
        const step = async (label, presses) => {
          for (const k of presses) {
            await p.keyboard.press(k);
            await p.waitForTimeout(300);
          }
          keys.push([label, await state(i), await p.evaluate(() => window.__submits)]);
        };
        await root.evaluate((e) => e.querySelector("input").focus());
        await p.waitForTimeout(200);
        await step("enter", ["Enter"]);
        if ((await state(i)).list) await step("escape", ["Escape"]);
        await step("down,down,enter", ["ArrowDown", "ArrowDown", "Enter"]);
        await step("down,escape", ["ArrowDown", "Escape"]);
        st.push(["keys", keys]);
      }
      st.push(["after", await state(i)]);
    } catch (e) {
      st.push(["err", e.message.split("\n")[0].replace(/[0-9.]+ms/, "Nms").slice(0, 80)]);
    }
    out.act.push([i, g.label, st]);
  }
  // time pickers (3e-3) have their own loop (run first: a date step can close the panel they sit in, as the grid date filter): antd's by the React prop picker="time" on the
  // nearest picker component, the kit's by .ps-time
  const markTimes = () => p.evaluate(() => {
    const antdTime = (el) => {
      const k = Object.keys(el).find((x) => x.startsWith("__reactFiber$"));
      for (let f = k && el[k], n = 0; f && n < 30; f = f.return, n++) {
        const pr = f.memoizedProps;
        if (pr && typeof pr === "object" && "picker" in pr && pr.picker !== undefined) return pr.picker === "time";
      }
      return false;
    };
    for (const el of document.querySelectorAll(".ant-picker, .ps-date")) {
      if (el.closest(".ant-picker-dropdown, .ps-date__popup, .ps-time__popup")) continue;
      if (el.classList.contains("ps-time") || (el.classList.contains("ant-picker") && antdTime(el))) el.setAttribute("data-time", "1");
      else el.removeAttribute("data-time");
    }
  });
  await markTimes();
  // ---- time pickers (3e-3): antd TimePicker / TimePicker.RangePicker or the kit's, in page order.
  // Each: geometry, then open by mouse (each column: cells, selected, disabled), hour 10 and minute
  // 30 (or the first allowed) as a draft, OK; a range: 10 on the start, OK, 08 on the end, OK. A
  // single field: Enter, Enter, Enter, Escape. The pointer is moved off the panel before reading:
  // antd previews a hovered cell in the field.
  phase = "times";
  out.times = [];
  out.timeAct = [];
  const tn = await p.evaluate(() => {
    let i = 0;
    document.querySelectorAll("[data-tcmp]").forEach((el) => el.removeAttribute("data-tcmp"));
    for (const el of document.querySelectorAll("[data-time]")) el.setAttribute("data-tcmp", String(i++));
    return i;
  });

  const TPOP = ".ps-time__popup";
  const tstate = (i) => p.evaluate((i) => {
    const r = document.querySelector(`[data-tcmp="${i}"]`);
    if (!r) return null;
    const pop = document.querySelector(".ps-time__popup") || [...document.querySelectorAll(".ant-picker-dropdown:not(.ant-picker-dropdown-hidden)")].find((d) => d.querySelector(".ant-picker-time-panel"));
    const cols = pop ? [...pop.querySelectorAll(".ant-picker-time-panel-column, .ps-time__column")].map((c) => {
      const li = [...c.querySelectorAll("li")];
      const sel = li.find((x) => x.classList.contains("ant-picker-time-panel-cell-selected") || x.getAttribute("aria-selected") === "true");
      const dis = li.filter((x) => x.classList.contains("ant-picker-time-panel-cell-disabled") || x.getAttribute("aria-disabled") === "true").map((x) => x.textContent);
      return `${li.length}|${li[0] ? li[0].textContent : ""}..${li.length ? li[li.length - 1].textContent : ""}|sel ${sel ? sel.textContent : "-"}|dis ${dis.join(",")}`;
    }) : null;
    const ok = pop && pop.querySelector(".ant-picker-ok button, .ps-time__ok");
    return { open: !!pop, cols, ok: ok ? !ok.disabled : null, text: [...r.querySelectorAll("input")].map((x) => x.value).join(" - "), submits: window.__submits };
  }, i);
  const tcell = async (col, label) => {
    const ok = await p.evaluate(([col, label]) => {
      const pop = document.querySelector(".ps-time__popup") || [...document.querySelectorAll(".ant-picker-dropdown:not(.ant-picker-dropdown-hidden)")].find((d) => d.querySelector(".ant-picker-time-panel"));
      const c = pop && pop.querySelectorAll(".ant-picker-time-panel-column, .ps-time__column")[col];
      if (!c) return null;
      const li = [...c.querySelectorAll("li")];
      const enabled = (x) => !(x.classList.contains("ant-picker-time-panel-cell-disabled") || x.getAttribute("aria-disabled") === "true");
      const el = li.find((x) => x.textContent === label && enabled(x)) || li.find(enabled);
      if (!el) return null;
      document.querySelectorAll("[data-tpick]").forEach((x) => x.removeAttribute("data-tpick"));
      el.setAttribute("data-tpick", "1");
      return el.textContent;
    }, [col, label]);
    if (ok) {
      await p.locator('[data-tpick="1"]').click();
      await p.waitForTimeout(300);
      await p.mouse.move(1, 1);
      await p.waitForTimeout(200);
    }
    return ok;
  };
  const tok = async () => {
    const btn = p.locator(`${TPOP} .ps-time__ok, .ant-picker-dropdown:not(.ant-picker-dropdown-hidden) .ant-picker-ok button`).first();
    if (!(await btn.count()) || (await btn.isDisabled())) return "no OK";
    await btn.click();
    await p.waitForTimeout(400);
    await p.mouse.move(1, 1);
    await p.waitForTimeout(200);
    return "ok";
  };
  for (let i = 0; i < Math.min(tn, 8); i++) {
    await reshow("data-tcmp", i);
    const g = await p.evaluate((i) => {
      const r = document.querySelector(`[data-tcmp="${i}"]`);
      if (!r) return null;
      const input = r.querySelector("input");
      const rr = r.getBoundingClientRect();
      const cs = getComputedStyle(r);
      const ics = getComputedStyle(input);
      return {
        impl: r.classList.contains("ps-time") ? "kit" : "antd",
        kind: r.querySelectorAll("input").length > 1 ? "range" : "field",
        vis: rr.width > 0 && rr.height > 0,
        text: [...r.querySelectorAll("input")].map((x) => x.value).join(" - "),
        placeholder: [...r.querySelectorAll("input")].map((x) => x.placeholder).join(" - "),
        disabled: input.disabled,
        box: [Math.round(rr.x), Math.round(rr.y), Math.round(rr.width), Math.round(rr.height)],
        border: [cs.borderTopWidth, cs.borderTopStyle, cs.borderTopColor, cs.borderTopLeftRadius, cs.backgroundColor],
        txt: [ics.fontSize, ics.fontWeight, ics.fontFamily.split(",")[0].replace(/"/g, ""), ics.color],
      };
    }, i);
    out.times.push(g);
    if (!g || !g.vis || g.disabled) continue;
    const st = [];
    try {
      phase = `t${i}:mouse`;
      await p.locator(`[data-tcmp="${i}"] input`).first().click();
      await p.waitForTimeout(500);
      await p.mouse.move(1, 1);
      st.push(["open", await tstate(i)]);
      if (g.kind === "range") {
        st.push(["start 10", await tcell(0, "10"), await tstate(i)]);
        st.push(["OK", await tok(), await tstate(i)]);
        st.push(["end 08", await tcell(0, "08"), await tstate(i)]);
        st.push(["OK", await tok(), await tstate(i)]);
      } else {
        st.push(["hour 10", await tcell(0, "10"), await tstate(i)]);
        st.push(["minute 30", await tcell(1, "30"), await tstate(i)]);
        st.push(["OK", await tok(), await tstate(i)]);
        phase = `t${i}:keys`;
        const keys = [];
        await p.locator(`[data-tcmp="${i}"] input`).first().evaluate((e) => e.focus());
        await p.waitForTimeout(200);
        for (const [label, k] of [["enter", "Enter"], ["enter again", "Enter"], ["enter", "Enter"], ["escape", "Escape"]]) {
          await p.keyboard.press(k);
          await p.waitForTimeout(300);
          keys.push([label, await tstate(i)]);
        }
        st.push(["keys", keys]);
      }
      if ((await tstate(i)).open) {
        await p.keyboard.press("Escape");
        await p.waitForTimeout(300);
      }
      await p.evaluate(() => document.activeElement && document.activeElement.blur());
      await p.waitForTimeout(300);
      st.push(["after", await tstate(i)]);
    } catch (e) {
      st.push(["err", e.message.split("\n")[0].replace(/[0-9.]+ms/, "Nms").slice(0, 80)]);
    }
    out.timeAct.push([i, st]);
  }

  // ---- date fields (3e): antd `.ant-picker` or kit `.ps-date`, in page order. MyDatePicker1's
  // calendar-only picker (hidden, opacity 0) is read and driven through its own field and icon.
  // Each field: geometry, then open by mouse (calendar caption and selected cell), pick the 15th of
  // the shown month (a month picker: June; a range: the 10th and the 20th), and for a visible field the keyboard (Enter opens, Enter
  // closes, Enter + Escape) with the form submit events counted.
  // the date fields from a fresh page: the time steps above can leave values (a picked time fills
  // today's date in the grid date filter) and, on antd, close the panel the dates sit in
  if (tn > 0) {
    await loadPage();
    await runPre(false);
    await markShown();
    await markTimes();
  }
  phase = "dates";
  out.dates = [];
  out.dateAct = [];
  const dn = await p.evaluate(() => {
    let i = 0;
    for (const el of document.querySelectorAll(".ant-picker, .ps-date")) {
      el.removeAttribute("data-dcmp");
      if (el.closest(".ant-picker-dropdown, .ps-date__popup") || el.hasAttribute("data-time")) continue;
      el.setAttribute("data-dcmp", String(i++));
    }
    return i;
  });
  const dstate = (i) => p.evaluate((i) => {
    const r = document.querySelector(`[data-dcmp="${i}"]`);
    if (!r) return null;
    const hidden = r.style.opacity === "0";
    const input = hidden ? r.closest(".my-date-control").querySelector("input.my-date-input") : r.querySelector("input");
    const pop = document.querySelector(".ant-picker-dropdown:not(.ant-picker-dropdown-hidden), .ps-date__popup");
    const range = r.matches(".ant-picker-range, .ps-date--range");
    if (range) {
      // a range (3e-2): both inputs, both month captions, the start and end cells of the shown range
      const cell = (a, k) => {
        const c = pop && pop.querySelector(`td.ant-picker-cell-in-view.ant-picker-cell-range-${a}, td.ps-cal__day--range-${k}:not([data-outside])`);
        return c ? c.getAttribute("title") || c.getAttribute("data-day") : null;
      };
      return {
        open: !!pop,
        caption: pop ? [...pop.querySelectorAll(".ant-picker-header-view, .ps-date__caption")].map((c) => c.textContent.replace(/\s/g, "")).join(" ") : null,
        selected: pop ? [cell("start", "start"), cell("end", "end")].join("..") : null,
        text: [...r.querySelectorAll("input")].map((x) => x.value).join(" - "),
        submits: window.__submits,
      };
    }
    const cap = pop && pop.querySelector(".ant-picker-header-view, .ps-date__caption");
    const sel = pop && pop.querySelector("td.ant-picker-cell-selected, td[data-selected], .ps-date__cell--selected");
    return {
      open: !!pop,
      caption: cap ? cap.textContent.replace(/\s/g, "") : null,
      selected: sel ? sel.getAttribute("title") || sel.getAttribute("data-day") || sel.getAttribute("data-month") || sel.getAttribute("data-year") : null,
      text: input ? input.value : null,
      submits: window.__submits,
    };
  }, i);
  for (let i = 0; i < Math.min(dn, 8); i++) {
    await reshow("data-dcmp", i);
    const g = await p.evaluate((i) => {
      const r = document.querySelector(`[data-dcmp="${i}"]`);
      if (!r) return null;
      const hidden = r.style.opacity === "0";
      const input = hidden ? r.closest(".my-date-control").querySelector("input.my-date-input") : r.querySelector("input");
      const box = hidden ? input : r;
      const rr = box.getBoundingClientRect();
      const cs = getComputedStyle(box);
      const ics = getComputedStyle(input);
      return {
        impl: r.classList.contains("ps-date") ? "kit" : "antd",
        kind: hidden ? "calendar-only" : r.matches(".ant-picker-range, .ps-date--range") ? "range" : "field",
        vis: rr.width > 0 && rr.height > 0,
        text: input.value,
        placeholder: input.placeholder,
        disabled: input.disabled,
        inForm: !!r.closest("form"),
        box: [Math.round(rr.x), Math.round(rr.y), Math.round(rr.width), Math.round(rr.height)],
        border: [cs.borderTopWidth, cs.borderTopStyle, cs.borderTopColor, cs.borderTopLeftRadius, cs.backgroundColor],
        txt: [ics.fontSize, ics.fontWeight, ics.fontFamily.split(",")[0].replace(/"/g, ""), ics.color],
      };
    }, i);
    out.dates.push(g);
    if (!g || !g.vis || g.disabled) continue;
    const st = [];
    try {
      phase = `d${i}:mouse`;
      const opener = g.kind === "calendar-only"
        ? p.locator(`[data-dcmp="${i}"]`).locator("xpath=ancestor::*[contains(@class,'my-date-control')][1]").locator(".my-date-input__icon")
        : p.locator(`[data-dcmp="${i}"] input`).first();
      await opener.click();
      await p.waitForTimeout(500);
      st.push(["open", await dstate(i)]);
      // a range: the 10th then the 20th of the first shown month (a whole range, which commits)
      for (const dd of g.kind === "range" ? ["10", "20"] : []) {
        const ok = await p.evaluate((dd) => {
          const pop = document.querySelector(".ant-picker-dropdown:not(.ant-picker-dropdown-hidden), .ps-date__popup");
          const month = pop && pop.querySelector(".ant-picker-date-panel, .ps-cal__month");
          const el = month && month.querySelector(`td.ant-picker-cell-in-view[title$="-${dd}"] .ant-picker-cell-inner, td[data-day$="-${dd}"]:not([data-outside]) button`);
          if (!el) return false;
          document.querySelectorAll("[data-dpick]").forEach((x) => x.removeAttribute("data-dpick"));
          el.setAttribute("data-dpick", "1");
          return true;
        }, dd);
        if (ok) {
          await p.locator('[data-dpick="1"]').click();
          await p.waitForTimeout(500);
        }
        st.push([`range pick ${dd}`, await dstate(i)]);
      }
      const picked = g.kind === "range" ? null : await p.evaluate(() => {
        const pop = document.querySelector(".ant-picker-dropdown:not(.ant-picker-dropdown-hidden), .ps-date__popup");
        if (!pop) return null;
        const day = pop.querySelector('td.ant-picker-cell-in-view[title$="-15"] .ant-picker-cell-inner, td[data-day$="-15"]:not([data-outside]) button');
        const month = pop.querySelector('td.ant-picker-cell-in-view[title$="-06"]:not([title$="-06-06"]) .ant-picker-cell-inner, [data-month$="-06"]');
        const el = day || month;
        if (!el) return null;
        // antd keeps closed calendars in the page: drop an earlier field's marker
        document.querySelectorAll("[data-dpick]").forEach((x) => x.removeAttribute("data-dpick"));
        el.setAttribute("data-dpick", "1");
        return day ? "day 15" : "June";
      });
      if (picked) {
        await p.locator('[data-dpick="1"]').click();
        await p.waitForTimeout(500);
      }
      if (g.kind !== "range") st.push(["pick " + picked, await dstate(i)]);
      if ((await dstate(i)).open) {
        await p.keyboard.press("Escape");
        await p.waitForTimeout(300);
      }
      if (g.kind === "field" || g.kind === "range") {
        phase = `d${i}:keys`;
        // the pointer off the calendar: antd previews a hovered day in the field
        await p.mouse.move(1, 1);
        const keys = [];
        await p.locator(`[data-dcmp="${i}"] input`).first().evaluate((e) => e.focus());
        await p.waitForTimeout(200);
        for (const [label, k] of [["enter", "Enter"], ["enter again", "Enter"], ["enter", "Enter"], ["escape", "Escape"]]) {
          await p.keyboard.press(k);
          await p.waitForTimeout(300);
          keys.push([label, await dstate(i)]);
        }
        st.push(["keys", keys]);
        await p.evaluate(() => document.activeElement && document.activeElement.blur());
        await p.waitForTimeout(300);
      }
      st.push(["after", await dstate(i)]);
    } catch (e) {
      st.push(["err", e.message.split("\n")[0].replace(/[0-9.]+ms/, "Nms").slice(0, 80)]);
    }
    out.dateAct.push([i, st]);
  }

  // ---- member search fields (3f): antd AutoComplete or kit AutoComplete ----
  // Each field from a fresh load: geometry; then type "ex" (the fixture answers three fictional
  // members), the list (texts, offset and width against the field), ArrowDown twice + Enter (what
  // the field shows, overlays still open); a fresh load again: type "ex", pick the 2nd option by
  // mouse; then Escape twice (text, list, overlays after each).
  phase = "msearch";
  out.ms = [];
  const MS = ".ant-select-auto-complete, .ps-autocomplete";
  const markMs = () => p.evaluate((MS) => {
    let i = 0;
    for (const el of document.querySelectorAll(MS)) el.setAttribute("data-mcmp", String(i++));
    return i;
  }, MS);
  const msState = (i) => p.evaluate((i) => {
    const r = document.querySelector(`[data-mcmp="${i}"]`);
    if (!r) return "gone";
    const input = r.querySelector("input");
    const vis = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden").length;
    const opts = [...document.querySelectorAll(".ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option, .ps-autocomplete__option")];
    const pop = document.querySelector(".ant-select-dropdown:not(.ant-select-dropdown-hidden), .ps-autocomplete__popup");
    const fr = r.getBoundingClientRect();
    const pr = pop && opts.length ? pop.getBoundingClientRect() : null;
    return {
      value: input ? input.value : null,
      focused: document.activeElement === input,
      options: opts.slice(0, 5).map((o) => o.textContent.replace(/\s+/g, " ").trim().slice(0, 40)),
      list: pr ? { dx: Math.round(pr.left - fr.left), below: Math.round(pr.top - fr.bottom), w: Math.round(pr.width - fr.width), h: Math.round(pr.height),
        rows: opts.slice(0, 5).map((o) => Math.round(o.getBoundingClientRect().height)) } : null,
      overlays: vis(".ps-drawer, .ps-modal, .ant-drawer-content, .ant-modal-content"),
    };
  }, i);
  const msGeo = (i) => p.evaluate((i) => {
    const r = document.querySelector(`[data-mcmp="${i}"]`);
    // a field below the fold (Case Details' Related Member(s)) is brought into view first
    r.scrollIntoView({ block: "center" });
    const input = r.querySelector("input");
    const box = input.closest(".ant-input-affix-wrapper, .ps-input-affix") || input;
    const b = box.getBoundingClientRect();
    const ir = input.getBoundingClientRect();
    const cs = getComputedStyle(box);
    const is = getComputedStyle(input);
    const hit = document.elementFromPoint(ir.x + ir.width / 2, ir.y + ir.height / 2);
    return {
      w: Math.round(b.width), h: Math.round(b.height), textStart: Math.round(ir.left - b.left),
      border: `${cs.borderTopWidth} ${cs.borderTopColor}`, radius: cs.borderTopLeftRadius, bg: cs.backgroundColor,
      font: `${is.fontSize} ${is.fontFamily.split(",")[0]}`, color: is.color, placeholder: input.placeholder, disabled: input.disabled,
      covered: !(hit && (hit === input || box.contains(hit))),
    };
  }, i);
  const msn = await markMs();
  for (let i = 0; i < msn; i++) {
    const st = [];
    try {
      if (i > 0 || out.act.length || (out.dateAct || []).length) {
        await loadPage();
        await runPre(false);
        await markMs();
      }
      const g = await msGeo(i);
      out.ms.push(["geo", i, g]);
      if (g.covered || g.disabled) {
        out.ms.push(["act", i, g.covered ? "covered" : "disabled"]);
        continue;
      }
      const inp = p.locator(`[data-mcmp="${i}"] input`);
      await inp.click();
      await p.keyboard.type("ex");
      await p.waitForTimeout(900);
      st.push(["typed", await msState(i)]);
      await p.keyboard.press("ArrowDown");
      await p.keyboard.press("ArrowDown");
      await p.waitForTimeout(200);
      await p.keyboard.press("Enter");
      await p.waitForTimeout(900);
      st.push(["enter", await msState(i)]);
      await loadPage();
      await runPre(false);
      await markMs();
      await p.locator(`[data-mcmp="${i}"] input`).click();
      await p.keyboard.type("ex");
      await p.waitForTimeout(900);
      const second = p.locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option, .ps-autocomplete__option").nth(1);
      if (await second.count()) {
        await second.click();
        await p.waitForTimeout(900);
      }
      st.push(["mouse", await msState(i)]);
      for (let k = 0; k < 2; k++) {
        await p.keyboard.press("Escape");
        await p.waitForTimeout(400);
        st.push([`esc${k + 1}`, await msState(i)]);
      }
    } catch (e) {
      st.push(["err", e.message.split("\n")[0].replace(/[0-9.]+ms/, "Nms").slice(0, 80)]);
    }
    out.ms.push(["act", i, st]);
  }

  // ---- uploads (3g): antd Upload / Dragger or the kit's ----
  // Each upload from a fresh load: the trigger and drop area (box, border, radius, background,
  // padding), the hidden input (accept, multiple, disabled) and the listed files (names, row
  // height); then fictional files set on the input (one PDF, and for a multiple input a second
  // file the call site may refuse), the list and the open overlays after 800 ms. What was sent goes
  // to `reqs` (the route records it and answers from the fixtures, or aborts).
  phase = "upload";
  out.up = [];
  const UP = ".ant-upload-wrapper, .ps-upload-wrapper";
  const markUp = () => p.evaluate((UP) => {
    let i = 0;
    for (const el of document.querySelectorAll(UP)) el.setAttribute("data-ucmp", String(i++));
    return i;
  }, UP);
  const upState = (i) => p.evaluate((i) => {
    const w = document.querySelector(`[data-ucmp="${i}"]`);
    if (!w) return "gone";
    const input = w.querySelector('input[type="file"]');
    const zone = w.querySelector(".ant-upload-drag, .ps-upload-drag") || w.querySelector(".ant-upload-select, .ps-upload-select");
    const rows = [...w.querySelectorAll(".ant-upload-list-item, .ps-upload-list__item")];
    const vis = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden").length;
    const zr = zone ? zone.getBoundingClientRect() : null;
    // the drop area's content box (the call site's hint) and the outer wrapper, against the zone
    const inner = w.querySelector(".ant-upload-drag-container, .ps-upload-drag-container");
    const rel = (el) => {
      if (!el || !zr) return null;
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x - zr.x), y: Math.round(r.y - zr.y), w: Math.round(r.width), h: Math.round(r.height) };
    };
    const ws = getComputedStyle(w);
    const zs = zone ? getComputedStyle(zone) : null;
    return {
      zone: zr ? { w: Math.round(zr.width), h: Math.round(zr.height), border: `${zs.borderTopWidth} ${zs.borderTopStyle} ${zs.borderTopColor}`, radius: zs.borderTopLeftRadius, bg: zs.backgroundColor, pad: zs.padding } : null,
      inner: rel(inner),
      wrap: { ...rel(w), pad: ws.padding, border: `${ws.borderTopWidth} ${ws.borderTopStyle}`, radius: ws.borderTopLeftRadius, bg: ws.backgroundColor },
      input: input ? { accept: input.getAttribute("accept"), multiple: input.multiple, disabled: input.disabled } : null,
      rows: rows.map((r) => [r.textContent.replace(/\s+/g, " ").trim().slice(0, 40), Math.round(r.getBoundingClientRect().height)]),
      text: w.closest(".ps-drawer, .ant-drawer-content, body").innerText.match(/[\w.-]+\.(pdf|png|exe)/g) || [],
      overlays: vis(".ps-drawer, .ps-modal, .ant-drawer-content, .ant-modal-content"),
    };
  }, i);
  const upn = await markUp();
  for (let i = 0; i < upn; i++) {
    const st = [];
    try {
      if (i > 0 || out.act.length || (out.dateAct || []).length || (out.ms || []).length) {
        await loadPage();
        await runPre(false);
        await markUp();
      }
      await p.evaluate((i) => document.querySelector(`[data-ucmp="${i}"]`).scrollIntoView({ block: "center" }), i);
      st.push(["load", await upState(i)]);
      const input = p.locator(`[data-ucmp="${i}"] input[type="file"]`);
      if (await input.isDisabled()) {
        st.push(["choose", "disabled"]);
      } else {
        const multiple = await input.evaluate((el) => el.multiple);
        const files = [{ name: "example.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 example") }];
        if (multiple) files.push({ name: "example.exe", mimeType: "application/x-msdownload", buffer: Buffer.from("MZ") });
        await input.setInputFiles(files);
        await p.waitForTimeout(800);
        st.push(["choose", await upState(i)]);
      }
    } catch (e) {
      st.push(["err", e.message.split("\n")[0].replace(/[0-9.]+ms/, "Nms").slice(0, 80)]);
    }
    // an image upload (3g-2): a real 320x180 PNG drawn in the page, from fresh loads. A crop dialog
    // (antd-img-crop) is recorded, then OK by a real click (what is uploaded goes to `reqs`), and
    // from another fresh load Cancel (nothing may be sent)
    try {
      const accept = await p.evaluate((i) => document.querySelector(`[data-ucmp="${i}"] input[type="file"]`)?.getAttribute("accept") || "", i);
      const enabled = await p.evaluate((i) => !document.querySelector(`[data-ucmp="${i}"] input[type="file"]`)?.disabled, i);
      if (/image/.test(accept) && enabled) {
        const png = Buffer.from(
          await p.evaluate(() => {
            const c = document.createElement("canvas");
            c.width = 320;
            c.height = 180;
            const x = c.getContext("2d");
            x.fillStyle = "#1b5bb8";
            x.fillRect(0, 0, 320, 180);
            x.fillStyle = "#fdf2df";
            x.fillRect(40, 30, 120, 90);
            return c.toDataURL("image/png").split(",")[1];
          }),
          "base64",
        );
        const crop = () => p.evaluate(() => {
          const m = [...document.querySelectorAll(".img-crop-modal .ant-modal-content")].find((e) => e.getClientRects().length);
          if (!m) return null;
          const r = m.getBoundingClientRect();
          const ok = [...m.querySelectorAll("button")].find((b) => /^OK$/i.test(b.innerText.trim()));
          const okr = ok && ok.getBoundingClientRect();
          // the element at the OK button's centre is the button (the dialog is on top and clickable)
          const hit = okr && document.elementFromPoint(okr.x + okr.width / 2, okr.y + okr.height / 2);
          return { title: m.querySelector(".ant-modal-title")?.innerText, w: Math.round(r.width), okOnTop: !!(ok && ok.contains(hit)), buttons: [...m.querySelectorAll("button")].map((b) => b.innerText.trim()).filter(Boolean), img: !!m.querySelector("img") };
        });
        const clickIn = async (label) => {
          const b = p.locator(".img-crop-modal .ant-modal-content button", { hasText: new RegExp(`^${label}$`, "i") }).first();
          const bb = await b.boundingBox();
          await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
        };
        for (const action of ["OK", "Cancel"]) {
          phase = "upload";
          await loadPage();
          await runPre(false);
          await markUp();
          await p.evaluate((i) => document.querySelector(`[data-ucmp="${i}"]`).scrollIntoView({ block: "center" }), i);
          await p.locator(`[data-ucmp="${i}"] input[type="file"]`).setInputFiles([{ name: "example-image.png", mimeType: "image/png", buffer: png }]);
          await p.waitForTimeout(1200);
          const dlg = await crop();
          if (!dlg) {
            st.push([`png:${action}`, { crop: null, after: await upState(i) }]);
            break;
          }
          phase = `upload:${action}`;
          await clickIn(action);
          await p.waitForTimeout(1500);
          st.push([`png:${action}`, { crop: dlg, open: await crop(), after: await upState(i) }]);
        }
      }
    } catch (e) {
      st.push(["png-err", e.message.split("\n")[0].replace(/[0-9.]+ms/, "Nms").slice(0, 80)]);
    }
    out.up.push([i, st]);
  }

  }
  // 4b: every table (antd Table or the kit's), from a fresh load after the steps. Behaviour
  // ("tables"): the header texts, the row count, the first rows' cell texts, checkboxes, then by
  // real mouse clicks: the first sortable header twice (rows and aria-sort after each), the first
  // row's checkbox (checked count), a cell of the second row (what it opens is in `reqs`), and
  // each column filter's values (opened, read, closed by Escape). Look ("tableLook", an approved
  // visual change reads DIFF): header and row heights, font, the first cells' padding and colours.
  phase = "table";
  out.tables = [];
  out.tableLook = [];
  try {
    await loadPage();
    await runPre(false);
    await p.waitForTimeout(500);
    const TW = ".ant-table-wrapper, .ps-table-wrapper";
    const count = await p.evaluate((TW) => {
      const ws = [...document.querySelectorAll(TW)].filter((w) => !w.parentElement.closest(".ant-table-wrapper, .ps-table-wrapper") && w.getClientRects().length);
      document.querySelectorAll("[data-tcmp4]").forEach((el) => el.removeAttribute("data-tcmp4"));
      ws.forEach((w, i) => w.setAttribute("data-tcmp4", String(i)));
      return ws.length;
    }, TW);
    const state = (i) => p.evaluate((i) => {
      const w = document.querySelector(`[data-tcmp4="${i}"]`);
      if (!w) return null;
      const own = (el) => el.closest(".ant-table-wrapper, .ps-table-wrapper") === w;
      // rows by class: antd leaves out data-row-key when a row has no key
      const rows = [...w.querySelectorAll("tbody tr.ps-table__row, tbody tr.ant-table-row")].filter(own);
      const data = (tr) => [...tr.children].filter((td) => !td.querySelector("input[type=checkbox], input[type=radio]") && !td.querySelector("button[aria-label='Expand row'], button[aria-label='Collapse row']"));
      const ths = [...w.querySelectorAll("thead th")].filter(own);
      const text = (el) => (el.innerText || "").replace(/\s+/g, " ").trim();
      return {
        heads: ths.map(text).filter(Boolean),
        sorted: ths.filter((th) => th.getAttribute("aria-sort")).map((th) => `${text(th)}:${th.getAttribute("aria-sort")}`),
        rows: rows.length,
        first: rows.slice(0, 3).map((tr) => data(tr).map(text)),
        boxes: rows.filter((tr) => tr.querySelector("input[type=checkbox], input[type=radio]")).length,
        checked: rows.filter((tr) => tr.querySelector("input:checked")).length,
        headBox: !!ths.find((th) => th.querySelector("input[type=checkbox]")),
        filters: ths.filter((th) => th.querySelector(".ant-table-filter-trigger, .ps-table__filter-trigger")).map(text),
        empty: text([...w.querySelectorAll(".ant-table-placeholder, .ps-table__placeholder")].filter(own)[0] || document.createElement("i")),
      };
    }, i);
    const clickEl = async (css) => {
      const loc = typeof css === "string" ? p.locator(css).first() : css;
      await loc.scrollIntoViewIfNeeded();
      const b = await loc.boundingBox();
      if (!b) return false;
      await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
      await p.waitForTimeout(500);
      return true;
    };
    for (let i = 0; i < count; i++) {
      const T = `[data-tcmp4="${i}"]`;
      const st = [["load", await state(i)]];
      out.tableLook.push([i, await p.evaluate((i) => {
        const w = document.querySelector(`[data-tcmp4="${i}"]`);
        const R = Math.round;
        const tr = w.querySelector("tbody tr.ps-table__row, tbody tr.ant-table-row");
        const th = [...w.querySelectorAll("thead th")].find((x) => (x.innerText || "").trim());
        const td = tr && [...tr.children].find((x) => (x.innerText || "").trim());
        const cs = (el) => el && getComputedStyle(el);
        return {
          headH: th && R(th.getBoundingClientRect().height),
          rowH: tr && R(tr.getBoundingClientRect().height),
          font: td && `${cs(td).fontSize} ${cs(td).fontFamily.split(",")[0]}`,
          pad: td && `${cs(td).paddingTop} ${cs(td).paddingLeft}`,
          headBg: th && cs(th).backgroundColor,
          rowBg: td && cs(td).backgroundColor,
          width: R(w.getBoundingClientRect().width),
        };
      }, i)]);
      try {
        // sort: the first sortable header, twice
        const sortable = `${T} thead th.ant-table-column-has-sorters, ${T} thead th.ps-table__th--sortable`;
        if (await p.locator(sortable).count()) {
          for (const k of ["sort1", "sort2"]) {
            await clickEl(sortable);
            st.push([k, await state(i)]);
          }
        }
        // select: the first row's checkbox
        const box = `${T} tbody tr.ps-table__row input[type=checkbox], ${T} tbody tr.ant-table-row input[type=checkbox], ${T} tbody tr.ps-table__row input[type=radio], ${T} tbody tr.ant-table-row input[type=radio]`;
        if (await p.locator(box).count()) {
          phase = "table:select";
          await clickEl(box);
          st.push(["select", await state(i)]);
        }
        // a cell of the second row (a row click may open a drawer or navigate: shown in reqs)
        // the second data row by index, not :nth-child (antd's hidden measure row is tbody's first child)
        const dataRows = p.locator(`${T} tbody tr.ps-table__row, ${T} tbody tr.ant-table-row`);
        if (await dataRows.count() > 1) {
          phase = "table:rowclick";
          await clickEl(dataRows.nth(1).locator("td:last-child"));
          st.push(["rowclick", { url: await p.evaluate(() => window.location.search), loc: await p.evaluate(() => window.__loc || null), drawers: await p.locator(".ps-drawer, .ant-drawer-open").count() }]);
          await p.keyboard.press("Escape");
          await p.waitForTimeout(300);
        }
        // filters: each trigger opened, its values read, closed with Escape
        // visible triggers only (antd's sticky header can hold a hidden copy)
        const triggers = await p.evaluate((T) => {
          const all = [...document.querySelectorAll(`${T} .ant-table-filter-trigger, ${T} .ps-table__filter-trigger`)].filter((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
          }).filter((el, k, arr) => {
            // one per column (antd's sticky header keeps a measuring copy of the header row)
            const name = (el.closest("th")?.innerText || "").trim();
            if (!name || el.closest('[aria-hidden="true"]')) return false;
            return arr.findIndex((o) => (o.closest("th")?.innerText || "").trim() === name) === k;
          });
          document.querySelectorAll("[data-tf4]").forEach((el) => el.removeAttribute("data-tf4"));
          all.forEach((el, f) => el.setAttribute("data-tf4", String(f)));
          return all.length;
        }, T);
        for (let f = 0; f < triggers; f++) {
          phase = "table:filter";
          await clickEl(`[data-tf4="${f}"]`);
          const values = await p.evaluate(() =>
            [...document.querySelectorAll(".ant-table-filter-dropdown .ant-dropdown-menu-item, .ps-table-filter__item")]
              .filter((el) => el.getClientRects().length)
              .map((el) => el.innerText.trim()),
          );
          st.push([`filter${f}`, values]);
          await p.keyboard.press("Escape");
          await p.waitForTimeout(300);
        }
        // the first filter applied: its first value, then OK (rows after)
        if (triggers) {
          phase = "table:filter-ok";
          await clickEl('[data-tf4="0"]');
          const item = ".ant-table-filter-dropdown .ant-dropdown-menu-item, .ps-table-filter__item";
          const first = p.locator(item).filter({ visible: true }).first();
          const fb = await first.boundingBox();
          await p.mouse.click(fb.x + fb.width / 2, fb.y + fb.height / 2);
          await p.waitForTimeout(300);
          const ok = p.locator(".ant-table-filter-dropdown button, .ps-table-filter button").filter({ hasText: /^OK$/ }).filter({ visible: true }).first();
          const ob = await ok.boundingBox();
          await p.mouse.click(ob.x + ob.width / 2, ob.y + ob.height / 2);
          await p.waitForTimeout(500);
          st.push(["filterOk", await state(i)]);
        }
      } catch (e) {
        st.push(["err", e.message.split("\n")[0].replace(/[0-9.]+ms/, "Nms").slice(0, 80)]);
      }
      out.tables.push([i, st]);
    }
  } catch (e) {
    out.tables.push(["err", e.message.split("\n")[0].slice(0, 80)]);
  }

  // 4b-2b: the table driven in depth, from a fresh load after the steps (the first table with rows,
  // else the first table). Behaviour ("deep", compared): every sortable header (up to 6) clicked
  // three times (ascending, descending, cleared: the first rows after each); every column filter
  // opened, its first value picked, OK (rows), opened again, Reset, then Escape (rows after each);
  // the select-all box (checked rows, the page's "selected" texts) and once more to clear; the
  // smallest page size, then the next page (rows, the pager's total); the ROWACT buttons of the
  // first row (the overlays they open), each closed with Escape; a plain data cell of the second row
  // (the router location and the overlays); the scroll container scrolled right and to the bottom
  // (the header against the body, the last row against the container); in infinite mode, the
  // footer text and the rows after each scroll to the bottom. Accessibility ("a11y", compared, read
  // before reporting a difference): the table's roles and headers, aria-sort, row checkbox and
  // pager labels, the selection bar, and what real Tab presses reach; "axe": axe-core's WCAG 2.x
  // A/AA violations inside the table's host (rule id, impact, node count).
  phase = "deep";
  out.deep = [];
  out.a11y = null;
  out.axe = null;
  try {
    await loadPage();
    await runPre(false);
    await p.waitForTimeout(500);
    const ok = await p.evaluate(() => {
      const TW = ".ant-table-wrapper, .ps-table-wrapper";
      const ws = [...document.querySelectorAll(TW)].filter((w) => !w.parentElement.closest(TW) && w.getClientRects().length);
      document.querySelectorAll("[data-tdeep]").forEach((el) => el.removeAttribute("data-tdeep"));
      const w = ws.find((x) => x.querySelector("tbody tr.ps-table__row, tbody tr.ant-table-row")) || ws[0];
      if (!w) return false;
      w.setAttribute("data-tdeep", "1");
      // the MyTable host (its pager sits beside the table)
      const host = w.closest(".common-table") || w.parentElement;
      host.setAttribute("data-tdeep-host", "1");
      return true;
    });
    if (!ok) throw new Error("no table");
    // pager geometry: where the grid's footer sits, and why (header inside or outside the scroller)
    out.pagerGeo = await p.evaluate(() => {
      const TW = ".ant-table-wrapper, .ps-table-wrapper";
      const ws = [...document.querySelectorAll(TW)].filter((w) => !w.parentElement.closest(TW) && w.getClientRects().length);
      const w = ws.find((x) => x.querySelector("tbody tr.ps-table__row, tbody tr.ant-table-row")) || ws[0];
      if (!w) return null;
      const R = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)]; };
      const scroller = w.querySelector(".ant-table-body") || [...w.querySelectorAll("*")].find((el) => el.style && el.style.maxHeight);
      const head = w.querySelector(".ant-table-header") || w.querySelector("thead");
      const rows = [...w.querySelectorAll("tbody tr.ps-table__row, tbody tr.ant-table-row")];
      const foot = w.parentElement.querySelector(".tbl-footer") || document.querySelector(".tbl-footer");
      const fr = foot && foot.getBoundingClientRect();
      const wr = w.getBoundingClientRect();
      return {
        wrapper: R(w), header: R(head), scroller: R(scroller), scrollerMax: scroller ? getComputedStyle(scroller).maxHeight : null,
        scrollerScroll: scroller ? [scroller.scrollHeight, scroller.clientHeight] : null,
        rows: rows.length, rowH: rows.slice(0, 2).map((r) => Math.round(r.getBoundingClientRect().height)),
        footer: R(foot), gapTableToFooter: fr ? Math.round(fr.top - wr.bottom) : null,
        viewport: window.innerHeight, docHeight: document.scrollingElement.scrollHeight,
        footerBelowFold: fr ? Math.round(fr.bottom - window.innerHeight) : null,
      };
    });
    const T = '[data-tdeep="1"]';
    const H = '[data-tdeep-host="1"]';
    const D = (k, v) => out.deep.push([k, v]);
    const rows = () => p.evaluate((T) => {
      const w = document.querySelector(T);
      const own = (el) => el.closest(".ant-table-wrapper, .ps-table-wrapper") === w;
      const text = (el) => (el.innerText || "").replace(/\s+/g, " ").trim();
      const trs = [...w.querySelectorAll("tbody tr.ps-table__row, tbody tr.ant-table-row")].filter(own);
      const data = (tr) => [...tr.children].filter((td) => !td.querySelector("input[type=checkbox], input[type=radio]")).map(text).filter(Boolean).slice(0, 3).join(" | ");
      return { n: trs.length, first: trs.slice(0, 3).map(data), last: trs.length ? data(trs[trs.length - 1]) : null, checked: trs.filter((tr) => tr.querySelector("input:checked")).length };
    }, T);
    const overlays = () => p.evaluate(() => {
      const vis = (e) => { const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return b.width > 0 && b.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && cs.opacity !== "0"; };
      const sel = ".ps-drawer, .ant-drawer-open .ant-drawer-content, .ps-modal, .ps-dialog, .ant-modal-content, [role=dialog], [role=alertdialog], [role=menu], .ant-dropdown:not(.ant-dropdown-hidden), .ps-dropdown__menu, .ant-popover:not(.ant-popover-hidden), .ps-popover, .ps-popconfirm";
      const all = [...document.querySelectorAll(sel)].filter(vis).filter((e) => !e.closest(".ant-table-filter-dropdown, .ps-table-filter"));
      // outermost only
      const top = all.filter((e) => !all.some((o) => o !== e && o.contains(e)));
      return top.map((e) => (e.innerText || "").replace(/\s+/g, " ").trim().slice(0, 40));
    });
    const clickAt = async (loc) => {
      await loc.scrollIntoViewIfNeeded().catch(() => {});
      const b = await loc.boundingBox();
      if (!b) return false;
      await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
      await p.waitForTimeout(450);
      return true;
    };
    D("load", await rows());
    // sorting: each sortable header, three clicks
    const sortable = `${T} thead th.ant-table-column-has-sorters, ${T} thead th.ps-table__th--sortable`;
    const ns = await p.evaluate((css) => {
      const ths = [...document.querySelectorAll(css)].filter((th) => th.getClientRects().length && !th.closest('[aria-hidden="true"]'));
      document.querySelectorAll("[data-tsort]").forEach((el) => el.removeAttribute("data-tsort"));
      const seen = new Set();
      let k = 0;
      for (const th of ths) {
        const name = (th.innerText || "").trim();
        if (seen.has(name)) continue;
        seen.add(name);
        th.setAttribute("data-tsort", String(k++));
      }
      return k;
    }, sortable);
    for (let k = 0; k < Math.min(ns, 6); k++) {
      phase = "deep:sort";
      const th = p.locator(`[data-tsort="${k}"]`);
      const name = ((await th.innerText().catch(() => "")) || "").replace(/\s+/g, " ").trim();
      for (const step of ["asc", "desc", "clear"]) {
        // on the title's own text (the header's centre can hold a help icon that stops the click,
        // e.g. the ledger's FinanceInfoIcon, and lies elsewhere on each side)
        await th.scrollIntoViewIfNeeded().catch(() => {});
        const pt = await th.evaluate((el) => {
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
          const t = walker.nextNode();
          const r = t ? (() => { const g = document.createRange(); g.selectNodeContents(t); return g.getBoundingClientRect(); })() : el.getBoundingClientRect();
          return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        });
        await p.mouse.click(pt.x, pt.y);
        await p.waitForTimeout(450);
        D(`sort:${name}:${step}`, { aria: await th.getAttribute("aria-sort"), ...(await rows()) });
      }
    }
    // filters: each one picked, OK, then Reset and Escape
    const nf = await p.evaluate((T) => {
      const all = [...document.querySelectorAll(`${T} .ant-table-filter-trigger, ${T} .ps-table__filter-trigger`)].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden" && !el.closest('[aria-hidden="true"]');
      });
      const names = [];
      document.querySelectorAll("[data-tfd]").forEach((el) => el.removeAttribute("data-tfd"));
      for (const el of all) {
        const name = (el.closest("th")?.innerText || "").trim();
        if (names.includes(name)) continue;
        el.setAttribute("data-tfd", String(names.length));
        names.push(name);
      }
      return names.length;
    }, T);
    const ITEM = ".ant-table-filter-dropdown .ant-dropdown-menu-item, .ps-table-filter__item";
    const FBTN = (re) => p.locator(".ant-table-filter-dropdown button, .ps-table-filter button").filter({ hasText: re }).filter({ visible: true }).first();
    for (let f = 0; f < nf; f++) {
      phase = "deep:filter";
      const trig = p.locator(`[data-tfd="${f}"]`);
      const name = ((await trig.evaluate((el) => el.closest("th")?.innerText || "").catch(() => "")) || "").replace(/\s+/g, " ").trim();
      try {
        await clickAt(trig);
        const items = p.locator(ITEM).filter({ visible: true });
        let values = await items.allInnerTexts();
        // a custom filterDropdown (e.g. a checkbox group that confirms on change): its first label
        const custom = p.locator(".ant-table-filter-dropdown label, .ps-table-filter label").filter({ visible: true });
        const isCustom = !values.length && (await custom.count()) > 0;
        if (isCustom) {
          values = await custom.allInnerTexts();
          await clickAt(custom.first());
        } else {
          if (values.length) await clickAt(items.first());
          await clickAt(FBTN(/^OK$/));
        }
        D(`filter:${name}:ok`, { values: values.map((v) => v.trim()), ...(await rows()), active: await trig.evaluate((el) => /active/.test(el.className)) });
        if (f === 0 && SHOTS) await p.screenshot({ path: path.join(runDir, `${side.label}-${screen}-filtered.png`), fullPage: true, timeout: 20000 }).catch((e) => console.log(`  shot ${side.label}-${screen}-filtered: ${e.message.split("\n")[0]}`));
        await clickAt(trig);
        await clickAt(FBTN(/^Reset$/));
        D(`filter:${name}:reset`, await rows());
        await p.keyboard.press("Escape");
        await p.waitForTimeout(450);
        D(`filter:${name}:closed`, { ...(await rows()), active: await trig.evaluate((el) => /active/.test(el.className)), open: await p.locator(ITEM).filter({ visible: true }).count() });
      } catch (e) {
        D(`filter:${name}:err`, e.message.split("\n")[0].replace(/[0-9.]+ms/, "Nms").slice(0, 80));
        await p.keyboard.press("Escape");
      }
    }
    // select-all, the page's "selected" texts, then clear
    const all = p.locator(`${T} thead input[type=checkbox]`).first();
    if (await all.count()) {
      phase = "deep:selectall";
      const selTexts = () => p.evaluate(() => (document.getElementById("hw").innerText || "").split("\n").map((l) => l.trim()).filter((l) => /selected/i.test(l)).slice(0, 4));
      await clickAt(all);
      D("selectall", { ...(await rows()), head: await all.isChecked(), texts: await selTexts(), bar: await p.evaluate(() => [...document.querySelectorAll(".ps-table-selection-bar")].map((b) => b.getAttribute("aria-label"))) });
      if (SHOTS) await p.screenshot({ path: path.join(runDir, `${side.label}-${screen}-selected.png`), fullPage: true, timeout: 20000 }).catch((e) => console.log(`  shot ${side.label}-${screen}-selected: ${e.message.split("\n")[0]}`));
      await clickAt(all);
      D("selectall:clear", { ...(await rows()), head: await all.isChecked(), texts: await selTexts() });
    }
    // pagination: the smallest page size, then the next page
    const pager = p.locator(`${H} .ps-pagination, ${H} .ant-pagination`).first();
    if (await pager.count()) {
      phase = "deep:page";
      const total = () => pager.locator(".ps-pagination__total, .ant-pagination-total-text").first().innerText().catch(() => null);
      D("page:load", { total: await total() });
      const size = pager.locator(".ps-pagination__size-changer, .ant-pagination-options-size-changer").first();
      if (await size.count()) {
        await clickAt(size);
        const opts = p.locator(SEL.option).filter({ visible: true });
        const texts = (await opts.allInnerTexts()).map((t) => t.trim());
        // never "All" (the known NaN page size)
        if (texts.length && !/NaN|All/.test(texts[0])) await clickAt(opts.first());
        else await p.keyboard.press("Escape");
        D("page:size", { options: texts, total: await total(), ...(await rows()) });
      }
      const next = pager.locator(".ps-pagination__next, .ant-pagination-next").first();
      if (await next.count()) {
        await clickAt(next);
        D("page:next", { total: await total(), ...(await rows()) });
      }
    }
    // row actions (ROWACT): click, record the overlays, Escape
    for (const a of ROWACT[screen] || ROWACT[screen.split("+")[0]] || []) {
      phase = "deep:rowact";
      try {
        await loadPage();
        await runPre(false);
        await p.waitForTimeout(400);
        await p.evaluate(() => {
          const TW = ".ant-table-wrapper, .ps-table-wrapper";
          const w = [...document.querySelectorAll(TW)].find((x) => x.querySelector("tbody tr.ps-table__row, tbody tr.ant-table-row"));
          if (w) w.setAttribute("data-tdeep", "1");
        });
        const row = p.locator(`${T} tbody tr.ps-table__row, ${T} tbody tr.ant-table-row`).first();
        const el = a.startsWith("text:") ? row.getByText(a.slice(5), { exact: true }).first() : row.locator(a.slice(4)).first();
        await clickAt(el);
        await p.waitForTimeout(500);
        D(`rowact:${a}`, { overlays: await overlays(), loc: await p.evaluate(() => window.__loc || null) });
        await p.keyboard.press("Escape");
        await p.waitForTimeout(400);
        D(`rowact:${a}:esc`, { overlays: await overlays() });
      } catch (e) {
        D(`rowact:${a}:err`, e.message.split("\n")[0].replace(/[0-9.]+ms/, "Nms").slice(0, 80));
      }
    }
    // a plain data cell of the second row (no button, link, input or switch inside)
    phase = "deep:rowclick";
    await loadPage();
    await runPre(false);
    await p.waitForTimeout(400);
    await p.evaluate(() => {
      const TW = ".ant-table-wrapper, .ps-table-wrapper";
      const ws = [...document.querySelectorAll(TW)].filter((w) => !w.parentElement.closest(TW) && w.getClientRects().length);
      const w = ws.find((x) => x.querySelector("tbody tr.ps-table__row, tbody tr.ant-table-row")) || ws[0];
      if (w) w.setAttribute("data-tdeep", "1");
      const host = w && (w.closest(".common-table") || w.parentElement);
      if (host) host.setAttribute("data-tdeep-host", "1");
      document.querySelectorAll("[data-tcell]").forEach((el) => el.removeAttribute("data-tcell"));
      const tr = w && w.querySelectorAll("tbody tr.ps-table__row, tbody tr.ant-table-row")[1];
      const td = tr && [...tr.children].find((c) => (c.innerText || "").trim() && !c.querySelector("button, a, input, [role=button], [role=switch], .ant-switch, .ps-switch"));
      if (td) td.setAttribute("data-tcell", "1");
    });
    if (await p.locator('[data-tcell="1"]').count()) {
      const locBefore = await p.evaluate(() => window.__loc || null);
      await clickAt(p.locator('[data-tcell="1"]'));
      await p.waitForTimeout(500);
      D("rowclick", { moved: JSON.stringify(locBefore) !== JSON.stringify(await p.evaluate(() => window.__loc || null)), loc: await p.evaluate(() => window.__loc || null), overlays: await overlays() });
      await p.keyboard.press("Escape");
      await p.waitForTimeout(400);
    }
    // an expandable row: open the first, then close it
    const exp = p.locator(`${T} tbody tr.ps-table__row button[aria-label='Expand row'], ${T} tbody tr.ant-table-row .ant-table-row-expand-icon`).first();
    if (await exp.count()) {
      phase = "deep:expand";
      const expanded = () => p.evaluate((T) => [...document.querySelector(T).querySelectorAll("tr.ant-table-expanded-row, tr.ps-table__expanded-row")].filter((tr) => tr.getClientRects().length && getComputedStyle(tr).display !== "none").map((tr) => (tr.innerText || "").replace(/\s+/g, " ").trim().slice(0, 60)), T);
      await clickAt(exp);
      D("expand:open", await expanded());
      await clickAt(p.locator(`${T} tbody tr.ps-table__row button[aria-label='Collapse row'], ${T} tbody tr.ant-table-row .ant-table-row-expand-icon-expanded`).first());
      D("expand:close", await expanded());
    }
    // scrolling: right, then to the bottom
    phase = "deep:scroll";
    const geo = () => p.evaluate((T) => {
      const w = document.querySelector(T);
      const R = Math.round;
      const sc = w.querySelector(".ps-table__container") || w.querySelector(".ant-table-body") || w.querySelector(".ant-table-content");
      if (!sc) return null;
      const ths = [...w.querySelectorAll("thead th")].filter((th) => th.getClientRects().length && !th.closest('[aria-hidden="true"]') && (th.innerText || "").trim());
      const tr = w.querySelector("tbody tr.ps-table__row, tbody tr.ant-table-row");
      const tds = tr ? [...tr.children] : [];
      // the header cell and the body cell of the same column, by the header's text order
      const allTh = [...w.querySelectorAll("thead tr:last-child th")].filter((th) => !th.closest('[aria-hidden="true"]') && th.getClientRects().length);
      const k = allTh.indexOf(ths[Math.min(2, ths.length - 1)]);
      const th = allTh[k];
      const td = tds[k];
      const sb = sc.getBoundingClientRect();
      const trs = [...w.querySelectorAll("tbody tr.ps-table__row, tbody tr.ant-table-row")];
      const lastB = trs.length ? trs[trs.length - 1].getBoundingClientRect() : null;
      const thead = w.querySelector("thead");
      return {
        x: sc.scrollWidth > sc.clientWidth + 1, y: sc.scrollHeight > sc.clientHeight + 1,
        left: R(sc.scrollLeft), top: R(sc.scrollTop),
        // header and body column edges (0 = aligned)
        align: th && td ? R(th.getBoundingClientRect().left - td.getBoundingClientRect().left) : null,
        // the header row's top against the scroll area's (0 = the sticky header stays in view)
        headIn: thead && th ? R(th.getBoundingClientRect().top - (w.querySelector(".ant-table-header") || sc).getBoundingClientRect().top) : null,
        lastIn: lastB ? lastB.bottom <= sb.bottom + 1 : null,
        footerBelow: (() => { const f = w.closest(".common-table") && w.closest(".common-table").querySelector(".tbl-footer"); return f && lastB ? R(f.getBoundingClientRect().top - Math.min(lastB.bottom, sb.bottom)) >= 0 : null; })(),
      };
    }, T);
    D("scroll:load", await geo());
    const scrollTo = (left, top) => p.evaluate(([T, left, top]) => {
      const w = document.querySelector(T);
      const sc = w.querySelector(".ps-table__container") || w.querySelector(".ant-table-body") || w.querySelector(".ant-table-content");
      if (left != null) sc.scrollLeft = left;
      if (top != null) sc.scrollTop = top;
      sc.dispatchEvent(new Event("scroll"));
    }, [T, left, top]);
    await scrollTo(240, null);
    await p.waitForTimeout(500);
    D("scroll:right", await geo());
    await scrollTo(0, 100000);
    await p.waitForTimeout(600);
    D("scroll:bottom", { ...(await geo()), rows: (await rows()).n });
    // infinite mode: the footer, and more rows after each scroll to the bottom
    const foot = p.locator(`${H} .tbl-footer`).first();
    if (await p.locator(`${H} .ps-pagination, ${H} .ant-pagination`).count() === 0 && (await foot.count())) {
      phase = "deep:infinite";
      for (let k = 0; k < 3; k++) {
        await scrollTo(null, 100000);
        await p.waitForTimeout(600);
        D(`infinite:${k}`, { footer: (await foot.innerText()).trim(), rows: (await rows()).n, geo: await geo() });
      }
    }

    // accessibility, from a fresh load
    phase = "a11y";
    await loadPage();
    await runPre(false);
    await p.waitForTimeout(400);
    await p.evaluate(() => {
      const TW = ".ant-table-wrapper, .ps-table-wrapper";
      const ws = [...document.querySelectorAll(TW)].filter((w) => !w.parentElement.closest(TW) && w.getClientRects().length);
      const w = ws.find((x) => x.querySelector("tbody tr.ps-table__row, tbody tr.ant-table-row")) || ws[0];
      w.setAttribute("data-tdeep", "1");
      (w.closest(".common-table") || w.parentElement).setAttribute("data-tdeep-host", "1");
    });
    const stat = () => p.evaluate(([T, H]) => {
      const w = document.querySelector(T);
      const host = document.querySelector(H);
      const tables = [...w.querySelectorAll("table")];
      const ths = [...w.querySelectorAll("thead th")].filter((th) => !th.closest('[aria-hidden="true"]') && th.getClientRects().length);
      const role = (el) => el.getAttribute("role") || el.tagName.toLowerCase();
      const label = (el) => el.getAttribute("aria-label") || (el.id && document.querySelector(`label[for="${el.id}"]`)?.innerText) || (el.closest("label")?.innerText || "").trim() || null;
      const boxes = [...w.querySelectorAll("tbody input[type=checkbox], tbody input[type=radio]")];
      const head = w.querySelector("thead input[type=checkbox]");
      const pager = host && host.querySelector(".ps-pagination, .ant-pagination");
      return {
        // visible tables (antd's sticky header is a second table)
        tables: tables.filter((t) => t.getClientRects().length && !t.closest('[aria-hidden="true"]')).map(role),
        heads: ths.length,
        headRoles: [...new Set(ths.map((th) => th.getAttribute("role") || "th"))],
        scope: [...new Set(ths.map((th) => th.getAttribute("scope")))],
        // header content cut off or overlapping (4b-2b, owner check of the finance Doc Type header):
        // per header with a problem, [title, truncated text boxes, controls/icons cut off by an
        // overflow box (by how many px), overlapping control/icon pairs]. Controls/icons are the sorter, the filter
        // trigger and any other icon or checkbox in the header.
        headClip: ths.map((th) => {
          const name = (th.innerText || th.getAttribute("aria-label") || "").trim().split("\n")[0] || "(no text)";
          const GROUP = ".ps-table__sorter, .ant-table-column-sorter, .ps-table__filter-trigger, .ant-table-filter-trigger";
          const vis = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden";
          const parts = [...th.querySelectorAll(GROUP)].concat([...th.querySelectorAll(".anticon, svg, input[type=checkbox], [role=img]")].filter((e) => !e.closest(GROUP) && !e.parentElement.closest(".anticon, svg"))).filter(vis);
          const tag = (e) => `${e.tagName.toLowerCase()}${typeof e.className === "string" && e.className ? "." + e.className.trim().split(/\s+/)[0] : ""}${e.getAttribute("aria-label") ? `[${e.getAttribute("aria-label")}]` : ""}`;
          const px = (n) => Math.round(n * 10) / 10;
          // a checkbox's own input and its drawn box share one control: one part per control
          const own = (e) => e.closest("label, .ps-checkbox, .ant-checkbox-wrapper") || e;
          const cut = [];
          parts.forEach((e) => {
            const r = e.getBoundingClientRect();
            for (let a = e.parentElement; a && a !== th.parentElement; a = a.parentElement) {
              if (getComputedStyle(a).overflowX === "visible") continue;
              const b = a.getBoundingClientRect();
              const by = Math.max(b.left - r.left, r.right - b.right);
              if (by > 0.5) { cut.push(`${tag(e)} cut ${px(by)}px by ${tag(a)}`); return; }
            }
          });
          const trunc = [th, ...th.querySelectorAll("*")].filter((e) => vis(e) && getComputedStyle(e).overflowX !== "visible" && e.scrollWidth > e.clientWidth + 1).map((e) => `${tag(e)} text ${e.scrollWidth}>${e.clientWidth}`);
          const overlap = [];
          for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
            if (parts[i].contains(parts[j]) || parts[j].contains(parts[i]) || own(parts[i]) === own(parts[j])) continue;
            const a = parts[i].getBoundingClientRect(), b = parts[j].getBoundingClientRect();
            const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (w > 0.5 && h > 0.5) overlap.push(`${tag(parts[i])} x ${tag(parts[j])} ${px(w)}px`);
          }
          return trunc.length || cut.length || overlap.length ? [name, trunc, cut, overlap] : null;
        }).filter(Boolean),
        sorters: ths.filter((th) => th.matches(".ant-table-column-has-sorters, .ps-table__th--sortable")).map((th) => [th.getAttribute("tabindex"), th.getAttribute("aria-sort"), th.getAttribute("aria-label")]),
        filters: [...w.querySelectorAll(".ant-table-filter-trigger, .ps-table__filter-trigger")].filter((el) => el.getClientRects().length && !el.closest('[aria-hidden="true"]')).map((el) => [el.getAttribute("role"), el.getAttribute("tabindex"), el.getAttribute("aria-label")]),
        rowBoxes: [boxes.length, [...new Set(boxes.map(label))]],
        headBox: head ? label(head) : null,
        pager: pager ? { role: role(pager), items: [...pager.querySelectorAll("li")].length, current: [...pager.querySelectorAll("[aria-current]")].map((e) => e.getAttribute("aria-current")), buttons: [...pager.querySelectorAll("button")].map((b) => [b.getAttribute("aria-label"), b.getAttribute("tabindex")]) } : null,
        selectionBar: [...document.querySelectorAll(".ps-table-selection-bar")].map((b) => b.getAttribute("aria-label")),
        busy: w.querySelector("[aria-busy]") ? w.querySelector("[aria-busy]").getAttribute("aria-busy") : null,
      };
    }, [T, H]);
    const a11y = { load: await stat() };
    // real Tab presses from the top of the page: what inside the table host takes focus
    await p.evaluate(() => { document.activeElement && document.activeElement.blur && document.activeElement.blur(); window.scrollTo(0, 0); });
    await p.mouse.click(2, 2);
    const reached = {};
    const order = [];
    for (let k = 0; k < 120; k++) {
      await p.keyboard.press("Tab");
      const what = await p.evaluate(([T, H]) => {
        const a = document.activeElement;
        const host = document.querySelector(H);
        if (!a || a === document.body || !host || !host.contains(a)) return null;
        if (a.matches("th")) return `sorter:${(a.innerText || "").trim()}`;
        if (a.closest("thead") && a.matches("input[type=checkbox]")) return "selectall";
        if (a.closest("tbody") && a.matches("input[type=checkbox], input[type=radio]")) return "rowbox";
        if (a.closest(".ant-table-filter-trigger, .ps-table__filter-trigger")) return "filter";
        if (a.closest(".ps-pagination__size-changer, .ant-pagination-options")) return "pagesize";
        if (a.closest(".ps-pagination, .ant-pagination")) return `pager:${(a.innerText || a.getAttribute("aria-label") || "").trim().slice(0, 12)}`;
        if (a.closest("tbody")) return `cell:${a.tagName.toLowerCase()}`;
        return `other:${a.tagName.toLowerCase()}`;
      }, [T, H]);
      if (!what) { if (order.length && k > order.length + 40) break; continue; }
      const kind = what.split(":")[0];
      reached[kind] = (reached[kind] || 0) + 1;
      if (order.length < 14) order.push(what);
      if (reached.pager > 6 || reached.pagesize) {
        // past the pager: stop
        if (what.startsWith("pagesize")) break;
      }
    }
    a11y.tab = { reached, order };
    // the first sorter by keyboard: focus, Enter
    const s0 = p.locator(sortable).first();
    if (await s0.count()) {
      await s0.focus().catch(() => {});
      const focused = await s0.evaluate((el) => document.activeElement === el);
      await p.keyboard.press("Enter");
      await p.waitForTimeout(450);
      a11y.enterSort = { focused, aria: await s0.getAttribute("aria-sort"), first: (await rows()).first[0] };
      a11y.sorted = (await stat()).sorters;
    }
    // the first row box by keyboard: focus, Space
    const b0 = p.locator(`${T} tbody tr.ps-table__row input[type=checkbox], ${T} tbody tr.ant-table-row input[type=checkbox], ${T} tbody tr.ps-table__row input[type=radio], ${T} tbody tr.ant-table-row input[type=radio]`).first();
    if (await b0.count()) {
      await b0.focus();
      await p.keyboard.press("Space");
      await p.waitForTimeout(300);
      a11y.spaceBox = (await rows()).checked;
    }
    out.a11y = a11y;
    // axe-core (already installed, not a dependency of the app) on the table host
    phase = "axe";
    await loadPage();
    await runPre(false);
    await p.waitForTimeout(400);
    await p.addScriptTag({ path: path.join(NM, "axe-core/axe.min.js") });
    out.axe = await p.evaluate(async (detail) => {
      const TW = ".ant-table-wrapper, .ps-table-wrapper";
      const ws = [...document.querySelectorAll(TW)].filter((w) => !w.parentElement.closest(TW) && w.getClientRects().length);
      const w = ws.find((x) => x.querySelector("tbody tr.ps-table__row, tbody tr.ant-table-row")) || ws[0];
      const host = w.closest(".common-table") || w.parentElement;
      const r = await window.axe.run(host, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }, resultTypes: ["violations"] });
      if (detail) {
        window.__axeDetail = r.violations.map((v) => ({
          id: v.id,
          nodes: v.nodes.map((n) => {
            const d = (n.any || []).find((c) => c.data && c.data.contrastRatio != null)?.data || {};
            return { target: n.target.join(" "), html: n.html.slice(0, 160), fg: d.fgColor, bg: d.bgColor, ratio: d.contrastRatio, expected: d.expectedContrastRatio, fontSize: d.fontSize, fontWeight: d.fontWeight };
          }),
        }));
      }
      return r.violations.map((v) => [v.id, v.impact, v.nodes.length]).sort();
    }, AXE_DETAIL);
    if (AXE_DETAIL) out.axeDetail = await p.evaluate(() => window.__axeDetail);
  } catch (e) {
    out.deep.push(["err", `${phase}: ${e.message.split("\n")[0].replace(/[0-9.]+ms/, "Nms").slice(0, 80)}`]);
  }

  out.reqs = reqs;
  out.errs = errs;
  if (SHOTS) await p.screenshot({ path: path.join(runDir, `${side.label}-${screen}.png`), fullPage: true, timeout: 20000 }).catch((e) => console.log(`  shot ${side.label}-${screen}: ${e.message.split("\n")[0]}`));
  await p.close();
  return out;
}

// ---- main --------------------------------------------------------------------------------------
(async () => {
  const before = await prepare("before", BEFORE);
  const after = await prepare("after", AFTER);
  const runDir = path.join(ROOT, "runs", new Date().toISOString().replace(/[:.]/g, "-"));
  fs.mkdirSync(runDir, { recursive: true });
  const { chromium } = require("playwright-core");
  const browser = await chromium.launch(process.env.PS_CHROME_PATH ? { executablePath: process.env.PS_CHROME_PATH } : { channel: "chrome" });
  const all = {};
  const J = JSON.stringify;
  for (const sc of SCREENS) {
    const A = await runScreen(browser, before, sc, runDir);
    const B = await runScreen(browser, after, sc, runDir);
    all[sc] = { before: A, after: B };
    // geometry and act compared without the impl name, so an antd -> kit swap with the same
    // behaviour reads SAME
    // the label (found by a heuristic) is shown but not compared
    const geo = (x) => x.selects.map((g) => g && { ...g, impl: undefined, label: undefined });
    const acts = (x) => x.act.map(([i, , st]) => [i, st]);
    const dgeo = (x) => x.dates.map((g) => g && { ...g, impl: undefined });
    const tgeo = (x) => (x.times || []).map((g) => g && { ...g, impl: undefined });
    const fgeo = (x) => (x.form ? { ...x.form, items: x.form.items.map((g) => ({ ...g, label: undefined })) } : null);
    const parts = { pre: [A.pre, B.pre], selects: [geo(A), geo(B)], act: [acts(A), acts(B)], dates: [dgeo(A), dgeo(B)], dateAct: [A.dateAct, B.dateAct], times: [tgeo(A), tgeo(B)], timeAct: [A.timeAct || [], B.timeAct || []], reshown: [A.reshown || [], B.reshown || []], msearch: [A.ms || [], B.ms || []], upload: [A.up || [], B.up || []], form: [fgeo(A), fgeo(B)], tables: [A.tables || [], B.tables || []], tableLook: [A.tableLook || [], B.tableLook || []], deep: [A.deep || [], B.deep || []], a11y: [A.a11y ? [A.a11y] : [], B.a11y ? [B.a11y] : []], axe: [A.axe || [], B.axe || []], reqs: [A.reqs, B.reqs], errs: [A.errs, B.errs] };
    const line = Object.entries(parts).map(([k, [a, b]]) => `${k} ${J(a) === J(b) ? "SAME" : "DIFF"}`).join("  ");
    const antdDates = (x) => x.dates.filter((g) => g && g.impl === "antd").length;
    const antdTimes = (x) => (x.times || []).filter((g) => g && g.impl === "antd").length;
    // a table part that reads SAME because nothing rendered is no evidence: say so
    const rowsOf = (x) => (x.tables || []).filter(([i]) => i !== "err").map(([, st]) => (st[0] && st[0][1] ? st[0][1].rows : "?"));
    const guard = (x) => (!(x.tables || []).some(([i]) => i !== "err") ? "NO TABLE" : rowsOf(x).every((r) => !r) ? "EMPTY" : `rows ${rowsOf(x).join("/")}`);
    // the deep part counts rows by their class (antd leaves out data-row-key on a row whose key is undefined)
    const deepRows = (x) => { const l = (x.deep || []).find(([k]) => k === "load"); return l ? l[1].n : "-"; };
    console.log(`${sc.padEnd(14)} tables ${(A.tables || []).length}/${(B.tables || []).length} [${guard(A)} | ${guard(B)}]  deep rows ${deepRows(A)} | ${deepRows(B)}`);
    console.log(`${sc.padEnd(14)} selects ${A.selects.length}/${B.selects.length} (antd ${A.selects.filter((g) => g && g.impl === "antd").length}->${B.selects.filter((g) => g && g.impl === "antd").length})  dates ${A.dates.length}/${B.dates.length} (antd ${antdDates(A)}->${antdDates(B)})  times ${(A.times || []).length}/${(B.times || []).length} (antd ${antdTimes(A)}->${antdTimes(B)})  ${line}`);
    for (const [k, [a, b]] of Object.entries(parts)) {
      if (J(a) === J(b)) continue;
      if (k === "form" && a && b) {
        if (J(a.body) !== J(b.body) || J(a.rows) !== J(b.rows) || a.inTd !== b.inTd || a.formH !== b.formH) console.log("   form", J({ formH: a.formH, body: a.body, rows: a.rows, inTd: a.inTd }), "\n     ->", J({ formH: b.formH, body: b.body, rows: b.rows, inTd: b.inTd }));
        for (let i = 0; i < Math.max(a.items.length, b.items.length); i++) if (J(a.items[i]) !== J(b.items[i])) console.log(`   form[${i}] ${(A.form.items[i] || B.form.items[i] || {}).label}`, J(a.items[i]), "\n     ->", J(b.items[i]));
        continue;
      }
      if (!Array.isArray(a)) continue;
      if (k === "deep") {
        // by step name: a step one side has and the other lacks shows as such
        const ma = new Map(a.map(([n, v]) => [n, v]));
        const mb = new Map(b.map(([n, v]) => [n, v]));
        for (const n of [...new Set([...ma.keys(), ...mb.keys()])]) if (J(ma.get(n)) !== J(mb.get(n))) console.log(`   deep ${n}`, J(ma.get(n)), "\n     ->", J(mb.get(n)));
        continue;
      }
      for (let i = 0; i < Math.max(a.length, b.length); i++) if (J(a[i]) !== J(b[i])) console.log(`   ${k}[${i}]`, J(a[i]), "\n     ->", J(b[i]));
    }
  }
  await browser.close();
  fs.writeFileSync(path.join(runDir, "result.json"), JSON.stringify(all, null, 1));
  console.log(`\nresults: ${runDir}`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
