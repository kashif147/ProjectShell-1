// Single navigation registry for the app shell (Concept A: app launcher + unified side nav).
//
// Every module the launcher offers and every item the side nav shows comes from here. Labels,
// routes, router `state` and permission strings are carried over unchanged from the previous
// per-module sidebar (constants/SideNavWithAuth.js + Sidebar.js's getNavLinkData) and the
// previous launcher (Header.jsx's appItems), so what a user can see and reach is the same as
// before; only the presentation changed.
//
// Visibility: a module is shown when the caller passes its `access` gate (any listed permission,
// or any listed role); an item additionally needs its own `perms`/`roles` (an item with neither
// is shown to everyone who can see the module, as before). Route-level enforcement is still
// RoutePermissions.js / Entry.js and the backend - hiding a link is never the control.
//
// `menuKey` is the legacy Redux `menuLbl` key for the module. The shell keeps that slice in sync
// so Breadcrumb and anything else still reading `menuLbl` keeps working.
import {
  AlertTriangleIcon,
  ArchiveIcon,
  AwardIcon,
  BanIcon,
  BarChart3Icon,
  BellIcon,
  BookIcon,
  BriefcaseIcon,
  CalendarIcon,
  CheckSquareIcon,
  ClipboardIcon,
  ClockIcon,
  CodeIcon,
  CornerUpLeftIcon,
  CreditCardIcon,
  DollarSignIcon,
  FileIcon,
  FileTextIcon,
  FolderIcon,
  GiftIcon,
  InboxIcon,
  KeyIcon,
  LayersIcon,
  LockIcon,
  MailIcon,
  MessageSquareIcon,
  MinusCircleIcon,
  PackageIcon,
  PenLineIcon,
  PercentIcon,
  PieChartIcon,
  RefreshCwIcon,
  RepeatIcon,
  ServerIcon,
  SettingsIcon,
  ShieldIcon,
  SlidersHorizontalIcon,
  TagIcon,
  TrendingUpIcon,
  UploadIcon,
  UserIcon,
  UserCheckIcon,
  UserPlusIcon,
  UsersIcon,
} from "lucide-react";

export const NAV_CATEGORIES = [
  "Operations",
  "Finance",
  "Engagement",
  "Insights",
  "Administration",
];

// Placeholder pages that exist in the menu today but have no screen yet. They never count as the
// "current page" (several items share the route).
const NOT_DESIGNED = "/NotDesignedYet";

