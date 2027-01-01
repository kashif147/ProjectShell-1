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

// ---- 4b-2b: rows for every MyTable screen (fictional: invented names at example.com, invented ids,
// amounts and dates). About two dozen rows each, so the page size and next page can be driven.
const N = 24;
const FIRST = ["Ann", "Bob", "Cara", "Dan", "Eve", "Finn", "Gail", "Hugh"];
const LAST = ["Example", "Sample", "Test", "Demo", "Placeholder", "Mock"];
const person = (i) => ({ first: FIRST[i % FIRST.length], last: LAST[(i * 5) % LAST.length] });
const fullName = (i) => `${person(i).first} ${person(i).last}`;
const email = (i) => `${person(i).first.toLowerCase()}.${person(i).last.toLowerCase()}${i}@example.com`;
const day = (i, month = 11) => `2026-${String(month).padStart(2, "0")}-${String(1 + (i % 28)).padStart(2, "0")}T${String(8 + (i % 9)).padStart(2, "0")}:00:00.000Z`;
const rows = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const CATS = ["general", "student", "retired"];

const DUP_MATCH = (type) => (i) => ({
  sourceType: type, sourceId: `H${type[0]}${i}`, matchId: `HMT${type[0]}${i}`, name: fullName(i), membershipCategory: CATS[i % 3],
  membershipNumber: `HM${2000 + i}`, email: email(i), mobile: `0800 000 ${String(100 + i)}`, classification: ["EXACT", "STRONG", "POSSIBLE"][i % 3],
  matchType: ["EXACT", "STRONG", "POSSIBLE"][i % 3], score: 90 - i, matchedFields: ["email", "dateOfBirth"].slice(0, 1 + (i % 2)),
});
const DUP_DATA = { data: { matchingProfiles: rows(N, DUP_MATCH("PROFILE")), matchingApplications: rows(6, DUP_MATCH("APPLICATION")), duplicateReview: { status: "pending", auditHistory: [] }, applicationStatus: "submitted" } };
const PROFILE_DUP = { data: { matchingProfiles: rows(N, DUP_MATCH("PROFILE")), sourceProfile: { _id: "HP1", name: "Ann Example", membershipNumber: "HM1001" } } };

const LEDGER = rows(30, (i) => ({
  _id: `HL${String(i).padStart(2, "0")}`, date: day(i, 10), createdAt: day(i, 10), docType: ["INV", "RCP", "CRN"][i % 3], docNo: `HD-${1000 + i}`,
  memo: `Example ledger line ${i + 1}`, reference: `HR-${1000 + i}`, paymentType: ["Card", "Deduction", "Standing order"][i % 3],
  entries: [{ memberId: "HM1001", dc: i % 3 === 0 ? "D" : "C", amount: 10 + ((i * 7) % 90) }],
}));

// account-service batches: deductions, standing orders and cheques mixed; answered by batchType
const BATCHES = rows(26, (i) => ({ _id: `HBD${i}`, description: `Example batch ${String.fromCharCode(65 + (i % 26))}`, type: ["Deduction", "standing order", "Cheque"][i % 3], referenceNumber: `HBR-${500 + i}`, batchDate: day(i), paymentDate: day(i), workLocation: ["Riverside Clinic", "Hilltop Hospital"][i % 2], batchStatus: ["processed", "Pending", "failed", "queued"][i % 4], comments: `Example comment ${i + 1}`, createdAt: day(i), createdBy: fullName(i), batchPayments: rows(1 + (i % 3), (k) => ({ fileRow: { valueForPeriodSelected: 1000 + k * 250 } })), batchExceptions: [], totalTransactions: 1 + (i % 3), processedTransactions: i % 2 }));

