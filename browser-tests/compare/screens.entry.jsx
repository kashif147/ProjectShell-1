// Offline comparison harness: real CRM screens mounted on their own, one per `?s=<screen>`.
// compare.cjs bundles this file twice (the "before" tree and the "after" tree, through the APP alias),
// loads each in Chrome with that tree's production CSS and drives the selects on every screen.
//
// Fixtures are fictional; there is no backend: compare.cjs answers known API paths from
// fixtures.cjs and aborts every other request. The app CSS imported here is only for the first
// paint; compare.cjs swaps it for the side's minified production build CSS.
//
// To add a screen: import the component, add a `case`, and (if a button has to be clicked first)
// add its steps to PRE in compare.cjs. Imports must exist in both trees being compared.
import React from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import "antd/dist/reset.css";
import "@fontsource/roboto/400.css";
import "@fontsource/roboto/500.css";
import "@fontsource/roboto/700.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import store from "APP/store/Store";
import { ConfigProvider } from "antd";
import AuthorizationContext from "APP/context/AuthorizationContext";
import { NotificationProvider } from "APP/context/NotificationContext";
import { FilterProvider } from "APP/context/FilterContext";
import { TableColumnsProvider, useTableColumns } from "APP/context/TableColumnsContext ";
import { ExcelProvider } from "APP/context/ExcelContext";
import { SelectedIdsProvider } from "APP/context/SelectedIdsContext";
import { RemindersProvider } from "APP/context/CampaignDetailsProvider";
import { ViewProvider } from "APP/context/ViewContext";
import { UnsavedFormProvider } from "APP/context/UnsavedFormContext";
import { MembershipTabToolbarContext } from "APP/context/MembershipTabToolbarContext";
import { setInitialized } from "APP/features/ApplicationWithFilterSlice";
import { setPaymentFormsInitialized } from "APP/features/paymentFormsWithFilterSlice";
// CustomSelect screens (3d-2)
import ApplicationMgtDrawer from "APP/component/applications/ApplicationMgtDrawer";
// 4d drawer tables
import MyDrawer4d from "APP/component/common/MyDrawer";
import CareerBreakDrawer from "APP/component/CareerBreakDrawer";
import LookupRecordDrawer from "APP/component/configuration/LookupRecordDrawer";
import ContactDrawer from "APP/component/common/ContactDrawer";
import MembershipForm from "APP/component/profile/MembershipForm";
import ChangeCategoryDrawer from "APP/component/details/ChangeCategoryDrawer";
import CreateEventDrawer from "APP/component/event/CreateEventDrawer";
import CreateAttendeeDrawer from "APP/component/event/CreateAttendeeDrawer";
import TenantForm from "APP/component/tenant/TenantForm";
import TenantOfficeForm from "APP/component/tenant/TenantOfficeForm";
import TenantOfficeScheduleDrawer from "APP/component/tenant/TenantOfficeScheduleDrawer";
import TransferRequests from "APP/component/TransferRequests";
import CreateCasesDrawer from "APP/component/cases/CreateCasesDrawer";
import RoleForm from "APP/component/role/RoleForm";
import CornMarketDrawer from "APP/component/cornmarket/CornMarketDrawer";
import CancellationDrawer from "APP/component/cancallation/CancellationDrawer";
import UndoCancellationModal from "APP/component/common/UndoCancellationModal";
// MySelect screens (3d-3)
import CreateClaim from "APP/component/claim/CreateClaim";
import New from "APP/component/corespondence/New";
import MyDeatails from "APP/component/common/MyDeatails";
import CancallationDrawer from "APP/component/common/cancallation/CancallationDrawer";
import TrigerReminderDrawer from "APP/component/reminders/TrigerReminderDrawer";
import CorspndncDetail from "APP/pages/Correspondences/CorspndncDetail";
import RosterDetails from "APP/pages/roster/RosterDetails";
// case pickers (3d-5)
import CasesDetails from "APP/pages/Cases/CasesDetails";
// admin selects (3d-4)
import PermissionForm from "APP/pages/permission-management/components/PermissionForm";
import PermissionManagement from "APP/pages/permission-management/components/PermissionManagement";
import RoleManagement from "APP/pages/role-management/components/RoleManagement";
import UserManagement from "APP/pages/user-management/components/UserManagement";
// a kit Form fixture with the default item foot (3h-2): no routed kit form can show an error there
import { Form as KitForm } from "APP/ui/form";
import KitInput from "APP/ui/input";
import ProvisioningSettings from "APP/component/tenant/auth/ProvisioningSettings";
import CampaignDrawer from "APP/component/campaign/CampaignDrawer";
// the grid's editable cells (3h-1)
import TableComponent from "APP/component/common/TableComponent";
import MyTable from "APP/component/common/MyTable";
import HistoryByID from "APP/pages/HistoryByID";
import HeaderDetails from "APP/component/common/HeaderDetails";
import { CasesEditProvider, useCasesEdit } from "APP/context/CasesEditContext";
import { ReminderBatchesFilterProvider } from "APP/context/ReminderBatchesFilterContext";
import { CancellationBatchesFilterProvider } from "APP/context/CancellationBatchesFilterContext";
// finance selectors (3d-7)
import PaymentFormDetailDrawer from "APP/component/paymentForms/PaymentFormDetailDrawer";
import CreateDirectDebitRunForm from "APP/component/finance/CreateDirectDebitRunForm";
import YearEndRenewal from "APP/pages/membership/YearEndRenewal";
// 3h-3: the batch payment form and the manual payment drawer
import CreateBatchPayment from "APP/component/common/CreateBatchPayment";
import ManualPaymentEntry from "APP/component/finanace/ManualPaymentEntryDrawer";
import BatchMemberSummary from "APP/pages/finance/BatchMemberSummary";
import CreditNoteDrawer from "APP/component/finanace/CreditNoteDrawer";
// report date ranges (3e-2)
import JoinersReport from "APP/pages/reports/JoinersReport";
import LeaversReport from "APP/pages/reports/LeaversReport";
import NewMembersReport from "APP/pages/reports/NewMembersReport";
import ResignedMembersReport from "APP/pages/reports/ResignedMembersReport";
import SuspendedMembersReport from "APP/pages/reports/SuspendedMembersReport";
import CancelledMembersReport from "APP/features/reports/cancelled-members/CancelledMembersReport";

