import { useEffect, useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useLocation } from "react-router-dom";
import { useAuthorization } from "../../context/AuthorizationContext";
import { updateMenuLbl } from "../../features/MenuLblSlice";
import { FINANCE_MENU_KEY, shouldUseFinanceSidebarForPath } from "../../utils/roleHomeModule";
import { findActiveItem, moduleForMenuKey, visibleModules } from "./navRegistry";

// Route -> legacy menuLbl module, carried over unchanged from the previous Sidebar.js so pages
// that are not themselves nav items (detail pages, batch pages) still resolve their module.
const FINANCE_PATHS = [
  "/onlinePayment", "/Deductions", "/StandingOrders", "/Cheque", "/Import", "/Refunds", "/write-offs",
  "/DirectDebitAuthorization", "/DirectDebit", "/DirectDebitBatchDetails", "/Reconciliation", "/CreditNotes",
  "/JournalAdjustments", "/GeneralLedger", "/BatchMemberSummary",
];
const CORRESPONDENCE_PATHS = [
  "/CorrespondenceDashboard", "/Email", "/InAppNotifications", "/Sms", "/Notes", "/Letters", "/CorspndncDetail",
  "/CorrespondencesSummary", "/CommunicationBatchDetail",
];
const ISSUES_PATHS = ["/IssuesManagementDashboard"];
const EVENTS_PATHS = ["/EventsDashboard", "/EventsSummary", "/EventDetails", "/Attendees", "/Reporting", "/EventsSettings", "/RosterSummary", "/Roster"];
const MEMBERSHIP_EXACT_PATHS = ["/RemindersSummary", "/RemindersDetails", "/Cancallation", "/CancellationDetail"];

/** Keeps Redux `menuLbl` (still read by Breadcrumb and others) following the current route. */
function useMenuLblRouteSync(activeKey) {
  const dispatch = useDispatch();
  const location = useLocation();
  useEffect(() => {
    const path = location.pathname;
    const set = (key) => dispatch(updateMenuLbl({ key, value: true }));

    const isFinanceRoute =
      FINANCE_PATHS.some((p) => path.startsWith(p)) ||
      shouldUseFinanceSidebarForPath(path, location.state, { activeMenuKey: activeKey });
    if (isFinanceRoute) {
      if (activeKey !== FINANCE_MENU_KEY) set(FINANCE_MENU_KEY);
      return;
    }
    if (CORRESPONDENCE_PATHS.some((p) => path.startsWith(p)) && activeKey !== "Correspondence") set("Correspondence");
    if (ISSUES_PATHS.some((p) => path.startsWith(p))) {
      if (activeKey !== "Issues Management") set("Issues Management");
      return;
    }
    if (EVENTS_PATHS.some((p) => path.startsWith(p))) {
      if (activeKey !== "Events") set("Events");
      return;
    }
    if (MEMBERSHIP_EXACT_PATHS.includes(path) && activeKey !== "Subscriptions & Rewards") set("Subscriptions & Rewards");
    if (path.startsWith("/YearEndRenewal") && activeKey !== "Year-End Renewal") set("Year-End Renewal");
  }, [location.pathname, location.state, activeKey, dispatch]);
}

/**
 * The caller's visible modules, the nav item for the current page and the current module.
 * Current module = the active item's module, else the legacy menuLbl module (so a detail page
 * opened from Finance keeps Finance highlighted, exactly as the previous sidebar did).
 */
export function useShellNav() {
  const location = useLocation();
  const dispatch = useDispatch();
  const menuLblState = useSelector((state) => state.menuLbl) || {};
  const activeKey = Object.keys(menuLblState).find((key) => menuLblState[key]);
  const { hasPermission, hasAnyRole } = useAuthorization();

  useMenuLblRouteSync(activeKey);

  const modules = useMemo(() => visibleModules(hasPermission, hasAnyRole), [hasPermission, hasAnyRole]);
  const activeItem = useMemo(
    () => findActiveItem(modules, location),
    [modules, location],
  );
  const currentModule = activeItem ? activeItem.module : moduleForMenuKey(modules, activeKey);

  // Selecting a nav item also selects its module in the legacy slice.
  const selectModule = (module) => {
    if (module && module.menuKey && !menuLblState[module.menuKey]) {
      dispatch(updateMenuLbl({ key: module.menuKey, value: true }));
    }
  };

  return { modules, activeItem, currentModule, selectModule };
}