const RULES_4B = [
  ["GET", /\/applications\/HAP1\/duplicate-matches$/, DUP_DATA],
  ["GET", /\/profile\/HP1\/duplicate-matches$/, PROFILE_DUP],
  // the member itself (not the payment forms, letters, registrations or applications under /profile/HP1)
  ["GET", /^(?!.*\/(payment-forms|letters|registrations|applications)\/profile\/).*\/profile\/HP1$/, { status: "success", data: { _id: "HP1", membershipNumber: "HM1001", userId: "HU1", personalInfo: { forename: "Ann", surname: "Example" }, contactInfo: { personalEmail: "ann@example.com" } } }],
  ["GET", /\/applications\/profile\/HP1$/, { status: "success", data: { applications: rows(N, (i) => ({ _id: `HAP${i + 10}`, applicationId: `HAP${i + 10}`, membershipCategory: CATS[i % 3], submissionDate: day(i, 9), approvalDate: day(i, 10), joinDate: day(i, 10), approvedBy: fullName(i + 1), applicationStatus: ["approved", "submitted", "rejected"][i % 3] })) } }],
  ["GET", /\/notifications\/admin$/, { data: { data: rows(N, (i) => ({ _id: `HN${i}`, title: `Example notice ${i + 1}`, body: `An example message number ${i + 1}.`, status: ["sent", "delivered", "failed"][i % 3], sentAt: day(i), metadata: { channel: ["email", "sms", "push"][i % 3] } })) } }],
  ["GET", /\/payment-forms\/profile\/HP1$/, { data: { paymentForms: rows(N, (i) => ({ _id: `HPFP${i}`, formType: ["DD_MANDATE", "STANDING_ORDER", "SALARY_DEDUCTION"][i % 3], formTypeLabel: ["Direct debit", "Standing order", "Salary deduction"][i % 3], membershipNumber: "HM1001", status: ["draft", "active", "cancelled"][i % 3], isAuthorized: i % 2 === 0, updatedAt: day(i) })) } }],
  ["GET", /\/registrations\/profile\/HP1$/, { data: rows(N, (i) => ({ _id: `HRG${i}`, title: `Example event ${i + 1}`, registrationType: ["member", "guest"][i % 2], paymentStatus: ["paid", "pending"][i % 2], paymentMethod: ["card", "comp"][i % 2], amount: (i % 4) * 25, status: ["confirmed", "pending", "cancelled"][i % 3], registeredVia: ["portal", "crm"][i % 2], createdAt: day(i) })) }],
  ["GET", /\/reports\/member\/HM1001\/ledger$/, { data: { items: LEDGER } }],
  ["GET", /\/credit-notes$/, { data: [] }],
  ["GET", /\/firebase\/tokens$/, { data: { tokens: rows(N, (i) => ({ userId: `HU${100 + i}`, tenantId: "HT1", platform: ["android", "ios", "web"][i % 3], isActive: i % 4 !== 0, createdAt: day(i), profile: { _id: `HPR${i}`, membershipNumber: `HM${3000 + i}`, personalInfo: { fullName: fullName(i) } } })) } }],
  ["GET", /\/events\/HE1$/, { data: { _id: "HE1", title: "Example winter conference", eventType: "conference", status: "Published", startDate: day(3, 12), endDate: day(4, 12), venue: "Example Hall" } }],
  ["GET", /\/events$/, { data: [{ _id: "HE1", title: "Example winter conference" }, { _id: "HE2", title: "Example spring workshop" }] }],
  ["GET", /\/registrations$/, { data: rows(N, (i) => ({ _id: `HER${i}`, membershipNumber: `HM${4000 + i}`, status: ["confirmed", "pending", "cancelled"][i % 3], approvalStatus: ["approved", "pending_review"][i % 2], paymentStatus: ["paid", "pending"][i % 2], amount: (i % 3) * 20, currency: "EUR", createdAt: day(i), attendeeSnapshot: { firstName: person(i).first, lastName: person(i).last, email: email(i), phone: `0800 000 ${200 + i}`, workLocation: "Riverside Clinic", grade: "Staff" } })) }],
  // account-service batches: deductions, standing orders and others mixed (the pages filter by type)
  ["GET", /\/batch-details$/, (p, q) => ({ data: BATCHES.filter((b) => { const t = new URLSearchParams(q).get("batchType"); return !t || b.type.toLowerCase().startsWith(t.toLowerCase().replace(/s$/, "")); }) })],
  ["PUT", /\/payment-forms\/filter$/, { data: { paymentForms: rows(N, (i) => ({ _id: `HDA${i}`, membershipNumber: `HM${5000 + i}`, memberFullName: fullName(i), formType: "DD_MANDATE", referenceMembershipNo: `HM${5000 + i}`, debtorBankName: "Example Savings Bank", debtorIbanDisplay: "IE29AIBK93115212345678", debtorBic: "EXAMIE2D", paymentFrequency: ["Monthly", "Quarterly"][i % 2], installmentAmountEur: 10 + i, status: "active" })) } }],
  ["GET", /\/payment-forms\/HDA\d+$/, (p) => ({ data: { paymentForm: { _id: p.split("/").pop(), status: "active", formType: "DD_MANDATE", membershipNumber: "HM5000", directDebitMandate: { debtorName: "Ann Example", debtorIbanPlain: "IE29AIBK93115212345678", signedDate: "2026-12-01T00:00:00.000Z", authorisationMode: "digital" } } } })],
  ["GET", /\/direct-debit-runs$/, { data: { items: rows(N, (i) => ({ _id: `HDR${i}`, runNo: `DD-${700 + i}`, runType: ["FIRST", "RECURRING"][i % 2], collectionDate: day(i), status: ["DRAFT", "VALIDATED", "APPROVED", "RECONCILED"][i % 4], totals: { includedCount: 10 + i, includedAmountEur: 100 + i * 12.5 } })) } }],
  // profile-service batches (new graduate, rewards, recruit a friend)
  ["GET", /\/batches$/, (p, q) => ({ data: { batches: rows(N, (i) => ({ id: `HCB${i}`, name: `Example ${new URLSearchParams(q).get("type") || "batch"} ${i + 1}`, date: day(i), batchStatus: ["Draft", "Processed"][i % 2], createdAt: day(i), createdBy: fullName(i), updatedAt: day(i), profileIds: rows(i % 5, (k) => `HP${k}`) })) } })],
  ["GET", /\/product-types\/with-products$/, { data: rows(N, (i) => ({ _id: `HPT${i}`, name: `Example product type ${String.fromCharCode(65 + ((i * 7) % 24))}`, description: `An example product type ${i + 1}`, status: ["Active", "Inactive"][i % 2], createdAt: day(i), createdBy: fullName(i), updatedAt: day(i + 1), updatedBy: fullName(i + 1), products: rows(1 + (i % 3), (k) => ({ _id: `HPD${i}-${k}`, name: `Example product ${k + 1}`, code: `HPC${i}${k}`, status: "Active", currentPricing: { price: 10 + k, currency: "EUR" } })) })) }],
  ["GET", /\/tenants$/, { data: rows(N, (i) => ({ _id: `HT${i}`, name: `Example tenant ${String.fromCharCode(65 + ((i * 5) % 24))}`, code: `HT${100 + i}`, domain: `tenant${i}.example.com`, status: ["active", "inactive"][i % 2], subscription: { plan: ["basic", "premium"][i % 2] }, settings: { maxUsers: 10 + i }, authenticationConnections: [], contactEmail: email(i), createdAt: day(i) })) }],
  ["GET", /\/roles$/, { status: "success", data: rows(N, (i) => ({ _id: `HRL${i}`, name: `Example role ${String.fromCharCode(65 + ((i * 7) % 24))}`, code: `HRC${100 + i}`, level: 10 + (i % 6) * 10, description: `An example role ${i + 1}`, category: ["SYSTEM", "CUSTOM"][i % 2], tenantName: "Example tenant", tenantId: "HT1", permissions: rows(i % 4, (k) => `HPERM${k}`), isActive: i % 3 !== 0, status: "active", createdAt: day(i) })) }],
  ["GET", /\/users$/, { data: rows(N, (i) => ({ _id: `HUS${i}`, userFullName: fullName(i), userFirstName: person(i).first, userLastName: person(i).last, userEmail: email(i), userMemberNumber: `HM${6000 + i}`, userType: ["CRM", "PORTAL"][i % 2], tenantName: "Example tenant", tenantId: "HT1", roles: rows(1 + (i % 3), (k) => ({ _id: `HRL${k}`, name: `Example role ${k + 1}`, code: `HRC${k}` })), userLastLogin: day(i), isActive: i % 3 !== 0 })) }],
];
// the content templates (TemplatesSummary): the three the campaign drawer shows first, then more
const TEMPLATES = [{ _id: "T1", name: "Welcome" }, { _id: "T2", name: "Renewal reminder" }, { _id: "T3", name: "Winter news" }]
  .concat(rows(21, (i) => ({ _id: `T${i + 4}`, name: `Example template ${String.fromCharCode(65 + ((i * 5) % 21))}` })))
  .map((t, i) => ({ ...t, description: `An example template ${i + 1}`, category: ["email", "letter", "sms"][i % 3], status: i % 5 === 4 ? "Inactive" : "Active", createdAt: day(i), updatedBy: fullName(i) }));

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
  // communication-service email templates (the campaign drawer's template select, 4b-2b's
  // TemplatesSummary grid)
  ["GET", /\/templates$/, { data: { templates: TEMPLATES } }],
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

