import {
  useState,
  React,
  useRef,
  useEffect,
  useMemo,
  useCallback,
} from "react";
import {
  Table,
  Switch,
} from "antd";
import { DatePicker } from "../../ui/date-picker";
import { TimePicker } from "../../ui/time-picker";
import { Select } from "../../ui/select";
import { Checkbox } from "../../ui/checkbox";
import { Radio } from "../../ui/radio";
import { Drawer } from "../../ui/drawer";
import { message } from "../../ui/feedback";
import { dialog } from "../../ui/dialogs";
import { Modal } from "../../ui/modal";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { useView } from "../../context/ViewContext";
import {
  RightOutlined,
  PlusOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
} from "@ant-design/icons";
import { usePDF } from "react-to-pdf";
import { FaUser } from "react-icons/fa6";
import { BsSliders, BsThreeDots } from "react-icons/bs";
import dayjs from "dayjs";
import { FaAngleRight } from "react-icons/fa";
import {
  LoadingOutlined,
  UploadOutlined,
  EditOutlined,
  ReloadOutlined,
  PrinterOutlined,
} from "@ant-design/icons";
import ContactDrawer from "./ContactDrawer";
import JiraLikeMenu from "./JiraLikeMenu";
import { useTableColumns } from "../../context/TableColumnsContext ";
import SimpleMenu from "./SimpleMenu";
import MyDrawer from "./MyDrawer";
import { Button, Row, Upload, Col } from "antd";
import { Input } from "../../ui/input";
import MySelect from "./MySelect";
import { IoSettingsOutline } from "react-icons/io5";
import {
  FaListCheck,
  FaCalendarDays,
  FaClipboardList,
  FaAngleLeft,
  FaEnvelopesBulk,
} from "react-icons/fa6";
import { LuArrowLeftRight } from "react-icons/lu";
import { FaMoneyCheckAlt } from "react-icons/fa";
import DateRang from "./DateRang";
import CreateBatchPayment from "./CreateBatchPayment";
import CreateLifecycleBatchForm from "./CreateLifecycleBatchForm";
import "../../styles/HeaderDetails.css";
import { useDispatch, useSelector, shallowEqual } from "react-redux";
import { fetchRegions } from "../../features/RegionSlice";
import AddNewGarda from "../details/AddNewGarda";
import TransferRequests from "../TransferRequests";
import MyDatePicker from "./MyDatePicker";
import New from "../corespondence/New";
import CreateClaim from "../claim/CreateClaim";
import ChangeCategoryDrawer from "../details/ChangeCategoryDrawer";
import MyInput from "./MyInput";
import CustomSelect from "./CustomSelect";
import ActionDropdown from "./ActionDropdown";
import { prepareChartsForPrintAsync } from "../../pages/membership/executive/useExecDashboardPrint";
import { getAllApplications } from "../../features/ApplicationSlice";
import MultiFilterDropdown from "./MultiFilterDropdown";
import SaveViewMenu from "./SaveViewMenu";
import { isNonGridToolbarRoute } from "../../utils/gridTemplateRoutes";
import ApplicationMgtDrawer from "../applications/ApplicationMgtDrawer";
import Breadcrumb from "./Breadcrumb";
import SimpleBatch from "../../pages/membership/SimpleBatch";
import { getApplicationsWithFilter } from "../../features/applicationwithfilterslice";
import { getPaymentFormsWithFilter } from "../../features/paymentFormsWithFilterSlice";
import PaymentFormDetailDrawer from "../paymentForms/PaymentFormDetailDrawer";
import { useSelectedIds } from "../../context/SelectedIdsContext";
import MyDatePicker1 from "./MyDatePicker1";
import MyConfirm from "./MyConfirm";
import MyAlert from "./MyAlert";
import axios from "axios";
import { bulkSelectionHasRetrospective } from "../../utils/retrospectiveMembership";
import {
  DUPLICATE_REVIEW_REQUIRED_MESSAGE,
  getPendingDuplicateReviewApplications,
} from "../../utils/duplicateReviewApproval";
import {
  buildBulkApprovalItems,
  decisionErrorCode,
  describeBulkRow,
  describeDecisionError,
  newOperationKey,
} from "../../utils/applicationDecisionRequest";
import Toolbar from "./Toolbar";
import { useFilters } from "../../context/FilterContext";
import { useAuthorization } from "../../context/AuthorizationContext";
import DirectDebitForm from "../../pages/finance/components/DirectDebitForm";
import CreateDirectDebitRunForm from "../finance/CreateDirectDebitRunForm";
import directDebitRunsApi from "../../services/directDebitRunsApi";
// import RefundEntryForm from "../../pages/finance/components/RefundEntryForm";
import RefundDrawer from "../../component/finanace/RefundDrawer";
import WriteOffDrawer from "../../component/finanace/WriteOffDrawer";
import CreditNoteDrawer from "../../component/finanace/CreditNoteDrawer";
import JournalAdjustmentDrawer from "../../component/finanace/JournalAdjustmentDrawer";
import { getAccountServiceBaseUrl } from "../../config/serviceUrls";
import reconciliationWorkspace from "../../utils/reconciliationWorkspace";
import { isReportHeaderPath } from "../../constants/membershipReportRoutes";
import ReportExportMenu from "../reports/ReportExportMenu";
import { bumpJournalAdjustmentsReload } from "../../utils/journalAdjustmentsWorkspace";
import { bumpCreditNotesReload } from "../../utils/creditNotesWorkspace";
import { bumpWriteOffsReload } from "../../utils/writeOffsWorkspace";
import { fetchBatchesByType } from "../../features/profiles/batchMemberSlice";
import CreateCasesDrawer from "../cases/CreateCasesDrawer";
import CreateEventDrawer from "../event/CreateEventDrawer";
import CreateAttendeeDrawer from "../event/CreateAttendeeDrawer";
import CampaignDrawer from "../campaign/CampaignDrawer";
import { useCasesEdit } from "../../context/CasesEditContext";
import { useReminderBatchesFilter } from "../../context/ReminderBatchesFilterContext";
import { useCancellationBatchesFilter } from "../../context/CancellationBatchesFilterContext";
import { getAllLookups } from "../../features/LookupsSlice";
import { baseURL } from "../../utils/Utilities";
import "../../styles/CreateCasesDrawer.css";

const HEADER_DASHBOARD_RANGE_KEYS = ["1M", "3M", "YTD", "ALL"];

const HEADER_DASHBOARD_RANGE_NAVS = new Set([
  "/EventsDashboard",
  "/CorrespondenceDashboard",
  "/IssuesManagementDashboard",
]);

function isHeaderDashboardRangeNav(pathname) {
  return HEADER_DASHBOARD_RANGE_NAVS.has(pathname);
}

function ReconciliationHeaderActions({
  seedLoading,
  autoMatchLoading,
  importLoading,
  onSeed,
  onAutoMatch,
  onImportOpen,
}) {
  return (
    <>
      <Button
        type="primary"
        onClick={onSeed}
        loading={seedLoading}
        className="me-1 butn primary-btn"
        style={{
          borderRadius: "4px",
          height: "32px",
          fontWeight: "500",
        }}
      >
        Seed from pending GL
      </Button>
      <Button
        onClick={onAutoMatch}
        loading={autoMatchLoading}
        className="me-1 gray-btn butn"
        style={{ height: "32px" }}
      >
        Auto-match
      </Button>
      <Button
        onClick={onImportOpen}
        loading={importLoading}
        className="me-1 gray-btn butn"
        style={{ height: "32px" }}
      >
        Import bank lines
      </Button>
    </>
  );
}

