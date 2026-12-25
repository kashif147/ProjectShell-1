/**
 * Guard: no Upload in the CRM sends files to a third-party host by itself.
 *
 * The Add New Profile upload (MyDeatails) used to post every chosen file straight to a public mock
 * service and showed hard-coded sample files that linked to an outside site (contained
 * 2026-12-23). Files go only to ProjectShell services, through `customRequest` or an API module;
 * an `action` with a literal http(s) URL, or a known mock / sample host, fails here.
 */
const fs = require("fs");
const path = require("path");

const SRC = path.join(__dirname, "..", "..");
const SELF = path.basename(__filename);

function sourceFiles(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) sourceFiles(p, out);
    // app code only: tests post to fictional hosts on purpose (e.g. upload.parity.test.jsx)
    else if (/\.(js|jsx)$/.test(name) && !/\.test\.(js|jsx)$/.test(name) && name !== SELF) out.push(p);
  }
  return out;
}

const files = sourceFiles(SRC).map((p) => ({ p: path.relative(SRC, p), t: fs.readFileSync(p, "utf8") }));

test("no upload action points at a literal http(s) URL", () => {
  const hits = files.filter(({ t }) => /\baction\s*[:=]\s*\{?\s*["'`]https?:\/\//.test(t)).map(({ p }) => p);
  expect(hits).toEqual([]);
});

test("no mock or sample upload host is referenced", () => {
  const hits = files.filter(({ t }) => /mockapi\.io|www\.bise\.com/.test(t)).map(({ p }) => p);
  expect(hits).toEqual([]);
});

test("Add New Profile's upload is disabled and sends nothing", () => {
  const t = files.find(({ p }) => p.endsWith(path.join("component", "common", "MyDeatails.jsx"))).t;
  const props = t.slice(t.indexOf("  const props = {"), t.indexOf("};", t.indexOf("  const props = {")));
  expect(props).toMatch(/disabled:\s*true/);
  expect(props).toMatch(/beforeUpload:\s*\(\)\s*=>\s*false/);
  expect(props).not.toMatch(/\baction\b|defaultFileList/);
});