// 4b-2b: every MyTable importer (32), one screen each
import DuplicateProfileReview from "APP/component/applications/DuplicateProfileReview";
import AppTabs from "APP/component/common/AppTabs";
import CommunicationHistory from "APP/component/corespondence/CommunicationHistory";
import DoucmentsById from "APP/component/corespondence/DoucmentsById";
import ProfileEventsTab from "APP/component/event/ProfileEventsTab";
import FinanceByID from "APP/component/finanace/FinanceByID";
import DuplicateMembers from "APP/component/profile/DuplicateMembers";
import ProfileDuplicateReview from "APP/component/profile/ProfileDuplicateReview";
import Reminder from "APP/component/profile/Reminder";
import CasesById from "APP/pages/Cases/CasesById";
import CommunicationBatchDetail from "APP/pages/Correspondences/CommunicationBatchDetail";
import CorrespondenceDashboard from "APP/pages/Correspondences/CorrespondenceDashboard";
import InAppNotifications from "APP/pages/Correspondences/InAppNotifications";
import EventDetails from "APP/pages/events/EventDetails";
import Cheque from "APP/pages/finance/Cheque";
import Deductions from "APP/pages/finance/Deductions";
import DirectDebitAuthorization from "APP/pages/finance/DirectDebitAuthorization";
import DirectDebitSummary from "APP/pages/finance/DirectDebitSummary";
import Import from "APP/pages/finance/Import";
import StandingOrders from "APP/pages/finance/StandingOrders";
import NewGraduate from "APP/pages/membership/NewGraduate";
import NewlyJoint from "APP/pages/membership/NewlyJoint";
import RecruitAFriend from "APP/pages/membership/RecruitAFriend";
import ProductTypesManagement from "APP/pages/product-management/ProductTypesManagement";
import TemplatesSummary from "APP/pages/template/TemplatesSummary";
import TenantManagement from "APP/pages/tenant-management/components/TenantManagement";
import { FinanceTabToolbarContext } from "APP/context/FinanceTabToolbarContext";
// 4c: the TableComponent importers (the real pages, at their routes)
import TcCasesSummary from "APP/pages/Cases/CasesSummary";
import TcChangCateSumm from "APP/pages/Category/ChangCateSumm";
import TcClaimSummary from "APP/pages/Claims/ClaimSummary";
import TcCorrespondencesSummary from "APP/pages/Correspondences/CorrespondencesSummary";
import TcNotes from "APP/pages/Correspondences/Notes";
import TcSms from "APP/pages/Correspondences/sms";
import TcProfileSummary from "APP/pages/Profiles/ProfileSummary";
import TcTransferSummary from "APP/pages/Transfers/TransferSummary";
import TcMembershipApplication from "APP/pages/application/MembershipApplication";
import TcCornGrideSummary from "APP/pages/cornmarket/CornGrideSummary";
import TcAttendeesSummary from "APP/pages/events/AttendeesSummary";
import TcEventsSummary from "APP/pages/events/EventsSummary";
import TcCreditNotesSummary from "APP/pages/finance/CreditNotesSummary";
import TcGeneralLedger from "APP/pages/finance/GeneralLedger";
import TcJournalAdjustments from "APP/pages/finance/JournalAdjustments";
import TcOnlinePayment from "APP/pages/finance/OnlinePayment";
import TcReconciliation from "APP/pages/finance/Reconciliation";
import TcRefundsSummary from "APP/pages/finance/RefundsSummary";
import TcWriteOffsSummary from "APP/pages/finance/WriteOffsSummary";
import TcMembers from "APP/pages/membership/Members";
import TcCreditorsListReport from "APP/pages/reports/CreditorsListReport";
import TcDebtorsListReport from "APP/pages/reports/DebtorsListReport";
import TcMembershipListingReport from "APP/pages/reports/MembershipListingReport";
import TcRusterSummary from "APP/pages/roster/RusterSummary";
import TcSubscriptions from "APP/pages/subscription/Memebers";
import TcReports from "APP/pages/reports/Reports";

