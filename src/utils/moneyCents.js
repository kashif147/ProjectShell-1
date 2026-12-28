/**
 * Exact euro text -> whole cents, without floating-point arithmetic.
 *
 * Monetary-unit contract with account-service (P0 fix, 2026-12-28): amounts are sent as
 * `amountCents`, a positive whole number of cents (EUR 15.15 -> 1515). Typed euro text is converted
 * digit by digit, so 5.05 + 10.10 is 505 + 1010 = 1515 cents, never 1514.9999999999998.
 *
 * eurosTextToCents(text):
 *   - "" / whitespace / null / undefined -> 0 (an empty field adds nothing)
 *   - "15", "15.1", "15.15", " 15.15 ", "0.01", ".5" -> 1500, 1510, 1515, 1515, 1, 50
 *   - anything else (more than two decimals, a sign, a comma, letters, exponent, too large) -> null
 */
const EURO_TEXT = /^(\d*)(?:\.(\d{0,2}))?$/;

export function eurosTextToCents(text) {
  if (text == null) return 0;
  const t = String(text).trim();
  if (t === "") return 0;
  const m = EURO_TEXT.exec(t);
  if (!m || (m[1] === "" && !m[2])) return null;
  const euros = m[1] === "" ? 0 : Number(m[1]);
  const cents = euros * 100 + Number((m[2] || "").padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

/** Whole cents -> euro text with two decimals ("15.15"); exact for any safe integer. */
export function centsToEuroText(cents) {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/**
 * Largest Manual Payment Entry total (owner, 2026-12-28): EUR 1,000.00, the same limit
 * account-service applies to `amountCents` (MAX_MANUAL_PAYMENT_CENTS there).
 */
export const MAX_MANUAL_PAYMENT_CENTS = 100000;
