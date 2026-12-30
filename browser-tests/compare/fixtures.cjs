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
).concat(
  // work locations (the salary deduction form's "Employed at"): invented names
  ["Riverside Clinic", "Hilltop Hospital", "Harbour Care Centre"].map((name, i) => ({ _id: `LKWL${i}`, lookupname: name, code: `WL-${i}`, isActive: true, lookuptypeId: { _id: "LTWL", code: "WL", lookuptype: "Work Location" } })),
);

// Payment forms (profile-service), one per type, each holding a value not in its select's list
// (bank, work location, country). IE29AIBK93115212345678 is the published example IBAN.
const PF = (id, formType, section) => ({ _id: id, status: "draft", formType, membershipNumber: "HB-000001", ...section });
const PAYMENT_FORMS = {
  "HPF-SO": PF("HPF-SO", "STANDING_ORDER", { standingOrder: { debtorBankName: "Example Savings Bank", debtorIbanPlain: "IE29AIBK93115212345678", startDate: "2027-01-04T00:00:00.000Z", paymentFrequency: "Quarterly", installmentAmountEur: 74.75, annualMembershipFeeEur: 299, authorisationMode: "digital" } }),
  "HPF-SD": PF("HPF-SD", "SALARY_DEDUCTION", { salaryDeduction: { memberFullName: "ANN EXAMPLE", employedAt: "Example General Hospital", payrollStaffNo: "P0001", commencingDate: "2027-01-04T00:00:00.000Z", authorisationMode: "digital" } }),
  // the salary deduction form with "Authorisation on file" chosen and no scan yet (3g-3)
  "HPF-SDF": PF("HPF-SDF", "SALARY_DEDUCTION", { salaryDeduction: { memberFullName: "ANN EXAMPLE", employedAt: "Example General Hospital", payrollStaffNo: "P0001", commencingDate: "2027-01-04T00:00:00.000Z", authorisationMode: "on_file" } }),
  "HPF-DD": PF("HPF-DD", "DD_MANDATE", { directDebitMandate: { debtorName: "Ann Example", debtorAddress: "1 Example Street", debtorCity: "Exampletown", debtorPostcode: "X00 X000", debtorCountry: "Northern Example", debtorIbanPlain: "IE29AIBK93115212345678", signedDate: "2026-12-01T00:00:00.000Z", authorisationMode: "digital", paymentTypeRecurrent: true } }),
};
// 3h-5: the same forms approved (read-only in the drawer)
for (const id of ["HPF-SO", "HPF-SD", "HPF-DD"]) PAYMENT_FORMS[`${id}A`] = { ...PAYMENT_FORMS[id], _id: `${id}A`, status: "active" };

// Cases (issue-service, profile-service groups, user-service team users): invented values.
const code = (pairs) => pairs.map(([c, d], i) => ({ id: `${c}-ID${i}`, code: c, displayName: d }));
const ISSUE = {
  _id: "I1", issueType: "IR", caseTitle: "Rota dispute", internalReferenceNumber: "IR-0001",
  issueStatus: "ACTIVE", priority: "MEDIUM", issueSource: null, origin: null, resolution: null,
  owner: { team: "IRO", userId: "U1" }, ownerName: "Alex Officer", members: [], memberIds: [], linkedIssueIds: [],
  groupId: null, caseType: "INDV", issueDesignation: null, description: "<p>Example case.</p>",
  createdOn: "2026-01-05T10:00:00.000Z", dateReceived: "2026-01-05T10:00:00.000Z", createdByName: "Sam Officer",
};
const ISSUE_LOOKUPS = {
  issueTypes: code([["IR", "Industrial Relations"], ["COMPLAINT", "Complaint"]]),
  origins: code([["EMAIL", "Email"], ["PHONE", "Phone"], ["WALKIN", "Walk-in"]]),
  issueSources: code([["MEM", "Member"], ["EMP", "Employer"], ["OTHR-IS", "Other"]]),
  priorities: code([["LOW", "Low"], ["MEDIUM", "Medium"], ["HIGH", "High"]]),
  caseTypes: code([["INDV", "Individual"], ["GROUP", "Group"], ["NATIONAL", "National"]]),
  complaintTypes: [], criteriaLetterStatuses: [], legislations: [], allIssueStatuses: [],
};

