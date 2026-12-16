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

function bundle(tailwindCss) {
  const webpack = require(path.join(NM, "webpack"));
  return new Promise((resolve, reject) => {
    webpack(
      {
        mode: "development",
        devtool: false,
        entry: path.join(__dirname, "drawer-popups.entry.jsx"),
        output: { path: OUT, filename: "bundle.js" },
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
        plugins: [new webpack.DefinePlugin({ "process.env.NODE_ENV": JSON.stringify("development") })],
      },
      (err, stats) => {
        if (err) return reject(err);
        if (stats.hasErrors()) {
          const { errors } = stats.toJson({ all: false, errors: true });
          return reject(new Error(errors.slice(0, 3).map((e) => e.message).join("\n")));
        }
        fs.writeFileSync(
          path.join(OUT, "index.html"),
          '<!DOCTYPE html><html><body><div id="root"></div><script src="bundle.js"></script></body></html>',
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

  check("no page errors", pageErrors, []);
  await browser.close();
}

(async () => {
  try {
    await bundle(compileTailwind());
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
