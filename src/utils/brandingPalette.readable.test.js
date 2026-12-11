import { contrastRatio, readableOnWhite } from "./brandingPalette";

describe("readableOnWhite", () => {
  it.each(["#f5b800", "#ffd400", "#9ee6ff", "#0d9488", "#ffffff"])("brings %s to at least 4.5:1 on white", (hex) => {
    const out = readableOnWhite(hex, 4.5);
    expect(contrastRatio(out, "#ffffff")).toBeGreaterThanOrEqual(4.5);
  });

  it("leaves a colour that already passes unchanged", () => {
    expect(readableOnWhite("#215e97", 4.5)).toBe("#215e97");
  });

  it("supports a lower target for focus rings", () => {
    const out = readableOnWhite("#f5b800", 3.2);
    expect(contrastRatio(out, "#ffffff")).toBeGreaterThanOrEqual(3.2);
    expect(contrastRatio(out, "#ffffff")).toBeLessThan(4.5);
  });

  it("returns null for an invalid colour", () => {
    expect(readableOnWhite("not-a-colour")).toBeNull();
  });
});