export const NAV_MODULES = [
  {
    id: "membership",
    color: "#4CAF50", // launcher icon colour, as in the previous launcher
    label: "Membership",
    menuKey: "Subscriptions & Rewards",
    icon: UsersIcon,
    category: "Operations",
    description: "Members, applications, lifecycle and programmes",
    home: "/MembershipDashboard",
    access: { perms: ["menu:membership_access"] },
    groups: [
      {
        label: "Overview",
        items: [
          { id: "MembershipDashboard", label: "Executive Dashboard", path: "/MembershipDashboard", state: { search: "Executive Dashboard" }, perms: [], icon: BarChart3Icon },
        ],
      },
      {
        label: "Members",
        items: [
          { id: "Applications", label: "Applications", path: "/Applications", state: { search: "Applications" }, perms: ["application:read"], icon: InboxIcon },
          { id: "Profiles", label: "Profiles", path: "/Summary", state: { search: "Profile" }, perms: ["profile:read"], icon: UserIcon },
          { id: "Membership", label: "Membership", path: "/members", state: { search: "Members" }, perms: ["crm:member_read"], icon: UsersIcon },
          { id: "Payment Forms", label: "Payment Forms", path: "/PaymentForms", state: { search: "Payment Forms" }, perms: ["crm:member_read"], icon: FileTextIcon },
        ],
      },
      {
        label: "Lifecycle",
        items: [
          { id: "Reminders", label: "Reminders", path: "/RemindersSummary", state: { search: "Reminders" }, match: ["/RemindersSummary", "/RemindersDetails"], perms: ["notification:read"], icon: ClockIcon },
          { id: "Cancellations", label: "Cancellations", path: "/Cancallation", state: { search: "Cancallation" }, match: ["/Cancallation", "/CancellationDetail"], perms: ["subscriptions:read"], icon: BanIcon },
          { id: "Transfer Requests", label: "Transfer Requests", path: "/Transfers", state: { search: "Transfers" }, perms: ["transferrequests:read"], icon: RepeatIcon },
          { id: "Category Changes", label: "Category Changes", path: "/ChangCateSumm", state: { search: "Change Category Summary" }, perms: ["changeofcategory:read"], icon: TagIcon },
        ],
      },
      {
        label: "Programmes",
        items: [
          { id: "CornMarket New Graduate", label: "New Graduate", path: "/NewGraduate", state: { search: "CornMarket New Graduate" }, perms: ["profile_new_graduate:read"], icon: AwardIcon },
          { id: "CornMarket Rewards", label: "INMO Rewards", path: "/CornMarketRewards", state: { search: "CornMarket Rewards" }, perms: ["profile.corn_market_rewards:read"], icon: GiftIcon },
          { id: "Recruit a Friend", label: "Recruit a Friend", path: "/RecruitAFriend", state: { search: "Recruit a Friend" }, perms: ["profile.recruit_friend:read"], icon: UserPlusIcon },
        ],
      },
    ],
  },
  {
    id: "finance",
    color: "#4CAF50", // launcher icon colour, as in the previous launcher
    label: "Finance",
    menuKey: "Finance",
    icon: DollarSignIcon,
    category: "Finance",
    description: "Payments, batches, adjustments and ledger",
    home: "/onlinePayment",
    access: { perms: ["menu:finance_access"] },
    groups: [
      {
        label: "Payments",
        items: [
          { id: "Online Payments", label: "Online Payments", path: "/onlinePayment", state: { search: "Online Payment" }, perms: ["payments:read"], icon: CreditCardIcon },
          { id: "Cheque", label: "Cheque", path: "/Cheque", state: { search: "Cheques" }, perms: ["payments:read"], icon: PenLineIcon },
          { id: "Deductions", label: "Deductions", path: "/Deductions", state: { search: "Deductions" }, perms: ["payments:read"], icon: LayersIcon },
          { id: "Standing Orders", label: "Standing Orders", path: "/StandingOrders", state: { search: "Standing Orders" }, perms: ["payments:read"], icon: RefreshCwIcon },
          { id: "DD Authorisations", label: "DD Authorisation", path: "/DirectDebitAuthorization", state: { search: "Direct Debit Authorization" }, perms: ["payments:read"], icon: ShieldIcon },
          { id: "Direct Debit", label: "Direct Debit", path: "/DirectDebit", state: { search: "Direct Debit" }, match: ["/DirectDebit", "/DirectDebitBatchDetails"], perms: ["payments:read"], icon: CreditCardIcon },
          { id: "Imports", label: "Imports", path: "/Import", state: { search: "Imports" }, perms: ["payments:read"], icon: UploadIcon },
        ],
      },
      {
        label: "Adjustments",
        items: [
          { id: "Refunds", label: "Refunds", path: "/Refunds", state: { search: "Refunds" }, perms: ["payments:read"], icon: CornerUpLeftIcon },
          { id: "Write-offs", label: "Write-offs", path: "/write-offs", state: { search: "Write-offs" }, perms: ["payments:read"], icon: MinusCircleIcon },
          { id: "Credit notes", label: "Credit notes", path: "/CreditNotes", state: { search: "Credit notes" }, perms: ["payments:read"], icon: FileTextIcon },
          { id: "Journal adjustments", label: "Journal adjustments", path: "/JournalAdjustments", state: { search: "Journal adjustments" }, perms: ["payments:read"], icon: PercentIcon },
        ],
      },
      {
        label: "Ledger",
        items: [
          { id: "General ledger", label: "General ledger", path: "/GeneralLedger", state: { search: "General ledger" }, perms: ["payments:read"], icon: BookIcon },
          { id: "Reconciliations", label: "Reconciliations", path: "/Reconciliation", state: { search: "Reconciliation" }, perms: ["payments:read"], icon: CheckSquareIcon },
        ],
      },
    ],
  },
  {
    id: "correspondence",
    color: "#FF7043", // launcher icon colour, as in the previous launcher
    label: "Correspondence",
    menuKey: "Correspondence",
    icon: MailIcon,
    category: "Engagement",
    description: "Email, SMS, letters and in-app notices",
    home: "/CorrespondenceDashboard",
    access: { perms: ["menu:correspondence_access"] },
    groups: [
      {
        label: "Correspondence",
        items: [
          { id: "CorrespondenceDashboard", label: "Dashboard", path: "/CorrespondenceDashboard", state: { search: "" }, perms: [], icon: PieChartIcon },
          { id: "InAppNotifications", label: "In-App Notifications", path: "/InAppNotifications", state: { search: "In-App Notifications" }, perms: ["notification:read"], icon: BellIcon },
          { id: "Email", label: "Email", path: "/Email", state: { search: "Email" }, perms: ["communication:write"], icon: MailIcon },
          { id: "SMS", label: "SMS", path: "/Sms", state: { search: "Sms" }, perms: ["communication:write"], icon: MessageSquareIcon },
          { id: "Notes & Letters", label: "Notes & Letters", path: "/Notes", state: { search: "Notes" }, match: ["/Notes", "/Letters"], perms: ["communication:read"], icon: FileIcon },
          { id: "Correspondence", label: "Correspondence", path: "/CorrespondencesSummary", state: { search: "CorrespondencesSummary" }, match: ["/CorrespondencesSummary", "/CorspndncDetail"], perms: ["communication:read"], icon: ArchiveIcon },
        ],
      },
    ],
  },
  {
    id: "events",
    color: "#EF5350", // launcher icon colour, as in the previous launcher
    label: "Events",
    menuKey: "Events",
    icon: CalendarIcon,
    category: "Engagement",
    description: "Events, registrations and attendance",
    home: "/EventsDashboard",
    access: { perms: ["menu:events_access"] },
    groups: [
      {
        label: "Events",
        items: [
          { id: "EventsDashboard", label: "Dashboard", path: "/EventsDashboard", state: { search: "Dashboard" }, perms: ["events:read"], icon: PieChartIcon },
          { id: "Events", label: "Events", path: "/EventsSummary", state: { search: "Events" }, match: ["/EventsSummary", "/EventDetails"], perms: ["events:read"], icon: CalendarIcon },
          { id: "Attendees", label: "Attendees", path: "/Attendees", state: { search: "Attendees" }, perms: ["portal:read"], icon: UsersIcon },
          { id: "EventsReporting", label: "Reporting", path: "/Reporting", state: { search: "Reporting" }, perms: ["portal:read"], icon: TrendingUpIcon },
          { id: "EventsSettings", label: "Settings", path: "/EventsSettings", state: { search: "Settings" }, perms: ["portal:read"], icon: SettingsIcon },
        ],
      },
    ],
  },
  {
    id: "issues",
    color: "#3F51B5", // launcher icon colour, as in the previous launcher
    label: "Issues Management",
    menuKey: "Issues Management",
    icon: BriefcaseIcon,
    category: "Operations",
    description: "Cases, complaints and representation",
    home: "/CasesSummary",
    // No catalogue code issues a menu permission for this module: gate on the BASE issues:read
    // every issue-service list/lookup route requires. A team-only read (issues-<team>:read) is
    // not enough - the page would open and its base calls would fail with 403.
    access: { perms: ["issues:read"] },
    groups: [
      {
        label: "Issues",
        items: [
          { id: "IssuesDashboard", label: "Dashboard", path: "/IssuesManagementDashboard", state: { search: "Dashboard" }, perms: ["issues:read"], icon: PieChartIcon },
          { id: "Open Issues", label: "Open Issues", path: "/CasesSummary", state: { search: "Open Issues" }, match: ["/CasesSummary", "/CasesById", "/CasesDetails"], perms: ["issues:read"], icon: FolderIcon },
          { id: "Closed", label: "Closed", path: "/CasesSummary/Closed", state: { search: "Closed" }, perms: ["issues:read"], icon: ArchiveIcon },
        ],
      },
      {
        // Each dedicated section is gated on its own team resource (issues-<team>:read), matching
        // issue-service's ISSUE_TYPE_PERMISSION_MAP; see RoutePermissions.js for the route gate.
        label: "Case types",
        items: [
          { id: "Complaints", label: "Complaints", path: "/Complaints", state: { search: "Complaints" }, perms: ["issues-complaints:read"], icon: AlertTriangleIcon },
          { id: "Fitness to Practice", label: "Fitness to Practice", path: "/FitnessToPractice", state: { search: "Fitness to Practice" }, perms: ["issues-ftp:read"], icon: ShieldIcon },
          { id: "Industrial Relations", label: "Industrial Relations", path: "/IndustrialRelations", state: { search: "Industrial Relations" }, perms: ["issues-ir:read"], icon: BriefcaseIcon },
          { id: "Data Protection", label: "Data Protection", path: "/DataProtection", state: { search: "Data Protection" }, perms: ["issues-dataprotection:read"], icon: LockIcon },
        ],
      },
    ],
  },
  {
    id: "reports",
    color: "#A63D2F", // launcher icon colour, as in the previous launcher
    label: "Reports",
    menuKey: "Reports",
    icon: BarChart3Icon,
    category: "Insights",
    description: "Membership and finance reporting",
    home: "/Reports",
    access: { perms: ["menu:reports_access"] },
    groups: [
      {
        label: "Reports",
        items: [
          { id: "Membership Reports", label: "Membership Reports", path: "/Reports", state: { search: "Membership Reports" }, perms: ["reporting.statistics:read", "reporting.listings:read"], icon: FileTextIcon },
          { id: "Accounts Reports", label: "Accounts Reports", path: "/AccountsReports", state: { search: "Accounts Reports" }, perms: ["reporting.finance:read"], icon: DollarSignIcon },
          { id: "Comparison Report", label: "Comparison Report", path: "/ComparisonReport", state: { search: "Comparison Report" }, perms: ["reporting.statistics:read"], icon: BarChart3Icon },
          { id: "Control Report", label: "Control Report", path: NOT_DESIGNED, match: [], perms: ["control:report:read"], icon: ClipboardIcon },
          { id: "Deferred Income", label: "Deferred Income", path: NOT_DESIGNED, match: [], perms: ["deferred:income:report:read"], icon: DollarSignIcon },
          { id: "End of Year Reports", label: "End of Year Reports", path: NOT_DESIGNED, match: [], perms: ["end:of:year:report:read"], icon: CalendarIcon },
          { id: "Executive Council Report", label: "Executive Council Report + drill down listings", path: NOT_DESIGNED, match: [], perms: ["executive:council:report:read"], icon: BriefcaseIcon },
        ],
      },
    ],
  },
  {
    id: "year-end",
    color: "#2E7D32", // launcher icon colour, as in the previous launcher
    label: "Year-End Renewal",
    menuKey: "Year-End Renewal",
    icon: RefreshCwIcon,
    category: "Operations",
    description: "Annual renewal run",
    home: "/YearEndRenewal",
    access: { perms: ["subscriptions:write", "payments:write"], roles: ["ASU"] }, // Phase B / Z9: tenant administrator (SU retired)
    groups: [
      {
        label: "Year-end",
        items: [
          { id: "Year-End Renewal", label: "Year-End Renewal", path: "/YearEndRenewal", state: { search: "Year-End Renewal" }, perms: ["subscriptions:write", "payments:write"], roles: ["ASU"], icon: RefreshCwIcon },
        ],
      },
    ],
  },
  {
    id: "configuration",
    color: "#5E35B1", // launcher icon colour, as in the previous launcher
    label: "Configuration",
    menuKey: "Configuration",
    icon: SettingsIcon,
    category: "Administration",
    description: "Users, roles, tenant, lookups and templates",
    home: "/Configuration",
    access: { perms: ["menu:configuration_access"] },
    groups: [
      {
        label: "Access",
        items: [
          { id: "User Management", label: "User Management", path: "/UserManagement", state: { search: "UserManagement" }, perms: ["user:read"], icon: UsersIcon },
          { id: "Role Management", label: "Role Management", path: "/RoleManagement", state: { search: "RoleManagement" }, perms: ["role:read"], icon: UserCheckIcon },
          { id: "Permission Management", label: "Permission Management", path: "/PermissionManagement", state: { search: "PermissionManagement" }, perms: ["role:permission:assign"], icon: KeyIcon },
        ],
      },
      {
        label: "Organisation",
        items: [
          { id: "Tenant Management", label: "Tenant Management", path: "/TenantManagement", state: { search: "TenantManagement" }, perms: ["tenant:read"], icon: ServerIcon },
          { id: "System Configuration", label: "System Configuration", path: "/Configuration", state: { search: "" }, perms: ["portal:read"], icon: SlidersHorizontalIcon },
          { id: "Product Management", label: "Product Management", path: "/ProductTypesManagement", state: { search: "Product Management" }, perms: ["portal:read"], icon: PackageIcon },
          { id: "Templates", label: "Templates", path: "/templateSummary", state: { search: "Templates" }, match: ["/templateSummary", "/templateConfig"], perms: ["templates:read"], icon: CodeIcon },
          { id: "Policy Client Example", label: "Policy Client Example", path: "/PolicyClientExample", state: { search: "Policy Client Example" }, perms: ["portal:read"], icon: ShieldIcon },
        ],
      },
    ],
  },
];

