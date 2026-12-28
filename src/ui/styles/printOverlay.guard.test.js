/**
 * Guard: a print rule that hides an Ant Design overlay must also hide the kit overlay that replaced it.
 *
 * Kit overlays don't carry antd class names, so a print stylesheet listing only `.ant-drawer` /
 * `.ant-dropdown` stops hiding them once a screen moves to the kit (found when closing Phase 2:
 * the global print rule in GlobalChatbot.css hid every antd drawer, but not kit drawers).
 */
const fs = require("fs");
const path = require("path");

const SRC = path.join(__dirname, "..", "..");
const PAIRS = [
  { antd: /\.ant-drawer(?![\w-])/, kit: "[data-ps-drawer]" },
  { antd: /\.ant-dropdown(?![\w-])/, kit: "[data-ps-menu]" },
  // Phase 4a: the standalone pagers moved to the kit Pagination
  { antd: /\.ant-pagination(?![\w-])/, kit: ".ps-pagination" },
];

function cssFiles(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) cssFiles(p, out);
    else if (name.endsWith(".css")) out.push(p);
  }
  return out;
}

function printBlocks(css) {
  const blocks = [];
  const re = /@media\s+print\s*\{/g;
  let m;
  while ((m = re.exec(css))) {
    let i = m.index + m[0].length;
    let depth = 1;
    const start = i;
    while (depth && i < css.length) {
      if (css[i] === "{") depth += 1;
      else if (css[i] === "}") depth -= 1;
      i += 1;
    }
    blocks.push(css.slice(start, i - 1));
  }
  return blocks;
}

// Selector lists (inside print blocks) whose declarations hide the element.
function hidingRules(block) {
  const rules = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(block))) {
    if (/display\s*:\s*none|visibility\s*:\s*hidden/.test(m[2])) {
      rules.push(m[1].replace(/\/\*[\s\S]*?\*\//g, ""));
    }
  }
  return rules;
}

test("print rules hiding antd drawers, menus or pagination also hide the kit equivalents", () => {
  const problems = [];
  for (const file of cssFiles(SRC)) {
    const css = fs.readFileSync(file, "utf8");
    for (const block of printBlocks(css)) {
      for (const selectors of hidingRules(block)) {
        for (const { antd, kit } of PAIRS) {
          if (antd.test(selectors) && !selectors.includes(kit)) {
            problems.push(`${path.relative(SRC, file)}: "${selectors.trim().replace(/\s+/g, " ")}" lacks ${kit}`);
          }
        }
      }
    }
  }
  expect(problems).toEqual([]);
});
