// Network answers for the comparison harness. Fictional data only: never copy records, ids,
// names, URLs or tokens from DEV, UAT or production into this file.
//
// compare.cjs calls fixture(method, pathname) for every request the page makes. A match is
// answered with its body; anything else is aborted (the screens then show their empty or error
// state, the same on both sides). Requests other than GET are recorded by compare.cjs and are
// never answered with success unless a rule below says so.
//
// Add rules as a screen group needs data, e.g. options for a select that loads them from an API.
const json = (body, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });

// Lookup values keyed by lookup type code (001 Title, 002 Gender, 016 Duties): invented values.
const LOOKUP_TYPES = { "001": ["Mr", "Mrs", "Ms", "Dr"], "002": ["Female", "Male", "Other"], "016": ["Day duty", "Night duty", "Rota"] };
const LOOKUPS = Object.entries(LOOKUP_TYPES).flatMap(([code, names]) =>
  names.map((name, i) => ({ _id: `LK${code}${i}`, lookupname: name, code: `${code}-${i}`, isActive: true, lookuptypeId: { _id: `LT${code}`, code, lookuptype: `Type ${code}` } })),
);

const RULES = [
  // [method, path pattern, body]
  ["GET", /\/lookup(s)?\/?$/i, { success: true, data: LOOKUPS }],
  ["GET", /\/lookuptype(s)?\/?$/i, { success: true, data: [] }],
  // Entra provisioning: the roles a connection's default role may be (invented)
  ["GET", /\/auth-connections\/default-role-options$/, { success: true, data: [{ _id: "R1", name: "Regional Officer", code: "REO" }, { _id: "R2", name: "Read Only", code: "RO" }] }],
];

function fixture(method, pathname) {
  for (const [m, re, body] of RULES) {
    if (m === method && re.test(pathname)) return json(typeof body === "function" ? body(pathname) : body);
  }
  return null;
}

module.exports = { fixture, RULES };