const s = new URLSearchParams(window.location.search).get("s") || "mydet";
const noop = () => {};
// 4d: the Existing records table of a lookup drawer (row keys _id / id / key / index)
const LOOKUP_ROWS = [
  { _id: "HLK2", code: "B-2", lookupname: "Bravo", DisplayName: "Bravo", isactive: true, lookuptypeId: { lookuptype: "Example type" } },
  { id: "HLK1", code: "A-1", lookupname: "Alpha", DisplayName: "Alpha", isactive: true, lookuptypeId: { lookuptype: "Example type" } },
  { key: "HLK3", code: "C-3", lookupname: "Charlie", DisplayName: "Charlie", isactive: false, lookuptypeId: { lookuptype: "Example type" } },
  { code: "D-4", lookupname: "Delta", DisplayName: "Delta", isactive: true, lookuptypeId: { lookuptype: "Example type" } },
];
// the credit note drawer's submit: posted to a fixture address so the harness records the payload
const postPayload = (payload) =>
  fetch("https://account.harness.test/api/harness/credit-note-payload", { method: "POST", body: JSON.stringify(payload) }).then(() => false, () => false);
// Every permission check passes, so each screen shows all of its fields.
const AUTH = new Proxy(
  { permissionDefinitions: [], permissions: [], roles: [], isInitialized: true, loading: false, user: { roles: [] } },
  { get: (t, k) => (k in t ? t[k] : typeof k === "string" && /^(has|can|is)/.test(k) ? () => true : undefined) },
);
// Fictional records only.
const REG = {
  _id: "R1", eventId: "E1", priceCategory: "student", approvalStatus: "pending_review", registeredVia: "portal", amount: 0, paymentMethod: "comp",
  attendee: { firstName: "Ann", lastName: "Example", email: "ann@example.com" },
  studentEligibility: { source: "declared_claim", institution: "Example College", verification: { status: "pending" } },
};
const APPLICATION = {
  applicationId: "HARNESS1",
  personalDetails: { personalInfo: { forename: "Test", surname: "Harness" }, contactInfo: { preferredAddress: "home", preferredEmail: "personal" } },
  professionalDetails: { nursingAdaptationProgramme: true, nurseType: "generalNursing" },
  subscriptionDetails: { membershipStatus: "graduate", otherIrishTradeUnion: true, otherScheme: false, sendGapLetter: false },
};
const EDIT = s === "appedit";
// two required fields and a third, on the kit Form's default 24px foot; "Check" validates only
function KitFormFixture() {
  const [form] = KitForm.useForm();
  return (
    <div style={{ width: 420, padding: 24, background: "#fff" }}>
      <KitForm form={form} layout="vertical">
        <KitForm.Item label="First name" name="first" rules={[{ required: true, message: "Enter the first name" }]}>
          <KitInput />
        </KitForm.Item>
        <KitForm.Item label="Last name" name="last" rules={[{ required: true, message: "Enter the last name" }]}>
          <KitInput />
        </KitForm.Item>
        <KitForm.Item label="Notes" name="notes">
          <KitInput />
        </KitForm.Item>
      </KitForm>
      <button type="button" onClick={() => form.validateFields().catch(() => {})}>Check</button>
    </div>
  );
}

const PERMISSION = { name: "Delete roles", code: "ROLE_DELETE", description: "Remove a role", resource: "roles", action: "delete", category: "AUDIT", level: 40, isActive: true };
const CONNECTION = { _id: "C1", connectionType: "entra", autoProvisionUsers: true, defaultRoleId: "R2" };
const PROV_TEXT = { automatic: "Users are created at first sign-in.", preauthorised: "Users must be added first." };

