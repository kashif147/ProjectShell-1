import { centsToEuroText, eurosTextToCents } from "./moneyCents";

test.each([
  ["", 0], ["  ", 0], [null, 0], [undefined, 0],
  ["0.01", 1], ["1", 100], ["1.00", 100], ["10.10", 1010], ["15.15", 1515], ["100.00", 10000],
  ["15.1", 1510], ["15.", 1500], [".5", 50], [" 15.15 ", 1515], ["0", 0], ["0.00", 0],
  ["5.05", 505], ["1.13", 113], ["4.35", 435], ["0.29", 29], ["1234567.89", 123456789],
])("eurosTextToCents(%p) = %p", (text, cents) => {
  expect(eurosTextToCents(text)).toBe(cents);
});

test.each(["10.105", "0.001", "-1", "+1", "1,50", "1e3", "abc", ".", "1.2.3", "€5", "99999999999999999999"])(
  "eurosTextToCents(%p) is refused (null)",
  (text) => {
    expect(eurosTextToCents(text)).toBeNull();
  },
);

test("sums exactly where floats do not", () => {
  expect(5.05 + 10.1).not.toBe(15.15);
  expect(eurosTextToCents("5.05") + eurosTextToCents("10.10")).toBe(1515);
  // every two-decimal value up to 1000.00 converts to its exact cent count
  for (let c = 0; c <= 100000; c += 1) {
    expect(eurosTextToCents(centsToEuroText(c))).toBe(c);
  }
});

test.each([[0, "0.00"], [1, "0.01"], [1515, "15.15"], [10000, "100.00"], [-505, "-5.05"]])(
  "centsToEuroText(%p) = %p",
  (cents, text) => {
    expect(centsToEuroText(cents)).toBe(text);
  },
);