// Member audit history (audit-service): invented changes in the last hours, by invented users.
const auditAgo = (min) => new Date(Date.now() - min * 60000).toISOString();
const AUDIT_ITEMS = [
  ["forename", "Ann", "Anne", "Ann Example"],
  ["surname", "Smyth", "Smith", "Bob Sample"],
  ["dateOfBirth", "1990-01-01", "1990-01-02", "Cara Test"],
  ["mobileNumber", "0870000000", "0871111111", "Ann Example"],
  ["gender", "Female", "Other", "Dan Demo"],
  ["eircode", "D01 X000", "D02 Y000", "Bob Sample"],
  ["countryPrimaryQualification", "Ireland", "France", "Cara Test"],
  ["telephoneNumber", "010000000", "011111111", "Dan Demo"],
].map(([field, oldValue, newValue, actorDisplayName], i) => ({ auditLogId: `AL${i}`, field, oldValue, newValue, actorDisplayName, occurredAt: auditAgo(5 + i * 7), resourceType: "profile", action: "update" }));

const RULES = [
  // event image upload (3g-2): a fictional image url back
  ["POST", /\/events\/draft\/image$/, { success: true, data: { url: "https://assets.example.test/event.png" } }],
  // tenant branding upload (3g): a fictional asset url back
  ["POST", /\/tenants\/T1\/branding\/assets$/, { data: { url: "https://assets.example.test/logo.png" } }],
  // the evidence uploads (3g-3): the same form back
  ["POST", /\/payment-forms\/HPF-(SO|SD|SDF|DD)\/upload-(paper|signed)$/, (p) => ({ data: { paymentForm: PAYMENT_FORMS[p.split("/").slice(-2)[0]] } })],
  ["GET", /\/payment-forms\/HPF-(SO|SD|SDF|DD)A?$/, (p) => ({ data: { paymentForm: PAYMENT_FORMS[p.split("/").pop()] } })],
  ["GET", /\/countries$/, { data: [{ _id: "CIE", name: "Ireland" }, { _id: "CFR", name: "France" }, { _id: "CDE", name: "Germany" }] }],
  // year-end renewal (subscription-service): three invented years, no batch yet
  ["GET", /\/renewalBatches\/year-options$/, { data: { defaultFiscalYear: 2026, years: [{ fiscalYear: 2027, status: "NOT_STARTED", canCreatePreview: true }, { fiscalYear: 2026, status: "NOT_STARTED", canCreatePreview: true }, { fiscalYear: 2025, status: "COMPLETED", canCreatePreview: false }] } }],
  ["GET", /\/renewalBatches\/by-year\/\d+$/, { data: null }],
  // a pending payment batch (account-service), no rows
  ["GET", /\/batch-details\/HB1$/, { data: { _id: "HB1", batchStatus: "Pending", referenceNumber: "HB-0001", description: "Example batch", batchPayments: [], batchExceptions: [] } }],
  ["GET", /\/audit-logs\/member\/HP1$/, { items: AUDIT_ITEMS, total: AUDIT_ITEMS.length }],
  // communication-service email templates (the campaign drawer's template select)
  ["GET", /\/templates$/, { data: { templates: [{ _id: "T1", name: "Welcome" }, { _id: "T2", name: "Renewal reminder" }, { _id: "T3", name: "Winter news" }] } }],
  // [method, path pattern, body]
  ["GET", /\/lookup(s)?\/?$/i, { success: true, data: LOOKUPS }],
  ["GET", /\/lookuptype(s)?\/?$/i, { success: true, data: [] }],
  // Entra provisioning: the roles a connection's default role may be (invented)
  // member search (profile-service, 3f): three fictional members for any text
  ["GET", /\/profile\/search$/, { data: { results: [
    { _id: "HM1", membershipNumber: "EX102", personalInfo: { forename: "Ann", surname: "Example" }, contactInfo: { personalEmail: "ann@example.com" } },
    { _id: "HM2", membershipNumber: "EX10", personalInfo: { forename: "Bob", surname: "Sample" }, contactInfo: { personalEmail: "bob@example.com" } },
    { _id: "HM3", membershipNumber: "ZZ100", personalInfo: { forename: "Cara", surname: "Test" }, contactInfo: {} },
  ] } }],
  // cases
  ["GET", /\/issues\/search$/, { data: [{ _id: "I2", caseTitle: "Overtime claim", internalReferenceNumber: "IR-0002" }, { _id: "I3", caseTitle: "Grading appeal", internalReferenceNumber: "IR-0003" }] }],
  ["GET", /\/issues\/I1$/, { data: ISSUE }],
  ["GET", /\/issues\/I1\/(activities|history|attachments)$/, { data: [] }],
  ["GET", /\/issue-dropdown-lookups$/, { data: ISSUE_LOOKUPS }],
  ["GET", /\/issue-statuses$/, { data: code([["ACTIVE", "Active"], ["PENDING", "Pending"], ["OTHER", "Other"], ["CLOSED", "Closed"]]) }],
  ["GET", /\/resolutions$/, { data: code([["RES", "Resolved"], ["WD", "Withdrawn"], ["OTHR", "Other"]]) }],
  ["GET", /\/issue-designations$/, { data: code([["GRV", "Grievance"], ["DSC", "Disciplinary"], ["GRD", "Grading"]]) }],
  ["GET", /\/groups$/, { data: { groups: [{ _id: "G1", name: "Ward A", membershipMode: "STATIC" }, { _id: "G2", name: "Region South", membershipMode: "DYNAMIC" }] } }],
  ["GET", /\/roles\/users\/by-permission$/, { data: [{ _id: "U1", userFullName: "Alex Officer" }, { _id: "U2", userFullName: "Sam Officer" }] }],
  // policy permissions (permmgmt, 4b-2): invented permissions for the admin grid
  ["GET", /\/permissions$/, { data: [
    { _id: "PM1", name: "View cases", code: "CASE_READ", category: "CASES", resource: "case", action: "read", level: 10, isActive: true, isSystemPermission: true, description: "See case records" },
    { _id: "PM2", name: "Edit cases", code: "CASE_WRITE", category: "CASES", resource: "case", action: "write", level: 30, isActive: true, isSystemPermission: false, description: "Change case records" },
    { _id: "PM3", name: "Approve batches", code: "BATCH_APPROVE", category: "FINANCE", resource: "batch", action: "approve", level: 60, isActive: false, isSystemPermission: false, description: "Approve payment batches" },
    { _id: "PM4", name: "Archive events", code: "EVENT_DELETE", category: "EVENTS", resource: "event", action: "delete", level: 40, isActive: true, isSystemPermission: false, description: "Remove past events" },
  ] }],
  ["GET", /\/auth-connections\/default-role-options$/, { success: true, data: [{ _id: "R1", name: "Regional Officer", code: "REO" }, { _id: "R2", name: "Read Only", code: "RO" }] }],
];

// the harness's own payload sink (screens.entry.jsx postPayload)
RULES.push(["POST", /\/harness\/credit-note-payload$/, { ok: true }]);

function fixture(method, pathname) {
  for (const [m, re, body] of RULES) {
    if (m === method && re.test(pathname)) return json(typeof body === "function" ? body(pathname) : body);
  }
  return null;
}

module.exports = { fixture, RULES };