// a fictional office: two open days, Sunday closed
const OFFICE = {
  _id: "O1",
  name: "Harness office",
  openingHours: [
    { day: "MONDAY", openTime: "09:00", closeTime: "17:00", isClosed: false },
    { day: "TUESDAY", openTime: "08:30", closeTime: "16:45", isClosed: false },
    { day: "SUNDAY", openTime: "", closeTime: "", isClosed: true },
  ],
  nonWorkingDays: [],
};
// stable arrays, as the real call site passes memoised ones (HistoryByID reloads when they change)
const HISTORY_SUBS = ["HS1"];
const HISTORY_APPS = ["HA1"];

function Expose() {
  const { disableFtn } = useTableColumns();
  window.__disable = disableFtn;
  return null;
}
function MemberHost() {
  const [edit, setEdit] = React.useState(true);
  return (
    <MembershipTabToolbarContext.Provider value={{ setExtra: noop, setToolbar: noop }}>
      <div style={{ width: 1280, background: "#fff" }}>
        <MembershipForm isEditMode={edit} setIsEditMode={setEdit} setIsDeceased={noop} />
      </div>
    </MembershipTabToolbarContext.Provider>
  );
}

// fictional change-category rows (the grid's editable columns)
const CC_ROWS = [
  { key: "1", regNo: "CC-0001", "Current Category": "General", "Change To": "Retired" },
  { key: "2", regNo: "CC-0002", "Current Category": "Student", "Change To": "General" },
];

// Two fictional grid rows selected, so the Edit Issues drawer shows its form.
function SelectCaseRows() {
  const { setSelectedCaseRows } = useCasesEdit();
  React.useEffect(() => setSelectedCaseRows([{ key: "I1" }, { key: "I2" }]), [setSelectedCaseRows]);
  return null;
}

// 4b-2: MyTable with fictional rows, columns as its call sites use them (compare sorter, a function
// sorter, filters with search, ellipsis, a Batch Name link, align); `mytable+inf` is the ledger's
// infinite footer with a default and an always-first sort. Row clicks are counted on the page.
const MT_ROWS = Array.from({ length: 24 }, (_, i) => ({
  key: `MT${i}`,
  ref: `REF-${String(1000 + ((i * 7) % 24)).padStart(4, "0")}`,
  batchName: `Batch ${String.fromCharCode(65 + (i % 5))}`,
  team: ["North", "South", "East"][i % 3],
  amount: ((i * 37) % 101) + 0.5,
  created: `2026-12-${String(1 + (i % 28)).padStart(2, "0")}`,
  note: `Example note ${i + 1} with enough words to be cut by the column`,
}));
const MT_COLS = [
  { title: "Reference", dataIndex: "ref", key: "ref", width: 130, sorter: { compare: (a, b) => a.ref.localeCompare(b.ref) } },
  { title: "Batch Name", dataIndex: "batchName", key: "batchName", width: 120 },
  { title: "team", dataIndex: "team", key: "team", width: 110, filters: ["North", "South", "East"].map((t) => ({ text: t, value: t })), filterSearch: true, onFilter: (v, r) => r.team === v },
  { title: "Amount", dataIndex: "amount", key: "amount", width: 110, align: "right", sorter: (a, b) => a.amount - b.amount, render: (v) => v.toFixed(2) },
  { title: "Created", dataIndex: "created", key: "created", width: 120, sorter: { compare: (a, b) => a.created.localeCompare(b.created) } },
  { title: "Note", dataIndex: "note", key: "note", ellipsis: true },
];
function MyTableHost({ infinite }) {
  const [keys, setKeys] = React.useState([]);
  return (
    <div style={{ width: 1100, height: infinite ? 420 : undefined, display: "flex", flexDirection: "column", background: "#fff" }}>
      <div data-testid="mt-selected">{keys.join(",")}</div>
      <MyTable
        columns={MT_COLS}
        dataSource={MT_ROWS}
        rowSelection={{ selectedRowKeys: keys }}
        onSelectionChange={(k) => setKeys(k)}
        onRowClick={(r) => { window.__mtRow = r.key; }}
        {...(infinite
          ? { footerVariant: "infinite", infiniteInitialRows: 15, infiniteChunkSize: 5, defaultSortField: "created", defaultSortOrder: "descend", alwaysFirstSortField: "created", alwaysFirstSortOrder: "descend", scroll: { x: 900 } }
          : { scroll: { x: "max-content", y: 400 } })}
      />
    </div>
  );
}

// 4b-2b: the router location (MemoryRouter: window.location never changes), so a row click that
// navigates is recorded with its path and the keys of its state
function LocProbe() {
  const loc = useLocation();
  window.__loc = { path: loc.pathname, search: loc.search, state: loc.state && typeof loc.state === "object" ? Object.keys(loc.state).sort() : loc.state ?? null };
  return null;
}

