import {
  useState,
  Suspense,
  lazy,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate, useLocation, useSearchParams } from "react-router-dom";
import { getProfileDetailsById } from "../../features/profiles/ProfileDetailsSlice";
import {
  getSubscriptionByProfileId,
  getSubscriptionById,
  getSubscriptionHistoryByProfileId,
  pickPrimarySubscription,
  profileDetailActiveSubscriptionArgs,
} from "../../features/subscription/profileSubscriptionSlice";
import { getApplicationById } from "../../features/ApplicationDetailsSlice";
import { buildApplicationMgtSearch } from "../../utils/applicationMgtRoute";
import { getProfileApplications } from "../../features/profiles/profileApplicationsSlice";
import { Tabs, Spin, Button } from "antd";
import { Drawer } from "../../ui/drawer";
import { Dropdown } from "../../ui/dropdown";
import axios from "axios";
import { MoreOutlined } from "@ant-design/icons";
import { formatMembershipMovementLabel } from "../../utils/membershipMovementLabels";
import MyTable from "./MyTable";
import {
  FaFolder,
  FaProjectDiagram,
  FaBook,
  FaHistory,
  FaEdit,
  FaClone,
  FaUserSlash,
  FaBan,
  FaUndo,
  FaExchangeAlt,
  FaTags,
  FaRegClock,
  FaIdCard,
  FaCalendarAlt,
  FaBalanceScale,
  FaFileAlt,
  FaExclamationCircle,
} from "react-icons/fa";
import { useTableColumns } from "../../context/TableColumnsContext ";
import { getTransferRequestHistoryById } from "../../constants/TransferRequestHistory";
import { getTransferRequest } from "../../features/profiles/TransferRequest";
import CategoryChangeRequest from "../details/ChangeCategoryDrawer";
import {
  ReminderTable,
  defaultReminderHistoryRows,
} from "../profile/Reminder";
import MyAlert from "./MyAlert";
import { formatDateOnly } from "../../utils/Utilities";
import { FinanceTabToolbarContext } from "../../context/FinanceTabToolbarContext";
import { MembershipTabToolbarContext } from "../../context/MembershipTabToolbarContext";
import { useConfirmUnsavedLeave } from "../../context/UnsavedFormContext";
import { useAuthorization } from "../../context/AuthorizationContext";
import {
  hasFullMembershipUpdateRole,
  hasMembershipProfileWritePermission,
} from "../../utils/profileRoleAccess";
import ProfileDuplicateReview from "../profile/ProfileDuplicateReview";
import CreateCasesDrawer from "../cases/CreateCasesDrawer";

const { TabPane } = Tabs;

const MyDeatails = lazy(() => import("../profile/MembershipForm"));
const CasesById = lazy(() => import("../../pages/Cases/CasesById"));
const ClaimsById = lazy(() => import("../../pages/Claims/ClaimsById"));
const FinanceByID = lazy(() => import("../finanace/FinanceByID"));
const DoucmentsById = lazy(() => import("../corespondence/DoucmentsById"));
const CommunicationHistory = lazy(
  () => import("../corespondence/CommunicationHistory"),
);
const ThreeDotsMenu = lazy(() => import("../common/ThreeDotsMenu"));
const Roster = lazy(() => import("../../pages/roster/RosterDetails"));
const HistoryByID = lazy(() => import("../../pages/HistoryByID"));
const ProfileHeader = lazy(() => import("../common/ProfileHeader"));
const DuplicateMembers = lazy(() => import("../profile/DuplicateMembers"));
const SubscriptionHistoryDetail = lazy(
  () => import("../common/SubscriptionHistoryDetail"),
);
const ProfileEventsTab = lazy(() => import("../event/ProfileEventsTab"));

/** Events ("16") and Claims ("7") are overflow-only, not shown on first load. */
const staticTabKeys = ["1", "2", "4", "5", "6", "3"];

/** Primary subscription row banner copy on profile detail (CRM). Keys match subscriptionStatus from API. */
const MEMBERSHIP_STATUS_DETAIL_BANNERS = {
  Resigned:
    "Member has resigned. This profile is read-only, and the subscription has been cancelled.",
  Lapsed: "This membership has lapsed. Please renew to restore active status.",
  Cancelled: "This membership has been cancelled due to non-payment.",
  Suspended:
    "This membership is currently suspended. Please reinstate to restore active status.",
  Archived:
    "This membership has been archived. Please reinstate to restore active status.",
};

/** Strong brown for subscription banner copy (readable on light red / amber / gray fills). */
const SUBSCRIPTION_BANNER_TEXT_BROWN = "#4a3228";

const SUBSCRIPTION_BANNER_THEME_DEFAULT = {
  backgroundColor: "#fff1f0",
  borderColor: "#ffa39e",
  color: SUBSCRIPTION_BANNER_TEXT_BROWN,
};

/** Distinct banner chrome for non-payment / resign vs lapsed vs suspended vs archived. */
const SUBSCRIPTION_BANNER_THEME_BY_STATUS = {
  Lapsed: {
    backgroundColor: "#E6F0FF",
    borderColor: "#F59E0B",
    color: "#1B3A8A",
    icon: <FaRegClock />,
    iconColor: "#1B3A8A",
  },
  Suspended: {
    backgroundColor: "#FFF4E5",
    borderColor: "#F59E0B",
    color: "#92400E",
    icon: <FaRegClock />,
    iconColor: "#F59E0B",
  },
  Archived: {
    backgroundColor: "#F3F4F6",
    borderColor: "#9CA3AF",
    color: "#374151",
    icon: <FaRegClock />,
    iconColor: "#6B7280",
  },
};

const PAYMENT_REMINDER_BANNER_THEME = {
  backgroundColor: "#fffbe6",
  borderColor: "#ffe58f",
  color: SUBSCRIPTION_BANNER_TEXT_BROWN,
};

const REMINDER_HISTORY_TIER_RANK = { R3: 3, R2: 2, R1: 1 };