RULES.push(...RULES_4B);

// 4c: the TableComponent pages' list loads (fictional; read-only queries: the PUT / POST filter and
// report requests only ask for rows). Placed first, so they win over the broader 4b rules.
const money = (i) => Math.round((12.5 + i * 7.25) * 100) / 100;
const gridRow = (prefix, i) => ({
  _id: `${prefix}${i}`, id: `${prefix}${i}`, membershipNumber: `HM${7000 + i}`, membershipNo: `HM${7000 + i}`,
  fullName: fullName(i), forename: person(i).first, surname: person(i).last, email: email(i),
  status: ["Active", "Pending", "Closed"][i % 3], createdAt: day(i), updatedAt: day(i + 1), date: day(i),
  amount: money(i), amountCents: Math.round(money(i) * 100), description: `Example entry ${i + 1}`,
});
const ISSUE_TYPES = ["IR", "COMPLAINT", "FTP", "DP"];
const RULES_4C = [
  ["GET", /\/issues$/, { data: rows(N, (i) => ({
    _id: `HIS${i}`, internalReferenceNumber: `${ISSUE_TYPES[i % 4]}-${String(100 + i).padStart(4, "0")}`, caseTitle: `Example case ${i + 1}`,
    issueType: ISSUE_TYPES[i % 4], issueStatus: i % 3 === 2 ? "CLOSED" : "ACTIVE", priority: ["LOW", "MEDIUM", "HIGH"][i % 3],
    dateReceived: day(i), owner: { team: "IRO", userId: `HU${i % 3}` }, ownerName: fullName(i + 3), createdByName: fullName(i + 5),
    members: [{ fullName: fullName(i), membershipNumber: `HM${7000 + i}` }], memberIds: [], memberNames: [fullName(i)],
  })) }],
  ["PUT", /\/profile\/filter$/, { data: { results: rows(N, (i) => ({ ...gridRow("HPS", i), personalInfo: { forename: person(i).first, surname: person(i).last }, contactInfo: { personalEmail: email(i) } })), count: N, total: N, page: 1, limit: 500, totalPages: 1 } }],
  ["PUT", /\/applications\/filter$/, { data: { applications: rows(N, (i) => ({ ...gridRow("HAS", i), applicationId: `HAS${i}`, applicationStatus: ["submitted", "draft", "approved"][i % 3], personalDetails: { personalInfo: { forename: person(i).first, surname: person(i).last } } })) } }],
  ["PUT", /\/payment-forms\/filter$/, { data: { paymentForms: rows(N, (i) => ({ ...gridRow("HPF", i), formType: ["SD19", "SBO"][i % 2], formStatus: ["received", "processed"][i % 2] })) } }],
  ["PUT", /\/subscriptions\/filter$/, { data: { data: rows(N, (i) => ({ ...gridRow("HSS", i), subscriptionStatus: ["Active", "Lapsed"][i % 2], subscriptionYear: 2026 })), count: N } }],
  ["POST", /\/reports\/membership\/(creditors-list|debtors-list|listing)$/, { status: "success", data: { rows: rows(N, (i) => ({ ...gridRow("HRP", i), balance: money(i), balanceCents: Math.round(money(i) * 100) })), total: N } }],
  ["GET", /\/transfer-request$/, { data: rows(N, (i) => ({ ...gridRow("HTR", i), requestDate: day(i), currentWorkLocationName: "Riverside Clinic", requestedWorkLocationName: "Hilltop Hospital" })) }],
  ["GET", /\/journal\/credit-notes$/, { data: { items: rows(N, (i) => ({ ...gridRow("HCN", i), docNo: `CN-${3000 + i}`, memberId: `HM${7000 + i}`, status: ["Draft", "Approved", "Cancelled"][i % 3] })) } }],
  ["GET", /\/reports\/general-ledger$/, { data: { items: rows(N, (i) => ({ ...gridRow("HGL", i), docNo: `GL-${4000 + i}`, accountCode: ["1400", "4000", "2020"][i % 3], dc: i % 2 ? "C" : "D" })), totalRows: N } }],
  ["GET", /\/finance\/journal-adjustments$/, { data: { items: rows(N, (i) => ({ ...gridRow("HJA", i), docNo: `JA-${5000 + i}`, status: ["DRAFT", "APPROVED"][i % 2] })) } }],
  ["GET", /\/payments\/attempts$/, { data: { results: rows(N, (i) => ({ ...gridRow("HPA", i), paymentIntentId: `pi_example_${i}`, status: ["succeeded", "processing", "failed"][i % 3], currency: "eur" })) } }],
  ["GET", /\/finance\/reconciliation$/, { data: { items: rows(N, (i) => ({ ...gridRow("HRC", i), reference: `BANK-${6000 + i}`, matchStatus: ["unmatched", "matched"][i % 2] })) } }],
  ["GET", /\/reports\/refunds$/, { data: { refunds: rows(N, (i) => ({ ...gridRow("HRF", i), refundId: `HRF${i}`, status: ["pending", "succeeded"][i % 2] })) } }],
  ["GET", /\/journal$/, { data: { items: rows(N, (i) => ({ ...gridRow("HWO", i), docNo: `WO-${8000 + i}`, type: "WriteOff" })) } }],
];
RULES.unshift(...RULES_4C);