/** Any listed permission or any listed role; nothing listed = open. */
export function passesGate({ perms = [], roles = [] } = {}, hasPermission, hasAnyRole) {
  if (!perms.length && !roles.length) return true;
  if (perms.some((p) => hasPermission(p))) return true;
  return roles.length > 0 && typeof hasAnyRole === "function" && hasAnyRole(roles);
}

/**
 * The modules and items the caller may see. Modules with no visible item are dropped unless
 * `keepEmpty` (the launcher keeps them: it always offered every module whose gate passes and
 * opens the module's home page, which has its own route gate).
 */
export function visibleModules(hasPermission, hasAnyRole, { keepEmpty = false, modules = NAV_MODULES } = {}) {
  return modules
    .filter((m) => passesGate(m.access, hasPermission, hasAnyRole))
    .map((m) => ({
      ...m,
      groups: m.groups
        .map((g) => ({
          ...g,
          items: g.items.filter((i) => passesGate({ perms: i.perms, roles: i.roles }, hasPermission, hasAnyRole)),
        }))
        .filter((g) => g.items.length > 0),
    }))
    .filter((m) => keepEmpty || m.groups.length > 0);
}

export const allItems = (modules) =>
  modules.flatMap((m) => m.groups.flatMap((g) => g.items.map((i) => ({ ...i, module: m }))));

