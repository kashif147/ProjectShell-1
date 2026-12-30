#!/usr/bin/env node
/*
 * Real-browser regression test: antd popups inside the kit Drawer must take mouse clicks.
 *
 * Why a browser and not Jest: the bug (#98, fixed in #130) was CSS hit-testing. The drawer root
 * has pointer-events: none and antd mounts its popups in that root, so a click on an option fell
 * through to the page underneath. jsdom does no hit-testing, so only a real browser with the real
 * compiled Tailwind CSS can see it. Every click here is page.mouse.click at the element's centre,
 * i.e. it lands wherever a user's click would.
 *
 * Usage: npm run test:browser [-- <app root>]
 *   The optional app root (default: this repo) is the tree whose src/ and Tailwind CSS are
 *   tested, e.g. a worktree of an older commit to show the test fails there.
 *   Uses the installed Google Chrome (playwright-core, no browser download);
 *   set PS_CHROME_PATH to use another Chrome/Chromium binary.
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const REPO = path.resolve(__dirname, "..");
const APP = path.resolve(process.argv[2] || REPO);
const NM = path.join(REPO, "node_modules");
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), "ps-browser-test-"));
// babel-preset-react-app refuses to run without one of these.
process.env.BABEL_ENV = process.env.BABEL_ENV || "development";

function compileTailwind() {
  const css = path.join(OUT, "tailwind.css");
  execFileSync(
    path.join(NM, ".bin", "tailwindcss"),
    ["-c", path.join(APP, "tailwind.config.js"), "-i", path.join(APP, "src/ui/styles/tailwind.css"), "-o", css],
    { cwd: APP, stdio: "pipe" },
  );
  return css;
}

function bundle(tailwindCss, entry = "drawer-popups.entry.jsx", name = "index", replace = [], env = null) {
  const webpack = require(path.join(NM, "webpack"));
  return new Promise((resolve, reject) => {
    webpack(
      {
        mode: "development",
        devtool: false,
        entry: path.join(__dirname, entry),
        output: { path: OUT, filename: `${name}.js` },
        resolve: {
          extensions: [".js", ".jsx"],
          alias: { APP: path.join(APP, "src"), TAILWIND_CSS: tailwindCss },
          modules: ["node_modules", NM],
        },
        resolveLoader: { modules: [NM] },
        module: {
          rules: [
            {
              test: /\.(js|jsx)$/,
              exclude: /node_modules/,
              use: {
                loader: "babel-loader",
                options: {
                  presets: [[require.resolve(path.join(NM, "babel-preset-react-app")), { runtime: "automatic" }]],
                  babelrc: false,
                  configFile: false,
                },
              },
            },
            { test: /\.css$/, use: ["style-loader", "css-loader"] },
            { test: /\.(woff2?|svg|png|jpe?g|gif|ttf|eot)$/, type: "asset/inline" },
          ],
        },
        plugins: [
          new webpack.DefinePlugin(
            env
              ? { "process.env": JSON.stringify({ NODE_ENV: "development", ...env }) }
              : { "process.env.NODE_ENV": JSON.stringify("development") },
          ),
          // stand-ins for modules a page's component reaches outside the UI (e.g. Redux, axios)
          ...replace.map(([request, file]) => new webpack.NormalModuleReplacementPlugin(request, file)),
        ],
      },
      (err, stats) => {
        if (err) return reject(err);
        if (stats.hasErrors()) {
          const { errors } = stats.toJson({ all: false, errors: true });
          return reject(new Error(errors.slice(0, 3).map((e) => e.message).join("\n")));
        }
        fs.writeFileSync(
          path.join(OUT, `${name}.html`),
          `<!DOCTYPE html><html><head><meta charset="utf-8" /></head><body><div id="root"></div><script src="${name}.js"></script></body></html>`,
        );
        resolve();
      },
    );
  });
}

const results = [];
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  results.push({ name, ok, actual, expected });
}

async function run() {
  const { chromium } = require("playwright-core");
  const browser = await chromium.launch(
    process.env.PS_CHROME_PATH ? { executablePath: process.env.PS_CHROME_PATH } : { channel: "chrome" },
  );
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  // Fail fast: when a click falls through, the next element never appears; don't wait 30s for it.
  page.setDefaultTimeout(4000);
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));

  // A real click at the element's centre with no actionability retries: it lands wherever a
  // user's click would, so a popup that lets clicks through fails the check that follows.
  const clickAt = async (locator) => {
    await locator.first().scrollIntoViewIfNeeded();
    const box = await locator.first().boundingBox();
    if (!box) throw new Error("not visible: " + locator);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(300);
  };
  const vals = () => page.evaluate(() => window.__vals);
  const closes = () => page.evaluate(() => window.__closes);
  const drawers = () => page.locator("[data-ps-drawer]:not([hidden]) .ps-drawer").count();
  const openOption = (label) =>
    page
      .locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option")
      .filter({ hasText: new RegExp(`^${label}$`) });
  const selectBox = (testId) =>
    page.locator(`[data-testid="${testId}"]`).locator("xpath=ancestor-or-self::*[contains(@class,'ant-select')][1]");

  // Each scenario starts from a fresh page, so one failure doesn't cascade into the next.
  const scenario = async (name, fn) => {
    await page.goto("file://" + path.join(OUT, "index.html"));
    await page.waitForSelector("[data-ps-drawer] .ps-drawer");
    try {
      await fn();
    } catch (e) {
      results.push({ name: `${name}: could not complete`, ok: false, actual: e.message.split("\n")[0], expected: "no error" });
    }
  };

  await scenario("single select", async () => {
    await clickAt(selectBox("single"));
    await clickAt(openOption("Beta"));
    check("single select: mouse pick", (await vals()).single, "beta");
    check("single select: drawer stays open", await drawers(), 1);
  });

  await scenario("searchable select", async () => {
    await clickAt(selectBox("search"));
    await page.keyboard.type("gam");
    check("searchable select: typed search", await selectBox("search").locator("input").inputValue(), "gam");
    await clickAt(openOption("Gamma"));
    check("searchable select: mouse pick", (await vals()).search, "gamma");
  });

  await scenario("multi-select", async () => {
    await clickAt(selectBox("multi"));
    await clickAt(openOption("Alpha"));
    await clickAt(openOption("Gamma"));
    check("multi-select: mouse picks", (await vals()).multi, ["alpha", "gamma"]);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    check("multi-select: Escape closes the list only", { drawers: await drawers(), closes: (await closes()).outer }, { drawers: 1, closes: 0 });
  });

  await scenario("date picker", async () => {
    await clickAt(page.getByPlaceholder("Pick date"));
    await clickAt(page.locator('.ant-picker-dropdown:not(.ant-picker-dropdown-hidden) td.ant-picker-cell-in-view[title$="-15"]'));
    check("date picker: mouse pick", /-15$/.test((await vals()).date || ""), true);
  });

  await scenario("time picker", async () => {
    await clickAt(page.getByPlaceholder("Pick time"));
    const panel = page.locator(".ant-picker-dropdown:not(.ant-picker-dropdown-hidden)");
    await clickAt(panel.locator(".ant-picker-time-panel-column").nth(0).locator("li", { hasText: /^14$/ }));
    await clickAt(panel.locator(".ant-picker-time-panel-column").nth(1).locator("li", { hasText: /^30$/ }));
    await clickAt(panel.locator(".ant-picker-ok button"));
    check("time picker: mouse pick", (await vals()).time, "14:30");
  });

  await scenario("column filter", async () => {
    await clickAt(page.locator("[data-ps-drawer] .ant-table-filter-trigger"));
    const filter = page.locator(".ant-table-filter-dropdown");
    await clickAt(filter.locator("input").first());
    await page.keyboard.type("R2");
    check("column filter: search typed", await filter.locator("input").first().inputValue(), "R2");
    await clickAt(filter.locator(".ant-dropdown-menu-item").filter({ hasText: /^R2$/ }));
    await clickAt(filter.locator("button").filter({ hasText: /OK/ }));
    check("column filter: applied", await page.locator("[data-ps-drawer] tbody tr.ant-table-row").allInnerTexts(), ["R2"]);
    check("column filter: drawer stays open", await drawers(), 1);
  });

  await scenario("keyboard", async () => {
    // Focus the select as a user would (click; Escape closes its list), then keys only:
    // ArrowDown opens it on the first option, ArrowDown moves on, Enter picks.
    await clickAt(selectBox("single"));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    check("keyboard: Escape closed only the list", await drawers(), 1);
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(300);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    check("keyboard: ArrowDown + Enter picks an option", (await vals()).single, "beta");
  });

  await scenario("nested drawer", async () => {
    await clickAt(page.getByRole("button", { name: "Open nested" }));
    await page.waitForTimeout(400);
    check("nested: both drawers open", await drawers(), 2);
    await clickAt(selectBox("nested"));
    await clickAt(openOption("Beta"));
    check("nested: mouse pick", (await vals()).nested, "beta");
    check("nested: still open after the pick", await drawers(), 2);
    await page.mouse.click(20, 450);
    await page.waitForTimeout(500);
    check("nested: outside click closes only the top drawer", { drawers: await drawers(), closes: await closes() }, { drawers: 1, closes: { outer: 0, inner: 1 } });
  });

  await scenario("closing", async () => {
    await page.locator("[data-ps-drawer] .ps-drawer").first().focus();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    check("Escape closes the drawer", { drawers: await drawers(), outer: (await closes()).outer }, { drawers: 0, outer: 1 });
    await clickAt(page.locator('[data-testid="reopen"]'));
    await page.waitForTimeout(400);
    await page.mouse.click(20, 450);
    await page.waitForTimeout(500);
    check("mask click closes the drawer", { drawers: await drawers(), outer: (await closes()).outer }, { drawers: 0, outer: 2 });
  });

  if (HAS_KIT_SELECT) await runKitSelect(page, clickAt);
  if (HAS_KIT_DATE) await runKitDate(page, clickAt);
  if (HAS_KIT_AUTOCOMPLETE) await runKitMemberSearch(page, clickAt);
  if (HAS_KIT_UPLOAD) await runKitUpload(page, clickAt);
  if (HAS_POSSIBLE_DUPLICATE) await runPossibleDuplicate(page, clickAt);
  if (HAS_KIT_TABLE) await runKitTable(page, clickAt);
  check("no page errors", pageErrors, []);
  await browser.close();
}

// ---- the kit Table (Phase 4b-1) on the page in .common-table and in a kit Drawer --------------------
const HAS_KIT_TABLE = fs.existsSync(path.join(APP, "src/ui/table.jsx"));

async function runKitTable(page, clickAt) {
  const changes = () => page.evaluate(() => window.__changes);
  const sel = () => page.evaluate(() => window.__sel);
  const rowClicks = () => page.evaluate(() => window.__rows);
  const scope = (id) => `[data-testid="${id}"]`;
  const th = (id, text) => page.locator(`${scope(id)} .ps-table__thead th`, { hasText: text });
  const bodyRows = (id) => page.locator(`${scope(id)} tbody tr[data-row-key]`);
  const colTexts = (id, col) =>
    page.evaluate(
      ([s, c]) => [...document.querySelectorAll(`${s} tbody tr[data-row-key]`)].map((tr) => tr.querySelectorAll("td")[c].textContent),
      [scope(id), col],
    );
  // the kit Dropdown keeps a closed panel mounted, hidden
  const panel = () => page.locator(".ps-table-filter:visible");
  const filterItem = (text) => page.locator(".ps-table-filter .ps-table-filter__item", { hasText: text });
  const panelButton = (text) => page.locator(".ps-table-filter button", { hasText: text });
  // the element a real click at a locator's centre would hit belongs to that locator
  const hitsItself = (locator) =>
    locator.first().evaluate((el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!hit && (hit === el || el.contains(hit));
    });
  const kit = async (name, fn, setup) => {
    try {
      await page.goto("file://" + path.join(OUT, "table.html"));
      await page.waitForSelector(".ps-table");
      if (setup) await setup();
      await fn();
    } catch (e) {
      results.push({ name: `${name}: could not complete`, ok: false, actual: e.message.split("\n")[0], expected: "no error" });
    }
  };
  const openDrawer = async () => {
    await clickAt(page.locator('[data-testid="open-drawer"]'));
    await page.waitForSelector(`[data-ps-drawer] ${scope("drawer")} .ps-table`);
    await page.waitForTimeout(400);
  };

  await kit("kit table: look inside .common-table", async () => {
    const m = await page.evaluate(() => {
      const root = document.querySelector('[data-testid="page"]');
      const ths = root.querySelectorAll(".ps-table__thead th");
      const trs = root.querySelectorAll("tbody tr[data-row-key]");
      const cell = (tr) => getComputedStyle(tr.querySelectorAll("td")[1]);
      return {
        density: root.querySelector(".ps-table-wrapper").getAttribute("data-ps-density"),
        headH: Math.round(ths[1].getBoundingClientRect().height),
        rowH: Math.round(trs[0].getBoundingClientRect().height),
        evenBg: cell(trs[0]).backgroundColor,
        oddBg: cell(trs[1]).backgroundColor,
        fontSize: cell(trs[0]).fontSize,
        font: cell(trs[0]).fontFamily.split(",")[0].replace(/"/g, ""),
        headBg: getComputedStyle(ths[1]).backgroundColor,
      };
    });
    check("kit table: compact density root", m.density, "compact");
    check("kit table: 32px header and rows in .common-table (legacy 52 / 74px rules do not apply)", [m.headH, m.rowH], [32, 32]);
    check("kit table: rows not striped by the legacy App.css rules", [m.evenBg, m.oddBg], ["rgb(255, 255, 255)", "rgb(255, 255, 255)"]);
    check("kit table: 13px Inter", [m.fontSize, m.font], ["13px", "Inter"]);
    check("kit table: surface-2 header", m.headBg, "rgb(248, 250, 252)");
  });

  await kit("kit table: sticky header and fixed columns in a scrolling body", async () => {
    const read = () =>
      page.evaluate(() => {
        const root = document.querySelector('[data-testid="page"]');
        const box = root.querySelector(".ps-table__container").getBoundingClientRect();
        const head = root.querySelector(".ps-table__thead th:nth-child(3)").getBoundingClientRect();
        const tr = root.querySelectorAll("tbody tr[data-row-key]")[8];
        const tds = tr.querySelectorAll("td");
        const name = tds[1].getBoundingClientRect();
        const action = tds[tds.length - 1].getBoundingClientRect();
        return { boxTop: Math.round(box.top), headTop: Math.round(head.top), nameLeft: Math.round(name.left - box.left), actionRight: Math.round(box.right - action.right) };
      });
    const before = await read();
    await page.evaluate(() => {
      const c = document.querySelector('[data-testid="page"] .ps-table__container');
      c.scrollTop = 200;
      c.scrollLeft = 200;
    });
    await page.waitForTimeout(200);
    const after = await read();
    check("kit table: the header stays at the top of the scrolled body", after.headTop - after.boxTop, before.headTop - before.boxTop);
    check("kit table: the fixed left column stays put on a horizontal scroll", after.nameLeft, before.nameLeft);
    check("kit table: the fixed right column stays at the right edge", [before.actionRight, after.actionRight], [0, 0]);
    check("kit table: a fixed column is the click target (not a scrolled cell under it)", await hitsItself(page.locator(`${scope("page")} tbody tr[data-row-key]`).nth(8).locator("td").nth(1)), true);
  });

  await kit("kit table: sort and select with real clicks", async () => {
    await clickAt(th("page", "Amount"));
    const amounts = (await colTexts("page", 3)).map(Number);
    check("kit table: header click sorts ascending", amounts, [...amounts].sort((a, b) => a - b));
    await clickAt(th("page", "Amount"));
    check("kit table: second click sorts descending", (await colTexts("page", 3))[0], "100");
    check("kit table: onChange actions", (await changes()).map((c) => c[1] + ":" + c[3]), ["sort:ascend", "sort:descend"]);
    const box = (n) => bodyRows("page").nth(n).locator("input[type=checkbox]");
    await clickAt(box(0));
    check("kit table: a row checkbox click selects the row only", [(await sel()).page.length, (await rowClicks()).length], [1, 0]);
    check("kit table: the selection bar shows the count", (await page.locator(`${scope("page")} [role=region]`).textContent()).includes("1 selected"), true);
    await box(3).first().scrollIntoViewIfNeeded();
    const b = await box(3).first().boundingBox();
    await page.keyboard.down("Shift");
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await page.keyboard.up("Shift");
    check("kit table: shift-click selects the range", (await sel()).page.length, 4);
    await clickAt(page.locator(`${scope("page")} .ps-table-selection-bar__clear`));
    check("kit table: Clear selection empties it", (await bodyRows("page").locator("input[type=checkbox]:checked").count()), 0);
    await clickAt(bodyRows("page").nth(2).locator("td").nth(3));
    check("kit table: a cell click reaches onRow", (await rowClicks()).length, 1);
  });

  await kit("kit table: column filter on the page", async () => {
    await clickAt(th("page", "Team").locator(".ps-table__filter-trigger"));
    check("kit table (page): the filter panel opens", await panel().count(), 1);
    await clickAt(page.locator(".ps-table-filter input[type=text]"));
    await page.keyboard.type("no");
    check("kit table (page): filter search narrows the list", (await page.locator(".ps-table-filter__item").allTextContents()).map((t) => t.trim()), ["North"]);
    await page.keyboard.press("Enter");
    check("kit table (page): Enter in the search does not sort", (await changes()).length, 0);
    await clickAt(filterItem("North"));
    await clickAt(panelButton("OK"));
    await page.waitForTimeout(200);
    check("kit table (page): OK filters the rows", [...new Set(await colTexts("page", 2))], ["North"]);
    check("kit table (page): onChange filter", (await changes()).map((c) => [c[1], c[2]]), [["filter", ["North"]]]);
    check("kit table (page): the panel closes", await panel().count(), 0);
  });

  await kit("kit table: column filter in a kit Drawer", async () => {
    await openDrawer();
    await clickAt(th("drawer", "Team").locator(".ps-table__filter-trigger"));
    check("kit table (drawer): the filter panel opens above the drawer", await panel().count(), 1);
    check("kit table (drawer): a click on a filter value lands on it", await hitsItself(filterItem("East")), true);
    await clickAt(filterItem("East"));
    await clickAt(filterItem("West"));
    await clickAt(panelButton("OK"));
    await page.waitForTimeout(200);
    check("kit table (drawer): OK filters the rows", [...new Set(await colTexts("drawer", 2))].sort(), ["East", "West"]);
    check("kit table (drawer): the drawer stays open", [await page.locator("[data-ps-drawer] .ps-drawer").count(), await page.evaluate(() => window.__closes)], [1, 0]);
    await clickAt(th("drawer", "Team").locator(".ps-table__filter-trigger"));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    check("kit table (drawer): Escape closes only the filter panel", [await panel().count(), await page.locator("[data-ps-drawer] .ps-drawer").count()], [0, 1]);
  });

  await kit("kit table: selection and pages in a kit Drawer", async () => {
    await openDrawer();
    await clickAt(page.locator(`${scope("drawer")} .ps-table__thead input[type=checkbox]`));
    check("kit table (drawer): select-all picks the page's 10 rows", (await sel()).drawer.length, 10);
    await clickAt(page.locator(`${scope("drawer")} .ps-pagination li[title="2"]`));
    check("kit table (drawer): page 2 shows rows 11-20", (await colTexts("drawer", 1))[0], "Member 11");
    check("kit table (drawer): onChange paginate", (await changes()).map((c) => c[1]), ["paginate"]);
    check("kit table (drawer): the header box is clear on the new page", await page.locator(`${scope("drawer")} .ps-table__thead input[type=checkbox]`).isChecked(), false);
    check("kit table (drawer): the drawer stays open", await page.locator("[data-ps-drawer] .ps-drawer").count(), 1);
  });

  // Classic (non-overlay) scrollbars, as on Windows and on a Mac set to show them: headless Chrome
  // hides scrollbars, so this part runs in its own browser without --hide-scrollbars and forces
  // 15px scrollbars.
  try {
    const { chromium } = require("playwright-core");
    const opts = process.env.PS_CHROME_PATH ? { executablePath: process.env.PS_CHROME_PATH } : { channel: "chrome" };
    const b2 = await chromium.launch({ ...opts, ignoreDefaultArgs: ["--hide-scrollbars"] });
    const p2 = await b2.newPage({ viewport: { width: 1400, height: 900 } });
    await p2.goto("file://" + path.join(OUT, "table.html"));
    await p2.addStyleTag({ content: "::-webkit-scrollbar{width:15px;height:15px;background:#eee}::-webkit-scrollbar-thumb{background:#999}" });
    await p2.waitForSelector(".ps-table");
    await p2.waitForTimeout(200);
    const m = await p2.evaluate(() => {
      const root = document.querySelector('[data-testid="page"]');
      const c = root.querySelector(".ps-table__container");
      const ths = [...root.querySelectorAll(".ps-table__thead th")];
      const tds = [...root.querySelectorAll("tbody tr[data-row-key]")[0].querySelectorAll("td")];
      const action = tds[tds.length - 1].getBoundingClientRect();
      const inner = c.getBoundingClientRect().left + c.clientLeft + c.clientWidth;
      return {
        scrollbar: c.offsetWidth - c.clientWidth > 0,
        aligned: ths.every((h, i) => Math.round(h.getBoundingClientRect().left) === Math.round(tds[i].getBoundingClientRect().left) && Math.round(h.getBoundingClientRect().width) === Math.round(tds[i].getBoundingClientRect().width)),
        actionGap: Math.round(inner - action.right),
        wrapperFits: root.querySelector(".ps-table-wrapper").getBoundingClientRect().width <= root.getBoundingClientRect().width,
      };
    });
    await b2.close();
    check("kit table (classic scrollbars): the body shows a scrollbar", m.scrollbar, true);
    check("kit table (classic scrollbars): header and body columns line up", m.aligned, true);
    check("kit table (classic scrollbars): the fixed right column ends at the scrollbar, not under it", m.actionGap, 0);
    check("kit table (classic scrollbars): the table fits its container", m.wrapperFits, true);
  } catch (e) {
    results.push({ name: "kit table (classic scrollbars): could not complete", ok: false, actual: e.message.split("\n")[0], expected: "no error" });
  }
}

// ---- the kit Upload / Upload.Dragger (Phase 3g) in a kit Drawer -----------------------------------
const HAS_KIT_UPLOAD = fs.existsSync(path.join(APP, "src/ui/upload.jsx"));
const HAS_POSSIBLE_DUPLICATE = fs.existsSync(path.join(APP, "src/utils/possibleDuplicate.js"));

// Option C (2026-12-29): the possible-duplicate confirmation over a kit Drawer: both buttons take a
// real click above the drawer, Cancel has the focus (Enter does not confirm), and Escape closes the
// dialog only, never the drawer behind it.
async function runPossibleDuplicate(page, clickAt) {
  const answers = () => page.evaluate(() => window.__answers);
  const drawerCloses = () => page.evaluate(() => window.__drawerCloses);
  const dialogShown = () => page.locator('[role="alertdialog"]').count();
  const dialogButton = (label) => page.locator('[role="alertdialog"] button', { hasText: label });
  const drawerOpen = () => page.locator("[data-ps-drawer] .ps-drawer").count();
  const kit = async (name, fn) => {
    try {
      await page.goto("file://" + path.join(OUT, "dup.html"));
      await page.waitForSelector("[data-ps-drawer] .ps-drawer");
      await fn();
    } catch (e) {
      results.push({ name: `${name}: could not complete`, ok: false, actual: e.message.split("\n")[0], expected: "no error" });
    }
  };

  await kit("possible duplicate: payment confirmed by a click", async () => {
    await clickAt(page.locator('[data-testid="ask-payment"]'));
    check("possible duplicate (payment): the dialog opens above the drawer", await dialogShown(), 1);
    check("possible duplicate (payment): it says what is already in the batch", (await page.locator('[role="alertdialog"] [id]').allTextContents()).find((t) => t.startsWith("A payment")) ?? (await page.locator('[role="alertdialog"]').textContent()), "A payment of €15.15 for member B00099 is already in this batch, added on 05 Mar 2026, 14:02 by you. Add another payment anyway?");
    check("possible duplicate (payment): Cancel has the focus", await page.evaluate(() => document.activeElement?.textContent?.trim()), "Don't add");
    await clickAt(dialogButton("Add another payment"));
    check("possible duplicate (payment): a click on Add another payment confirms", await answers(), [true]);
    check("possible duplicate (payment): the dialog closes", await dialogShown(), 0);
    check("possible duplicate (payment): the drawer stays open", [await drawerOpen(), await drawerCloses()], [1, 0]);
  });

  await kit("possible duplicate: batch declined by a click", async () => {
    await clickAt(page.locator('[data-testid="ask-batch"]'));
    check("possible duplicate (batch): it names the existing batch", (await page.locator('[role="alertdialog"]').textContent()).includes('A batch "BR-EXAMPLE-1"'), true);
    await clickAt(dialogButton("Don't create"));
    check("possible duplicate (batch): a click on Don't create declines", await answers(), [false]);
    check("possible duplicate (batch): the drawer stays open", [await drawerOpen(), await drawerCloses()], [1, 0]);
  });

  await kit("possible duplicate: Enter and Escape", async () => {
    await clickAt(page.locator('[data-testid="ask-payment"]'));
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    check("possible duplicate: Enter (Cancel focused) declines", await answers(), [false]);
    await clickAt(page.locator('[data-testid="ask-payment"]'));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    check("possible duplicate: Escape declines", await answers(), [false, false]);
    check("possible duplicate: Escape closes the dialog only, the drawer stays open", [await dialogShown(), await drawerOpen(), await drawerCloses()], [0, 1, 0]);
  });
}

async function runKitUpload(page, clickAt) {
  const state = () => page.evaluate(() => ({ up: window.__up, lists: window.__lists }));
  const rows = (scope) => page.locator(`[data-testid="${scope}"] .ps-upload-list__item`);
  const names = async (scope) => (await rows(scope).allTextContents()).map((t) => t.trim());
  const file = (name, mimeType) => ({ name, mimeType, buffer: Buffer.from("example") });
  // a real click must reach the trigger through the drawer root (pointer-events: none) and open
  // the browser's file chooser
  const chooseWith = async (locator, files) => {
    const chooser = page.waitForEvent("filechooser", { timeout: 1500 });
    await clickAt(locator);
    const fc = await chooser;
    await fc.setFiles(files);
    await page.waitForTimeout(300);
    return fc;
  };
  const kit = async (name, fn) => {
    try {
      await page.goto("file://" + path.join(OUT, "upload.html"));
      await page.waitForSelector("[data-ps-drawer] .ps-drawer");
      await fn();
    } catch (e) {
      results.push({ name: `${name}: could not complete`, ok: false, actual: e.message.split("\n")[0], expected: "no error" });
    }
  };

  await kit("kit upload: Dragger click", async () => {
    const fc = await chooseWith(page.locator('[data-testid="drag-hint"]'), [file("a.pdf", "application/pdf"), file("tool.exe", "application/x-msdownload")]);
    check("kit upload (Dragger): the chooser allows several files", fc.isMultiple(), true);
    check("kit upload (Dragger): beforeUpload gets each file with the batch", (await state()).up, [["drag", "a.pdf", 2], ["drag", "tool.exe", 2]]);
    check("kit upload (Dragger): LIST_IGNORE leaves a file out of the list", await names("dragger"), ["a.pdf"]);
    await clickAt(page.locator('[data-testid="dragger"] button[title="Remove file"]'));
    check("kit upload (Dragger): the remove button takes it out", { list: await names("dragger"), change: (await state()).lists.drag }, { list: [], change: [] });
  });

  await kit("kit upload: Dragger drop", async () => {
    const zone = page.locator('[data-testid="dragger"] .ps-upload-drag');
    const dt = await page.evaluateHandle(() => {
      const d = new DataTransfer();
      d.items.add(new File(["x"], "scan.png", { type: "image/png" }));
      d.items.add(new File(["x"], "notes.txt", { type: "text/plain" }));
      return d;
    });
    await page.locator('[data-testid="drag-hint"]').dispatchEvent("dragover", { dataTransfer: dt });
    await page.waitForTimeout(100);
    check("kit upload (Dragger): dragover marks the drop area", await zone.evaluate((el) => el.classList.contains("ps-upload-drag--hover")), true);
    await page.locator('[data-testid="drag-hint"]').dispatchEvent("drop", { dataTransfer: dt });
    await page.waitForTimeout(300);
    check("kit upload (Dragger): a drop is filtered by accept", { up: (await state()).up, list: await names("dragger") }, { up: [["drag", "scan.png", 1]], list: ["scan.png"] });
    check("kit upload (Dragger): the drop clears the hover mark", await zone.evaluate((el) => el.classList.contains("ps-upload-drag--hover")), false);
  });

  await kit("kit upload: button child", async () => {
    const fc = await chooseWith(page.locator('[data-testid="choose"]'), [file("first.pdf", "application/pdf")]);
    check("kit upload (button): a single-file chooser", fc.isMultiple(), false);
    await chooseWith(page.locator('[data-testid="choose"]'), [file("second.pdf", "application/pdf")]);
    check("kit upload (button): maxCount 1 keeps the newest", await names("button-upload"), ["second.pdf"]);
    check("kit upload (button): the drawer stays open", await page.locator("[data-ps-drawer]:not([hidden]) .ps-drawer").count(), 1);
  });

  await kit("kit upload: disabled", async () => {
    await clickAt(page.locator('[data-testid="toggle-disabled"]'));
    let opened = false;
    const onChooser = () => {
      opened = true;
    };
    page.on("filechooser", onChooser);
    await clickAt(page.locator('[data-testid="drag-hint"]'));
    await clickAt(page.locator('[data-testid="choose"]'));
    await page.waitForTimeout(300);
    page.off("filechooser", onChooser);
    check("kit upload (disabled): no chooser opens", opened, false);
    check("kit upload (disabled): not-allowed cursor on the drop area", await page.locator('[data-testid="dragger"] .ps-upload-drag').evaluate((el) => getComputedStyle(el).cursor), "not-allowed");
  });
}

// ---- MemberSearch on the kit AutoComplete (Phase 3f) in a kit Drawer, a kit Modal, the top bar --
const HAS_KIT_AUTOCOMPLETE = fs.existsSync(path.join(APP, "src/ui/auto-complete.jsx"));

async function runKitMemberSearch(page, clickAt) {
  const state = () => page.evaluate(() => ({ picked: window.__picked, added: window.__added, closes: window.__closes, ms: window.__ms }));
  const drawers = () => page.locator("[data-ps-drawer]:not([hidden]) .ps-drawer").count();
  const listItems = () => page.locator(".ps-autocomplete__option");
  const option = (text) => page.locator(".ps-autocomplete__option", { hasText: text });
  const field = (scope) => page.locator(`${scope} input[role="combobox"]`);
  const value = (scope) => field(scope).inputValue();
  const focusedIn = (scope) => page.evaluate((sc) => document.activeElement === document.querySelector(`${sc} input[role="combobox"]`), scope);
  // the element a click at the option's centre would hit is inside the option (not under a mask)
  const optionOnTop = (text) =>
    option(text).first().evaluate((el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return el.contains(hit);
    });
  const typeIn = async (scope, text) => {
    await clickAt(field(scope));
    await page.keyboard.type(text);
    await page.waitForTimeout(600);
  };
  if (process.env.PS_BROWSER_DEBUG) page.on("pageerror", (e) => console.error("[pageerror]", e.message));
  const ms = async (name, fn) => {
    if (process.env.PS_BROWSER_DEBUG) console.error("[ms]", name);
    try {
      await page.goto("file://" + path.join(OUT, "ms.html"));
      await page.waitForSelector("[data-ps-drawer] .ps-drawer");
      await fn();
    } catch (e) {
      results.push({ name: `${name}: could not complete`, ok: false, actual: e.message.split("\n")[0], expected: "no error" });
    }
  };
  const D = '[data-testid="drawer-body"]';

  await ms("member search in a kit drawer: mouse pick", async () => {
    await typeIn(D, "ex");
    check("member search (drawer): one request for the text", (await state()).ms.requests.map((u) => u.split("?")[1]), ["q=ex"]);
    check("member search (drawer): results listed, above the drawer", { n: await listItems().count(), onTop: await optionOnTop("Ann") }, { n: 2, onTop: true });
    await clickAt(option("Ann"));
    const st = await state();
    check("member search (drawer): mouse pick reaches the host", st.picked, [["drawer", "p-ann"]]);
    check("member search (drawer): shows the member, list closed, focus kept, drawer open", {
      value: await value(D),
      list: await listItems().count(),
      focused: await focusedIn(D),
      drawers: await drawers(),
    }, { value: "Ann Example (EX102)", list: 0, focused: true, drawers: 1 });
    check("member search (drawer): the shown text is not searched", (await state()).ms.requests.length, 1);
  });

  await ms("member search in a kit drawer: keyboard", async () => {
    await typeIn(D, "ex");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(200);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(500);
    check("member search (drawer): Enter picks the first result (as antd)", (await state()).picked, [["drawer", "p-bob"]]);
    check("member search (drawer): Enter keeps the drawer open", await drawers(), 1);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    check("member search (drawer): Escape with the list closed clears and closes the drawer (as antd)", {
      closes: (await state()).closes.drawer,
      drawers: await drawers(),
    }, { closes: 1, drawers: 0 });
  });

  await ms("member search in a kit drawer: Escape with the list open", async () => {
    await typeIn(D, "ex");
    check("member search (drawer): list open", await listItems().count(), 2);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    check("member search (drawer): Escape clears the text and the list, drawer stays, focus kept", {
      value: await value(D),
      list: await listItems().count(),
      drawers: await drawers(),
      focused: await focusedIn(D),
    }, { value: "", list: 0, drawers: 1, focused: true });
  });

  await ms("member search in a kit drawer: no match, Add Member", async () => {
    await typeIn(D, "nobody");
    const add = page.locator(".ps-autocomplete__option button", { hasText: "Add as new attendee" });
    check("member search (drawer): no-match row with Add Member", await add.count(), 1);
    await clickAt(add);
    const st = await state();
    check("member search (drawer): Add Member hands over the text, nothing picked, field cleared", {
      added: st.added,
      picked: st.picked,
      value: await value(D),
      drawers: await drawers(),
    }, { added: ["nobody"], picked: [], value: "", drawers: 1 });
  });

  await ms("member search in a kit modal", async () => {
    await clickAt(page.locator(".ps-drawer__close"));
    await page.waitForTimeout(400);
    await clickAt(page.locator('[data-testid="open-modal"]'));
    await page.waitForTimeout(400);
    const M = ".ps-modal";
    await typeIn(M, "ex");
    check("member search (modal): results above the modal", await optionOnTop("Bob"), true);
    await clickAt(option("Bob"));
    check("member search (modal): mouse pick, modal stays open", {
      picked: (await state()).picked,
      modalCloses: (await state()).closes.modal,
      value: await value(M),
    }, { picked: [["modal", "p-bob"]], modalCloses: 0, value: "Bob Sample (EX10)" });
  });

  await ms("member search in the top bar", async () => {
    await clickAt(page.locator(".ps-drawer__close"));
    await page.waitForTimeout(400);
    const T = '[data-testid="topbar"]';
    const look = await page.locator(`${T} .ps-input-affix`).evaluate((el) => {
      const cs = getComputedStyle(el);
      return { h: Math.round(el.getBoundingClientRect().height), radius: cs.borderTopLeftRadius };
    });
    check("member search (top bar): 36px field, 6px radius", look, { h: 36, radius: "6px" });
    await typeIn(T, "ex");
    await clickAt(option("Ann"));
    const nav = (await state()).ms.navigated;
    check("member search (top bar): pick opens the member's details", nav.map((n) => [n.pathname, /p-ann/.test(n.search)]), [["/Details", true]]);
    check("member search (top bar): field cleared after navigating", await value(T), "");
  });
}

// ---- kit DatePicker (Phase 3e) in a kit Drawer and Modal ---------------------------------------
const HAS_KIT_DATE = fs.existsSync(path.join(APP, "src/ui/date-picker.jsx"));
// the kit TimePicker (3e-3): the scaffold that re-exported antd has no kit panel
const HAS_KIT_TIME = fs.existsSync(path.join(APP, "src/ui/styles/time-picker.css"));
// the kit DatePicker's showTime (3e-4b)
const HAS_KIT_DATETIME = HAS_KIT_DATE && fs.readFileSync(path.join(APP, "src/ui/date-picker.jsx"), "utf8").includes("ps-date__popup--time");

async function runKitDate(page, clickAt) {
  const vals = () => page.evaluate(() => window.__vals);
  const closes = () => page.evaluate(() => window.__closes);
  const drawers = () => page.locator("[data-ps-drawer]:not([hidden]) .ps-drawer").count();
  const calendarOpen = () => page.locator(".ps-date__popup").count();
  // a day of the shown month (outside days excluded)
  const day = (dd) => page.locator(`.ps-date__popup td[data-day$="-${dd}"]:not([data-outside]) button`);
  const kit = async (name, fn) => {
    await page.goto("file://" + path.join(OUT, "date.html"));
    await page.waitForSelector("[data-ps-drawer] .ps-drawer");
    try {
      await fn();
    } catch (e) {
      results.push({ name: `${name}: could not complete`, ok: false, actual: e.message.split("\n")[0], expected: "no error" });
    }
  };

  await kit("kit date picker in a kit drawer", async () => {
    await clickAt(page.getByPlaceholder("Kit date"));
    check("kit date (drawer): calendar opens", await calendarOpen(), 1);
    await clickAt(day("15"));
    check("kit date (drawer): mouse pick", /-15$/.test((await vals()).kit || ""), true);
    check("kit date (drawer): calendar closes, drawer stays open", { calendar: await calendarOpen(), drawers: await drawers() }, { calendar: 0, drawers: 1 });
    // the next month and back with the header buttons, then pick: the popup takes clicks
    await clickAt(page.getByPlaceholder("Kit date"));
    await clickAt(page.locator(".ps-date__popup .ps-date__nav--next"));
    await clickAt(day("10"));
    check("kit date (drawer): pick in the next month", /-10$/.test((await vals()).kit || "") && (await vals()).kit !== null, true);
  });

  await kit("kit date picker keyboard in a kit drawer", async () => {
    await clickAt(page.getByPlaceholder("Kit date"));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    check("kit date (drawer): first Escape closes only the calendar", { calendar: await calendarOpen(), drawers: await drawers(), closes: (await closes()).drawer }, { calendar: 0, drawers: 1, closes: 0 });
    await page.keyboard.type("25/10/2026");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    check("kit date (drawer): typed date + Enter", (await vals()).kit, "2026-10-25");
    check("kit date (drawer): input shows it", await page.getByPlaceholder("Kit date").inputValue(), "25/10/2026");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    check("kit date (drawer): next Escape closes the drawer", (await closes()).drawer, 1);
  });

  await kit("MyDatePicker1 in a kit drawer", async () => {
    await clickAt(page.getByRole("button", { name: "Open calendar" }));
    check("MyDatePicker1 (drawer): calendar opens", await calendarOpen(), 1);
    await clickAt(day("15"));
    check("MyDatePicker1 (drawer): mouse pick", /-15$/.test((await vals()).mdp1 || ""), true);
    check("MyDatePicker1 (drawer): field shows it", /^15\//.test(await page.locator("input.my-date-input").inputValue()), true);
    check("MyDatePicker1 (drawer): calendar closes, drawer stays open", { calendar: await calendarOpen(), drawers: await drawers() }, { calendar: 0, drawers: 1 });
  });

  await kit("kit range picker in a kit drawer", async () => {
    await clickAt(page.getByPlaceholder("From date"));
    check("kit range (drawer): two months open", await page.locator(".ps-date__popup .ps-cal__month").count(), 2);
    // the popup sits inside the window, wider than its 240px field
    const pb = await page.locator(".ps-date__popup").boundingBox();
    const vw = page.viewportSize().width;
    check("kit range (drawer): calendar inside the window", pb.x >= 0 && pb.x + pb.width <= vw && pb.width > 240, true);
    const firstMonth = page.locator(".ps-date__popup .ps-cal__month").first();
    await clickAt(firstMonth.locator('td[data-day$="-10"]:not([data-outside]) button'));
    check("kit range (drawer): first pick keeps the calendar open", { calendar: await calendarOpen(), value: (await vals()).range || null }, { calendar: 1, value: null });
    check("kit range (drawer): focus moves to the end field", await page.evaluate(() => document.activeElement.placeholder), "To date");
    await clickAt(firstMonth.locator('td[data-day$="-20"]:not([data-outside]) button'));
    const r = (await vals()).range || [];
    check("kit range (drawer): mouse range, both ends", /-10$/.test(r[0] || "") && /-20$/.test(r[1] || ""), true);
    check("kit range (drawer): calendar closes, drawer stays open", { calendar: await calendarOpen(), drawers: await drawers() }, { calendar: 0, drawers: 1 });
  });

  await kit("kit range picker keyboard in a kit drawer", async () => {
    await clickAt(page.getByPlaceholder("From date"));
    await page.keyboard.press("Control+A");
    await page.keyboard.type("29/03/2026");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Control+A");
    await page.keyboard.type("25/10/2026");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    check("kit range (drawer): typed range + Enter", (await vals()).range, ["2026-03-29", "2026-10-25"]);
    await clickAt(page.getByPlaceholder("From date"));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    check("kit range (drawer): first Escape closes only the calendar", { calendar: await calendarOpen(), closes: (await closes()).drawer }, { calendar: 0, closes: 0 });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    check("kit range (drawer): next Escape closes the drawer", (await closes()).drawer, 1);
  });

  // 3e-1 follow-up: MyDatePicker1's calendar opens from its icon while focus stays in its text
  // field; the first Escape closes only the calendar (the typed date and other values stay), the
  // next closes the drawer.
  await kit("MyDatePicker1 Escape in a kit drawer", async () => {
    await clickAt(page.getByTestId("drawer-note"));
    await page.keyboard.type("keep me");
    await clickAt(page.locator("input.my-date-input").first());
    await page.keyboard.type("05112026");
    await page.waitForTimeout(200);
    await clickAt(page.getByRole("button", { name: "Open calendar" }).first());
    check("MyDatePicker1 Escape (drawer): calendar open from the icon, focus in the field", { calendar: await calendarOpen(), focus: await page.evaluate(() => document.activeElement.name) }, { calendar: 1, focus: "wrapperDate" });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    check("MyDatePicker1 Escape (drawer): first Escape closes only the calendar", { calendar: await calendarOpen(), drawers: await drawers(), closes: (await closes()).drawer }, { calendar: 0, drawers: 1, closes: 0 });
    check("MyDatePicker1 Escape (drawer): the date and other values are kept", {
      date: await page.locator("input.my-date-input").first().inputValue(),
      value: (await vals()).mdp1,
      note: await page.getByTestId("drawer-note").inputValue(),
    }, { date: "05/11/2026", value: "2026-11-05", note: "keep me" });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    check("MyDatePicker1 Escape (drawer): the next Escape closes the drawer", (await closes()).drawer, 1);
  });

  // 3e-1a DEV check: the icon opened the calendar while another field kept focus, so Escape closed
  // the drawer and left the calendar open on the page. The icon now moves focus into the field.
  await kit("MyDatePicker1 Escape after the icon, from another field", async () => {
    await clickAt(page.getByTestId("drawer-note"));
    await page.keyboard.type("keep me");
    await clickAt(page.getByRole("button", { name: "Open calendar" }).first());
    check("MyDatePicker1 icon from another field: calendar open, focus moved into the date field", { calendar: await calendarOpen(), focus: await page.evaluate(() => document.activeElement.name) }, { calendar: 1, focus: "wrapperDate" });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    check("MyDatePicker1 icon from another field: first Escape closes only the calendar, values kept", {
      calendar: await calendarOpen(), drawers: await drawers(), closes: (await closes()).drawer, note: await page.getByTestId("drawer-note").inputValue(),
    }, { calendar: 0, drawers: 1, closes: 0, note: "keep me" });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    check("MyDatePicker1 icon from another field: next Escape closes the drawer, no calendar left on the page", { closes: (await closes()).drawer, calendar: await calendarOpen() }, { closes: 1, calendar: 0 });
  });

  await kit("MyDatePicker1 Escape, calendar closed", async () => {
    await clickAt(page.locator("input.my-date-input").first());
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    check("MyDatePicker1 Escape (drawer): with no calendar open, Escape closes the drawer as before", (await closes()).drawer, 1);
  });

  await kit("MyDatePicker1 Escape in a kit modal", async () => {
    await clickAt(page.locator("[data-ps-drawer] .ps-drawer__close"));
    await page.waitForTimeout(400);
    await clickAt(page.getByTestId("open-modal"));
    await page.waitForTimeout(400);
    const field = page.getByTestId("modal-mdp1");
    await clickAt(field.getByRole("button", { name: "Open calendar" }));
    await clickAt(day("15"));
    check("MyDatePicker1 (modal): mouse pick", /-15$/.test((await vals()).mdp1Modal || ""), true);
    await clickAt(field.getByRole("button", { name: "Open calendar" }));
    check("MyDatePicker1 (modal): calendar opens again", await calendarOpen(), 1);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    check("MyDatePicker1 Escape (modal): first Escape closes only the calendar", { calendar: await calendarOpen(), closes: (await closes()).modal, value: (await vals()).mdp1Modal }, { calendar: 0, closes: 0, value: (await vals()).mdp1Modal });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    check("MyDatePicker1 Escape (modal): the next Escape closes the modal", (await closes()).modal, 1);
  });

  // ---- kit TimePicker (Phase 3e-3) ----
  if (HAS_KIT_TIME) {
    const timeOpen = () => page.locator(".ps-time__popup").count();
    const cell = (col, label) => page.locator(`.ps-time__popup .ps-time__column--${col} li`, { hasText: new RegExp(`^${label}$`) });
    const active = () => page.evaluate(() => document.activeElement && (document.activeElement.placeholder || document.activeElement.tagName));
    const okBtn = () => page.locator(".ps-time__popup .ps-time__ok");

    await kit("kit time picker in a kit drawer", async () => {
      await clickAt(page.getByTestId("drawer-note"));
      await page.keyboard.type("keep me");
      await clickAt(page.getByPlaceholder("Kit time"));
      check("kit time (drawer): panel opens, focus in the time field", { panel: await timeOpen(), focus: await active() }, { panel: 1, focus: "Kit time" });
      await clickAt(cell("hour", "10"));
      check("kit time (drawer): a cell is a draft; focus stays in the field", { value: (await vals()).time || null, field: await page.getByPlaceholder("Kit time").inputValue(), focus: await active(), panel: await timeOpen() }, { value: null, field: "10:00", focus: "Kit time", panel: 1 });
      await clickAt(cell("minute", "30"));
      await clickAt(okBtn());
      check("kit time (drawer): OK sends it, panel closes, drawer stays", { value: (await vals()).time, panel: await timeOpen(), drawers: await drawers() }, { value: "10:30", panel: 0, drawers: 1 });
    });

    await kit("kit time picker Escape in a kit drawer", async () => {
      await clickAt(page.getByTestId("drawer-note"));
      await page.keyboard.type("keep me");
      await clickAt(page.getByPlaceholder("Kit time"));
      await clickAt(cell("hour", "11"));
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
      check("kit time (drawer): Escape after a cell closes only the panel, the draft dropped, other values kept", {
        panel: await timeOpen(), drawers: await drawers(), closes: (await closes()).drawer, field: await page.getByPlaceholder("Kit time").inputValue(), note: await page.getByTestId("drawer-note").inputValue(), value: (await vals()).time || null,
      }, { panel: 0, drawers: 1, closes: 0, field: "", note: "keep me", value: null });
      await page.keyboard.press("Escape");
      await page.waitForTimeout(500);
      check("kit time (drawer): next Escape closes the drawer, no panel left", { closes: (await closes()).drawer, panel: await timeOpen() }, { closes: 1, panel: 0 });
    });

    await kit("kit time picker panel goes with its drawer", async () => {
      await clickAt(page.getByPlaceholder("Kit time"));
      await clickAt(page.locator("[data-ps-drawer] .ps-drawer__close"));
      await page.waitForTimeout(500);
      check("kit time (drawer): closing the drawer leaves no panel on the page", { closes: (await closes()).drawer, panel: await timeOpen() }, { closes: 1, panel: 0 });
    });

    await kit("kit time range in a kit drawer", async () => {
      await clickAt(page.getByPlaceholder("Start time").first());
      await clickAt(cell("hour", "10"));
      await clickAt(okBtn());
      check("kit time range (drawer): OK on the start moves to the end", { panel: await timeOpen(), focus: await active(), value: (await vals()).trange || null }, { panel: 1, focus: "End time", value: null });
      await clickAt(cell("hour", "08"));
      await clickAt(okBtn());
      check("kit time range (drawer): the end before the start is put in order", { value: (await vals()).trange, panel: await timeOpen(), drawers: await drawers() }, { value: ["08:00", "10:00"], panel: 0, drawers: 1 });
      await clickAt(page.locator(".ps-time--range input").first());
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
      check("kit time range (drawer): Escape closes only the panel", { panel: await timeOpen(), drawers: await drawers(), closes: (await closes()).drawer }, { panel: 0, drawers: 1, closes: 0 });
    });

    await kit("kit time picker in a kit dropdown (grid date filter)", async () => {
      await clickAt(page.getByText("Created At"));
      const menu = page.locator(".filter-dropdown-menu");
      check("date filter: panel opens", await menu.count(), 1);
      await clickAt(menu.getByPlaceholder("Start time"));
      const z = await page.evaluate(() => {
        const zOf = (el) => { let z = 0; for (let e = el; e && e !== document.body; e = e.parentElement) { const v = parseInt(getComputedStyle(e).zIndex, 10); if (!Number.isNaN(v)) z = Math.max(z, v); } return z; };
        return { time: zOf(document.querySelector(".ps-time__popup")), menu: zOf(document.querySelector(".filter-dropdown-menu")) };
      });
      check("date filter: the time panel opens above the filter panel", { panel: await timeOpen(), above: z.time > z.menu }, { panel: 1, above: true });
      await clickAt(cell("hour", "10"));
      await clickAt(cell("meridiem", "PM"));
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
      check("date filter: Escape closes only the time panel", { panel: await timeOpen(), menu: await menu.count(), field: await menu.getByPlaceholder("Start time").inputValue() }, { panel: 0, menu: 1, field: "" });
      await clickAt(menu.getByPlaceholder("Start time"));
      await clickAt(cell("hour", "10"));
      await clickAt(cell("minute", "15"));
      await clickAt(cell("meridiem", "PM"));
      await clickAt(okBtn());
      check("date filter: cells and OK keep the filter panel open", { panel: await timeOpen(), menu: await menu.count(), field: await menu.getByPlaceholder("Start time").inputValue() }, { panel: 0, menu: 1, field: "10:15 PM" });
      await clickAt(menu.getByRole("button", { name: "Apply" }));
      const today = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; });
      // a closed kit Dropdown keeps its panel in the page (data-state="closed")
      const shownMenus = await page.evaluate(() => [...document.querySelectorAll(".filter-dropdown-menu")].filter((el) => !el.closest('[data-state="closed"]') && el.getBoundingClientRect().height > 0).length);
      check("date filter: Apply sends the start time on today", { value: (await vals()).filter, menu: shownMenus, drawers: await drawers() }, { value: [`${today} 22:15:00`], menu: 0, drawers: 1 });
    });
  }

  if (HAS_KIT_TIME) {
    await kit("kit date picker in a kit dropdown (grid date filter, 3e-4a)", async () => {
      await clickAt(page.getByText("Created At"));
      const menu = page.locator(".filter-dropdown-menu");
      await clickAt(menu.getByPlaceholder("Start date"));
      const z = await page.evaluate(() => {
        const zOf = (el) => { let z = 0; for (let e = el; e && e !== document.body; e = e.parentElement) { const v = parseInt(getComputedStyle(e).zIndex, 10); if (!Number.isNaN(v)) z = Math.max(z, v); } return z; };
        return { cal: zOf(document.querySelector(".ps-date__popup")), menu: zOf(document.querySelector(".filter-dropdown-menu")) };
      });
      check("date filter: the calendar opens above the filter panel", { calendar: await calendarOpen(), above: z.cal > z.menu }, { calendar: 1, above: true });
      await clickAt(day("15"));
      const start = await menu.getByPlaceholder("Start date").inputValue();
      check("date filter: a picked day keeps the filter panel open", { calendar: await calendarOpen(), menu: await menu.count(), day: /-15$/.test(start) }, { calendar: 0, menu: 1, day: true });
      await clickAt(menu.getByPlaceholder("End date"));
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
      check("date filter: Escape closes only the calendar", { calendar: await calendarOpen(), menu: await menu.count(), end: await menu.getByPlaceholder("End date").inputValue(), drawers: await drawers() }, { calendar: 0, menu: 1, end: "", drawers: 1 });
      await clickAt(menu.getByRole("button", { name: "Apply" }));
      check("date filter: Apply sends the start of the picked day", { value: (await vals()).filter }, { value: [`${start} 00:00:00`] });
    });
  }

  if (HAS_KIT_DATETIME) {
    const field = () => page.getByPlaceholder("Schedule send");
    const focusIn = () => page.evaluate(() => document.activeElement && document.activeElement.placeholder);
    const tcell = (col, label) => page.locator(`.ps-date__popup .ps-time__column--${col} li`, { hasText: new RegExp(`^${label}$`) });
    await kit("kit date and time picker in a kit drawer (3e-4b)", async () => {
      await clickAt(field());
      const pb = await page.locator(".ps-date__popup").boundingBox();
      const vw = page.viewportSize().width;
      check("date time (drawer): calendar with hour and minute columns, OK disabled, focus in the field, inside the window", {
        calendar: await calendarOpen(), columns: await page.locator(".ps-date__popup .ps-time__column").count(), ok: await page.locator(".ps-date__popup .ps-date__ok").isDisabled(), focus: await focusIn(), inside: pb.x >= 0 && pb.x + pb.width <= vw,
      }, { calendar: 1, columns: 2, ok: true, focus: "Schedule send", inside: true });
      await clickAt(day("15"));
      check("date time (drawer): a day is a draft; the calendar stays open, focus in the field", {
        value: (await vals()).dt || null, field: /-15 00:00$/.test(await field().inputValue()), calendar: await calendarOpen(), focus: await focusIn(),
      }, { value: null, field: true, calendar: 1, focus: "Schedule send" });
      await clickAt(tcell("hour", "10"));
      await clickAt(tcell("minute", "30"));
      await clickAt(page.locator(".ps-date__popup .ps-date__ok"));
      check("date time (drawer): OK sends the day and time; calendar closes, drawer stays", {
        value: /-15 10:30$/.test((await vals()).dt || ""), calendar: await calendarOpen(), drawers: await drawers(),
      }, { value: true, calendar: 0, drawers: 1 });
    });

    await kit("kit date and time picker Escape in a kit drawer (3e-4b)", async () => {
      await clickAt(page.getByTestId("drawer-note"));
      await page.keyboard.type("keep me");
      await clickAt(field());
      await clickAt(day("16"));
      await clickAt(tcell("hour", "09"));
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
      check("date time (drawer): Escape after a draft closes only the calendar, the draft dropped, other values kept", {
        calendar: await calendarOpen(), drawers: await drawers(), closes: (await closes()).drawer, field: await field().inputValue(), note: await page.getByTestId("drawer-note").inputValue(), value: (await vals()).dt || null,
      }, { calendar: 0, drawers: 1, closes: 0, field: "", note: "keep me", value: null });
      await clickAt(field());
      await clickAt(day("16"));
      await clickAt(page.getByTestId("drawer-note"));
      await page.waitForTimeout(300);
      check("date time (drawer): a click outside drops the draft too", { calendar: await calendarOpen(), field: await field().inputValue(), value: (await vals()).dt || null }, { calendar: 0, field: "", value: null });
      await clickAt(field());
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(500);
      check("date time (drawer): the next Escape closes the drawer, no calendar left", { closes: (await closes()).drawer, calendar: await calendarOpen() }, { closes: 1, calendar: 0 });
    });
  }

  await kit("kit date picker in a kit modal", async () => {
    await clickAt(page.locator("[data-ps-drawer] .ps-drawer__close"));
    await page.waitForTimeout(400);
    await clickAt(page.getByTestId("open-modal"));
    await page.waitForTimeout(400);
    await clickAt(page.getByPlaceholder("Modal date"));
    await clickAt(day("15"));
    check("kit date (modal): mouse pick", /-15$/.test((await vals()).modal || ""), true);
    check("kit date (modal): modal stays open", (await closes()).modal, 0);
    await clickAt(page.getByPlaceholder("Modal date"));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    check("kit date (modal): Escape closes only the calendar", { calendar: await calendarOpen(), closes: (await closes()).modal }, { calendar: 0, closes: 0 });
  });
}

// ---- kit Select (Phase 3d) inside every overlay it opens from ---------------------------------
const HAS_KIT_SELECT = fs.existsSync(path.join(APP, "src/ui/select.jsx"));

async function runKitSelect(page, clickAt) {
  const vals = () => page.evaluate(() => window.__vals);
  const closes = () => page.evaluate(() => window.__closes);
  const box = (testId) => page.locator(`.ps-select[data-testid="${testId}"]`);
  const option = (label) => page.locator(".ps-select__popup .ps-select__option").filter({ hasText: new RegExp(`^${label}$`) });
  const listOpen = () => page.locator(".ps-select__popup").count();
  const shown = (selector) => page.locator(selector).count();
  const kit = async (name, fn) => {
    await page.goto("file://" + path.join(OUT, "kit.html"));
    await page.waitForSelector(".ps-select");
    try {
      await fn();
    } catch (e) {
      results.push({ name: `${name}: could not complete`, ok: false, actual: e.message.split("\n")[0], expected: "no error" });
    }
  };
  const openWith = (label) => clickAt(page.getByRole("button", { name: label, exact: true }));
  const KIT_DRAWERS = "[data-ps-drawer]:not([hidden]) .ps-drawer";

  await kit("kit select on the page", async () => {
    await clickAt(box("onPage"));
    await page.keyboard.type("gam");
    await clickAt(option("Gamma"));
    check("kit select (page): search + mouse pick", (await vals()).onPage, "gamma");
    check("kit select (page): list closed after the pick", await listOpen(), 0);
  });

  await kit("clear while the list is open (antd vs kit)", async () => {
    const results = {};
    for (const id of ["toUndefined", "toEmptyString", "ignored", "multiple"]) {
      for (const impl of ["antd", "kit"]) {
        const root = impl === "antd"
          ? page.locator(`.ant-select:has([data-testid="antd-${id}"]), .ant-select[data-testid="antd-${id}"]`).first()
          : page.locator(`.ps-select[data-testid="kit-${id}"]`);
        const listOpen = impl === "antd" ? ".ant-select-dropdown:not(.ant-select-dropdown-hidden)" : ".ps-select__popup";
        await root.scrollIntoViewIfNeeded();
        const bx = await root.boundingBox();
        await page.mouse.click(bx.x + bx.width - 70, bx.y + bx.height / 2);
        await page.waitForTimeout(400);
        const openBefore = (await page.locator(listOpen).count()) > 0;
        await page.mouse.move(bx.x + bx.width - 14, bx.y + bx.height / 2);
        await page.waitForTimeout(200);
        const cb = await root.locator(impl === "antd" ? ".ant-select-clear" : ".ps-select__clear").first().boundingBox();
        await page.mouse.click(cb.x + cb.width / 2, cb.y + cb.height / 2);
        await page.waitForTimeout(600);
        const openAfter = (await page.locator(listOpen).count()) > 0;
        const focus = await page.evaluate(() => document.activeElement.tagName);
        results[`${impl}:${id}`] = { openBefore, openAfter, focus };
        await page.keyboard.press("Escape");
        await page.mouse.click(5, 5);
        await page.waitForTimeout(400);
      }
      check(`clear while open (${id}): kit as antd`, results[`kit:${id}`], results[`antd:${id}`]);
    }
    // the antd behaviour itself, so a change in antd is seen
    check("clear while open: antd closes only when the value becomes empty", Object.fromEntries(Object.entries(results).filter(([k]) => k.startsWith("antd:")).map(([k, v]) => [k, v.openAfter])), {
      "antd:toUndefined": false, "antd:toEmptyString": true, "antd:ignored": true, "antd:multiple": false,
    });
  });

  await kit("MySelect: option clicks stay inside; empty list in an antd modal (antd vs kit)", async () => {
    const res = {};
    let step = "";
    try {
    for (const impl of ["antd", "kit"]) {
      step = `${impl}: host`;
      await page.evaluate(() => { window.__hostClicks = { antd: 0, kit: 0 }; });
      const host = page.locator(`[data-testid="myhost-${impl}"]`);
      await host.scrollIntoViewIfNeeded();
      const hb = await host.locator(impl === "antd" ? ".ant-select" : ".ps-select").first().boundingBox();
      await page.mouse.click(hb.x + hb.width / 2, hb.y + hb.height / 2);
      await page.waitForTimeout(400);
      step = `${impl}: option`;
      const opt = page.locator(impl === "antd" ? ".ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option" : ".ps-select__popup .ps-select__option").filter({ hasText: /^Monthly$/ }).first();
      const ob = await opt.boundingBox();
      await page.mouse.click(ob.x + ob.width / 2, ob.y + ob.height / 2);
      await page.waitForTimeout(400);
      const shown = await host.locator(impl === "antd" ? ".ant-select-selection-item" : ".ps-select__value").first().textContent();
      res[`pick:${impl}`] = { hostClicks: await page.evaluate((i) => window.__hostClicks[i], impl), shown };
      await page.mouse.click(5, 5);
      await page.waitForTimeout(300);

      step = `${impl}: modal`;
      await page.locator(`[data-testid="open-mymodal-${impl}"]`).click();
      await page.waitForTimeout(600);
      const sel = page.locator(`[data-testid="mymodal"] ${impl === "antd" ? ".ant-select" : ".ps-select"}`);
      const sb = await sel.boundingBox();
      await page.mouse.click(sb.x + sb.width / 2, sb.y + sb.height / 2);
      await page.waitForTimeout(400);
      const listSel = impl === "antd" ? ".ant-select-dropdown:not(.ant-select-dropdown-hidden)" : ".ps-select__popup";
      const list = page.locator(listSel);
      const empty = (await list.count()) > 0 && /No data/.test(await list.first().textContent());
      step = `${impl}: empty list`;
      const lb = await list.first().boundingBox();
      await page.mouse.click(lb.x + lb.width / 2, lb.y + lb.height / 2);
      await page.waitForTimeout(300);
      const modalAfterClick = await page.locator(".ant-modal-wrap:visible").count();
      await page.keyboard.press("Escape");
      await page.waitForTimeout(500);
      res[`modal:${impl}`] = { empty, modalAfterClick, listAfterEsc: await page.locator(listSel).count(), modalAfterEsc: await page.locator(".ant-modal-wrap:visible").count() };
      if (res[`modal:${impl}`].modalAfterEsc) { await page.keyboard.press("Escape"); await page.waitForTimeout(500); }
    }
    } catch (e) { throw new Error(`${step}: ${e.message.split("\n")[0]}`); }
    check("MySelect option click: host onClick not reached, value shown (kit as antd)", res["pick:kit"], res["pick:antd"]);
    check("MySelect option click: antd keeps it inside", res["pick:antd"], { hostClicks: 0, shown: "Monthly" });
    check("MySelect empty list in an antd modal: kit as antd", res["modal:kit"], res["modal:antd"]);
  });

  await kit("kit select in a kit drawer", async () => {
    await openWith("kit drawer");
    await clickAt(box("inDrawer"));
    await clickAt(option("Beta"));
    check("kit select (kit drawer): mouse pick", (await vals()).inDrawer, "beta");
    await clickAt(box("inDrawerSearch"));
    await page.keyboard.type("alp");
    await clickAt(option("Alpha"));
    check("kit select (kit drawer): search + mouse pick", (await vals()).inDrawerSearch, "alpha");
    await clickAt(box("inDrawerMulti"));
    await clickAt(option("Alpha"));
    await clickAt(option("Gamma"));
    check("kit select (kit drawer): multiple mouse picks", (await vals()).inDrawerMulti, ["alpha", "gamma"]);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    check("kit select (kit drawer): Escape closes only the list", { list: await listOpen(), drawers: await shown(KIT_DRAWERS) }, { list: 0, drawers: 1 });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    check("kit select (kit drawer): next Escape closes the drawer", { drawers: await shown(KIT_DRAWERS), closes: (await closes()).kitDrawer }, { drawers: 0, closes: 1 });
  });

  await kit("kit select long list in a kit drawer", async () => {
    await openWith("kit drawer");
    const t0 = Date.now();
    await clickAt(box("inDrawerMany"));
    await page.waitForSelector(".ps-select__popup .ps-select__option");
    const openMs = Date.now() - t0;
    check("kit select (long list): opens with a window of rows, not 2000", (await page.locator(".ps-select__popup .ps-select__option").count()) < 40, true);
    check("kit select (long list): opens promptly", openMs < 1500, true);
    const list = page.locator(".ps-select__popup");
    const lb = await list.boundingBox();
    await page.mouse.move(lb.x + lb.width / 2, lb.y + lb.height / 2);
    for (let i = 0; i < 40; i += 1) await page.mouse.wheel(0, 4000);
    await page.waitForTimeout(300);
    await clickAt(option("Member 1999"));
    check("kit select (long list): wheel to the end + mouse pick", (await vals()).inDrawerMany, "m1999");
    // reopened by a click: the list opens on the selected last option
    await clickAt(box("inDrawerMany"));
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(200);
    const activeInView = () =>
      page.evaluate(() => {
        const a = document.querySelector(".ps-select__option--active");
        const l = document.querySelector(".ps-select__popup");
        if (!a || !l) return "none";
        const ra = a.getBoundingClientRect();
        const rl = l.getBoundingClientRect();
        return ra.top >= rl.top - 1 && ra.bottom <= rl.bottom + 1 ? a.textContent : `${a.textContent} (out of view)`;
      });
    check("kit select (long list): ArrowDown from the selected last option wraps to the first, in view", await activeInView(), "Member 0000");
    await page.keyboard.press("ArrowUp");
    await page.waitForTimeout(200);
    check("kit select (long list): ArrowUp wraps to the last, in view", await activeInView(), "Member 1999");
    await page.keyboard.type("1234");
    await page.waitForTimeout(200);
    check("kit select (long list): search narrows the list", await page.locator(".ps-select__popup .ps-select__option").allInnerTexts(), ["Member 1234"]);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(200);
    check("kit select (long list): Enter picks the search result", (await vals()).inDrawerMany, "m1234");
  });

  await kit("kit select keyboard in a kit drawer", async () => {
    await openWith("kit drawer");
    await clickAt(box("inDrawer"));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(200);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    check("kit select (kit drawer): ArrowDown + Enter picks", (await vals()).inDrawer, "beta");
    check("kit select (kit drawer): drawer still open", await shown(KIT_DRAWERS), 1);
  });

  await kit("kit select in a nested kit drawer", async () => {
    await openWith("kit drawer");
    await clickAt(page.getByRole("button", { name: "Open nested" }));
    await page.waitForTimeout(400);
    await clickAt(box("inNested"));
    await clickAt(option("Gamma"));
    check("kit select (nested drawer): mouse pick", (await vals()).inNested, "gamma");
    check("kit select (nested drawer): both drawers open", await shown(KIT_DRAWERS), 2);
  });

  await kit("kit select in a kit modal", async () => {
    await openWith("kit modal");
    await page.waitForTimeout(300);
    await clickAt(box("inKitModal"));
    await page.keyboard.type("be");
    check("kit select (kit modal): typing reaches the search", await box("inKitModal").locator("input").inputValue(), "be");
    await clickAt(option("Beta"));
    check("kit select (kit modal): mouse pick", (await vals()).inKitModal, "beta");
    await clickAt(box("inKitModal"));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    check("kit select (kit modal): Escape closes only the list", { list: await listOpen(), closes: (await closes()).kitModal || 0 }, { list: 0, closes: 0 });
  });

  await kit("Escape with search text in a drawer (antd vs kit)", async () => {
    const res = {};
    for (const mode of ["single", "multiple", "tags"]) {
      for (const impl of ["antd", "kit"]) {
        const key = `${impl}-${mode}`;
        await page.goto("file://" + path.join(OUT, "kit.html"));
        await page.waitForSelector(".ps-select");
        await clickAt(page.getByRole("button", { name: "esc drawer", exact: true }));
        await page.waitForTimeout(500);
        const root = impl === "antd" ? page.locator(`[data-testid="esc-wrap-antd-${mode}"] .ant-select`) : box(`esc-${key}`);
        const listSel = impl === "antd" ? ".ant-select-dropdown:not(.ant-select-dropdown-hidden)" : ".ps-select__popup";
        const state = () => page.evaluate(([key, impl, listSel]) => {
          const root = impl === "antd" ? document.querySelector(`[data-testid="esc-wrap-antd-${key.split("-")[1]}"] .ant-select`) : document.querySelector(`.ps-select[data-testid="esc-${key}"]`);
          const shown = (sel) => [...root.querySelectorAll(sel)].filter((e) => e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== "hidden" && getComputedStyle(e).opacity !== "0").map((e) => e.textContent);
          return {
            input: root.querySelector("input").value,
            list: !!document.querySelector(listSel),
            value: shown(impl === "antd" ? ".ant-select-selection-item-content, .ant-select-single .ant-select-selection-item" : ".ps-select__value, .ps-select__tag-text"),
            drawerCloses: window.__closes.escDrawer || 0,
            onSearch: (window.__search[key] || []).slice(),
          };
        }, [key, impl, listSel]);
        const steps = [];
        await clickAt(root);
        await page.keyboard.type("ga");
        await page.waitForTimeout(300);
        steps.push(await state());
        for (let i = 0; i < 3; i += 1) {
          await page.keyboard.press("Escape");
          await page.waitForTimeout(700);
          steps.push(await state());
        }
        res[key] = steps;
      }
      // antd single sends onSearch("") twice on that Escape (the native clear of its search input, then
      // its own reset); repeated equal calls are compared as one
      const once = (steps) => steps.map((st) => ({ ...st, onSearch: st.onSearch.filter((t, i, a) => i === 0 || t !== a[i - 1]) }));
      check(`Escape with search text (${mode}): kit as antd`, once(res[`kit-${mode}`]), once(res[`antd-${mode}`]));
    }
    // antd itself, so a change in antd is seen. Single and tags: the first Escape clears the search
    // (onSearch("")) and keeps the list open, the second closes the list, the third reaches the drawer.
    // Multiple: the first clears the search without onSearch and closes the list, the second reaches
    // the drawer.
    const pin = (steps) => steps.map((st) => [st.input, st.list, st.drawerCloses, st.onSearch.join("|")]);
    check("Escape with search text: antd pinned", { single: pin(res["antd-single"]), multiple: pin(res["antd-multiple"]), tags: pin(res["antd-tags"]) }, {
      single: [["ga", true, 0, "g|ga"], ["", true, 0, "g|ga||"], ["", false, 0, "g|ga||"], ["", false, 1, "g|ga||"]],
      multiple: [["ga", true, 0, "g|ga"], ["", false, 0, "g|ga"], ["", false, 1, "g|ga"], ["", false, 1, "g|ga"]],
      tags: [["ga", true, 0, "g|ga"], ["", true, 0, "g|ga|"], ["", false, 0, "g|ga|"], ["", false, 1, "g|ga|"]],
    });
  });

  await kit("kit select in an antd modal", async () => {
    await openWith("antd modal");
    await page.waitForTimeout(400);
    await clickAt(box("inAntModal"));
    await page.keyboard.type("ga");
    await clickAt(option("Gamma"));
    check("kit select (antd modal): search + mouse pick", (await vals()).inAntModal, "gamma");
    await clickAt(box("inAntModal"));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    check("kit select (antd modal): Escape closes only the list", { list: await listOpen(), closes: (await closes()).antModal || 0 }, { list: 0, closes: 0 });
  });

  // A picked value, then typed search text, then Escape three times, inside the kit and the antd
  // modal: the text clears and the value shows again with the list still open, the list closes, and
  // only the third Escape reaches the modal (the order the drawer scenario pins for antd).
  for (const [label, id, key] of [["kit modal", "inKitModal", "kitModal"], ["antd modal", "inAntModal", "antModal"]]) {
    await kit(`Escape with search text in a ${label}`, async () => {
      await openWith(label);
      await page.waitForTimeout(400);
      await clickAt(box(id));
      await clickAt(option("Beta"));
      await clickAt(box(id));
      await page.keyboard.type("ga");
      await page.waitForTimeout(300);
      // the field is read only while it is still on screen (a closed modal may unmount it)
      const state = async () => {
        const there = (await box(id).count()) > 0 && (await box(id).isVisible());
        return {
          input: there ? await box(id).locator("input").inputValue() : null,
          list: await listOpen(),
          value: there ? await box(id).locator(".ps-select__value").allTextContents() : null,
          modalCloses: (await closes())[key] || 0,
        };
      };
      const steps = [await state()];
      for (let i = 0; i < 3; i += 1) {
        await page.keyboard.press("Escape");
        await page.waitForTimeout(500);
        steps.push(await state());
      }
      check(`Escape with search text (${label}): text, value, list, modal`, steps.map((st, i) => (i === 3 ? { list: st.list, modalCloses: st.modalCloses } : st)), [
        { input: "ga", list: 1, value: [], modalCloses: 0 },
        { input: "", list: 1, value: ["Beta"], modalCloses: 0 },
        { input: "", list: 0, value: ["Beta"], modalCloses: 0 },
        { list: 0, modalCloses: 1 },
      ]);
    });
  }

  await kit("kit select in an antd drawer", async () => {
    await openWith("antd drawer");
    await page.waitForTimeout(400);
    await clickAt(box("inAntDrawer"));
    await clickAt(option("Alpha"));
    check("kit select (antd drawer): mouse pick", (await vals()).inAntDrawer, "alpha");
    check("kit select (antd drawer): drawer stays open", (await closes()).antDrawer || 0, 0);
  });

  await kit("kit select in a kit dropdown panel", async () => {
    await openWith("panel");
    await clickAt(box("inPanel"));
    await clickAt(option("Beta"));
    check("kit select (dropdown panel): mouse pick", (await vals()).inPanel, "beta");
    check("kit select (dropdown panel): panel stays open", await shown('[data-testid="panel"]'), 1);
  });

  await kit("kit select in a kit popover", async () => {
    await openWith("popover");
    await clickAt(box("inPopover"));
    await clickAt(option("Gamma"));
    check("kit select (popover): mouse pick", (await vals()).inPopover, "gamma");
    check("kit select (popover): popover stays open", await shown('[data-testid="popover"]'), 1);
  });
}

(async () => {
  try {
    const css = compileTailwind();
    if (process.env.PS_BROWSER_DEBUG) console.error("[run] bundling");
    await bundle(css);
    if (HAS_KIT_SELECT) await bundle(css, "kit-select.entry.jsx", "kit");
    if (HAS_KIT_DATE) await bundle(css, "kit-date.entry.jsx", "date");
    if (HAS_KIT_AUTOCOMPLETE) {
      const stub = path.join(__dirname, "stubs/member-search-stubs.js");
      await bundle(css, "kit-member-search.entry.jsx", "ms", [
        /^react-redux$/,
        /^react-router-dom$/,
        /^axios$/,
        /profileSubscriptionSlice$/,
        /features\/profiles\/SearchProfile$/,
        /context\/UnsavedFormContext$/,
      ].map((re) => [re, stub]), { REACT_APP_PROFILE_SERVICE_URL: "https://profile.example.test/api" });
    }
    if (HAS_KIT_UPLOAD) await bundle(css, "kit-upload.entry.jsx", "upload");
    if (HAS_POSSIBLE_DUPLICATE) await bundle(css, "possible-duplicate.entry.jsx", "dup");
    if (HAS_KIT_TABLE) await bundle(css, "kit-table.entry.jsx", "table");
    if (process.env.PS_BROWSER_DEBUG) console.error("[run] bundled");
    await run();
  } catch (e) {
    console.error("test run failed:", e.message);
    process.exitCode = 1;
    return;
  } finally {
    fs.rmSync(OUT, { recursive: true, force: true });
  }
  for (const r of results) {
    console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.ok ? "" : `\n      expected ${JSON.stringify(r.expected)}\n      got      ${JSON.stringify(r.actual)}`}`);
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed (app: ${APP === REPO ? "this repo" : APP})`);
  if (failed) process.exitCode = 1;
})();