// 4b-2b: fictional data for the MyTable screens. A fictional member HP1 (membership number HM1001,
// user HU1); everything else comes from fixtures.cjs.
const PROFILE_HP1 = { _id: "HP1", membershipNumber: "HM1001", userId: "HU1", personalInfo: { forename: "Ann", surname: "Example" }, contactInfo: { personalEmail: "ann@example.com" } };
const REMIND_ROWS = Array.from({ length: 24 }, (_, i) => ({ key: `RM${i}`, reminder: `Reminder ${(i % 3) + 1}`, date: `${String(1 + (i % 28)).padStart(2, "0")}/${String(1 + (i % 12)).padStart(2, "0")}/2026`, medium: ["email", "pdf", "letter"][i % 3] }));
// the Category Changes tab's columns as AppTabs passes them (inline), with 24 fictional rows
const CC_HIST_COLS = [
  { title: "Old Category", dataIndex: "oldCategory", key: "oldCategory" },
  { title: "New Category", dataIndex: "newCategory", key: "newCategory" },
  { title: "Effective Date", dataIndex: "effectiveDate", key: "effectiveDate" },
  { title: "Reason", dataIndex: "reason", key: "reason" },
  { title: "Remarks", dataIndex: "remarks", key: "remarks" },
  { title: "Inserted At", dataIndex: "insertedAtSystem", key: "insertedAtSystem" },
  { title: "Inserted By", dataIndex: "insertedBySystem", key: "insertedBySystem" },
];
const CC_HIST_ROWS = Array.from({ length: 24 }, (_, i) => ({
  key: `CH${i}`, oldCategory: ["general", "student", "retired"][i % 3], newCategory: ["student", "retired", "general"][i % 3],
  effectiveDate: `${String(1 + (i % 28)).padStart(2, "0")}/0${1 + (i % 9)}/2025`, reason: `Example reason ${i + 1}`, remarks: `Example remark ${i + 1}`,
  insertedAtSystem: `0${1 + (i % 9)}/01/2026 09:00`, insertedBySystem: "System",
}));
const FIN_TOOLBAR = { setFinanceTabBarExtra: noop };
// the routes and router state the screens read
const ROUTES = {
  apptabs: "/Details?profileId=HP1",
  finance: "/Details?profileId=HP1&memberId=HM1001",
  eventdet: "/EventDetails?eventId=HE1",
  // 4c: the TableComponent screens at their real routes
  tccases: "/CasesSummary",
  tccasesclosed: "/CasesSummary/Closed",
  tccompl: "/Complaints",
  tcftp: "/FitnessToPractice",
  tcir: "/IndustrialRelations",
  tcdp: "/DataProtection",
  tcchcat: "/ChangCateSumm",
  tcclaim: "/ClaimSummary",
  tccorr: "/CorrespondencesSummary",
  tcnotes: "/Notes",
  tcsms: "/Sms",
  tcprof: "/Summary",
  tctrans: "/Transfers",
  tcapps: "/Applications",
  tcpayforms: "/PaymentForms",
  tccorn: "/CornMarket",
  tcatt: "/Attendees",
  tcevents: "/EventsSummary",
  tccredit: "/CreditNotes",
  tcgl: "/GeneralLedger",
  tcjadj: "/JournalAdjustments",
  tconline: "/onlinePayment",
  tcrecon: "/Reconciliation",
  tcrefund: "/Refunds",
  tcwoff: "/write-offs",
  tcmembers: "/members",
  tccredlist: "/CreditorsListReport",
  tcdebtlist: "/DebtorsListReport",
  tcmlr: "/MembershipListingReport",
  tcroster: "/RosterSummary",
  tcsubs: "/Members",
  tcreports: "/ReportsGridHarness",
  commbatch: { pathname: "/CommunicationBatchDetail", state: { batchId: "#HB-0001", batchName: "Winter news", title: "Winter news", message: "An example message." } },
};
// screens that read the member from the store (the profile page loads it)
const PROFILE_IN_STORE = ["commhist", "pevents", "docs"];

