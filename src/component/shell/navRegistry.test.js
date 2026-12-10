import { NAV_MODULES, allItems, findActiveItem, visibleModules } from "./navRegistry";

const can = (perms) => (p) => perms.includes(p) || perms.includes("*");
const noRole = () => false;
const ids = (modules) => modules.map((m) => m.id);
const itemIds = (modules) => allItems(modules).map((i) => i.id);
const at = (pathname, extra = {}) => ({ pathname, search: "", state: null, ...extra });

describe("visibleModules", () => {
  it("shows a module only when its gate passes and it has a visible item", () => {
    const m = visibleModules(can(["menu:membership_access", "crm:member_read"]), noRole);
    expect(ids(m)).toEqual(["membership"]);
    expect(itemIds(m)).toEqual(expect.arrayContaining(["MembershipDashboard", "Membership", "Payment Forms"]));
    expect(itemIds(m)).not.toContain("Applications");
  });

  it("drops a module whose gate passes but has no visible item, unless keepEmpty", () => {
    expect(ids(visibleModules(can(["menu:finance_access"]), noRole))).toEqual([]);
    expect(ids(visibleModules(can(["menu:finance_access"]), noRole, { keepEmpty: true }))).toEqual(["finance"]);
  });

  it("never shows items of a module whose gate fails", () => {
    expect(ids(visibleModules(can(["payments:read"]), noRole))).toEqual([]);
  });

  it("gates Issues on base issues:read, and each case type on its own team read", () => {
    expect(ids(visibleModules(can(["issues-complaints:read"]), noRole))).toEqual([]);
    const m = visibleModules(can(["issues:read", "issues-complaints:read"]), noRole);
    expect(itemIds(m)).toEqual(expect.arrayContaining(["Open Issues", "Complaints"]));
    expect(itemIds(m)).not.toContain("Industrial Relations");
  });

  it("lets the ASU role reach Year-End Renewal without the permissions", () => {
    const m = visibleModules(can([]), (roles) => roles.includes("ASU"));
    expect(ids(m)).toEqual(["year-end"]);
  });

  it('"*" sees every module and item', () => {
    const m = visibleModules(can(["*"]), noRole);
    expect(ids(m)).toEqual(NAV_MODULES.map((x) => x.id));
    expect(itemIds(m)).toHaveLength(allItems(NAV_MODULES).length);
  });

  it("has unique item ids", () => {
    const all = itemIds(NAV_MODULES);
    expect(new Set(all).size).toBe(all.length);
  });
});

describe("findActiveItem", () => {
  const everything = visibleModules(can(["*"]), noRole);
  const active = (loc) => (findActiveItem(everything, loc) || {}).id || null;

  it.each([
    ["/members", "Membership"],
    ["/Summary", "Profiles"],
    ["/RemindersDetails", "Reminders"],
    ["/CancellationDetail", "Cancellations"],
    ["/DirectDebit", "Direct Debit"],
    ["/DirectDebitAuthorization", "DD Authorisations"],
    ["/DirectDebitBatchDetails", "Direct Debit"],
    ["/CasesSummary", "Open Issues"],
    ["/CasesSummary/Closed", "Closed"],
    ["/CasesById", "Open Issues"],
    ["/EventDetails", "Events"],
    ["/Reporting", "EventsReporting"],
    ["/Reports", "Membership Reports"],
    ["/templateConfig", "Templates"],
    ["/Letters", "Notes & Letters"],
    ["/CorspndncDetail", "Correspondence"],
  ])("%s -> %s", (path, id) => {
    expect(active(at(path))).toBe(id);
  });

  it("resolves /Details by context (membership record vs profile)", () => {
    expect(active(at("/Details", { search: "?subscriptionId=1" }))).toBe("Membership");
    expect(active(at("/Details", { search: "?id=1" }))).toBe("Profiles");
  });

  it("resolves /BatchMemberSummary from the batch's originating menu", () => {
    expect(active(at("/BatchMemberSummary", { state: { sidebarMenu: "Deductions" } }))).toBe("Deductions");
    expect(active(at("/BatchMemberSummary", { state: { search: "Online Payments" } }))).toBe("Online Payments");
    expect(active(at("/BatchMemberSummary"))).toBeNull();
  });

  it("never marks a placeholder page or an unknown page as current", () => {
    expect(active(at("/NotDesignedYet"))).toBeNull();
    expect(active(at("/SomethingElse"))).toBeNull();
  });
});