// ---- 4d: the drawer tables (fictional). ContactDrawer resolves the IRO role from /roles and lists its
// users (one without _id: keyed by email); MyDrawer's Add Member lists the IRO contacts (one of
// another type is filtered out). The IRO role rule answers /roles before the grid rule above, so
// the roles screens also get this row first (the same on both sides).
const RULES_4D = [
  ["GET", /\/roles$/, (p, q) => ({ status: "success", data: [{ _id: "HRLIRO", name: "Industrial Relations Officer", code: "IRO", level: 30, category: "SYSTEM", tenantName: "Example tenant", tenantId: "HT1", permissions: [], isActive: true, status: "active", createdAt: "2026-12-01" }, ...RULES.find((r) => r !== RULES_4D_ROLES && String(r[1]) === String(/\/roles$/))[2].data] })],
  ["GET", /\/roles\/HRLIRO\/users$/, { data: [
    { _id: "HUI1", userFirstName: "Aoife", userLastName: "Example", userEmail: "aoife@example.com", userMobilePhone: "000 000 0001" },
    { userFullName: "Brian Sample", userEmail: "brian@example.com" },
    { _id: "HUI3", userFirstName: "Cara", userLastName: "Test", userEmail: "cara@example.com" },
  ] }],
  ["GET", /\/contacts$/, { data: [
    { _id: "HCT1", surname: "Example", forename: "Ann", contactPhone: "000 000 0002", contactEmail: "ann.c@example.com", contactTypeId: { _id: "HCTT1", contactType: "IRO" }, contactAddress: { buildingOrHouse: "1", streetOrRoad: "Example Road", areaOrTown: "Exampletown", cityCountyOrPostCode: "Example City", eircode: "X00 0001" } },
    { _id: "HCT2", surname: "Sample", forename: "Bob", contactTypeId: { _id: "HCTT1", contactType: "IRO" } },
    { _id: "HCT3", surname: "Other", forename: "Not listed", contactTypeId: { _id: "HCTT2", contactType: "Solicitor" } },
  ] }],
];
const RULES_4D_ROLES = RULES_4D[0];
RULES.unshift(...RULES_4D);

// the harness's own payload sink (screens.entry.jsx postPayload)
RULES.push(["POST", /\/harness\/credit-note-payload$/, { ok: true }]);

function fixture(method, pathname, search = "") {
  for (const [m, re, body] of RULES) {
    if (m === method && re.test(pathname)) return json(typeof body === "function" ? body(pathname, search) : body);
  }
  return null;
}

module.exports = { fixture, RULES };