export const findItem = (modules, id) => allItems(modules).find((i) => i.id === id) || null;

export const moduleForMenuKey = (modules, menuKey) =>
  modules.find((m) => m.menuKey === menuKey || (menuKey === "Membership" && m.id === "membership")) || null;

/**
 * The nav item for the current location, or null. Longest matching route prefix wins
 * (`/CasesSummary/Closed` beats `/CasesSummary`, `/DirectDebitAuthorization` beats `/DirectDebit`),
 * plus the two context-dependent pages the previous sidebar special-cased.
 */
export function findActiveItem(modules, location) {
  const items = allItems(modules);
  const path = String(location?.pathname || "");
  const byId = (id) => items.find((i) => i.id === id) || null;

  if (path.startsWith("/Details")) {
    const params = new URLSearchParams(location?.search || "");
    return byId(params.get("subscriptionId") ? "Membership" : "Profiles");
  }
  if (path.startsWith("/BatchMemberSummary")) {
    const fromState = location?.state?.sidebarMenu || location?.state?.search || "";
    return ["Online Payments", "Deductions", "Standing Orders"].includes(fromState) ? byId(fromState) : null;
  }

  let best = null;
  let bestLen = 0;
  for (const item of items) {
    const prefixes = item.match || [item.path];
    for (const prefix of prefixes) {
      if (prefix && prefix !== NOT_DESIGNED && path.startsWith(prefix) && prefix.length > bestLen) {
        best = item;
        bestLen = prefix.length;
      }
    }
  }
  return best;
}
