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