function App() {
  switch (s) {
    // 4d: the drawer tables (MyDrawer's Approvals table is "mydet+legal")
    case "dtsolic": return <MyDrawer4d open title="Example drawer" isAddMemeber add={noop} onClose={noop}><div>Example body</div></MyDrawer4d>;
    case "dtcareer": return <CareerBreakDrawer open onClose={noop} />;
    case "dtlookup": return <LookupRecordDrawer open lookupType={{ _id: "HLT1", lookuptype: "Example type" }} tableData={LOOKUP_ROWS} features={{}} onClose={noop} rowSelection={{ getCheckboxProps: (r) => ({ disabled: r.code === "D-4" }) }} />;
    case "dtcontact": return <ContactDrawer open onClose={noop} onAssign={noop} />;
    case "mytable": return <MyTableHost />;
    case "mytableinf": return <MyTableHost infinite />;
    case "app":
    case "appedit": return <><Expose /><ApplicationMgtDrawer open onClose={noop} /></>;
    case "member": return <MemberHost />;
    case "ccr": return <ChangeCategoryDrawer open onClose={noop} isChangeCat />;
    case "ced": return <CreateEventDrawer open onClose={noop} />;
    case "att": return <CreateAttendeeDrawer open onClose={noop} eventId="E1" registration={REG} onApproved={noop} />;
    case "tenant": return <TenantForm onClose={noop} />;
    // a saved (fictional) tenant on the Branding tab: the three asset uploads are enabled (3g)
    case "tenantbrand": return <TenantForm tenant={{ _id: "T1", name: "Example Tenant", code: "EXT" }} initialTab="branding" onClose={noop} />;
    // 3h-5: a view-only tenant (tenant:read without tenant:write): the read-only scope
    case "tenantro": return <TenantForm tenant={{ _id: "T1", name: "Example Tenant", code: "EXT" }} readOnly onClose={noop} />;
    case "office": return <TenantOfficeForm onCancel={noop} onSave={noop} />;
    // 3e-3: the office opening hours (time pickers; Save schedule is never clicked)
    case "officehours": return <TenantOfficeScheduleDrawer open onClose={noop} tenantId="T1" office={OFFICE} onSaved={noop} />;
    case "transfer": return <TransferRequests open onClose={noop} />;
    case "cases": return <CreateCasesDrawer open onClose={noop} />;
    case "casedet": return <CasesDetails />;
    case "role": return <RoleForm onClose={noop} />;
    case "corn": return <CornMarketDrawer isOpen onClose={noop} />;
    case "cancel": return <CancellationDrawer open onClose={noop} />;
    case "undo": return <UndoCancellationModal visible onClose={noop} subscriptionId="S1" onSuccess={noop} />;
    case "claim": return <CreateClaim />;
    case "corrnew": return <New />;
    case "mydet": return <MyDeatails />;
    case "tcancal": return <CancallationDrawer isOpen onClose={noop} />;
    case "trem": return <TrigerReminderDrawer isOpen onClose={noop} />;
    case "corsdet": return <CorspndncDetail />;
    case "roster": return <RosterDetails />;
    case "history": return <HistoryByID profileId="HP1" membershipNumber="M1" subscriptionIds={HISTORY_SUBS} applicationIds={HISTORY_APPS} />;
    case "campaign": return <CampaignDrawer open onClose={noop} selectedProfileIds={["P1"]} />;
    case "ccsumm": return <TableComponent data={CC_ROWS} screenName="ChangCateSumm" />;
    // the page header on the issues grid (its toolbar filters, and the ... menu's Edit Issues drawer)
    case "hdrcases":
    // the roster summary header: Create opens "Add New Events" (its time range, 3e-3)
    case "hdrroster":
    // reminder and cancellation batches: the header's batch year filter; Create opens the batch
    // form (its batch date, 3e-4a)
    case "hdrremind":
    case "hdrcancb":
    // the membership dashboard / workplace breakdown report header chips (3d-8)
    case "dashstat":
    case "dashwp":
    case "hdrfilter": return <CasesEditProvider>{s === "hdrcases" ? <SelectCaseRows /> : null}<ReminderBatchesFilterProvider><CancellationBatchesFilterProvider><HeaderDetails /></CancellationBatchesFilterProvider></ReminderBatchesFilterProvider></CasesEditProvider>;
    case "kitform": return <KitFormFixture />;
    case "permform": return <PermissionForm permission={null} onClose={noop} onSubmit={noop} />;
    case "permformedit": return <PermissionForm permission={PERMISSION} onClose={noop} onSubmit={noop} />;
    case "permmgmt": return <PermissionManagement onClose={noop} />;
    case "rolemgmt": return <RoleManagement onClose={noop} />;
    case "usermgmt": return <UserManagement onClose={noop} />;
    case "prov": return <div style={{ width: 640, background: "#fff", padding: 16 }}><ProvisioningSettings tenantId="T1" connection={CONNECTION} canEdit disabled={false} descriptions={PROV_TEXT} onSave={() => Promise.resolve(false)} /></div>;
    // payment forms (fixtures HPF-SO / HPF-SD / HPF-DD): Save draft only in the "+save" steps,
    // and its request is never answered
    case "payso": return <PaymentFormDetailDrawer open formId="HPF-SO" onClose={noop} onUpdated={noop} />;
    case "paysd": return <PaymentFormDetailDrawer open formId="HPF-SD" onClose={noop} onUpdated={noop} />;
    case "paysdf": return <PaymentFormDetailDrawer open formId="HPF-SDF" onClose={noop} onUpdated={noop} />;
    case "paydd": return <PaymentFormDetailDrawer open formId="HPF-DD" onClose={noop} onUpdated={noop} />;
    // 3h-5: the same forms approved (status active): read-only, no Save
    case "paysoa": return <PaymentFormDetailDrawer open formId="HPF-SOA" onClose={noop} onUpdated={noop} />;
    case "paysda": return <PaymentFormDetailDrawer open formId="HPF-SDA" onClose={noop} onUpdated={noop} />;
    case "paydda": return <PaymentFormDetailDrawer open formId="HPF-DDA" onClose={noop} onUpdated={noop} />;
    case "ddrun": return <CreateDirectDebitRunForm />;
    // 3e: MyDatePicker1 in a finance drawer; the submitted payload is recorded as a request
    case "creditnote": return <CreditNoteDrawer open onClose={noop} memberId="M-1001" invoiceDocNo="INV-2001" prefillAmountEuro={12.5} onSubmitCreate={postPayload} />;
    case "yearend": return <YearEndRenewal />;
    case "batchpay":
    case "batchded": return <CreateBatchPayment />;
    case "manpay": return <ManualPaymentEntry open onClose={noop} onSuccess={noop} batchId="HB1" batchSummryData={{ PaymentType: "Deduction", batchRef: "BR-HARNESS" }} />;
    // 3e-2: the report date ranges (the report request is recorded with its filters, never answered)
    case "rjoin": return <JoinersReport />;
    case "rleave": return <LeaversReport />;
    case "rnew": return <NewMembersReport />;
    case "rresign": return <ResignedMembersReport />;
    case "rsusp": return <SuspendedMembersReport />;
    case "rcancel": return <CancelledMembersReport />;
    case "batchmem": return <Routes><Route path="/batch/:batchId" element={<BatchMemberSummary />} /></Routes>;
    // 4b-2b: the MyTable importers
    case "dupapp": return <DuplicateProfileReview open onClose={noop} applicationId="HAP1" applicationStatus="submitted" onReviewUpdated={noop} />;
    case "apptabs": return <div style={{ height: 900, display: "flex", flexDirection: "column" }}><AppTabs profileId="HP1" /></div>;
    case "commhist": return <CommunicationHistory />;
    case "docs": return <DoucmentsById profileId="HP1" profile={PROFILE_HP1} registerActions={noop} />;
    case "ccrhist": return <ChangeCategoryDrawer inline columnHistory={CC_HIST_COLS} historyData={CC_HIST_ROWS} />;
    case "pevents": return <ProfileEventsTab profileId="HP1" />;
    // the ledger in a bounded flex column, as the profile page's tab body holds it
    case "finance": return <FinanceTabToolbarContext.Provider value={FIN_TOOLBAR}><div style={{ height: 640, display: "flex", flexDirection: "column", overflow: "hidden", background: "#fff" }}><FinanceByID /></div></FinanceTabToolbarContext.Provider>;
    case "dupmem": return <DuplicateMembers />;
    case "pdup": return <ProfileDuplicateReview profileId="HP1" open onClose={noop} runDetectionOnOpen={false} onMerged={noop} />;
    case "remind": return <Reminder open onClose={noop} dataSource={REMIND_ROWS} />;
    // the empty state
    case "remind0": return <Reminder open onClose={noop} dataSource={[]} />;
    case "casesid": return <CasesById />;
    case "commbatch": return <CommunicationBatchDetail />;
    case "corrdash": return <CorrespondenceDashboard />;
    case "inapp": return <InAppNotifications />;
    case "eventdet": return <EventDetails />;
    case "cheque": return <Cheque />;
    case "deduct": return <Deductions />;
    case "ddauth": return <DirectDebitAuthorization />;
    case "ddsum": return <DirectDebitSummary />;
    case "import": return <Import />;
    case "sorders": return <StandingOrders />;
    case "newgrad": return <NewGraduate />;
    case "newjoin": return <NewlyJoint />;
    case "raf": return <RecruitAFriend />;
    case "prodtypes": return <ProductTypesManagement />;
    case "templates": return <TemplatesSummary />;
    case "tenantmgmt": return <TenantManagement onClose={noop} />;
    // 4c: the TableComponent importers
    case "tccases": return <TcCasesSummary />;
    case "tccasesclosed": return <TcCasesSummary defaultView="closed" />;
    case "tccompl": return <TcCasesSummary defaultView="complaints" />;
    case "tcftp": return <TcCasesSummary defaultView="ftp" />;
    case "tcir": return <TcCasesSummary defaultView="ir" />;
    case "tcdp": return <TcCasesSummary defaultView="dataprotection" />;
    case "tcchcat": return <TcChangCateSumm />;
    case "tcclaim": return <TcClaimSummary />;
    case "tccorr": return <TcCorrespondencesSummary />;
    case "tcnotes": return <TcNotes />;
    case "tcsms": return <TcSms />;
    case "tcprof": return <TcProfileSummary />;
    case "tctrans": return <TcTransferSummary />;
    case "tcapps": return <TcMembershipApplication />;
    case "tcpayforms": return <TcMembershipApplication />;
    case "tccorn": return <TcCornGrideSummary />;
    case "tcatt": return <TcAttendeesSummary />;
    case "tcevents": return <TcEventsSummary />;
    case "tccredit": return <TcCreditNotesSummary />;
    case "tcgl": return <TcGeneralLedger />;
    case "tcjadj": return <TcJournalAdjustments />;
    case "tconline": return <TcOnlinePayment />;
    case "tcrecon": return <TcReconciliation />;
    case "tcrefund": return <TcRefundsSummary />;
    case "tcwoff": return <TcWriteOffsSummary />;
    case "tcmembers": return <TcMembers />;
    case "tccredlist": return <TcCreditorsListReport />;
    case "tcdebtlist": return <TcDebtorsListReport />;
    case "tcmlr": return <TcMembershipListingReport />;
    case "tcroster": return <TcRusterSummary />;
    case "tcsubs": return <TcSubscriptions />;
    case "tcreports": return <TcReports />;
    default: return <div data-harness-unknown-screen={s}>unknown screen</div>;
  }
}