function coerceSubscriptionDate(value) {
  if (value == null || value === "") return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Banner for arrears reminder pipeline — CRM profile summary only when subscriptionStatus is Active. */
function buildPaymentReminderBanner(subscription) {
  if (!subscription || typeof subscription !== "object") return null;

  if (String(subscription.subscriptionStatus || "").trim() !== "Active") {
    return null;
  }

  const rem = subscription.reminders;
  if (rem && typeof rem === "object" && !Array.isArray(rem) && rem.clearedAt) {
    return null;
  }

  let tierKey = null;
  let dateObj = null;

  if (rem && typeof rem === "object" && !Array.isArray(rem)) {
    const r3 = coerceSubscriptionDate(rem.reminder3At);
    const r2 = coerceSubscriptionDate(rem.reminder2At);
    const r1 = coerceSubscriptionDate(rem.reminder1At);
    if (r3) {
      tierKey = "final";
      dateObj = r3;
    } else if (r2) {
      tierKey = "second";
      dateObj = r2;
    } else if (r1) {
      tierKey = "first";
      dateObj = r1;
    }
  }

  if (
    !tierKey &&
    Array.isArray(subscription.reminderHistory) &&
    subscription.reminderHistory.length > 0
  ) {
    let best = null;
    for (const h of subscription.reminderHistory) {
      const rank = REMINDER_HISTORY_TIER_RANK[h?.type];
      if (!rank) continue;
      const d = coerceSubscriptionDate(h.reminderDate);
      if (!d) continue;
      if (!best || rank > best.rank) {
        best = {
          rank,
          date: d,
          tierKey:
            rank === 3 ? "final" : rank === 2 ? "second" : "first",
        };
      } else if (rank === best.rank && d > best.date) {
        best = { ...best, date: d };
      }
    }
    if (best) {
      tierKey = best.tierKey;
      dateObj = best.date;
    }
  }

  if (!tierKey || !dateObj) return null;

  const reminderDateStr = formatDateOnly(dateObj);
  if (!reminderDateStr) return null;

  const templates = {
    first:
      "The member is falling behind on payments. The first reminder was issued on {ReminderDate}.",
    second:
      "The member is falling behind on payments. The second reminder was issued on {ReminderDate}.",
    final:
      "The member is falling behind on payments. The final reminder was issued on {ReminderDate}.",
  };

  return {
    message: templates[tierKey].replace("{ReminderDate}", reminderDateStr),
  };
}

const MEMBERSHIP_MORE_ICON = {
  edit: "var(--app-brand-accent)",
  duplicate: "#722ed1",
  activate: "#52c41a",
  activateMuted: "rgba(82, 196, 26, 0.45)",
  cancel: "#ff4d4f",
  deceased: "#fa8c16",
  logIssue: "#fa541c",
};

function membershipMoreIcon(Icon, color) {
  return <Icon style={{ color, fontSize: 14 }} aria-hidden />;
}

const profileMoreActionsButtonStyle = {
  backgroundColor: "var(--app-brand-primary)",
  borderColor: "var(--app-brand-primary)",
  color: "#fff",
};

const initialMembershipHeaderActionsMeta = {
  showCancelMembership: false,
  showActivateMembership: false,
  activateMembershipDisabled: false,
  activateMembershipTitle: undefined,
};

const profileHeaderLayoutStorageKey = "profile-header-layout";

function getInitialProfileHeaderLayout() {
  try {
    const saved = localStorage.getItem(profileHeaderLayoutStorageKey);
    return saved === "top" ? "top" : "side";
  } catch {
    return "side";
  }
}

const REMINDER_TYPE_LABELS = {
  R1: "Reminder 1",
  R2: "Reminder 2",
  R3: "Reminder 3",
};

function normalizeTransferHistoryRows(raw) {
  if (!raw) return [];
  let arr = raw;
  if (!Array.isArray(arr)) {
    if (Array.isArray(arr?.data)) arr = arr.data;
    else if (arr?.data != null) arr = [arr.data];
    else arr = [arr];
  }
  return arr.map((item, index) => ({
    key: item?._id || item?.id || `transfer-${index}`,
    transferDate: item?.requestDate || item?.transferDate,
    currentWorkLocationName: item?.currentWorkLocationName || "",
    reason: item?.reason || "",
    requestedWorkLocationName: item?.requestedWorkLocationName || "",
    notes: item?.notes || "",
    status: item?.status || "PENDING",
    requestId: item?._id || item?.id,
  }));
}

function AppTabs({
  profileId: embeddedProfileId,
  subscriptionId: embeddedSubscriptionId,
} = {}) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const confirmLeaveUnsavedChanges = useConfirmUnsavedLeave();
  const {
    roles: userRoles = [],
    permissions: userPermissions = [],
    hasPermission,
  } = useAuthorization();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const profileIdParam = normalizeRouteId(
    embeddedProfileId ?? searchParams.get("profileId"),
  );
  const subscriptionIdParam = normalizeRouteId(
    embeddedSubscriptionId ?? searchParams.get("subscriptionId"),
  );
  const activeTabParam = String(searchParams.get("activeTab") || "")
    .trim()
    .toLowerCase();
  const profileHeaderRef = useRef(null);

  const refreshDetailsData = useCallback(() => {
    if (!profileIdParam) return;
    dispatch(getProfileDetailsById(profileIdParam));
    if (subscriptionIdParam) {
      dispatch(getSubscriptionById(subscriptionIdParam));
    } else {
      dispatch(
        getSubscriptionByProfileId({
          profileId: profileIdParam,
          ...profileDetailActiveSubscriptionArgs,
        }),
      );
    }
  }, [dispatch, profileIdParam, subscriptionIdParam]);

  useEffect(() => {
    refreshDetailsData();
  }, [refreshDetailsData]);

  useEffect(() => {
    const handler = () => {
      refreshDetailsData();
      profileHeaderRef.current?.refreshAccountSummary?.();
    };
    window.addEventListener("projectshell:details-refresh", handler);
    return () =>
      window.removeEventListener("projectshell:details-refresh", handler);
  }, [refreshDetailsData]);

  const { profileDetails } = useSelector((state) => state.profileDetails || {});
  const { ProfileSubData } = useSelector(
    (state) => state.profileSubscription || {},
  );
  const currentSubscriptionStatus =
    pickPrimarySubscription(ProfileSubData?.data || [])?.subscriptionStatus ||
    "";
  const normalizedPrimarySubscriptionStatus = String(
    currentSubscriptionStatus,
  ).trim();
  const subscriptionStatusBannerMessage =
    MEMBERSHIP_STATUS_DETAIL_BANNERS[normalizedPrimarySubscriptionStatus] ??
    null;
  const showSubscriptionStatusBanner = Boolean(subscriptionStatusBannerMessage);
  const subscriptionBannerTheme =
    SUBSCRIPTION_BANNER_THEME_BY_STATUS[normalizedPrimarySubscriptionStatus] ??
    SUBSCRIPTION_BANNER_THEME_DEFAULT;

  const primarySubscriptionRow = useMemo(
    () => pickPrimarySubscription(ProfileSubData?.data || []),
    [ProfileSubData],
  );

  const hasSubscription = useMemo(() => {
    if (!ProfileSubData) return false;
    if (Array.isArray(ProfileSubData.data)) return ProfileSubData.data.length > 0;
    if (
      ProfileSubData.data &&
      typeof ProfileSubData.data === "object" &&
      Array.isArray(ProfileSubData.data.data)
    )
      return ProfileSubData.data.data.length > 0;
    return false;
  }, [ProfileSubData]);

  const paymentReminderBanner = useMemo(
    () => buildPaymentReminderBanner(primarySubscriptionRow),
    [primarySubscriptionRow],
  );

  const showPaymentReminderBanner = Boolean(paymentReminderBanner?.message);

  const [activeKey, setActiveKey] = useState("1");
  const [visibleTabs, setVisibleTabs] = useState(staticTabKeys);
  const [isCategoryRequestModalOpen, setIsCategoryRequestModalOpen] =
    useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [isDeceased, setIsDeceased] = useState(false);
  const [profileHeaderLayout, setProfileHeaderLayout] = useState(
    getInitialProfileHeaderLayout,
  );

  useEffect(() => {
    try {
      localStorage.setItem(profileHeaderLayoutStorageKey, profileHeaderLayout);
    } catch {
      // Ignore storage failures; the toggle still works for the current view.
    }
  }, [profileHeaderLayout]);

  const profileIdForDeceased = profileDetails?._id || profileDetails?.id || "";
  useEffect(() => {
    if (!profileIdForDeceased) {
      setIsDeceased(false);
      return;
    }
    const pi = profileDetails?.personalInfo || {};
    const fromApi = Boolean(pi.deceased) || Boolean(pi.deceasedDate);
    setIsDeceased(fromApi);
  }, [
    profileIdForDeceased,
    profileDetails?.personalInfo?.deceased,
    profileDetails?.personalInfo?.deceasedDate,
  ]);

  const [isDuplicateDrawerOpen, setIsDuplicateDrawerOpen] = useState(false);
  const [isLogIssueDrawerOpen, setIsLogIssueDrawerOpen] = useState(false);
  const [isApplicationDrawerOpen, setIsApplicationDrawerOpen] = useState(false);
  const [selectedHistorySubscription, setSelectedHistorySubscription] =
    useState(null);
  const [isHistoryDetailOpen, setIsHistoryDetailOpen] = useState(false);

  const openHistorySubscriptionDetail = useCallback((record) => {
    if (!record) return;
    setSelectedHistorySubscription(record);
    setIsHistoryDetailOpen(true);
  }, []);

  const closeHistorySubscriptionDetail = useCallback(() => {
    setIsHistoryDetailOpen(false);
  }, []);
  const documentsActionsRef = useRef(null);
  const registerDocumentsActions = useCallback((actions) => {
    documentsActionsRef.current = actions;
  }, []);
  const [membershipHeaderActionsMeta, setMembershipHeaderActionsMeta] =
    useState(initialMembershipHeaderActionsMeta);
  const onMembershipHeaderActionsMetaChange = useCallback((meta) => {
    setMembershipHeaderActionsMeta(meta);
  }, []);

  const canFullEditMembership = hasFullMembershipUpdateRole(userRoles);
  const canLimitedEditMembership =
    !canFullEditMembership &&
    hasMembershipProfileWritePermission(userPermissions);
  const canEditMembership = canFullEditMembership || canLimitedEditMembership;
  const membershipEditScope = canFullEditMembership ? "full" : "personal";
  const canLogIssue = hasPermission("issues:write");

  /** Reuses the already-loaded profile - no extra fetch - as the CreateCasesDrawer's
   * `presetMember`, so "Log an Issue" from a member's Profile opens the drawer pre-linked
   * to that member (see requirements doc: "An issue can also be created directly from the
   * member record"). */
  const logIssuePresetMember = useMemo(() => {
    const id = profileDetails?._id || profileDetails?.id;
    if (!id) return null;
    const pi = profileDetails?.personalInfo || {};
    const displayName =
      `${pi.forename || ""} ${pi.surname || ""}`.trim() ||
      (profileDetails?.membershipNumber != null
        ? String(profileDetails.membershipNumber)
        : String(id));
    return { _id: id, displayName };
  }, [
    profileDetails?._id,
    profileDetails?.id,
    profileDetails?.personalInfo,
    profileDetails?.membershipNumber,
  ]);

  const [financeTabBarExtra, setFinanceTabBarExtra] = useState(null);
  useEffect(() => {
    if (activeKey !== "2") setFinanceTabBarExtra(null);
  }, [activeKey]);

  const financeToolbarApi = useMemo(
    () => ({ setFinanceTabBarExtra: setFinanceTabBarExtra }),
    [],
  );

  const [membershipTabBarExtra, setMembershipTabBarExtra] = useState(null);
  useEffect(() => {
    if (activeKey !== "1") setMembershipTabBarExtra(null);
  }, [activeKey]);

  const membershipToolbarApi = useMemo(
    () => ({ setMembershipTabBarExtra }),
    [],
  );

  const { columns } = useTableColumns();
  const userApplications = useSelector(
    (state) => state.userApplications?.applications || [],
  );
  const { ProfileSubHistory, ProfileSubHistoryLoading } = useSelector(
    (state) => state.profileSubscription || {},
  );
  const { profileApplications, loading: profileApplicationsLoading } =
    useSelector((state) => state.profileApplications || {});
  const { history: transferHistoryRaw, loading: transferHistoryLoading } =
    useSelector((state) => state.transferRequestHistory || {});

  const memberAuditContext = useMemo(() => {
    const profileId = profileDetails?._id || profileDetails?.id || profileIdParam;
    const subscriptionIdSet = new Set();
    for (const row of ProfileSubData?.data || []) {
      const id = row?._id || row?.id;
      if (id) subscriptionIdSet.add(String(id));
    }
    for (const row of ProfileSubHistory || []) {
      const id = row?._id || row?.id;
      if (id) subscriptionIdSet.add(String(id));
    }

    const applicationIdSet = new Set();
    const primaryAppId =
      profileDetails?.applicationId ||
      primarySubscriptionRow?.applicationId ||
      null;
    if (primaryAppId) applicationIdSet.add(String(primaryAppId));
    for (const app of profileApplications || []) {
      const id = app?.applicationId || app?._id || app?.id;
      if (id) applicationIdSet.add(String(id));
    }

    return {
      profileId: profileId ? String(profileId) : null,
      membershipNumber:
        profileDetails?.membershipNumber != null
          ? String(profileDetails.membershipNumber)
          : null,
      subscriptionIds: [...subscriptionIdSet],
      applicationIds: [...applicationIdSet],
    };
  }, [
    profileDetails,
    profileIdParam,
    ProfileSubData,
    ProfileSubHistory,
    profileApplications,
    primarySubscriptionRow,
  ]);

  useEffect(() => {
    if (activeKey === "3" && profileDetails?._id) {
      dispatch(getProfileApplications({ profileId: profileDetails._id }));
    }
  }, [activeKey, profileDetails?._id, dispatch]);

  useEffect(() => {
    const profileId = profileDetails?._id || profileDetails?.id;
    if (activeKey === "12" && profileId) {
      dispatch(getTransferRequestHistoryById(profileId));
    }
  }, [activeKey, profileDetails?._id, profileDetails?.id, dispatch]);

  useEffect(() => {
    const requestedTab = String(location.state?.activeTab || "")
      .trim()
      .toLowerCase();
    const resolvedTab = requestedTab || activeTabParam;
    if (resolvedTab === "2" || resolvedTab === "finance") {
      setActiveKey("2");
    }
  }, [location.state, activeTabParam]);

  const applicationColumns =
    columns?.Applications?.map((col) => {
      // Correctly check if it's the Membership Category column
      const isCategoryColumn = Array.isArray(col.dataIndex)
        ? col.dataIndex.includes("membershipCategory")
        : col.dataIndex === "membershipCategory";

      if (isCategoryColumn) {
        return {
          ...col,
          render: (text, record) => (
            <a
              style={{ color: "var(--app-brand-accent)", fontWeight: "500" }}
              onClick={() => {
                const appId = record._id || record.id;
                dispatch(getApplicationById({ id: appId }));
                navigate({
                  pathname: "/applicationMgt",
                  search: buildApplicationMgtSearch({
                    applicationId: appId,
                    edit: true,
                  }),
                });
                setIsApplicationDrawerOpen(false);
              }}
            >
              {text || "View Application"}
            </a>
          ),
        };
      }
      return col;
    }) || [];

  const subscriptionHistoryColumns = [
    {
      title: "Category",
      dataIndex: "membershipCategory",
      key: "membershipCategory",
      render: (text, record) => (
        <a
          style={{ color: "var(--app-brand-accent)", fontWeight: 500 }}
          onClick={(e) => {
            e.stopPropagation();
            openHistorySubscriptionDetail(record);
          }}
        >
          {text || "View Subscription"}
        </a>
      ),
    },
    {
      title: "Status",
      dataIndex: "subscriptionStatus",
      key: "subscriptionStatus",
    },
    { title: "Year", dataIndex: "subscriptionYear", key: "subscriptionYear" },
    {
      title: "Start Date",
      dataIndex: "startDate",
      key: "startDate",
      render: (date) => formatDateOnly(date),
    },
    {
      title: "End Date",
      dataIndex: "endDate",
      key: "endDate",
      render: (date) => formatDateOnly(date),
    },
    {
      title: "Frequency",
      dataIndex: "paymentFrequency",
      key: "paymentFrequency",
    },
    {
      title: "Movement",
      dataIndex: "membershipMovement",
      key: "membershipMovement",
      render: (value) => formatMembershipMovementLabel(value) || "—",
    },
    {
      title: "Actions",
      key: "actions",
      width: 100,
      render: (_, record) => (
        <Button
          type="link"
          size="small"
          onClick={(e) => {
            e.stopPropagation();
            openHistorySubscriptionDetail(record);
          }}
        >
          View
        </Button>
      ),
    },
  ];

  const profileApplicationColumns = [
    {
      title: "Category",
      dataIndex: "membershipCategory",
      key: "membershipCategory",
      render: (text, record) => (
        <a
          style={{ color: "var(--app-brand-accent)", fontWeight: "500" }}
          onClick={() => {
            dispatch(getApplicationById({ id: record.applicationId }));
            navigate({
              pathname: "/applicationMgt",
              search: buildApplicationMgtSearch({
                applicationId: record.applicationId,
                edit: true,
              }),
            });
            setIsApplicationDrawerOpen(false);
          }}
        >
          {text || "View Application"}
        </a>
      ),
    },
    {
      title: "Submission Date",
      dataIndex: "submissionDate",
      key: "submissionDate",
      render: (date) => formatDateOnly(date),
    },
    {
      title: "Processing Date",
      dataIndex: "approvalDate",
      key: "approvalDate",
      render: (date) => formatDateOnly(date),
    },
    {
      title: "Join Date",
      dataIndex: "joinDate",
      key: "joinDate",
      render: (date) => formatDateOnly(date),
    },
    { title: "Processed By", dataIndex: "approvedBy", key: "approvedBy" },
    {
      title: "Status",
      dataIndex: "applicationStatus",
      key: "applicationStatus",
      render: (status) =>
        String(status || "").toLowerCase() === "processed"
          ? "Processed"
          : status,
    },
  ];

  const historyData = [
    {
      key: "1",
      oldCategory: "general",
      newCategory: "postgraduate_student",
      effectiveDate: "01/12/2023",
      reason: "Member enrolled in postgraduate program",
      remarks: "Approved by admin after verification",
      insertedAtSystem: "01/12/2023 09:00 AM",
      insertedBySystem: "System",
      insertedAtAdmin: "01/12/2023 10:30 AM",
      insertedByAdmin: "Admin User",
    },
    {
      key: "2",
      oldCategory: "postgraduate_student",
      newCategory: "affiliate_non_practicing",
      effectiveDate: "15/03/2024",
      reason: "Requested due to career break",
      remarks: "Confirmed with HR letter",
      insertedAtSystem: "15/03/2024 08:45 AM",
      insertedBySystem: "System",
      insertedAtAdmin: "16/03/2024 09:15 AM",
      insertedByAdmin: "Membership Officer",
    },
    {
      key: "3",
      oldCategory: "affiliate_non_practicing",
      newCategory: "retired_associate",
      effectiveDate: "01/08/2024",
      reason: "Retirement request submitted",
      remarks: "Final approval granted",
      insertedAtSystem: "01/08/2024 12:00 PM",
      insertedBySystem: "System",
      insertedAtAdmin: "02/08/2024 01:00 PM",
      insertedByAdmin: "Super Admin",
    },
  ];

  const columnHistory = [
    { title: "Old Category", dataIndex: "oldCategory", key: "oldCategory" },
    { title: "New Category", dataIndex: "newCategory", key: "newCategory" },
    {
      title: "Effective Date",
      dataIndex: "effectiveDate",
      key: "effectiveDate",
    },
    { title: "Reason", dataIndex: "reason", key: "reason" },
    { title: "Remarks", dataIndex: "remarks", key: "remarks" },
    {
      title: "Inserted At",
      dataIndex: "insertedAtSystem",
      key: "insertedAtSystem",
    },
    {
      title: "Inserted By",
      dataIndex: "insertedBySystem",
      key: "insertedBySystem",
    },
    {
      title: "Inserted At",
      dataIndex: "insertedAtAdmin",
      key: "insertedAtAdmin",
    },
    {
      title: "Inserted By",
      dataIndex: "insertedByAdmin",
      key: "insertedByAdmin",
    },
  ];

  const profileReminderRows = useMemo(() => {
    const hist = primarySubscriptionRow?.reminderHistory;
    if (Array.isArray(hist) && hist.length > 0) {
      return hist.map((h, index) => ({
        key: h?._id || `reminder-${index}`,
        reminder:
          REMINDER_TYPE_LABELS[h?.type] || h?.type || `Reminder ${index + 1}`,
        date: formatDateOnly(h?.reminderDate) || "—",
        medium: h?.medium || "email",
      }));
    }
    return defaultReminderHistoryRows;
  }, [primarySubscriptionRow]);

  const profileTransferRows = useMemo(
    () => normalizeTransferHistoryRows(transferHistoryRaw),
    [transferHistoryRaw],
  );

  const pendingTransferRequest = useMemo(
    () =>
      profileTransferRows.find(
        (row) => String(row.status || "").toUpperCase() === "PENDING",
      ),
    [profileTransferRows],
  );

  const transferRequestColumns = useMemo(
    () => [
      {
        title: "Transfer Date",
        dataIndex: "transferDate",
        key: "transferDate",
        render: (date) => (date ? formatDateOnly(date) : ""),
      },
      {
        title: "Work Location From",
        dataIndex: "currentWorkLocationName",
        key: "currentWorkLocationName",
      },
      {
        title: "Transfer reason",
        dataIndex: "reason",
        key: "reason",
      },
      {
        title: "Work Location To",
        dataIndex: "requestedWorkLocationName",
        key: "requestedWorkLocationName",
      },
      {
        title: "Notes",
        dataIndex: "notes",
        key: "notes",
      },
      {
        title: "Status",
        dataIndex: "status",
        key: "status",
        render: (text) => {
          const normalized = String(text || "");
          let color = "default";
          if (normalized === "Approved" || normalized === "APPROVED")
            color = "green";
          else if (normalized === "Rejected" || normalized === "REJECTED")
            color = "red";
          else if (
            normalized === "Pending" ||
            normalized === "PENDING"
          )
            color = "orange";
          return <span style={{ color }}>{text}</span>;
        },
      },
    ],
    [],
  );

  const handleApproveTransferRequest = useCallback(async () => {
    const requestId = pendingTransferRequest?.requestId;
    if (!requestId) {
      MyAlert("warning", "No pending transfer request to approve.");
      return;
    }
    try {
      const token = localStorage.getItem("token");
      await axios.put(
        `${process.env.REACT_APP_PROFILE_SERVICE_URL}/transfer-request/${requestId}`,
        { action: "APPROVE", reason: "" },
        {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );
      MyAlert(
        "success",
        "Transfer Request Approved",
        "The transfer request has been approved successfully.",
      );
      dispatch(getTransferRequest());
      const profileId = profileDetails?._id || profileDetails?.id;
      if (profileId) {
        dispatch(getTransferRequestHistoryById(profileId));
      }
    } catch (error) {
      const message =
        error.response?.data?.message ||
        error.message ||
        "Failed to approve transfer request";
      MyAlert("error", "Approval Failed", message);
    }
  }, [dispatch, pendingTransferRequest, profileDetails]);

  const allItems = [
    {
      key: "1",
      label: hasSubscription ? "Membership" : "Profile",
      children: (
        <MyDeatails
          isEditMode={isEditMode}
          setIsEditMode={setIsEditMode}
          isDeceased={isDeceased}
          setIsDeceased={setIsDeceased}
          editScope={membershipEditScope}
        />
      ),
    },
    // { key: "15", label: "Duplicate Members", children: <DuplicateMembers /> },
    { key: "2", label: "Finance", children: <FinanceByID /> },
    {
      key: "4",
      label: "Documents",
      children: (
        <DoucmentsById
          profileId={profileDetails?._id}
          profile={profileDetails}
          registerActions={registerDocumentsActions}
        />
      ),
    },
    {
      key: "5",
      label: "Correspondence",
      children: <CommunicationHistory />,
    },
    { key: "6", label: "Cases", children: <CasesById /> },
    {
      key: "3",
      label: "Applications",
      children: (
        <MyTable
          columns={profileApplicationColumns}
          dataSource={profileApplications}
          loading={profileApplicationsLoading}
          selection={false}
          tablePadding={{ paddingLeft: "0", paddingRight: "0" }}
        />
      ),
    },
    {
      key: "16",
      label: "Events",
      children: (
        <ProfileEventsTab profileId={profileDetails?._id || profileDetails?.id} />
      ),
    },
    { key: "7", label: "Claims", children: <ClaimsById /> },
    { key: "8", label: "Roster", children: <Roster /> },
    { key: "11", label: "Audit History", children: (
        <HistoryByID
          profileId={memberAuditContext.profileId}
          membershipNumber={memberAuditContext.membershipNumber}
          subscriptionIds={memberAuditContext.subscriptionIds}
          applicationIds={memberAuditContext.applicationIds}
        />
      ) },
    {
      key: "17",
      label: "Subscription History",
      children: (
        <MyTable
          columns={subscriptionHistoryColumns}
          dataSource={ProfileSubHistory}
          loading={ProfileSubHistoryLoading}
          selection={false}
          tablePadding={{ paddingLeft: "0", paddingRight: "0" }}
          onRowClick={(record) => openHistorySubscriptionDetail(record)}
        />
      ),
    },
    { key: "9", label: "Projects", children: <div>Projects</div> },
    {
      key: "10",
      label: "Trainings (CPD)",
      children: <div>Trainings (CPD)</div>,
    },
    {
      key: "13",
      label: "Category Changes",
      children: (
        <CategoryChangeRequest
          inline
          columnHistory={columnHistory}
          historyData={historyData}
        />
      ),
    },
    {
      key: "14",
      label: "Reminders",
      children: <ReminderTable dataSource={profileReminderRows} />,
    },
    {
      key: "12",
      label: "Transfer Requests",
      children: (
        <MyTable
          columns={transferRequestColumns}
          dataSource={profileTransferRows}
          loading={transferHistoryLoading}
          selection={false}
          tablePadding={{ paddingLeft: "0", paddingRight: "0" }}
        />
      ),
    },
  ];

  const handleMenuClick = async (key) => {
    if (activeKey === "1" && key !== "1") {
      const canProceed = await confirmLeaveUnsavedChanges();
      if (!canProceed) return;
    }

    const isStatic = staticTabKeys.includes(activeKey);

    setVisibleTabs((prev) => {
      const newTabs = [...prev];

      // Remove existing dynamic (non-static) tabs
      const updatedTabs = newTabs.filter((tabKey) =>
        staticTabKeys.includes(tabKey),
      );

      // Add new tab if it's not already in the list
      if (!updatedTabs.includes(key)) {
        updatedTabs.push(key);
      }

      return updatedTabs;
    });

    setActiveKey(key);
  };
  const handleTabChange = async (key) => {
    if (activeKey === "1" && key !== "1") {
      const canProceed = await confirmLeaveUnsavedChanges();
      if (!canProceed) return;
    }

    const isStatic = staticTabKeys.includes(key);

    if (isStatic) {
      // Remove all dynamic tabs
      setVisibleTabs((prev) =>
        prev.filter((tabKey) => staticTabKeys.includes(tabKey)),
      );
    }

    setActiveKey(key);
  };
  const filteredItems = allItems.filter((item) =>
    visibleTabs.includes(item.key),
  );
  /** Alphabetical by label (profile tab overflow ⋮ menu). */
  const Menuitems = [
    {
      key: "11",
      label: "Audit History",
      icon: <FaHistory />,
      iconColor: "#722ed1",
      onClick: () => handleMenuClick("11"),
    },
    {
      key: "13",
      label: "Category Changes",
      icon: <FaTags />,
      iconColor: "#2f54eb",
      onClick: () => handleMenuClick("13"),
    },
    {
      key: "7",
      label: "Claims",
      icon: <FaBalanceScale />,
      iconColor: "#fa541c",
      onClick: () => handleMenuClick("7"),
    },
    {
      key: "16",
      label: "Events",
      icon: <FaCalendarAlt />,
      iconColor: "#13c2c2",
      onClick: () => handleMenuClick("16"),
    },
    {
      key: "9",
      label: "Projects",
      icon: <FaProjectDiagram />,
      iconColor: "var(--app-brand-accent)",
      onClick: () => handleMenuClick("9"),
    },
    {
      key: "14",
      label: "Reminders",
      icon: <FaRegClock />,
      iconColor: "#faad14",
      onClick: () => handleMenuClick("14"),
    },
    {
      key: "8",
      label: "Roster",
      icon: <FaFolder />,
      iconColor: "#13c2c2",
      onClick: () => handleMenuClick("8"),
    },
    {
      key: "17",
      label: "Subscription History",
      icon: <FaIdCard />,
      iconColor: "#597ef7",
      onClick: () => {
        if (profileDetails?._id) {
          dispatch(
            getSubscriptionHistoryByProfileId({
              profileId: profileDetails._id,
            }),
          );
        }
        handleMenuClick("17");
      },
    },
    {
      key: "10",
      label: "Trainings (CPD)",
      icon: <FaBook />,
      iconColor: "#eb2f96",
      onClick: () => handleMenuClick("10"),
    },
    {
      key: "12",
      label: "Transfer Requests",
      icon: <FaExchangeAlt />,
      iconColor: "#fa8c16",
      onClick: () => {
        const profileId = profileDetails?._id || profileDetails?.id;
        if (profileId) {
          dispatch(getTransferRequestHistoryById(profileId));
        }
        handleMenuClick("12");
      },
    },
  ];

  /** Ant Design menu items for the tab bar "More actions" button — extend per `activeKey` as needed. */
  const profileTabMoreActionMenuItems = useMemo(() => {
    switch (String(activeKey)) {
      case "1": {
        const items = [
          {
            key: "membership-duplicate",
            label: "Check Duplicate",
            icon: membershipMoreIcon(FaClone, MEMBERSHIP_MORE_ICON.duplicate),
            onClick: () => setIsDuplicateDrawerOpen(true),
          },
        ];
        if (canLogIssue && logIssuePresetMember) {
          items.push({
            key: "membership-log-issue",
            label: "Log an Issue",
            icon: membershipMoreIcon(
              FaExclamationCircle,
              MEMBERSHIP_MORE_ICON.logIssue,
            ),
            onClick: () => setIsLogIssueDrawerOpen(true),
          });
        }
        if (canEditMembership) {
          items.unshift({
            key: "membership-edit",
            label: isEditMode ? "Cancel Edit" : "Edit Profile",
            icon: membershipMoreIcon(FaEdit, MEMBERSHIP_MORE_ICON.edit),
            onClick: async () => {
              if (isEditMode) {
                const canProceed = await confirmLeaveUnsavedChanges();
                if (!canProceed) return;
              }
              setIsEditMode((v) => !v);
            },
          });
        }
        if (
          canFullEditMembership &&
          membershipHeaderActionsMeta.showActivateMembership
        ) {
          items.push({
            key: "membership-activate",
            label: "Activate Membership",
            icon: membershipMoreIcon(
              FaUndo,
              membershipHeaderActionsMeta.activateMembershipDisabled
                ? MEMBERSHIP_MORE_ICON.activateMuted
                : MEMBERSHIP_MORE_ICON.activate,
            ),
            disabled: membershipHeaderActionsMeta.activateMembershipDisabled,
            title: membershipHeaderActionsMeta.activateMembershipTitle,
            onClick: () =>
              profileHeaderRef.current?.openActivateMembershipModal?.(),
          });
        }
        if (
          canFullEditMembership &&
          membershipHeaderActionsMeta.showCancelMembership
        ) {
          items.push({
            key: "membership-cancel",
            label: "Cancel Membership",
            icon: membershipMoreIcon(FaBan, MEMBERSHIP_MORE_ICON.cancel),
            danger: true,
            onClick: () =>
              profileHeaderRef.current?.openCancelMembershipModal?.(),
          });
        }
        if (canFullEditMembership) {
          items.push(
            { type: "divider", key: "membership-divider-deceased" },
            {
              key: "membership-deceased",
              label: isDeceased ? "Unmark as Deceased" : "Mark as Deceased",
              icon: membershipMoreIcon(
                FaUserSlash,
                MEMBERSHIP_MORE_ICON.deceased,
              ),
              onClick: () => setIsDeceased((v) => !v),
            },
          );
        }
        return items;
      }
      case "4":
        if (!profileDetails?._id) return [];
        return [
          {
            key: "documents-create-payment-form",
            label: "Create payment form",
            icon: membershipMoreIcon(FaFileAlt, "var(--app-brand-primary)"),
            onClick: () =>
              documentsActionsRef.current?.openCreatePaymentForm?.(),
          },
        ];
      case "13":
        return [
          {
            key: "category-change-request",
            label: "Request Category Change",
            icon: membershipMoreIcon(FaTags, "#2f54eb"),
            onClick: () => setIsCategoryRequestModalOpen(true),
          },
        ];
      case "14":
        return [];
      case "12":
        return [
          {
            key: "transfer-approve",
            label: "Approve Transfer Request",
            icon: membershipMoreIcon(FaExchangeAlt, "#fa8c16"),
            disabled: !pendingTransferRequest?.requestId,
            onClick: () => handleApproveTransferRequest(),
          },
        ];
      default:
        return [];
    }
  }, [
    activeKey,
    canEditMembership,
    canFullEditMembership,
    canLogIssue,
    logIssuePresetMember,
    isEditMode,
    isDeceased,
    membershipHeaderActionsMeta,
    profileDetails?._id,
    pendingTransferRequest?.requestId,
    handleApproveTransferRequest,
  ]);

  return (
    <div
      className={`profile-details-shell profile-details-shell-${profileHeaderLayout}`}
      style={{
        flex: "1 1 0%",
        minHeight: 0,
        minWidth: 0,
        width: "100%",
        height: "100%",
        overflow: "hidden",
      }}
    >
      <ProfileHeader
        ref={profileHeaderRef}
        layout={profileHeaderLayout}
        onLayoutChange={setProfileHeaderLayout}
        showButtons={activeKey === "1"}
        isDeceased={isDeceased}
        onMembershipHeaderActionsMetaChange={
          onMembershipHeaderActionsMetaChange
        }
      />
      <MembershipTabToolbarContext.Provider value={membershipToolbarApi}>
        <FinanceTabToolbarContext.Provider value={financeToolbarApi}>
          <div
            style={{
              flex: "1 1 0%",
              minWidth: 0,
              minHeight: 0,
              height: "100%",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
            }}
          >
            {showSubscriptionStatusBanner && (
              <div
                style={{
                  flexShrink: 0,
                  backgroundColor: subscriptionBannerTheme.backgroundColor,
                  border: `1px solid ${subscriptionBannerTheme.borderColor}`,
                  borderRadius: "4px",
                  padding: "12px 16px",
                  marginBottom: "8px",
                  marginInline: "0 8px",
                  marginTop: "4px",
                  color: subscriptionBannerTheme.color,
                  fontSize: "14px",
                  fontWeight: 500,
                }}
              >
                ⚠️ {subscriptionStatusBannerMessage}
              </div>
            )}
            {showPaymentReminderBanner && (
              <div
                style={{
                  flexShrink: 0,
                  backgroundColor: PAYMENT_REMINDER_BANNER_THEME.backgroundColor,
                  border: `1px solid ${PAYMENT_REMINDER_BANNER_THEME.borderColor}`,
                  borderRadius: "4px",
                  padding: "12px 16px",
                  marginBottom: "8px",
                  marginInline: "0 8px",
                  marginTop: showSubscriptionStatusBanner ? 0 : "4px",
                  color: PAYMENT_REMINDER_BANNER_THEME.color,
                  fontSize: "14px",
                  fontWeight: 500,
                }}
              >
                ⚠️ {paymentReminderBanner.message}
              </div>
            )}
            {isDeceased && (
              <div
                style={{
                  flexShrink: 0,
                  backgroundColor: "#fff7e6",
                  border: "1px solid #ffd591",
                  borderRadius: "4px",
                  padding: "12px 16px",
                  marginBottom: "8px",
                  marginInline: "0 8px",
                  marginTop:
                    showSubscriptionStatusBanner || showPaymentReminderBanner
                      ? 0
                      : "4px",
                  color: "#ad6800",
                  fontSize: "14px",
                  fontWeight: 500,
                }}
              >
                ⚠️ Member is marked as deceased. Profile is read-only and
                subscription has been cancelled.
              </div>
            )}
            <Tabs
              className="profile-details-tabs"
              activeKey={activeKey}
              onChange={handleTabChange}
              destroyInactiveTabPane
              tabBarExtraContent={{
                right: (
                  <div
                    className="d-flex align-items-center gap-2 flex-wrap"
                    style={{ marginInlineEnd: 8 }}
                  >
                    {activeKey === "1" ? membershipTabBarExtra : null}
                    {activeKey === "2" ? financeTabBarExtra : null}
                    {activeKey !== "2" &&
                      (profileTabMoreActionMenuItems.length > 0 ? (
                        <Dropdown
                          menu={{ items: profileTabMoreActionMenuItems }}
                          trigger={["click"]}
                        >
                          <Button
                            type="default"
                            style={profileMoreActionsButtonStyle}
                            icon={<MoreOutlined />}
                            aria-label="More actions"
                          />
                        </Dropdown>
                      ) : (
                        <Button
                          type="default"
                          style={{
                            ...profileMoreActionsButtonStyle,
                            opacity: 0.45,
                          }}
                          icon={<MoreOutlined />}
                          aria-label="More actions"
                          disabled
                        />
                      ))}
                  </div>
                ),
              }}
              style={{
                flex: "1 1 0%",
                minWidth: 0,
                minHeight: 0,
                height: "100%",
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
              }}
            >
              {filteredItems.map((item) => (
                <TabPane tab={item.label} key={item.key}>
                  <Suspense fallback={<Spin />}>{item.children}</Suspense>
                </TabPane>
              ))}
              <TabPane
                key="menu"
                tab={
                  <div style={{ marginLeft: 8 }}>
                    <Suspense fallback={<Spin size="small" />}>
                      <ThreeDotsMenu items={Menuitems} />
                    </Suspense>
                  </div>
                }
                disabled
              />
            </Tabs>
          </div>
        </FinanceTabToolbarContext.Provider>
      </MembershipTabToolbarContext.Provider>
      <CategoryChangeRequest
        asModal
        isChangeCat
        open={isCategoryRequestModalOpen}
        onClose={() => setIsCategoryRequestModalOpen(false)}
        ProfileDetails={profileDetails}
        columnHistory={columnHistory}
        historyData={historyData}
      />

      <CreateCasesDrawer
        open={isLogIssueDrawerOpen}
        onClose={() => setIsLogIssueDrawerOpen(false)}
        presetMember={logIssuePresetMember}
      />

      <Drawer
        className="duplicate-profile-review-drawer"
        title={
          <div className="duplicate-review-drawer-title">
            <FaClone />
            <span>Duplicate Profiles</span>
          </div>
        }
        open={isDuplicateDrawerOpen}
        onClose={() => setIsDuplicateDrawerOpen(false)}
        width="min(96vw, 1280px)"
        destroyOnClose
      >
        <ProfileDuplicateReview
          profileId={profileDetails?._id || profileDetails?.id}
          open={isDuplicateDrawerOpen}
          runDetectionOnOpen
          onClose={() => setIsDuplicateDrawerOpen(false)}
          onMerged={() => {
            const profileId = profileDetails?._id || profileDetails?.id;
            if (profileId) {
              dispatch(getProfileDetailsById(profileId));
              dispatch(
                getSubscriptionByProfileId({
                  profileId,
                  ...profileDetailActiveSubscriptionArgs,
                }),
              );
            }
          }}
        />
      </Drawer>

      <Drawer
        title="Member Applications"
        open={isApplicationDrawerOpen}
        onClose={() => setIsApplicationDrawerOpen(false)}
        // Large (880): an embedded six-column table (2f-5).
        width={880}
        styles={{ body: { padding: "20px" } }}
      >
        <MyTable
          columns={profileApplicationColumns}
          dataSource={profileApplications}
          loading={profileApplicationsLoading}
          selection={false}
        />
      </Drawer>

      <Suspense fallback={null}>
        <SubscriptionHistoryDetail
          open={isHistoryDetailOpen}
          onClose={closeHistorySubscriptionDetail}
          subscription={selectedHistorySubscription}
        />
      </Suspense>
    </div>
  );
}

export default AppTabs;

function normalizeRouteId(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  const lowered = raw.toLowerCase();
  if (lowered === "undefined" || lowered === "null") return "";
  return raw;
}
