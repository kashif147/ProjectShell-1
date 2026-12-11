import fs from "fs";
import path from "path";

// Guard for a DEV regression (2026-12-11): a blanket reduced-motion rule over `.ps-ui *` cut Ant
// Design's popup entry animation to ~0ms, so the top-bar member search list rendered off-screen for
// users with "Reduce motion" on. Kit components use motion-reduce: variants instead.
describe("kit stylesheet", () => {
  it("has no blanket reduced-motion rule over kit descendants", () => {
    const css = fs.readFileSync(path.join(__dirname, "tailwind.css"), "utf8");
    const blocks = css.match(/@media\s*\(prefers-reduced-motion[^{]*\{[\s\S]*?\}\s*\}/g) || [];
    blocks.forEach((b) => expect(b).not.toMatch(/\.ps-ui\)?\s*:?where\(\s*\*|\.ps-ui\s+\*/));
    expect(blocks.filter((b) => /ps-ui/.test(b))).toHaveLength(0);
  });
});

// Every kit class string that moves something must say what happens under "Reduce motion".
// Colour-only transitions (tw-transition-colors) are allowed without a pair.
const MOVING = /(^|\s)(?:[a-z0-9-]+:)*tw-(animate-(?!none)[\w-[\]]+|transition(?!-colors|-none)(?:-[\w[\],-]+)?)(?=\s|$)/;
function* sourceFiles(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* sourceFiles(p);
    else if (/\.(js|jsx)$/.test(entry.name) && !/\.test\./.test(entry.name)) yield p;
  }
}

describe("reduced motion in kit components", () => {
  it("pairs every animation or movement transition with a motion-reduce: class", () => {
    const missing = [];
    for (const file of sourceFiles(path.join(__dirname, "..", ".."))) {
      const src = fs.readFileSync(file, "utf8");
      if (!src.includes("tw-")) continue;
      for (const [, cls] of src.matchAll(/["'`]([^"'`\n]*\btw-[^"'`\n]*)["'`]/g)) {
        if (MOVING.test(cls) && !/motion-reduce:tw-(animate|transition)-none/.test(cls)) {
          missing.push(`${path.relative(process.cwd(), file)}: ${cls.trim().slice(0, 120)}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("toasts: Sonner's injected styles stay scoped and switch motion off under Reduce motion", () => {
    const css = fs.readFileSync(require.resolve("sonner/dist/styles.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).toMatch(/@media \(prefers-reduced-motion\)\s*\{[^}]*\[data-sonner-toast\][^}]*animation:\s*none/);
    const selectors = [];
    css.replace(/(^|\})\s*([^{}@]+)\{/g, (m, a, s) => selectors.push(...s.split(",").map((x) => x.trim())));
    const unscoped = selectors.filter(
      (s) => s && !/^(from|to|\d+%)$/.test(s) && !/\[data-sonner|\.sonner-|\[data-rich-colors|\[data-styled/.test(s),
    );
    expect(unscoped.filter((s) => !/^html\[dir=/.test(s))).toEqual([]);
    // The only rules on <html> just define Sonner's own custom properties.
    for (const [, body] of css.matchAll(/html\[dir=[^{]*\{([^}]*)\}/g)) {
      body.split(";").map((d) => d.trim()).filter(Boolean).forEach((d) => expect(d).toMatch(/^--toast-/));
    }
  });
});