localStorage.setItem("token", "harness-token");
store.dispatch(setInitialized(true));
// 4c: Payment Forms is initialised by the page header's template flow (not mounted here), as Applications above
store.dispatch(setPaymentFormsInitialized(true));
if (PROFILE_IN_STORE.includes(s)) store.dispatch({ type: "profileDetails/getProfileDetailsById/fulfilled", meta: { arg: "HP1", requestStatus: "fulfilled" }, payload: PROFILE_HP1 });
// the transfer drawer's history row (the member's request, as the profile page filters it)
if (s === "transfer") store.dispatch({ type: "filterTransfer/fetchAndFilterById/fulfilled", meta: { arg: "HP1", requestStatus: "fulfilled" }, payload: { requestDate: "2026-11-02T00:00:00.000Z", currentWorkLocationName: "Riverside Clinic", requestedWorkLocationName: "Hilltop Hospital", reason: "Moving closer to home", notes: "Example note", status: "PENDING" } });
window.__store = store;
if (EDIT) setTimeout(() => store.dispatch({ type: "applicationDetails/getApplicationById/fulfilled", payload: APPLICATION }), 800);
createRoot(document.getElementById("root")).render(
  <Provider store={store}>
    <MemoryRouter initialEntries={[ROUTES[s] ? ROUTES[s] : EDIT ? "/?draftId=HARNESS1" : s === "casedet" ? "/CasesDetails?issueId=I1" : s === "hdrroster" ? "/RosterSummary" : s === "hdrremind" ? "/RemindersSummary" : s === "hdrcancb" ? "/Cancallation" : s.startsWith("hdr") ? "/CasesSummary" : s === "batchmem" ? "/batch/HB1" : s === "batchded" ? "/Deductions" : s === "dashstat" ? "/StatisticsReport" : s === "dashwp" ? "/WorkplaceBreakdownReport" : "/"]}>
      <LocProbe />
      <AuthorizationContext.Provider value={AUTH}>
        <NotificationProvider>
          <UnsavedFormProvider>
            <ExcelProvider>
              <SelectedIdsProvider>
                <FilterProvider>
                  <RemindersProvider>
                    <ViewProvider>
                      <TableColumnsProvider>
                        <ConfigProvider theme={{ token: { fontFamily: '"Roboto", "Segoe UI", Tahoma, Geneva, Verdana, sans-serif', borderRadius: 6 } }}>
                          <div id="hw" style={{ width: 1280, padding: 16 }}>
                            <App />
                          </div>
                        </ConfigProvider>
                      </TableColumnsProvider>
                    </ViewProvider>
                  </RemindersProvider>
                </FilterProvider>
              </SelectedIdsProvider>
            </ExcelProvider>
          </UnsavedFormProvider>
        </NotificationProvider>
      </AuthorizationContext.Provider>
    </MemoryRouter>
  </Provider>,
);