function HeaderDetails({
  hideBreadcrumb = false,
  setcontactDrawer: setExternalContactDrawer,
  selectedRowsCount,
}) {
  const { Search } = Input;
  const { TextArea } = Input;
  const { filtersState } = useFilters();
  const { toPDF, targetRef } = usePDF({ filename: "page.pdf" });
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentURL = `${location?.pathname}`;
  const nav = location?.pathname || "";
  const hideGridToolbar = isNonGridToolbarRoute(nav);
  // Every route that renders CasesSummary.js (Entry.js) - the plain grid (relabeled
  // "Open Issues" in the side nav), the Closed view, and the dedicated Complaints/Fitness
  // to Practice/Industrial Relations/Data Protection side-nav sections - so this header's
  // icon/title chrome treats them the same way it already treats "/CasesSummary".
  const isIssuesGridRoute =
    nav === "/CasesSummary" ||
    nav === "/CasesSummary/Closed" ||
    nav === "/Complaints" ||
    nav === "/FitnessToPractice" ||
    nav === "/IndustrialRelations" ||
    nav === "/DataProtection";
  // The 4 dedicated type-specific side-nav pages (not Open/Closed - creating a
  // already-closed issue doesn't make sense, and "/CasesSummary" itself covers the
  // general/Open-Issues case) additionally allow creating an issue with Issue Type
  // pre-set to match the page, via the "+ Create" button below.
  const ISSUE_TYPE_BY_ROUTE = {
    "/Complaints": "COMPLAINT",
    "/FitnessToPractice": "FTP",
    "/IndustrialRelations": "IR",
    "/DataProtection": "DP",
  };
  const isIssuesCreateRoute = nav === "/CasesSummary" || Boolean(ISSUE_TYPE_BY_ROUTE[nav]);
  const headerDashboardRange = useMemo(() => {
    const r = searchParams.get("range");
    return HEADER_DASHBOARD_RANGE_KEYS.includes(r) ? r : "YTD";
  }, [searchParams]);
  const { hasPermission } = useAuthorization();
  const formattedNav = nav.replace(/^\//, " ");
  const [isSideNav, setisSideNav] = useState(true);
  const [ReportName, setReportName] = useState(null);
  const [imageUrl, setImageUrl] = useState("");
  const [checkboxes, setCheckboxes] = useState();
  const [trueFilters, settrueFilters] = useState();
  const [create, setCreate] = useState(false);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [TransferDrawer, setTransferDrawer] = useState(false);
  const [rosterDrawer, setrosterDrawer] = useState(false);
  const [isBatchOpen, setIsBatchOpen] = useState(false);
  const batchFormRef = useRef(null);
  const lifecycleBatchFormRef = useRef(null);
  const ddRunFormRef = useRef(null);
  const [isSimpleBatchOpen, setIsSimpleBatchOpen] = useState(false);
  const [ddRunCreateOpen, setDdRunCreateOpen] = useState(false);
  const [aprove, setaprove] = useState("001");
  const [isDrawerOpen, setisDrawerOpen] = useState(false);
  const { viewMode, toggleView } = useView();
  const [value, setValue] = useState(dayjs("2025", "YYYY"));
  const [ddDrawerOpen, setDdDrawerOpen] = useState(false);
  const [paymentFormCreateMode, setPaymentFormCreateMode] = useState(false);
  const [paymentFormCreateType, setPaymentFormCreateType] = useState(null);
  const [paymentFormDetailOpen, setPaymentFormDetailOpen] = useState(false);
  const [paymentFormDetailId, setPaymentFormDetailId] = useState(null);

  const paymentFormCreateBtnStyle = {
    marginRight: "50px",
    borderRadius: "3px",
  };

  const openPaymentFormCreate = (formType = "STANDING_ORDER") => {
    setPaymentFormCreateMode(true);
    setPaymentFormCreateType(formType);
    setPaymentFormDetailId(null);
    setPaymentFormDetailOpen(true);
  };

  const [refundDrawerOpen, setRefundDrawerOpen] = useState(false);
  const [writeOffDrawerOpen, setWriteOffDrawerOpen] = useState(false);
  const [writeOffSubmitting, setWriteOffSubmitting] = useState(false);
  const [creditNoteDrawerOpen, setCreditNoteDrawerOpen] = useState(false);
  const [creditNoteSubmitting, setCreditNoteSubmitting] = useState(false);
  const [journalAdjustmentDrawerOpen, setJournalAdjustmentDrawerOpen] =
    useState(false);
  const [journalAdjustmentSubmitting, setJournalAdjustmentSubmitting] =
    useState(false);
  const [reconciliationSeedLoading, setReconciliationSeedLoading] =
    useState(false);
  const [reconciliationAutoMatchLoading, setReconciliationAutoMatchLoading] =
    useState(false);
  const [reconciliationImportLoading, setReconciliationImportLoading] =
    useState(false);
  const [reconciliationImportOpen, setReconciliationImportOpen] =
    useState(false);
  const [reconciliationImportText, setReconciliationImportText] = useState("");

  const handleReconciliationSeed = useCallback(async () => {
    setReconciliationSeedLoading(true);
    try {
      await reconciliationWorkspace.getHandlers().seed?.();
    } finally {
      setReconciliationSeedLoading(false);
    }
  }, []);

  const handleReconciliationAutoMatch = useCallback(async () => {
    setReconciliationAutoMatchLoading(true);
    try {
      await reconciliationWorkspace.getHandlers().autoMatch?.();
    } finally {
      setReconciliationAutoMatchLoading(false);
    }
  }, []);

  const handleReconciliationImportOpen = useCallback(() => {
    setReconciliationImportOpen(true);
  }, []);

  const handleReconciliationImportConfirm = useCallback(async () => {
    setReconciliationImportLoading(true);
    try {
      await reconciliationWorkspace
        .getHandlers()
        .importBank?.(reconciliationImportText);
      setReconciliationImportOpen(false);
      setReconciliationImportText("");
    } finally {
      setReconciliationImportLoading(false);
    }
  }, [reconciliationImportText]);

  const [casesDrawerOpen, setCasesDrawerOpen] = useState(false);
  const [casesDrawerDefaultIssueType, setCasesDrawerDefaultIssueType] = useState(null);
  const [eventDrawerOpen, setEventDrawerOpen] = useState(false);
  const [attendeeDrawerOpen, setAttendeeDrawerOpen] = useState(false);
  const [campaignDrawerOpen, setCampaignDrawerOpen] = useState(false);
  const refundFormRef = useRef(null);

  const handleDateChange = (val) => {
    setValue(val); // val is a dayjs or null
  };
  const { selectedIds, setSelectedIds } = useSelectedIds();
  const {
    editFieldsDrawerOpen,
    setEditFieldsDrawerOpen,
    selectedCaseRows,
    applyCasesUpdateRef,
  } = useCasesEdit();

  const KEEP_AS_IS = "__KEEP_AS_IS__";
  const casesCategories = ["Compliance", "Risk", "Legal", "General"];
  const casesTypes = ["Compliance", "Risk", "Legal", "General"];
  const casesStatuses = ["Open", "Pending", "Review", "Closed"];
  const casesPriorities = ["Critical", "High", "Medium", "Low"];
  const casesAssignees = ["Legal Team", "Support Team", "HR Team", "IT Team"];
  const defaultEditDraft = () => ({
    incidentDate: null,
    location: KEEP_AS_IS,
    category: KEEP_AS_IS,
    caseType: KEEP_AS_IS,
    status: KEEP_AS_IS,
    priority: KEEP_AS_IS,
    dueDate: null,
    pertinentToFileReview: KEEP_AS_IS,
    fileNumber: KEEP_AS_IS,
    assignee: KEEP_AS_IS,
    relatedMembers: KEEP_AS_IS,
  });
  const [editCasesDraft, setEditCasesDraft] = useState(defaultEditDraft());

  useEffect(() => {
    if (editFieldsDrawerOpen) {
      setEditCasesDraft(defaultEditDraft());
    }
  }, [editFieldsDrawerOpen]);

  const handleSaveEditCases = () => {
    const keys = selectedCaseRows.map((r) => r.key);
    const payload = {};
    if (editCasesDraft.incidentDate != null) {
      payload["Incident Date"] =
        editCasesDraft.incidentDate.format("YYYY-MM-DD");
    }
    if (editCasesDraft.location !== KEEP_AS_IS)
      payload.Location = editCasesDraft.location;
    if (editCasesDraft.category !== KEEP_AS_IS)
      payload.Category = editCasesDraft.category;
    if (editCasesDraft.caseType !== KEEP_AS_IS)
      payload["Case Type"] = editCasesDraft.caseType;
    if (editCasesDraft.status !== KEEP_AS_IS)
      payload.Status = editCasesDraft.status;
    if (editCasesDraft.priority !== KEEP_AS_IS)
      payload.Priority = editCasesDraft.priority;
    if (editCasesDraft.dueDate != null) {
      payload["Due Date"] = editCasesDraft.dueDate.format("YYYY-MM-DD");
    }
    if (editCasesDraft.pertinentToFileReview !== KEEP_AS_IS) {
      payload["Pertinent to File Review"] =
        editCasesDraft.pertinentToFileReview === true ||
        editCasesDraft.pertinentToFileReview === "true";
    }
    if (editCasesDraft.fileNumber !== KEEP_AS_IS)
      payload["File Number"] = editCasesDraft.fileNumber;
    if (editCasesDraft.assignee !== KEEP_AS_IS)
      payload.Assignee = editCasesDraft.assignee;
    if (editCasesDraft.relatedMembers !== KEEP_AS_IS)
      payload["Related Member(s)"] = editCasesDraft.relatedMembers;
    if (Object.keys(payload).length > 0 && applyCasesUpdateRef.current) {
      applyCasesUpdateRef.current(keys, payload);
    }
    setEditFieldsDrawerOpen(false);
  };

  const {
    draftTitle,
    setDraftTitle,
    draftYear,
    setDraftYear,
    applySearch: reminderApplySearch,
    reset: reminderReset,
  } = useReminderBatchesFilter();

  const cbFilter = useCancellationBatchesFilter();

  const showHidSavModal = () => {
    setIsSaveModalOpen(!isSaveModalOpen);
  };
  const navigate = useNavigate();

  useEffect(() => {
    if (
      location.pathname !== "/DirectDebit" ||
      !location.state?.openCreateDdRun
    ) {
      return;
    }
    setDdRunCreateOpen(true);
  }, [location.pathname, location.state?.openCreateDdRun]);

  useEffect(() => {
    if (!ddRunCreateOpen || !location.state?.ddRunPrefill) return;
    const timer = window.setTimeout(() => {
      ddRunFormRef.current?.setFromRun?.(location.state.ddRunPrefill);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [ddRunCreateOpen, location.state?.ddRunPrefill]);

  const inputRef = useRef(null);
  const {
    searchFilters,
    lookupsForSelect,
    filterGridDataFtn,
    handlClaimDrawerChng,
    claimsDrawer,
    ProfileDetails,
    resetFilters,
    handleSave,
    report,
    isSaveChng,
    ReportsTitle,
    profilNextBtnFtn,
    profilPrevBtnFtn,
    gridData,
    navigationRowIndex,
    resetFtn,
    globleFilters,
  } = useTableColumns();

  const { currentTemplateId } = useSelector(
    (state) => state.applicationWithFilter,
  );
  const { currentTemplateId: paymentFormsTemplateId } = useSelector(
    (state) => state.paymentFormsWithFilter || {},
  );
  const resolvedTemplateId =
    location.pathname === "/PaymentForms"
      ? paymentFormsTemplateId || ""
      : currentTemplateId || "";

  const plainOptions = ["Approve", "Reject"];
  const screenName = location?.state?.search;
  const format = "HH:mm";
  const column = [
    {
      title: "Title",
      dataIndex: "Title",
      key: "Title",
    },
    {
      title: "Invite Attendies",
      dataIndex: "Invite Attendies",
      key: "Invite Attendies",
    },
    {
      title: "Start Time",
      dataIndex: "Start Time",
      key: "Start Time",
    },
    {
      title: "End Time",
      dataIndex: "End Time",
      key: "End Time",
    },
    {
      title: "Description",
      dataIndex: "Description",
      key: "Description",
    },
  ];
  const handleAction = (label, e) => {
    // now safe
  };
  const [contactDrawer, setcontactDrawer] = useState(false);

  const defaultMenuItems = [
    {
      label: "Process",
      onClick: (e) => handleBulkApproval(selectedIds),
    },
    {
      label: "Executive Council Approval",
      onClick: (e) => handleBulkExecutiveCouncilApproval(selectedIds),
    },
    { label: "Bulk Changes", onClick: (e) => handleAction("Bulk Changes", e) },
    {
      label: "Send Notification",
      onClick: (e) => handleAction("Bulk Changes", e),
    },
    { label: "Print Labels", onClick: (e) => handleAction("Print Labels", e) },
    {
      label: "Generate Bulk NFC Tag",
      onClick: (e) => handleAction("Generate Bulk NFC Tag", e),
    },
    {
      label: "Create Email Campaign",
      onClick: () => {
        if (nav !== "/Summary") {
          handleAction("Bulk Email");
          return;
        }
        if (!hasPermission("communication:write")) {
          MyAlert(
            "warning",
            "Permission required",
            "You need communication:write to create email campaigns.",
          );
          return;
        }
        if (!selectedIds || selectedIds.length === 0) {
          MyAlert(
            "warning",
            "Selection required",
            "Select one or more profiles in the grid first.",
          );
          return;
        }
        setCampaignDrawerOpen(true);
      },
    },
    { label: "Bulk SMS", onClick: (e) => handleAction("Bulk SMS", e) },
    {
      label: `Assign ${nav === "/branch" ? "Branch Manager" : nav === "/region" ? "Region Officer" : "IRO"}`,
      onClick: (e) => {
        e?.domEvent?.stopPropagation();

        // Selection check for lookup routes
        if (
          (nav === "/worklocation" || nav === "/region" || nav === "/branch") &&
          selectedWorkLocations.length === 0
        ) {
          MyAlert(
            "warning",
            "Selection Required",
            "plz select region barch or worklocation frist",
          );
          return;
        }

        if (setExternalContactDrawer) {
          setExternalContactDrawer((prev) => !prev);
        } else {
          setcontactDrawer((prev) => !prev);
        }
      },
    },
  ];

  const editCasesItem = {
    label: "Edit Issues",
    key: "edit-issues",
    icon: <EditOutlined />,
    onClick: () => setEditFieldsDrawerOpen(true),
  };

  const [statusOperator, setStatusOperator] = useState("==");
  const [statusValues, setStatusValues] = useState(["submitted", "draft"]);

  function filterSearchableColumns(data) {
    if (data) {
      const filteredResults = globleFilters?.reduce((acc, i) => {
        const filteredColumns = data.filter(
          (column) => column?.titleColumn === i?.titleColumn && i?.isCheck,
        );
        return [...acc, ...filteredColumns];
      }, []);

      settrueFilters(filteredResults);
    }
  }

  const currentSearchFilters = useMemo(() => {
    return searchFilters[screenName];
  }, [screenName, searchFilters]);

  useEffect(() => {
    if (screenName && currentSearchFilters) {
      filterSearchableColumns(currentSearchFilters, globleFilters);
    }
  }, [screenName, globleFilters]);
  const genaratePdf = (e) => {
    toPDF();
  };

  const handleMembershipDashboardPrint = useCallback(async () => {
    await prepareChartsForPrintAsync();
    window.print();
  }, []);

  const dispatch = useDispatch();

  const regions = useSelector((state) => state.regions.regions, shallowEqual);
  const regionsLoading = useSelector((state) => state.regions.loading);
  const { selectedWorkLocations = [] } = useSelector(
    (state) => state.lookups,
    shallowEqual,
  );
  const regionsFetchAttemptedRef = useRef(false);
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      regionsFetchAttemptedRef.current = false;
      return;
    }
    if (
      !regionsLoading &&
      (!regions || regions.length === 0) &&
      !regionsFetchAttemptedRef.current
    ) {
      regionsFetchAttemptedRef.current = true;
      dispatch(fetchRegions());
    }
  }, [dispatch, regions, regionsLoading]);
  const [tempSelectedDate, setTempSelectedDate] = useState(null);
  const [tempCouncilDecisionDate, setTempCouncilDecisionDate] = useState(null);
  async function handleBulkExecutiveCouncilApproval(selectedApplications) {
    if (!selectedApplications || selectedApplications.length === 0) {
      MyAlert(
        "error",
        "Selection Required",
        "Please select at least one processed application.",
      );
      return;
    }

    const isValidDecisionDate = (date) =>
      date && dayjs.isDayjs(date) && date.isValid();

    const initialDate = isValidDecisionDate(tempCouncilDecisionDate)
      ? tempCouncilDecisionDate
      : dayjs().startOf("day");

    let selectedDate = initialDate;
    let modalRef = null;

    const syncButton = (date, { loading = false } = {}) => {
      if (!modalRef) return;
      modalRef.update({
        okButtonProps: {
          disabled: !isValidDecisionDate(date) || loading,
          loading,
          style: {
            backgroundColor: "var(--app-brand-primary)",
            borderColor: "var(--app-brand-primary)",
            color: "white",
            opacity: loading ? 0.7 : 1,
          },
        },
        cancelButtonProps: {
          disabled: loading,
        },
      });
    };

    modalRef = dialog.confirm({
      title: "Executive Council Approval",
      icon: null,
      width: 500,
      // MyDatePicker1 renders its calendar inside the dialog: let it show over the edge.
      allowOverflow: true,
      content: (
        <div style={{ padding: "10px 0 20px 0" }}>
          <MyDatePicker1
            label="Decision Date"
            name="executiveCouncilDecisionDate"
            value={initialDate}
            onChange={(date) => {
              selectedDate = date;
              setTempCouncilDecisionDate(date);
              syncButton(date);
            }}
            required={true}
            placeholder="Select decision date"
            format="DD/MM/YYYY"
          />
        </div>
      ),
      okText: "Approve",
      cancelText: "Cancel",
      okButtonProps: {
        disabled: !isValidDecisionDate(initialDate),
        style: {
          backgroundColor: "var(--app-brand-primary)",
          borderColor: "var(--app-brand-primary)",
          color: "white",
        },
      },
      onOk: async () => {
        if (!isValidDecisionDate(selectedDate)) {
          MyAlert("error", "Date Required", "Please select a decision date.");
          return Promise.reject();
        }

        syncButton(selectedDate, { loading: true });
        const processingKey = "bulk-executive-council-approval";
        message.loading({
          content: `Recording Executive Council approval for ${selectedApplications.length} application(s)...`,
          duration: 0,
          key: processingKey,
        });

        try {
          const token = localStorage.getItem("token");
          const response = await axios.post(
            `${process.env.REACT_APP_PROFILE_SERVICE_URL}/applications/bulk-executive-council-approval`,
            {
              applicationIds: selectedApplications,
              status: "approved",
              decisionDate: dayjs(selectedDate).format("YYYY-MM-DD"),
            },
            {
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              timeout: 120000,
            },
          );

          message.destroy(processingKey);
          const {
            successful = 0,
            failed = 0,
            skipped = 0,
            results = [],
          } = response.data || {};

          if (successful > 0 && failed === 0) {
            MyAlert(
              "success",
              "Executive Council Approval Recorded",
              `Marked ${successful} application(s) as Executive Council approved.`,
            );
          } else if (successful > 0) {
            const failedDetails = results
              .filter((r) => !r.success)
              .map((r) => `${r.applicationId}: ${r.error || "failed"}`)
              .slice(0, 5)
              .join("; ");
            MyAlert(
              "warning",
              "Partial Executive Council Approval",
              `Recorded ${successful}; ${skipped || failed} skipped/failed. ${failedDetails}`,
            );
          } else {
            const failedDetails = results
              .map((r) => `${r.applicationId}: ${r.error || "failed"}`)
              .slice(0, 5)
              .join("; ");
            MyAlert(
              "error",
              "Executive Council Approval Failed",
              failedDetails ||
                "Only processed applications can be marked as Executive Council approved.",
            );
            syncButton(selectedDate, { loading: false });
            return Promise.reject();
          }

          setSelectedIds([]);
          dispatch(
            getApplicationsWithFilter({
              templateId: resolvedTemplateId,
              page: 1,
              limit: 500,
            }),
          );
          dialog.destroyAll();
          return Promise.resolve();
        } catch (error) {
          message.destroy(processingKey);
          syncButton(selectedDate, { loading: false });
          MyAlert(
            "error",
            "Executive Council Approval Failed",
            error.response?.data?.message ||
              error.message ||
              "Failed to record Executive Council approval.",
          );
          return Promise.reject();
        }
      },
    });
  }

  async function handleBulkApproval(selectedApplications) {
    if (!selectedApplications || selectedApplications.length === 0) {
      MyAlert(
        "error",
        "Selection Required",
        "Please select at least one application to process.",
      );
      return;
    }

    const pendingDuplicateReview = getPendingDuplicateReviewApplications(
      gridData,
      selectedApplications,
    );
    if (pendingDuplicateReview.length > 0) {
      MyAlert(
        "warning",
        "Duplicate review required",
        `${pendingDuplicateReview.length} selected application(s) still need duplicate review before processing. ${DUPLICATE_REVIEW_REQUIRED_MESSAGE}`,
      );
      return;
    }

    // P5: one operation key per bulk action (this modal); a retry from the same modal reuses it,
    // so rows already approved by a lost-response attempt are replayed, not decided again.
    const bulkOperationKey = newOperationKey();

    const openBulkApprovalProcessingModal = () => {
      const isValidProcessingDate = (date) =>
        date && dayjs.isDayjs(date) && date.isValid();

      const initialDate = isValidProcessingDate(tempSelectedDate)
        ? tempSelectedDate
        : dayjs().startOf("day");

      let selectedDate = initialDate;
      let isProcessing = false;
      let modalRef = null;

      const syncProcessButton = (date, { loading = false } = {}) => {
        if (!modalRef) return;
        const enabled = isValidProcessingDate(date);
        modalRef.update({
          okButtonProps: {
            disabled: !enabled || loading,
            loading,
            style: {
              backgroundColor: "var(--app-brand-primary)",
              borderColor: "var(--app-brand-primary)",
              color: "white",
              opacity: loading ? 0.7 : 1,
            },
          },
          cancelButtonProps: {
            disabled: loading,
            style: {
              borderColor: "#d9d9d9",
              color: "rgba(0, 0, 0, 0.88)",
              opacity: loading ? 0.5 : 1,
              pointerEvents: loading ? "none" : "auto",
            },
          },
        });
      };

      // Create the modal
      modalRef = dialog.confirm({
        title: "Select Processing Date",
        icon: null,
        width: 500,
        allowOverflow: true,
        className: "bulk-approval-modal",
        content: (
          <div style={{ padding: "10px 0 20px 0" }}>
            <MyDatePicker1
              label="Processing Date"
              name="processingDate"
              value={initialDate}
              onChange={(date) => {
                selectedDate = date;
                setTempSelectedDate(date);
                syncProcessButton(date);
              }}
              required={true}
              placeholder="Select processing date"
              format="DD/MM/YYYY"
            />
            {isProcessing && (
              <div
                style={{
                  textAlign: "center",
                  padding: "30px 0 10px 0",
                  borderTop: "1px solid #f0f0f0",
                  marginTop: "20px",
                }}
              >
                <LoadingOutlined
                  style={{ fontSize: 32, color: "var(--app-brand-primary)", marginBottom: 15 }}
                />
                <div
                  style={{ fontSize: 16, fontWeight: 500, color: "var(--app-brand-primary)" }}
                >
                  Processing {selectedApplications.length} application(s)...
                </div>
                <div style={{ marginTop: 8, color: "#666", fontSize: 14 }}>
                  This may take a moment for large batches
                </div>
              </div>
            )}
          </div>
        ),
        okText: "Process",
        cancelText: "Cancel",
        okButtonProps: {
          disabled: !isValidProcessingDate(initialDate),
          style: {
            backgroundColor: "var(--app-brand-primary)",
            borderColor: "var(--app-brand-primary)",
            color: "white",
          },
        },
        cancelButtonProps: {
          style: {
            borderColor: "#d9d9d9",
            color: "rgba(0, 0, 0, 0.88)",
          },
        },
        onOk: async () => {
          if (!isValidProcessingDate(selectedDate)) {
            MyAlert(
              "error",
              "Date Required",
              "Please select a processing date.",
            );
            return Promise.reject();
          }

          // Set processing state
          isProcessing = true;
          syncProcessButton(selectedDate, { loading: true });

          try {
            const applicationIds = selectedApplications; // It's already an array of IDs
            const formattedDate = dayjs(selectedDate).format("YYYY-MM-DD");

            if (
              bulkSelectionHasRetrospective(
                gridData,
                selectedApplications,
                dayjs(formattedDate),
              )
            ) {
              const proceed = await new Promise((resolve) => {
                dialog.confirm({
                  title: "Delayed application / membership pricing",
                  content:
                    "One or more selected rows have date joined, submission, or application date either more than 90 days before the processing date or in a previous calendar year. Fees may use catalogue pricing for that membership period (including rows marked inactive). Continue?",
                  okText: "Continue",
                  cancelText: "Cancel",
                  centered: true,
                  onOk: () => resolve(true),
                  onCancel: () => resolve(false),
                });
              });
              if (!proceed) {
                isProcessing = false;
                syncProcessButton(selectedDate, { loading: false });
                return Promise.reject();
              }
            }

            // P5: per-row duplicate-review version the grid showed (rows without one are
            // decided against the current version while profile-service is in compat mode).
            const items = buildBulkApprovalItems(gridData, applicationIds);
            const requestData = {
              applicationIds: applicationIds,
              processingDate: formattedDate,
              ...(items.length ? { items } : {}),
              idempotencyKey: bulkOperationKey,
            };

            // Show processing notification
            const processingKey = "bulk-approval-processing";
            message.loading({
              content: `Processing ${selectedApplications.length} application(s)...`,
              duration: 0,
              key: processingKey,
              style: {
                marginTop: "50vh",
              },
            });

            const token = localStorage.getItem("token");
            const response = await axios.post(
              `${process.env.REACT_APP_PROFILE_SERVICE_URL}/applications/bulk-approval`,
              requestData,
              {
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${token}`,
                },
                timeout: 300000,
              },
            );

            // Clear processing notification
            message.destroy(processingKey);

            if (response.status === 200 || response.status === 204) {
              const {
                successful = 0,
                failed = 0,
                results = [],
              } = response.data || {};
              const processingDateLabel =
                dayjs(selectedDate).format("DD/MM/YYYY");
              // P5: rows approved into an existing profile without linking the applicant's portal
              // account (pending identity-link decision on the application).
              const pendingIdentityRows = results.filter(
                (r) => r.success && r.identityLink?.status === "PENDING",
              ).length;
              if (pendingIdentityRows > 0) {
                MyAlert(
                  "warning",
                  "Portal accounts not linked",
                  `${pendingIdentityRows} application(s) were approved into an existing profile without linking the applicant's portal account. An identity-link decision is pending for each.`,
                );
              }

              if (successful > 0 && failed === 0) {
                MyAlert(
                  "success",
                  "Processing Successful",
                  `Successfully processed ${successful} application(s) with processing date ${processingDateLabel}!`,
                );
              } else if (successful > 0 && failed > 0) {
                const failedDetails = results
                  .filter((r) => !r.success)
                  .map(describeBulkRow)
                  .slice(0, 5)
                  .join("; ");
                MyAlert(
                  "warning",
                  "Partial Processing",
                  `Processed ${successful} application(s); ${failed} failed. ${failedDetails}`,
                );
              } else {
                const failedDetails = results
                  .map(describeBulkRow)
                  .slice(0, 5)
                  .join("; ");
                MyAlert(
                  "error",
                  "Processing Failed",
                  failedDetails ||
                    response.data?.message ||
                    "No applications were processed.",
                );
                isProcessing = false;
                syncProcessButton(selectedDate, { loading: false });
                return Promise.reject();
              }

              // Clear selected IDs context
              setSelectedIds([]);

              // Refresh the grid
              if (
                location.pathname === "/applicationMgt" ||
                location.pathname === "/Applications"
              ) {
                dispatch(
                  getApplicationsWithFilter({
                    templateId: resolvedTemplateId,
                    page: 1,
                    limit: 500,
                  }),
                );
              } else if (location.pathname === "/PaymentForms") {
                dispatch(
                  getPaymentFormsWithFilter({
                    templateId: resolvedTemplateId,
                    page: 1,
                    limit: 500,
                  }),
                );
              } else {
                dispatch(getAllApplications());
              }

              dialog.destroyAll();
              return Promise.resolve();
            } else {
              MyAlert(
                "warning",
                "Partial Success",
                `Processing completed but with status: ${response.status}`,
              );
              dialog.destroyAll();
              return Promise.resolve();
            }
          } catch (error) {
            // Clear any processing notifications
            message.destroy("bulk-approval-processing");

            // Reset modal state on error
            isProcessing = false;
            syncProcessButton(selectedDate, { loading: false });

            if (error.code === "ECONNABORTED") {
              MyAlert(
                "error",
                "Request Timeout",
                `The processing request is taking too long to process ${selectedApplications.length} applications. ` +
                  `The process may still be running in the background. Please check back later.`,
              );
            } else if (error.response && decisionErrorCode(error)) {
              const info = describeDecisionError(error, "Processing Failed");
              MyAlert("error", info.title, info.text);
            } else if (error.response) {
              MyAlert(
                "error",
                "Processing Failed",
                `Error ${error.response.status}: ${error.response.data?.error?.message || error.response.data?.message || "Failed to process applications"}`,
              );
            } else if (error.request) {
              MyAlert(
                "error",
                "Network Error",
                "No response from server. Please check your connection.",
              );
            } else {
              MyAlert(
                "error",
                "Error",
                `Failed to process applications: ${error.message}`,
              );
            }
            return Promise.reject();
          }
        },
        onCancel: () => {
          if (typeof MyAlert === "function") {
            MyAlert("info", "Cancelled", "Processing was cancelled.");
          }
        },
      });
    };

    openBulkApprovalProcessingModal();
  }

  const handleAssignIRO = async (selectedUser, selectedWorkLocations) => {
    if (!selectedWorkLocations || selectedWorkLocations.length === 0) {
      MyAlert(
        "warning",
        "Selection Required",
        "Please select at least one work location.",
      );
      return;
    }

    const token = localStorage.getItem("token");
    const isUnassign = !selectedUser;
    const officerId = isUnassign ? null : selectedUser._id || selectedUser.id;

    const officerLabel =
      nav === "/branch"
        ? "Branch Manager"
        : nav === "/region"
          ? "Region Officer"
          : "IRO";
    const actionLabel = isUnassign ? "Unassigning" : "Assigning";

    const processingKey = "iro-assignment-processing";
    message.loading({
      content: `${actionLabel} ${officerLabel} ${isUnassign ? "from" : "to"} ${selectedWorkLocations.length} location(s)...`,
      duration: 0,
      key: processingKey,
    });

    try {
      const locationIds = selectedWorkLocations.map(
        (location) => location._id || location.id,
      );
      const payload = {
        ids: locationIds,
        officer: officerId,
      };

      await axios.patch(`${baseURL}/lookups/officer`, payload, {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      message.success({
        content: `${officerLabel} ${isUnassign ? "unassigned" : "assigned"} successfully!`,
        key: processingKey,
      });

      // Refresh lookups to show updated officer
      dispatch(getAllLookups());
      setcontactDrawer(false);
    } catch (error) {
      console.error(
        `Failed to ${isUnassign ? "unassign" : "assign"} ${officerLabel}:`,
        error,
      );
      message.error({
        content: `Failed to ${isUnassign ? "unassign" : "assign"} ${officerLabel}: ${error.response?.data?.message || error.message}`,
        key: processingKey,
      });
    }
  };

  const gender = {
    Male: false,
    Female: false,
    "Not Specified": false,
  };

  const Mebership = {
    Probation: false,
    Trainee: false,
    Associate: false,
    Retired: false,
  };

  const Gender = [
    {
      key: "1",
      label: "Male",
    },
    {
      key: "2",
      label: "Female",
    },
    {
      key: "3",
      label: "Not Specified",
    },
  ];

  const Partnershipstatus = [
    {
      key: "1",
      label: "Single",
    },
    {
      key: "2",
      label: "Married",
    },
    {
      key: "3",
      label: "Seperated",
    },
    {
      key: "4",
      label: "Divorced",
    },
  ];

  const addMore = [
    {
      titleColumn: "Membership No",
      ellipsis: true,
      isGride: true,
      width: "100px",
    },
    { titleColumn: "Forename", ellipsis: true, isGride: true, width: "120px" },
    { titleColumn: "Surname", ellipsis: true, isGride: true, width: "420px" },
    { titleColumn: "Full Name", ellipsis: true, isGride: true, width: "420px" },
    {
      titleColumn: "Date Of Birth",
      ellipsis: true,
      isGride: true,
      width: "420px",
    },
    {
      titleColumn: "Date Retired",
      ellipsis: true,
      isGride: true,
      width: "420px",
    },
    {
      titleColumn: "Date Aged 65",
      ellipsis: true,
      isGride: true,
      width: "420px",
    },
    {
      titleColumn: "Date Of Death",
      ellipsis: true,
      isGride: true,
      width: "420px",
    },
    { titleColumn: "Rank", ellipsis: true, isGride: true, width: "100px" },
    { titleColumn: "Duty", ellipsis: true, isGride: true, width: "100px" },
    { titleColumn: "Station", ellipsis: true, isGride: true, width: "100px" },
    {
      titleColumn: "Station ID",
      ellipsis: true,
      isGride: true,
      width: "100px",
    },
    {
      titleColumn: "Station Ph",
      ellipsis: true,
      isGride: true,
      width: "100px",
    },
    {
      titleColumn: "Pension No",
      ellipsis: true,
      isGride: true,
      width: "100px",
    },
    // {
    //   titleColumn: "GRA Member",
    //   ellipsis: true,
    //   isGride: true,
    //   width: "100px",
    // },
    {
      titleColumn: "Date Joined",
      ellipsis: true,
      isGride: true,
      width: "100px",
    },
    { titleColumn: "Date Left", ellipsis: true, isGride: true, width: "100px" },
    {
      titleColumn: "Associate Member",
      ellipsis: true,
      isGride: true,
      width: "100px",
    },
    { titleColumn: "District", ellipsis: true, isGride: true, width: "100px" },
    { titleColumn: "Division", ellipsis: true, isGride: true, width: "100px" },
    { titleColumn: "Address", ellipsis: true, isGride: true, width: "250px" },
    { titleColumn: "Status", ellipsis: true, isGride: true, width: "100px" },
    { titleColumn: "Updated", ellipsis: true, isGride: true, width: "100px" },
  ];
  const columns = [
    {
      title: "Name",
      dataIndex: "name", // The key in the data object corresponding to the name
      key: "name", // A unique key for this column
    },
    {
      title: "Reg Number",
      dataIndex: "regNumber", // The key in the data object corresponding to the registration number
      key: "regNumber", // A unique key for this column
    },
  ];
  const exportbtn = { "Export PDF": true, "Export CSV": true };
  const [isGardaDrwer, setisGardaDrwer] = useState(false);
  const topThreeDots = {
    BulkChnages: "false",
  };
  const [selectedValue, setSelectedValue] = useState(null);
  const [selectedValue1, setSelectedValue1] = useState("");
  const handleChangeCheckBox = (checkedValues) => {
    // Only keep the last selected option
    const latest = checkedValues[checkedValues.length - 1];
    setSelectedValue1(latest ? [latest] : []);
  };
  const [loading, setLoading] = useState(false);

  const handleChange = (value) => {
    setSelectedValue(value);
  };
  const goBack = () => {
    navigate(-1);
  };

  /** Refetch detail views (profile, tabs) without full page reload — listeners in AppTabs / tab panels */
  const refreshCurrentView = () => {
    window.dispatchEvent(new CustomEvent("projectshell:details-refresh"));
  };

  const handleChange1 = (info) => {
    if (info.file.status === "uploading") {
      setLoading(true);
      return;
    }
    if (info.file.status === "done") {
      setLoading(false);
      setImageUrl(info.file.response.url);
      message.success("Image uploaded successfully");
    } else if (info.file.status === "error") {
      setLoading(false);
      message.error("Image upload failed.");
    }
  };

  const customRequest = ({ file, onSuccess, onError }) => {
    setTimeout(() => {
      if (file) {
        onSuccess({ url: URL.createObjectURL(file) }, file);
      } else {
        onError(new Error("Upload failed."));
      }
    }, 1000);
  };

  const uploadButton = (
    <Button
      style={{ marginTop: "5px" }}
      icon={loading ? <LoadingOutlined /> : <UploadOutlined />}
    >
      {loading ? "Uploading" : "Upload"}
    </Button>
  );

  const iconFtn = () => {
    return (
      <>
        {(location?.pathname === "/ClaimSummary" ||
          location?.pathname === "/Summary" ||
          location?.pathname === "/CorrespondencesSummary" ||
          location?.pathname === "/Transfers" ||
          location?.pathname === "/RosterSummary" ||
          location?.pathname === "/EventsDashboard" ||
          location?.pathname === "/CorrespondenceDashboard" ||
          location?.pathname === "/IssuesManagementDashboard" ||
          location?.pathname === "/MembershipDashboard" ||
          location?.pathname === "/EventsSummary" ||
          location?.pathname === "/Attendees" ||
          isIssuesGridRoute) && (
          <FaClipboardList
            style={{
              fontSize: "15px",
              color: "var(--app-brand-primary)",
            }}
          />
        )}
      </>
    );
  };
  const currentKey = null;

  const batchSearchPaths = [];
  const isBatchSearchPage = batchSearchPaths.includes(location.pathname);

  const menuItems = useMemo(() => {
    if (nav === "/MembershipDashboard") {
      return [
        {
          label: "Export PDF",
          key: "export-pdf",
          onClick: () => genaratePdf(),
        },
        { label: "Export CSV", key: "export-csv" },
        { label: "Share", key: "share" },
        { label: "Details view", key: "details-view" },
      ];
    }
    if (nav === "/CasesSummary") {
      return [...defaultMenuItems, editCasesItem];
    }
    if (nav === "/worklocation" || nav === "/region" || nav === "/branch") {
      return defaultMenuItems.filter((item) => item.label.startsWith("Assign"));
    }
    return defaultMenuItems;
  }, [nav, defaultMenuItems, editCasesItem]);

  return (
    <div
      className=""
      style={{
        width: "100%",
        minWidth: 0,
        // Single left/right origin for breadcrumb + title + search + Filter,
        // matching the table content start (.common-table paddingLeft: 34px)
        paddingLeft: 34,
        paddingRight: 34,
        boxSizing: "border-box",
      }}
    >
      {/* New Breadcrumb Component */}
      {!hideBreadcrumb &&
        location?.pathname !== "/CommunicationBatchDetail" &&
        !location?.pathname?.startsWith("/BatchMemberSummary") &&
        !location?.pathname?.startsWith("/Batch/") &&
        !location?.pathname?.startsWith("/SimpleBatchMemberSummary") && (
          <Breadcrumb />
        )}

      <div
        className={`details-header d-flex w-100 overflow-hidden ${
          location?.pathname == "/Details" ||
          location?.pathname == "/CasesById" ||
          location?.pathname == "/CasesDetails" ||
          location?.pathname == "/AddNewProfile" ||
          location?.pathname == "/ClaimsById" ||
          location?.pathname == "/AddClaims" ||
          location?.pathname == "/Doucmnets"
            ? "Header-border"
            : ""
        }`}
      >
        <div style={{ width: "100%" }}>
          {/* Action buttons for detail pages */}
          {(location?.pathname == "/Details" ||
            location?.pathname == "/CasesById" ||
            location?.pathname == "/CasesDetails" ||
            location?.pathname == "/AddNewProfile" ||
            location?.pathname == "/ClaimsById" ||
            location?.pathname == "/AddClaims" ||
            location?.pathname == "/Doucmnets" ||
            location?.pathname == "/AproveMembersip" ||
            location?.pathname == "/ChangeCatById") && (
            <div className="d-flex justify-content-end align-items-baseline mb-3">
              <div className="d-flex align-items-baseline">
                {location?.pathname == "/AproveMembersip" ||
                location?.pathname == "/ChangeCatById" ? (
                  <Radio.Group
                    style={{ marginRight: "10px" }}
                    options={plainOptions}
                    value={selectedValue1}
                    onChange={handleChangeCheckBox}
                    optionType="button"
                    buttonStyle="solid"
                  />
                ) : (
                  <Button
                    style={{
                      marginRight: "50px",
                      color: "white",
                      borderRadius: "3px",
                      backgroundColor: "var(--app-brand-primary)",
                    }}
                    onClick={() => {
                      if (nav == "/ClaimsById") handlClaimDrawerChng();
                    }}
                  >
                    Create
                  </Button>
                )}
                <Button
                  type="default"
                  className="me-1 gray-btn butn"
                  icon={<ReloadOutlined />}
                  onClick={refreshCurrentView}
                  aria-label="Refresh current view"
                >
                  Refresh
                </Button>
                <Button onClick={goBack} className="me-1 gray-btn butn">
                  Return to summary
                </Button>
                <Button onClick={goBack} className="me-1 gray-btn butn">
                  Print
                </Button>
                <Button
                  disabled={
                    !gridData?.length ||
                    navigationRowIndex < 0 ||
                    navigationRowIndex <= 0
                  }
                  onClick={profilPrevBtnFtn}
                  className="me-1 gray-btn butn"
                >
                  <FaAngleLeft className="deatil-header-icon" />
                </Button>
                <p
                  className=""
                  style={{
                    fontWeight: "500",
                    fontSize: "14px",
                    marginLeft: "4px",
                  }}
                >
                  {(() => {
                    const total = gridData?.length ?? 0;
                    if (!total) return "—";
                    if (navigationRowIndex < 0) {
                      const openedWithoutSummary = [
                        "/Details",
                        "/Doucmnets",
                        "/ClaimsById",
                        "/AddClaims",
                        "/CasesById",
                        "/CasesDetails",
                        "/AddNewProfile",
                        "/AproveMembersip",
                        "/ChangeCatById",
                      ].includes(location?.pathname);
                      return openedWithoutSummary ? "1 - 1" : `— of ${total}`;
                    }
                    return `${navigationRowIndex + 1} of ${total}`;
                  })()}
                </p>
                <Button
                  disabled={
                    !gridData?.length ||
                    navigationRowIndex < 0 ||
                    navigationRowIndex >= gridData.length - 1
                  }
                  onClick={profilNextBtnFtn}
                  className="me-1 gray-btn butn"
                  style={{ marginLeft: "8px" }}
                >
                  <FaAngleRight className="deatil-header-icon" />
                </Button>
              </div>
            </div>
          )}

          {(location?.pathname == "/ClaimSummary" ||
            location?.pathname == "/Applications" ||
            location?.pathname == "/PaymentForms" ||
            location?.pathname == "/members" ||
            location?.pathname == "/" ||
            location?.pathname == "/Summary" ||
            location?.pathname == "/Members" ||
            isIssuesGridRoute ||
            location?.pathname == "/Transfers" ||
            location?.pathname == "/CorrespondencesSummary" ||
            location?.pathname == "/RosterSummary" ||
            location?.pathname == "/EventsDashboard" ||
            location?.pathname == "/CorrespondenceDashboard" ||
            location?.pathname == "/IssuesManagementDashboard" ||
            location?.pathname == "/MembershipDashboard" ||
            location?.pathname == "/EventsSummary" ||
            location?.pathname == "/Attendees" ||
            location?.pathname == "/ChangCateSumm" ||
            location?.pathname == "/RemindersSummary" ||
            location?.pathname == "/Cancallation" ||
            location?.pathname == "/NewGraduate" ||
            location?.pathname == "/CornMarketRewards" ||
            location?.pathname == "/RecruitAFriend" ||
            location?.pathname == "/CornMarket" ||
            location?.pathname == "/Batches" ||
            location?.pathname == "/Import" ||
            location?.pathname == "/Reconciliation" ||
            location?.pathname == "/Deductions" ||
            location?.pathname == "/onlinePayment" ||
            location?.pathname == "/StandingOrders" ||
            location?.pathname == "/Cheque" ||
            location?.pathname == "/Sms" ||
            location?.pathname == "/Email" ||
            location?.pathname == "/Notes" ||
            location?.pathname == "/worklocation" ||
            location?.pathname == "/region" ||
            location?.pathname == "/branch" ||
            location?.pathname == "/DirectDebitAuthorization" ||
            location?.pathname == "/DirectDebit" ||
            location?.pathname == "/templateSummary" ||
            location?.pathname == "/write-offs" ||
            location?.pathname == "/Refunds" ||
            location?.pathname == "/CreditNotes" ||
            location?.pathname == "/JournalAdjustments" ||
            location?.pathname == "/GeneralLedger" ||
            location?.pathname == "/MembershipListingReport" ||
            location?.pathname == "/StatisticsReport" ||
            location?.pathname == "/WorkplaceBreakdownReport" ||
            location?.pathname == "/CreditorsListReport" ||
            location?.pathname == "/DebtorsListReport" ||
            location?.pathname == "/InAppNotifications") && (
            <div className="search-main">
              <div className="title d-flex justify-content-between align-items-start">
                <div>
                  {nav === "/RemindersSummary" ? (
                    <>
                      <h2 className="title-main" style={{ marginBottom: 4 }}>
                        Reminder Batches
                      </h2>
                      <p
                        style={{
                          margin: 0,
                          fontSize: 14,
                          color: "var(--theme-text-muted)",
                          fontWeight: 400,
                        }}
                      >
                        Manage and monitor your reminders
                      </p>
                    </>
                  ) : nav === "/Cancallation" ? (
                    <>
                      <h2 className="title-main" style={{ marginBottom: 4 }}>
                        Cancellation Batches
                      </h2>
                      <p
                        style={{
                          margin: 0,
                          fontSize: 14,
                          color: "var(--theme-text-muted)",
                          fontWeight: 400,
                        }}
                      >
                        Manage and monitor membership cancellations
                      </p>
                    </>
                  ) : (
                    <h2 className="title-main">
                      {nav == "/" && location?.state == null
                        ? `Profile`
                        : nav === "/MembershipDashboard"
                          ? "Executive Dashboard"
                          : nav === "/StatisticsReport"
                            ? "Statistics Report"
                            : nav === "/WorkplaceBreakdownReport"
                              ? "Workplace Membership Breakdown"
                              : nav === "/CreditorsListReport"
                                ? "Creditors List Report"
                                : nav === "/DebtorsListReport"
                                  ? "Debtors List Report"
                                  : location?.state?.search ||
                                    (nav === "/DirectDebitAuthorization"
                                      ? "Direct Debit Authorization"
                                      : nav === "/DirectDebit"
                                        ? "Direct Debit"
                                        : nav === "/DirectDebitBatchDetails"
                                          ? "Direct Debit Batch Details"
                                          : nav === "/Refunds"
                                            ? "Refunds"
                                            : nav === "/write-offs"
                                              ? "Write-offs"
                                              : nav === "/CreditNotes"
                                                ? "Credit notes"
                                                : nav === "/Reconciliation"
                                                  ? "Reconciliation"
                                                  : nav ===
                                                      "/JournalAdjustments"
                                                    ? "Journal adjustments"
                                                    : nav === "/GeneralLedger"
                                                      ? "General ledger"
                                                      : nav === "/onlinePayment"
                                                        ? "Finance"
                                                        : nav ===
                                                            "/EventsDashboard"
                                                          ? "Events Dashboard"
                                                          : nav ===
                                                              "/CorrespondenceDashboard"
                                                            ? "Campaign Dashboard"
                                                            : nav ===
                                                                "/IssuesManagementDashboard"
                                                              ? "Issues Management Dashboard"
                                                              : nav ===
                                                                  "/EventsSummary"
                                                                ? "Events"
                                                                : nav ===
                                                                    "/Attendees"
                                                                  ? "Attendees"
                                                                  : "")}
                    </h2>
                  )}
                </div>

                <div className="d-flex">
                  {/* For templateSummary, only show Create button */}
                  {nav === "/templateSummary" ? (
                    <Button
                      type="primary"
                      icon={<PlusOutlined />}
                      onClick={() => {
                        navigate("/templateConfig", {
                          state: { state: "templates" },
                        });
                      }}
                      style={{
                        marginRight: "50px", // This gives the margin right
                        borderRadius: "3px",
                      }}
                      className="butn primary-btn"
                    >
                      Create
                    </Button>
                  ) : (
                    <>
                      {nav === "/CorrespondencesSummary" ||
                      nav === "/Sms" ||
                      nav === "/Emails" ? (
                        <div style={{ marginRight: "50px" }}>
                          <New />
                        </div>
                      ) : nav === "/ClaimSummary" ? (
                        <CreateClaim />
                      ) : nav === "/MembershipDashboard" ||
                        nav === "/EventsDashboard" ||
                        nav === "/CorrespondenceDashboard" ||
                        nav === "/IssuesManagementDashboard" ||
                        nav === "/Reconciliation" ||
                        ([
                          "/Batches",
                          "/Import",
                          "/Deductions",
                          "/StandingOrders",
                          "/Cheque",
                          "/Refunds",
                          "/write-offs",
                          "/CreditNotes",
                          "/JournalAdjustments",
                          "/onlinePayment",
                          "/DirectDebit",
                        ].includes(nav) &&
                          !hasPermission("payments:create")) ||
                        ([
                          "/Applications",
                          "/PaymentForms",
                          "/Summary",
                          "/members",
                          "/Members",
                        ].includes(nav) &&
                          !hasPermission("application:create")) ||
                        ([
                          "/EventsDashboard",
                          "/EventsSummary",
                          "/Attendees",
                        ].includes(nav) &&
                          !hasPermission("events:create")) ||
                        (nav === "/ChangCateSumm" &&
                          !hasPermission("changeOfCategory:create")) ||
                        (isIssuesCreateRoute && !hasPermission("issues:write")) ||
                        (nav === "/InAppNotifications" &&
                          !hasPermission("notifications:create")) ||
                        nav === "/UserNotifications" ||
                        isReportHeaderPath(nav) ? null : nav ===
                        "/PaymentForms" ? (
                        <Button
                          type="primary"
                          icon={<PlusOutlined />}
                          onClick={() =>
                            openPaymentFormCreate("STANDING_ORDER")
                          }
                          style={paymentFormCreateBtnStyle}
                          className="butn primary-btn"
                        >
                          Create
                        </Button>
                      ) : nav === "/DirectDebitAuthorization" ? (
                        <Button
                          type="primary"
                          icon={<PlusOutlined />}
                          onClick={() => openPaymentFormCreate("DD_MANDATE")}
                          style={paymentFormCreateBtnStyle}
                          className="butn primary-btn"
                        >
                          Create
                        </Button>
                      ) : (
                        <Button
                          type="primary"
                          icon={<PlusOutlined />}
                          onClick={() => {
                            if (nav == "/Applications") {
                              navigate("/applicationMgt");
                            } else if (
                              nav === "/members" ||
                              nav === "/Members"
                            ) {
                              navigate("/applicationMgt");
                            } else if (nav == "/ClaimSummary") {
                              handlClaimDrawerChng();
                            } else if (nav == "/Transfers")
                              setTransferDrawer(!TransferDrawer);
                            else if (nav === "/RosterSummary")
                              setrosterDrawer(!rosterDrawer);
                            else if (nav === "/Summary")
                              navigate("/applicationMgt");
                            else if (nav === "/DirectDebit") {
                              setDdRunCreateOpen(true);
                            } else if (
                              nav === "/CornMarket" ||
                              nav === "/NewGraduate" ||
                              nav === "/CornMarketRewards" ||
                              nav === "/RecruitAFriend" ||
                              nav === "/InAppNotifications"
                            ) {
                              setIsSimpleBatchOpen(true);
                            } else if (
                              nav === "/Import" ||
                              // nav === "/onlinePayment" ||
                              nav === "/Deductions" ||
                              nav === "/StandingOrders" ||
                              nav === "/Cheque" ||
                              nav === "/CornMarket"
                            ) {
                              if (
                                batchFormRef?.current &&
                                typeof batchFormRef.current.reset === "function"
                              ) {
                                batchFormRef.current.reset();
                              }
                              setIsBatchOpen(true);
                            } else if (
                              nav === "/RemindersSummary" ||
                              nav === "/Cancallation"
                            ) {
                              if (
                                lifecycleBatchFormRef?.current &&
                                typeof lifecycleBatchFormRef.current.reset ===
                                  "function"
                              ) {
                                lifecycleBatchFormRef.current.reset();
                              }
                              setIsBatchOpen(true);
                            } else if (nav === "/ChangCateSumm") {
                              setisDrawerOpen(!isDrawerOpen);
                            } else if (nav === "/Refunds") {
                              setRefundDrawerOpen(true);
                            } else if (nav === "/write-offs") {
                              setWriteOffDrawerOpen(true);
                            } else if (nav === "/CreditNotes") {
                              setCreditNoteDrawerOpen(true);
                            } else if (nav === "/JournalAdjustments") {
                              setJournalAdjustmentDrawerOpen(true);
                            } else if (isIssuesCreateRoute) {
                              setCasesDrawerDefaultIssueType(
                                ISSUE_TYPE_BY_ROUTE[nav] || null,
                              );
                              setCasesDrawerOpen(true);
                            } else if (
                              nav === "/EventsDashboard" ||
                              nav === "/EventsSummary"
                            ) {
                              setEventDrawerOpen(true);
                            } else if (nav === "/Attendees") {
                              setAttendeeDrawerOpen(true);
                            }
                          }}
                          style={{
                            marginRight: "50px",
                            borderRadius: "3px",
                          }}
                          className="butn primary-btn"
                        >
                          {nav === "/Attendees" ? "Add Attendee" : "Create"}
                        </Button>
                      )}
                      {nav === "/Reconciliation" ? (
                        <ReconciliationHeaderActions
                          seedLoading={reconciliationSeedLoading}
                          autoMatchLoading={reconciliationAutoMatchLoading}
                          importLoading={reconciliationImportLoading}
                          onSeed={handleReconciliationSeed}
                          onAutoMatch={handleReconciliationAutoMatch}
                          onImportOpen={handleReconciliationImportOpen}
                        />
                      ) : null}
                      {nav === "/MembershipDashboard" ? (
                        <Button
                          type="default"
                          className="me-1 gray-btn butn"
                          icon={<PrinterOutlined />}
                          onClick={() => {
                            void handleMembershipDashboardPrint();
                          }}
                        >
                          Print
                        </Button>
                      ) : null}
                      {isReportHeaderPath(nav) ? (
                        <ReportExportMenu triggerClassName="me-1 gray-btn butn" />
                      ) : (
                        <SimpleMenu
                          title="Export"
                          triggerClassName="me-1 gray-btn butn"
                          data={exportbtn}
                          isSearched={true}
                          isCheckBox={false}
                          actions={genaratePdf}
                        />
                      )}

                      {/* <Button className="me-1 gray-btn butn">Executive Council</Button> */}
                      <Button className="me-1 gray-btn butn">Share</Button>
                      <Button className="me-1 gray-btn butn">
                        DETAILS VIEW
                      </Button>
                      {currentKey && (
                        <Button
                          className="me-1 gray-btn butn"
                          onClick={() => toggleView(currentKey)}
                        >
                          {viewMode[currentKey] === "card"
                            ? "Card view"
                            : "Grid view"}
                        </Button>
                      )}
                      <ActionDropdown items={menuItems} />
                    </>
                  )}
                </div>
              </div>
              {nav == "/RemindersSummary" ? (
                <div
                  className="d-flex search-fliters align-items-center flex-wrap w-100 mt-2 mb-1"
                  style={{ gap: 8 }}
                >
                  <div style={{ flex: "0 0 250px", minWidth: 200 }}>
                    <Input
                      className="my-input-field"
                      placeholder="Reminder batch title"
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      onPressEnter={reminderApplySearch}
                      style={{
                        height: "30px",
                        borderRadius: "4px",
                        color: "gray",
                      }}
                    />
                  </div>
                  <DatePicker
                    picker="year"
                    format="YYYY"
                    value={draftYear}
                    onChange={setDraftYear}
                    allowClear
                    placeholder="Reminder year"
                    style={{ width: 160, height: 30 }}
                  />
                  <Button
                    htmlType="button"
                    onClick={reminderReset}
                    style={{
                      backgroundColor: "#091e420a",
                      borderRadius: "4px",
                      border: "none",
                      height: "32px",
                      fontWeight: "500",
                      color: "#42526e",
                    }}
                  >
                    Reset
                  </Button>
                  <Button
                    htmlType="button"
                    onClick={reminderApplySearch}
                    style={{
                      backgroundColor: "var(--app-brand-primary)",
                      borderRadius: "4px",
                      border: "none",
                      height: "32px",
                      fontWeight: "500",
                      color: "white",
                    }}
                  >
                    Search
                  </Button>
                </div>
              ) : nav === "/Cancallation" ? (
                <div
                  className="d-flex search-fliters align-items-center flex-wrap w-100 mt-2 mb-1"
                  style={{ gap: 8 }}
                >
                  <div style={{ flex: "0 0 250px", minWidth: 200 }}>
                    <Input
                      className="my-input-field"
                      placeholder="Cancellation batch title"
                      value={cbFilter.draftTitle}
                      onChange={(e) => cbFilter.setDraftTitle(e.target.value)}
                      onPressEnter={cbFilter.applySearch}
                      style={{
                        height: "30px",
                        borderRadius: "4px",
                        color: "gray",
                      }}
                    />
                  </div>
                  <DatePicker
                    picker="year"
                    format="YYYY"
                    value={cbFilter.draftYear}
                    onChange={cbFilter.setDraftYear}
                    allowClear
                    placeholder="Batch year"
                    style={{ width: 160, height: 30 }}
                  />
                  <Button
                    htmlType="button"
                    onClick={cbFilter.reset}
                    style={{
                      backgroundColor: "#091e420a",
                      borderRadius: "4px",
                      border: "none",
                      height: "32px",
                      fontWeight: "500",
                      color: "#42526e",
                    }}
                  >
                    Reset
                  </Button>
                  <Button
                    htmlType="button"
                    onClick={cbFilter.applySearch}
                    style={{
                      backgroundColor: "var(--app-brand-primary)",
                      borderRadius: "4px",
                      border: "none",
                      height: "32px",
                      fontWeight: "500",
                      color: "white",
                    }}
                  >
                    Search
                  </Button>
                </div>
              ) : (
                nav !== "/templateSummary" &&
                nav !== "/CommunicationBatchDetail" && (
                  <div className="d-flex me-4 search-fliters align-items-center justify-content-between flex-wrap mt-2 mb-1">
                    {isBatchSearchPage ? (
                      <Search
                        placeholder="Search by Batch Number"
                        onSearch={(value) => {}}
                        style={{ width: 300 }}
                        className="inp"
                      />
                    ) : hideGridToolbar ? null : (
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <Toolbar />
                      </div>
                    )}
                    {nav !== "/MembershipDashboard" ? (
                      <div className="d-flex flex-shrink-0 align-items-center gap-2">
                        {hideGridToolbar ? null : (
                          <>
                            {nav !== "/templateConfig" &&
                              !isHeaderDashboardRangeNav(nav) && (
                                <SaveViewMenu className="ms-3" />
                              )}
                            {isHeaderDashboardRangeNav(nav) && (
                              <div
                                className="events-header-range ms-3 flex-shrink-0"
                                role="group"
                                aria-label="Time range"
                              >
                                {HEADER_DASHBOARD_RANGE_KEYS.map((k) => (
                                  <button
                                    key={k}
                                    type="button"
                                    className={
                                      headerDashboardRange === k
                                        ? "is-active"
                                        : ""
                                    }
                                    onClick={() =>
                                      setSearchParams(
                                        (prev) => {
                                          const next = new URLSearchParams(
                                            prev,
                                          );
                                          next.set("range", k);
                                          return next;
                                        },
                                        { replace: true },
                                      )
                                    }
                                  >
                                    {k}
                                  </button>
                                ))}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    ) : null}
                  </div>
                )
              )}
            </div>
          )}
        </div>
      </div>
      <MyDrawer
        title={`${
          nav === "/CasesById"
            ? "Enter Issue"
            : nav == "/ClaimSummary"
              ? "Enter Claims"
              : nav === "/ClaimsById"
                ? "Enter Claims"
                : nav === "/Details"
                  ? "Enter Profile"
                  : ""
        }`}
        open={claimsDrawer}
        onClose={() => handlClaimDrawerChng()}
        width={600}
      >
        {nav == "/ClaimSummary" && (
          <div className="mb-4 pb-4">
            {/* Claim Date */}
            <div className="drawer-inpts-container">
              <div className="drawer-lbl-container">
                <p>Claim Date:</p>
              </div>
              <div className="inpt-con">
                <p className="star-white">*</p>
                <div className="inpt-sub-con">
                  <MyDatePicker className="inp" />
                </div>
                <p className="error"></p>
              </div>
            </div>
            {/* Claim Type */}
            <div className="drawer-inpts-container">
              <div className="drawer-lbl-container">
                <p>Claim Type:</p>
              </div>
              <div className="inpt-con">
                <p className="star">*</p>
                <div className="inpt-sub-con">
                  <MySelect isSimple={true} />
                </div>
                <p className="error"></p>
              </div>
            </div>

            {/* Start Date */}
            <div className="drawer-inpts-container">
              <div className="drawer-lbl-container">
                <p>Start Date:</p>
              </div>
              <div className="inpt-con">
                <p className="star-white">*</p>
                <div className="inpt-sub-con">
                  <MyDatePicker className="inp" />
                </div>
                <p className="error"></p>
              </div>
            </div>

            {/* End Date */}
            <div className="drawer-inpts-container">
              <div className="drawer-lbl-container">
                <p>End Date:</p>
              </div>
              <div className="inpt-con">
                <p className="star-white">*</p>
                <div className="inpt-sub-con">
                  <MyDatePicker className="inp" />
                </div>
                <p className="error"></p>
              </div>
            </div>

            {/* Is Approved */}
            <div className="drawer-inpts-container">
              <div className="drawer-lbl-container">
                <p>Is Approved:</p>
              </div>
              <div className="inpt-con">
                <p className="star-white">*</p>
                <div className="inpt-sub-con">
                  <Checkbox className="inp"></Checkbox>
                </div>
                <p className="error"></p>
              </div>
            </div>

            {/* Number of Days */}
            <div className="drawer-inpts-container">
              <div className="drawer-lbl-container">
                <p>Number of Days:</p>
              </div>
              <div className="inpt-con">
                <p className="star-white">*</p>
                <div className="inpt-sub-con">
                  <Input
                    className="inp"
                    type="number"
                    placeholder="Enter number of days"
                  />
                </div>
                <p className="error"></p>
              </div>
            </div>
            <div className="drawer-inpts-container">
              <div className="drawer-lbl-container">
                <p>Pay Amount:</p>
              </div>
              <div className="inpt-con">
                <p className="star-white">*</p>
                <div className="inpt-sub-con">
                  <Input
                    className="inp"
                    type="number"
                    placeholder="Enter pay amount"
                  />
                </div>
                <p className="error"></p>
              </div>
            </div>
            <div className="drawer-inpts-container">
              <div className="drawer-lbl-container">
                <p>Cheque No:</p>
              </div>
              <div className="inpt-con">
                <p className="star-white">*</p>
                <div className="inpt-sub-con">
                  <Input className="inp" placeholder="Enter cheque number" />
                </div>
                <p className="error"></p>
              </div>
            </div>

            <div className="drawer-inpts-container" style={{ height: "120px" }}>
              <div className="drawer-lbl-container">
                <p>Description:</p>
              </div>
              <div className="inpt-con">
                <p className="star-white">*</p>
                <div className="inpt-sub-con">
                  <TextArea
                    className="inp"
                    rows={4}
                    placeholder="Enter description"
                  />
                </div>
                <p className="error"></p>
              </div>
            </div>
          </div>
        )}
      </MyDrawer>
      <Modal
        footer={
          <>
            <Button
              onClick={async () => {
                try {
                  await isSaveChng(true);
                  await handleSave(ReportName);
                  showHidSavModal();
                } catch (error) {}
              }}
            >
              Save
            </Button>
            <Button onClick={showHidSavModal}>Close</Button>
          </>
        }
        title="Report"
        open={isSaveModalOpen}
        onOk={showHidSavModal}
        onCancel={showHidSavModal}
      >
        <Input
          onChange={(e) => setReportName(e.target.value)}
          value={ReportName}
          placeholder="Enter Name For Report"
        />
      </Modal>
      {/* <ApplicationMgtDrawer
        open={isGardaDrwer}
        onClose={() => setisGardaDrwer(!isGardaDrwer)}
      /> */}
      {/* <AddNewGarda  /> */}

      <MyDrawer
        title="Add New Events"
        open={rosterDrawer}
        onClose={() => setrosterDrawer(!rosterDrawer)}
        isrecursion={true}
      >
        <div>
          <div className="drawer-inpts-container">
            <div className="drawer-lbl-container">
              <p></p>
            </div>
            <div className="inpt-con">
              <p className="star-white">*</p>
              <div className="inpt-sub-con">
                <Search className="inp" />
                <h1 className="error-text"></h1>
              </div>
              <p className="error"></p>
            </div>
          </div>
          <div className="drawer-inpts-container">
            <div className="drawer-lbl-container">
              <p>Title :</p>
            </div>
            <div className="inpt-con">
              <p className="star">*</p>
              <div className="inpt-sub-con">
                <Input
                  className="inp"
                  // onChange={(value) => drawrInptChng('LookupType', 'code', value.target.value)}
                  // value={drawerIpnuts?.LookupType?.code}
                />
                <h1 className="error-text"></h1>
              </div>
              <p className="error"></p>
            </div>
          </div>
          <div className="drawer-inpts-container">
            <div className="drawer-lbl-container">
              <p>Invite Attendies</p>
            </div>
            <div className="inpt-con">
              <p className="star">*</p>
              <div className="inpt-sub-con">
                <Input
                  className="inp"
                  // onChange={(value) => drawrInptChng('LookupType', 'code', value.target.value)}
                  // value={drawerIpnuts?.LookupType?.code}
                />
                <h1 className="error-text"></h1>
              </div>
              <p className="error"></p>
            </div>
          </div>
          <div className="drawer-inpts-container">
            <div className="drawer-lbl-container">
              <p>Time </p>
            </div>
            <div className="inpt-con">
              <p className="star-white">*</p>
              <div className="inpt-sub-con">
                <TimePicker.RangePicker
                  format={format}
                  style={{ width: "100%", borderRadius: "3px" }}
                />
                <h1 className="error-text"></h1>
              </div>
              <p className="error"></p>
            </div>
          </div>
          <div className="drawer-inpts-container" style={{ height: "auto" }}>
            <div className="drawer-lbl-container">
              <p>Description </p>
            </div>
            <div className="inpt-con">
              <p className="star-white">*</p>
              <div className="inpt-sub-con">
                <TextArea rows={7} />
                <h1 className="error-text"></h1>
              </div>
              <p className="error"></p>
            </div>
          </div>
          <Table
            pagination={false}
            columns={column}
            className="drawer-tbl"
            size="small"
            // rowClassName={(record, index) =>
            //     index % 2 !== 0 ? "odd-row" : "even-row"
            // }
            // rowSelection={{
            //     type: selectionType,
            //     ...rowSelection,
            // }}
            bordered
          />
        </div>
      </MyDrawer>
      <MyDrawer
        isPagination={false}
        // Owner, 2026-12-14: payment batch details form Medium (640), it was cramped at the 480 that 33%
        // maps to; reminder and cancellation batches (three fields, one per row) stay Small (480).
        width={nav === "/RemindersSummary" || nav === "/Cancallation" ? 480 : 640}
        title={`${
          nav === "/RemindersSummary"
            ? "Create Reminder Batch"
            : nav === "/Cancallation"
              ? "Create Cancellation Batch"
              : nav === "/Batches"
                ? ""
                : nav === "/onlinePayment"
                  ? ""
                  : nav === "/Import"
                    ? ""
                    : nav === "/Cheque"
                      ? ""
                      : nav === "/CancellationBatch"
                        ? "Cancellation Batch"
                        : nav === "/CornMarket"
                          ? "Corn Market Batch"
                          : nav === "/StandingOrders"
                            ? "Standing Orders Batch"
                            : ""
        }`}
        open={isBatchOpen}
        isDisable={false}
        onClose={() => {
          setIsBatchOpen(false);
          if (
            batchFormRef?.current &&
            typeof batchFormRef.current.reset === "function"
          ) {
            batchFormRef.current.reset();
          }
          if (
            lifecycleBatchFormRef?.current &&
            typeof lifecycleBatchFormRef.current.reset === "function"
          ) {
            lifecycleBatchFormRef.current.reset();
          }
        }}
        add={async () => {
          const isLifecycleNav =
            nav === "/RemindersSummary" || nav === "/Cancallation";
          const activeRef = isLifecycleNav
            ? lifecycleBatchFormRef
            : batchFormRef;
          if (
            !activeRef ||
            !activeRef.current ||
            typeof activeRef.current.submit !== "function"
          ) {
            return;
          }
          const result = await activeRef.current.submit();
          if (!result) return;

          if (nav === "/RemindersSummary") {
            navigate("/RemindersDetails", {
              state: {
                reminderBatchTitle: result.description,
                reminderBatchId: result._id || result.id,
              },
            });
            setIsBatchOpen(false);
            lifecycleBatchFormRef.current?.reset?.();
            return;
          }
          if (nav === "/Cancallation") {
            navigate("/CancellationDetail", {
              state: {
                cancellationBatchTitle: result.description,
                cancellationBatchId: result._id || result.id,
              },
            });
            setIsBatchOpen(false);
            lifecycleBatchFormRef.current?.reset?.();
            return;
          }

          navigate(`/BatchMemberSummary/${result._id || result.id}`, {
            state: {
              batchName: result.description,
              sidebarMenu:
                nav === "/Deductions"
                  ? "Deductions"
                  : nav === "/StandingOrders"
                    ? "Standing Orders"
                    : nav === "/onlinePayment"
                      ? "Online Payments"
                      : "",
            },
          });
          setIsBatchOpen(false);
        }}
      >
        {nav === "/RemindersSummary" || nav === "/Cancallation" ? (
          <CreateLifecycleBatchForm
            ref={lifecycleBatchFormRef}
            variant={nav === "/RemindersSummary" ? "reminder" : "cancellation"}
          />
        ) : (
          <CreateBatchPayment ref={batchFormRef} />
        )}
      </MyDrawer>
      <ChangeCategoryDrawer
        open={isDrawerOpen}
        onClose={() => setisDrawerOpen(false)}
        isChangeCat={true}
      />
      <ContactDrawer
        open={contactDrawer}
        onClose={() => setcontactDrawer(false)}
        title={`${nav === "/branch" ? "Branch Manager" : nav === "/region" ? "Region Officer" : "IRO"} Assignment`}
        onAssign={handleAssignIRO}
        type={
          nav === "/branch"
            ? "Branch"
            : nav === "/region"
              ? "Region"
              : "workLocation"
        }
      />
      <MyDrawer
        isPagination={false}
        width="33%"
        title="Create Direct Debit Run"
        open={ddRunCreateOpen}
        isDisable={false}
        onClose={() => {
          setDdRunCreateOpen(false);
          ddRunFormRef.current?.reset?.();
        }}
        add={async () => {
          if (
            !ddRunFormRef.current ||
            typeof ddRunFormRef.current.submit !== "function"
          ) {
            return;
          }
          let payload;
          try {
            payload = await ddRunFormRef.current.submit();
          } catch {
            return;
          }
          if (!payload) return;
          try {
            const res = await directDebitRunsApi.create(payload);
            message.success(`Run ${res.run?.runNo || ""} created`);
            setDdRunCreateOpen(false);
            ddRunFormRef.current?.reset?.();
            window.dispatchEvent(new CustomEvent("direct-debit-runs-changed"));
            if (res.run?._id) {
              navigate("/DirectDebitBatchDetails", {
                state: { runId: res.run._id, run: res.run },
              });
            }
          } catch (err) {
            message.error(err.message || "Failed to create DD run");
          }
        }}
      >
        <CreateDirectDebitRunForm ref={ddRunFormRef} />
      </MyDrawer>
      <SimpleBatch
        open={isSimpleBatchOpen}
        onClose={() => setIsSimpleBatchOpen(false)}
        onSubmit={() => {
          let batchType = "";
          if (nav.toLowerCase().includes("newgraduate")) {
            batchType = "new-graduate";
          } else if (nav.toLowerCase().includes("cornmarketrewards")) {
            batchType = "inmo-rewards";
          } else if (nav.toLowerCase().includes("recruitafriend")) {
            batchType = "recruit-friend";
          } else if (
            nav.toLowerCase().includes("inappnotifications") ||
            nav.toLowerCase().includes("communicationbatchdetail")
          ) {
            batchType = "communication";
          }

          if (batchType) {
            dispatch(
              fetchBatchesByType({
                type: batchType,
                page: 1,
                limit: 500,
              }),
            );
          }
        }}
      />

      <MyDrawer
        title="Direct Debit Authorization"
        open={ddDrawerOpen}
        onClose={() => setDdDrawerOpen(false)}
        width="40%"
        antdDrawerStyles={{
          body: { padding: "8px 10px 12px" },
          header: { padding: "10px 14px", minHeight: 48 },
        }}
        isPagination={false}
      >
        <DirectDebitForm
          onCancel={() => setDdDrawerOpen(false)}
          onSubmit={(data) => {
            setDdDrawerOpen(false);
          }}
        />
      </MyDrawer>
      <RefundDrawer
        open={refundDrawerOpen}
        onClose={() => setRefundDrawerOpen(false)}
      />
      <WriteOffDrawer
        open={writeOffDrawerOpen}
        onClose={() => setWriteOffDrawerOpen(false)}
        submitLoading={writeOffSubmitting}
        onSubmit={async (values) => {
          const memberId = String(values?.memberId || "").trim();
          if (!memberId) {
            message.error("Select a member before posting the write-off");
            return false;
          }
          const amountEuros = Number(values?.amountEuros);
          const amount = Number.isFinite(amountEuros)
            ? Math.round(amountEuros * 100)
            : NaN;
          if (!Number.isFinite(amount) || amount <= 0) {
            message.error("Enter a valid write-off amount");
            return false;
          }
          setWriteOffSubmitting(true);
          try {
            const token = localStorage.getItem("token");
            const docNoRaw = String(values?.docNo || "").trim();
            const docNo =
              docNoRaw ||
              `WO-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
            await axios.post(
              `${getAccountServiceBaseUrl()}/journal/writeoff`,
              {
                date: values?.date,
                docNo,
                memberId,
                amount,
                periodBucket: values?.periodBucket,
                memo: values?.memo || "",
              },
              {
                headers: {
                  Authorization: `Bearer ${token}`,
                  "Content-Type": "application/json",
                },
              },
            );
            message.success("Write-off posted");
            bumpWriteOffsReload();
            return true;
          } catch (error) {
            message.error(
              error?.response?.data?.message ||
                error?.message ||
                "Could not post write-off",
            );
            return false;
          } finally {
            setWriteOffSubmitting(false);
          }
        }}
      />
      <Modal
        title="Import bank / payout lines"
        open={reconciliationImportOpen}
        onCancel={() => {
          setReconciliationImportOpen(false);
          setReconciliationImportText("");
        }}
        confirmLoading={reconciliationImportLoading}
        onOk={handleReconciliationImportConfirm}
        okText="Import"
        width={560}
      >
        <p style={{ fontSize: 13, color: "var(--theme-text-muted)" }}>
          One line per entry: <code>reference, amount</code> (amount in euros,
          e.g. <code>PO_abc123, 31.50</code>).
        </p>
        <Input.TextArea
          rows={8}
          value={reconciliationImportText}
          onChange={(e) => setReconciliationImportText(e.target.value)}
          placeholder="STRIPE_PO_123, 125.00&#10;REC-2026-010, 31.50"
        />
      </Modal>
      <CreditNoteDrawer
        open={creditNoteDrawerOpen}
        onClose={() => setCreditNoteDrawerOpen(false)}
        mode="create"
        submitLoading={creditNoteSubmitting}
        onSubmitCreate={async (payload) => {
          setCreditNoteSubmitting(true);
          try {
            const token = localStorage.getItem("token");
            await axios.post(
              `${getAccountServiceBaseUrl()}/journal/credit-notes`,
              payload,
              {
                headers: {
                  Authorization: `Bearer ${token}`,
                  "Content-Type": "application/json",
                },
              },
            );
            message.success("Draft credit note created");
            bumpCreditNotesReload();
            return true;
          } catch (error) {
            message.error(
              error?.response?.data?.message ||
                error?.message ||
                "Could not create credit note",
            );
            return false;
          } finally {
            setCreditNoteSubmitting(false);
          }
        }}
      />
      <JournalAdjustmentDrawer
        open={journalAdjustmentDrawerOpen}
        onClose={() => setJournalAdjustmentDrawerOpen(false)}
        submitLoading={journalAdjustmentSubmitting}
        onSubmitDraft={async (payload) => {
          setJournalAdjustmentSubmitting(true);
          try {
            const token = localStorage.getItem("token");
            await axios.post(
              `${getAccountServiceBaseUrl()}/finance/journal-adjustments`,
              payload,
              { headers: { Authorization: `Bearer ${token}` } },
            );
            message.success("Draft journal adjustment created");
            bumpJournalAdjustmentsReload();
            return true;
          } catch (error) {
            message.error(
              error?.response?.data?.message ||
                error?.message ||
                "Create failed",
            );
            return false;
          } finally {
            setJournalAdjustmentSubmitting(false);
          }
        }}
        onSubmitApprove={async (payload) => {
          setJournalAdjustmentSubmitting(true);
          try {
            const token = localStorage.getItem("token");
            const res = await axios.post(
              `${getAccountServiceBaseUrl()}/finance/journal-adjustments`,
              payload,
              { headers: { Authorization: `Bearer ${token}` } },
            );
            const data = res.data?.data ?? res.data;
            const docNo = data?.docNo || payload.docNo;
            await axios.post(
              `${getAccountServiceBaseUrl()}/finance/journal-adjustments/${encodeURIComponent(docNo)}/approve`,
              {},
              { headers: { Authorization: `Bearer ${token}` } },
            );
            message.success(
              `Journal adjustment approved — GL posted for ${docNo}`,
            );
            bumpJournalAdjustmentsReload();
            return true;
          } catch (error) {
            message.error(
              error?.response?.data?.message ||
                error?.message ||
                "Approve failed",
            );
            return false;
          } finally {
            setJournalAdjustmentSubmitting(false);
          }
        }}
      />
      <CreateCasesDrawer
        open={casesDrawerOpen}
        onClose={() => {
          setCasesDrawerOpen(false);
          setCasesDrawerDefaultIssueType(null);
        }}
        defaultIssueType={casesDrawerDefaultIssueType}
      />
      <CreateEventDrawer
        open={eventDrawerOpen}
        onClose={() => setEventDrawerOpen(false)}
      />
      <CreateAttendeeDrawer
        open={attendeeDrawerOpen}
        onClose={() => setAttendeeDrawerOpen(false)}
      />
      {nav === "/CasesSummary" && (
        <Drawer
          title="Edit Issues"
          placement="right"
          width={480}
          open={editFieldsDrawerOpen}
          onClose={() => setEditFieldsDrawerOpen(false)}
          // Small: single-column bulk edit form (unchanged).
          className="create-case-drawer edit-cases-drawer"
          footer={
            <div className="case-drawer-header-actions">
              <Button
                className="header-discard-btn"
                onClick={() => setEditFieldsDrawerOpen(false)}
              >
                Cancel
              </Button>
              <Button
                className="header-finalize-btn"
                type="primary"
                onClick={handleSaveEditCases}
              >
                Save (apply to {selectedCaseRows.length} issue
                {selectedCaseRows.length !== 1 ? "s" : ""})
              </Button>
            </div>
          }
        >
          {selectedCaseRows.length === 0 ? (
            <div className="create-case-drawer-content">
              <p style={{ color: "var(--theme-text-muted)" }}>
                Select one or more cases from the table to edit.
              </p>
            </div>
          ) : (
            <div className="create-case-drawer-content edit-cases-drawer-content">
              <div className="form-section">
                <h3 className="section-title">Issue Details</h3>
                <div
                  className="case-input-container"
                  style={{ marginBottom: 16 }}
                >
                  <span className="form-label">Incident Date</span>
                  <DatePicker
                    value={editCasesDraft.incidentDate}
                    onChange={(d) =>
                      setEditCasesDraft((prev) => ({
                        ...prev,
                        incidentDate: d,
                      }))
                    }
                    format="YYYY-MM-DD"
                    style={{ width: "100%" }}
                    placeholder="Keep As Is"
                    allowClear
                  />
                </div>
                <div
                  className="case-input-container"
                  style={{ marginBottom: 16 }}
                >
                  <span className="form-label">Location</span>
                  <Input
                    value={
                      editCasesDraft.location === KEEP_AS_IS
                        ? ""
                        : editCasesDraft.location
                    }
                    onChange={(e) =>
                      setEditCasesDraft((prev) => ({
                        ...prev,
                        location:
                          e.target.value.trim() === ""
                            ? KEEP_AS_IS
                            : e.target.value,
                      }))
                    }
                    placeholder="Keep As Is"
                  />
                </div>
                <div
                  className="case-input-container"
                  style={{ marginBottom: 16 }}
                >
                  <span className="form-label">Category</span>
                  <Select
                    value={editCasesDraft.category}
                    onChange={(v) =>
                      setEditCasesDraft((prev) => ({ ...prev, category: v }))
                    }
                    style={{ width: "100%" }}
                    options={[
                      { value: KEEP_AS_IS, label: "Keep As Is" },
                      ...casesCategories.map((c) => ({ value: c, label: c })),
                    ]}
                  />
                </div>
                <div
                  className="case-input-container"
                  style={{ marginBottom: 16 }}
                >
                  <span className="form-label">Case Type</span>
                  <Select
                    value={editCasesDraft.caseType}
                    onChange={(v) =>
                      setEditCasesDraft((prev) => ({ ...prev, caseType: v }))
                    }
                    style={{ width: "100%" }}
                    options={[
                      { value: KEEP_AS_IS, label: "Keep As Is" },
                      ...casesTypes.map((t) => ({ value: t, label: t })),
                    ]}
                  />
                </div>
                <div
                  className="case-input-container"
                  style={{ marginBottom: 16 }}
                >
                  <span className="form-label">Status</span>
                  <Select
                    value={editCasesDraft.status}
                    onChange={(v) =>
                      setEditCasesDraft((prev) => ({ ...prev, status: v }))
                    }
                    style={{ width: "100%" }}
                    options={[
                      { value: KEEP_AS_IS, label: "Keep As Is" },
                      ...casesStatuses.map((s) => ({ value: s, label: s })),
                    ]}
                  />
                </div>
                <div
                  className="case-input-container"
                  style={{ marginBottom: 16 }}
                >
                  <span className="form-label">Priority</span>
                  <Select
                    value={editCasesDraft.priority}
                    onChange={(v) =>
                      setEditCasesDraft((prev) => ({ ...prev, priority: v }))
                    }
                    style={{ width: "100%" }}
                    options={[
                      { value: KEEP_AS_IS, label: "Keep As Is" },
                      ...casesPriorities.map((p) => ({ value: p, label: p })),
                    ]}
                  />
                </div>
                <div
                  className="case-input-container"
                  style={{ marginBottom: 16 }}
                >
                  <span className="form-label">Due Date</span>
                  <DatePicker
                    value={editCasesDraft.dueDate}
                    onChange={(d) =>
                      setEditCasesDraft((prev) => ({ ...prev, dueDate: d }))
                    }
                    format="YYYY-MM-DD"
                    style={{ width: "100%" }}
                    placeholder="Keep As Is"
                    allowClear
                  />
                </div>
                <div
                  className="case-input-container"
                  style={{ marginBottom: 16 }}
                >
                  <span className="form-label">Pertinent to File Review</span>
                  <Select
                    value={editCasesDraft.pertinentToFileReview}
                    onChange={(v) =>
                      setEditCasesDraft((prev) => ({
                        ...prev,
                        pertinentToFileReview: v,
                      }))
                    }
                    style={{ width: "100%" }}
                    options={[
                      { value: KEEP_AS_IS, label: "Keep As Is" },
                      { value: "true", label: "Yes" },
                      { value: "false", label: "No" },
                    ]}
                  />
                </div>
                <div
                  className="case-input-container"
                  style={{ marginBottom: 16 }}
                >
                  <span className="form-label">File Number</span>
                  <Input
                    value={
                      editCasesDraft.fileNumber === KEEP_AS_IS
                        ? ""
                        : editCasesDraft.fileNumber
                    }
                    onChange={(e) =>
                      setEditCasesDraft((prev) => ({
                        ...prev,
                        fileNumber:
                          e.target.value.trim() === ""
                            ? KEEP_AS_IS
                            : e.target.value,
                      }))
                    }
                    placeholder="Keep As Is"
                  />
                </div>
                <div
                  className="case-input-container"
                  style={{ marginBottom: 16 }}
                >
                  <span className="form-label">Assignee</span>
                  <Select
                    value={editCasesDraft.assignee}
                    onChange={(v) =>
                      setEditCasesDraft((prev) => ({ ...prev, assignee: v }))
                    }
                    style={{ width: "100%" }}
                    options={[
                      { value: KEEP_AS_IS, label: "Keep As Is" },
                      ...casesAssignees.map((a) => ({ value: a, label: a })),
                    ]}
                  />
                </div>
                <div className="case-input-container">
                  <span className="form-label">Related Member(s)</span>
                  <Input
                    value={
                      editCasesDraft.relatedMembers === KEEP_AS_IS
                        ? ""
                        : editCasesDraft.relatedMembers
                    }
                    onChange={(e) =>
                      setEditCasesDraft((prev) => ({
                        ...prev,
                        relatedMembers:
                          e.target.value.trim() === ""
                            ? KEEP_AS_IS
                            : e.target.value,
                      }))
                    }
                    placeholder="Keep As Is"
                  />
                </div>
              </div>
            </div>
          )}
        </Drawer>
      )}
      {/* <MyDrawer
        title="Refund Entry Drawer"

        width={500}
        isPagination={false}
        add={() => {
          if (refundFormRef.current && typeof refundFormRef.current.submit === 'function') {
            refundFormRef.current.submit();
          }
        }}
      >
        <RefundEntryForm
          ref={refundFormRef}
          onCancel={() => setRefundDrawerOpen(false)}
          onSubmit={(data) => {
            console.log("Creating Refund:", data);
            setRefundDrawerOpen(false);
          }}
        />
      </MyDrawer> */}
      {nav === "/Summary" ? (
        <CampaignDrawer
          open={campaignDrawerOpen}
          onClose={(ok) => {
            setCampaignDrawerOpen(false);
            if (ok) {
              setSelectedIds([]);
            }
          }}
          selectedProfileIds={(selectedIds || []).map(String)}
          previewProfileId={
            selectedIds?.[0] != null ? String(selectedIds[0]) : null
          }
        />
      ) : null}
      <PaymentFormDetailDrawer
        open={paymentFormDetailOpen}
        formId={paymentFormDetailId}
        createMode={paymentFormCreateMode}
        createFormType={paymentFormCreateType}
        onClose={() => {
          setPaymentFormDetailOpen(false);
          setPaymentFormDetailId(null);
          setPaymentFormCreateMode(false);
          setPaymentFormCreateType(null);
        }}
        onPersisted={(created) => {
          setPaymentFormCreateMode(false);
          setPaymentFormDetailId(created?._id || null);
          if (location.pathname === "/PaymentForms") {
            dispatch(
              getPaymentFormsWithFilter({
                templateId: paymentFormsTemplateId || "",
                page: 1,
                limit: 500,
              }),
            );
          }
        }}
        onUpdated={() => {
          if (location.pathname === "/PaymentForms") {
            dispatch(
              getPaymentFormsWithFilter({
                templateId: paymentFormsTemplateId || "",
                page: 1,
                limit: 500,
              }),
            );
          }
        }}
      />
    </div>
  );
}

export default HeaderDetails;
