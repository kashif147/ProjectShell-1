import React, {
  useState,
  useMemo,
  useEffect,
  useCallback,
  forwardRef,
  useImperativeHandle,
} from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { Button } from "antd";
import { Modal } from "../../ui/modal";
import { Tooltip } from "../../ui/tooltip";
import { message } from "../../ui/feedback";
import {
  FaMapMarkerAlt,
  FaEnvelope,
  FaPhone,
  FaCalendarAlt,
  FaClock,
  FaShieldAlt,
  FaExclamationTriangle,
  FaCreditCard,
  FaMoneyBillWave,
  FaColumns,
  FaWindowMaximize,
  FaUsers,
  FaStar,
  FaBarcode,
  FaWallet,
} from "react-icons/fa";
import dayjs from "dayjs";
import MyDatePicker from "./MyDatePicker";
import CustomSelect from "./CustomSelect";
import "../../styles/ProfileHeader.css";
import { useSelector, useDispatch } from "react-redux";
import axios from "axios";
import {
  getAccountServiceBaseUrl,
  getSubscriptionServiceBaseUrl,
} from "../../config/serviceUrls";
import MyAlert from "./MyAlert"; // Assuming you have this component
import UndoCancellationModal from "./UndoCancellationModal";
import { centsToEuro, formatMobileNumber } from "../../utils/Utilities";
import { getProfileDetailsById } from "../../features/profiles/ProfileDetailsSlice";
import {
  getSubscriptionByProfileId,
  getSubscriptionById,
  getProfileSubscriptionsForActivateEligibility,
  pickPrimarySubscription,
  profileDetailActiveSubscriptionArgs,
} from "../../features/subscription/profileSubscriptionSlice";
import { shouldDisableActivateUnlessLatestSubscriptionByStartDate } from "../../utils/applicationEligibility";
import {
  PROFILE_INVALIDATE_EVENT,
  profileInvalidateMatchesContext,
  scopesInclude,
} from "../../utils/profileRealtimeEvents";
import { useTenantBranding } from "../../context/TenantBrandingContext";

const DEFAULT_BRAND = {
  primary: "#215e97",
  secondary: "#475569",
  accent: "#0d9488",
  secondaryBackground: "#eef2f6",
};

const ACTIVATE_MEMBERSHIP_DISABLED_TITLE =
  "Only the subscription with the latest start date can be reactivated here. This membership is an older subscription line.";

function resolveStatusDotTone(status, isDeceasedFlag) {
  if (isDeceasedFlag) return "muted";
  const normalized = String(status || "")
    .trim()
    .toLowerCase();
  if (!normalized) return "muted";
  if (/cancel|resign/.test(normalized)) return "danger";
  if (/suspend|archiv/.test(normalized)) return "muted";
  if (
    normalized === "active" ||
    normalized.includes("active member") ||
    (/\bactive\b/.test(normalized) && !/inactive/.test(normalized))
  ) {
    return "active";
  }
  return "muted";
}

function buildMemberInitials(forename, surname, fullName) {
  const first = String(forename || "").trim();
  const last = String(surname || "").trim();
  if (first && last) {
    return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
  }
  if (first) return first.slice(0, 2).toUpperCase();
  if (last) return last.slice(0, 2).toUpperCase();

  const parts = String(fullName || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
  }
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return "?";
}

function resolveProfilePhotoUrl(source, getSafe) {
  if (!source) return "";
  const candidates = [
    "personalInfo.profilePhotoUrl",
    "personalInfo.photoUrl",
    "personalInfo.photo",
    "personalInfo.profilePhoto",
    "profilePhotoUrl",
    "photoUrl",
    "avatarUrl",
  ];
  for (const path of candidates) {
    const value = String(getSafe(source, path, "") || "").trim();
    if (value) return value;
  }
  return "";
}

const ProfileHeader = forwardRef(function ProfileHeader(
  {
    showButtons = false,
    isDeceased = false,
    layout = "side",
    onLayoutChange,
    onMembershipHeaderActionsMetaChange,
  },
  ref,
) {
  const [isCancelModalVisible, setIsCancelModalVisible] = useState(false);
  const [isUndoCancelModalVisible, setIsUndoCancelModalVisible] =
    useState(false);
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const dispatch = useDispatch();
  const [cancelFormData, setCancelFormData] = useState({
    dateResigned: null,
    reason: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [ledgerBalance, setLedgerBalance] = useState(0);
  const [ledgerBalanceIsCents, setLedgerBalanceIsCents] = useState(true);
  const [lastPaymentAmount, setLastPaymentAmount] = useState(0);
  const [lastPaymentDate, setLastPaymentDate] = useState(null);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [photoLoadFailed, setPhotoLoadFailed] = useState(false);

  // Get data from Redux store
  const { profileDetails, loading, error } = useSelector(
    (state) => state.profileDetails,
  );

  // Subscription API data
  const {
    ProfileSubData,
    ProfileSubLoading,
    ProfileSubError,
    profileSubscriptionsForActivateEligibility,
  } = useSelector((state) => state.profileSubscription);

  const {
    profileSearchData,
    loading: searchLoading,
    error: searchError,
  } = useSelector((state) => state.searchProfile);

  // FIXED: Safely access results with proper null checking
  const searchAoiRes = profileSearchData?.results?.[0] || null;

  // Choose source dynamically - profileDetails has priority
  const source = profileDetails || searchAoiRes;

  const profileIdForApps = source?.id || source?._id;
  useEffect(() => {
    if (!profileIdForApps) return;
    dispatch(
      getProfileSubscriptionsForActivateEligibility({
        profileId: profileIdForApps,
      }),
    );
  }, [dispatch, profileIdForApps]);

  // Get token from Redux store (assuming you have auth state)
  // const { token } = useSelector((state) => state.auth || {});
  const token = localStorage.getItem("token");
  const { branding } = useTenantBranding();

  const brandVars = useMemo(
    () => ({
      "--ph-primary": branding?.primaryColor || DEFAULT_BRAND.primary,
      "--ph-secondary": branding?.secondaryColor || DEFAULT_BRAND.secondary,
      "--ph-accent": branding?.accentColor || DEFAULT_BRAND.accent,
      "--ph-secondary-bg":
        branding?.secondaryBackgroundColor || DEFAULT_BRAND.secondaryBackground,
    }),
    [
      branding?.primaryColor,
      branding?.secondaryColor,
      branding?.accentColor,
      branding?.secondaryBackgroundColor,
    ],
  );

  // Function to calculate age from date of birth using dayjs
  const calculateAge = (dateString) => {
    if (!dateString) return "";
    const birthDate = dayjs(dateString);
    if (!birthDate.isValid()) return "";

    const today = dayjs();
    const age = today.diff(birthDate, "year");
    return `${age} Yrs`;
  };

  // Format date to DD/MM/YYYY using dayjs
  const formatDate = (dateString, format = "DD/MM/YYYY") => {
    if (!dateString) return "";
    const date = dayjs(dateString);
    return date.isValid() ? date.format(format) : "";
  };

  // Format timestamp to date time format
  const formatDateTime = (dateString) => {
    if (!dateString) return "";
    // Check if it's a timestamp (number) or date string
    const date =
      typeof dateString === "number" ? dayjs(dateString) : dayjs(dateString);
    return date.isValid() ? date.format("DD/MM/YYYY HH:mm") : "";
  };

  // Format date to DD/MM/YYYY for DOB display
  const formatDOB = (dateString) => {
    return formatDate(dateString, "DD/MM/YYYY");
  };

  const buildContactAddress = (contactInfo) => {
    if (!contactInfo) return "";

    const fullAddress = contactInfo.fullAddress?.trim();
    if (fullAddress) return fullAddress;

    return [
      contactInfo.buildingOrHouse,
      contactInfo.streetOrRoad,
      contactInfo.areaOrTown,
      contactInfo.countyCityOrPostCode,
      contactInfo.eircode,
      contactInfo.country,
    ]
      .map((part) => (part != null ? String(part).trim() : ""))
      .filter(Boolean)
      .join(", ");
  };

  // Prefer current subscription row; otherwise latest period — matches CRM list when multiple rows exist
  const subscriptionData = useMemo(() => {
    let rows = [];
    if (Array.isArray(ProfileSubData?.data)) {
      rows = ProfileSubData.data;
    } else if (
      ProfileSubData?.data?.data &&
      Array.isArray(ProfileSubData.data.data)
    ) {
      rows = ProfileSubData.data.data;
    }
    const sub = pickPrimarySubscription(rows);
    if (!sub) return null;

    return {
      subscriptionStatus: sub.subscriptionStatus || "",
      paymentType: sub.paymentType || "",
      payrollNo: sub.payrollNo || "",
      paymentFrequency: sub.paymentFrequency || "",
      subscriptionYear: sub.subscriptionYear || "",
      isCurrent: sub.isCurrent === true,
      startDate: sub.startDate || null,
      startDateFormatted: sub.startDate ? formatDate(sub.startDate) : "",
      endDate: sub.endDate || null,
      endDateFormatted: sub.endDate ? formatDate(sub.endDate) : "",
      renewalDate: sub.rolloverDate ? formatDate(sub.rolloverDate) : "",
      membershipMovement: sub.membershipMovement || "",
      reinstated: sub.cancellation?.reinstated || false,
      yearendProcessed: sub.yearend?.processed || false,
      ...sub,
    };
  }, [ProfileSubData]);

  const memberIdForLedger = useMemo(() => {
    const fromSearch = searchParams.get("memberId");
    const fromSource =
      source?.membershipNumber ||
      source?.membershipNo ||
      source?.personalDetails?.membershipNo ||
      source?.personalInfo?.membershipNumber;
    const fromSubscription =
      subscriptionData?.membershipNumber ||
      subscriptionData?.membershipNo ||
      subscriptionData?.personalDetails?.membershipNo;
    const fromAnySubscription = (
      Array.isArray(profileSubscriptionsForActivateEligibility)
        ? profileSubscriptionsForActivateEligibility
        : []
    )
      .map(
        (sub) =>
          sub?.membershipNumber ||
          sub?.membershipNo ||
          sub?.personalDetails?.membershipNo ||
          sub?.profile?.membershipNumber,
      )
      .find(Boolean);
    return (
      fromSearch ||
      location.state?.memberId ||
      fromSource ||
      source?.regNo ||
      fromSubscription ||
      fromAnySubscription ||
      ""
    );
  }, [
    source,
    subscriptionData,
    profileSubscriptionsForActivateEligibility,
    location,
    searchParams,
  ]);

  const fetchAccountSummary = useCallback(async () => {
    if (!memberIdForLedger || !token) return;

    setLedgerLoading(true);
    try {
      const response = await axios.get(
        `${getAccountServiceBaseUrl()}/reports/member/${memberIdForLedger}/summary`,
        // /reports/member/B00002/summary?year=2026
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const summaryData = response.data?.data || response.data;
      const normalizedNet =
        summaryData?.net ??
        summaryData?.balance ??
        summaryData?.ledgerBalance ??
        0;
      // account-service summary can return euros (decimal) while legacy flows use cents (integer).
      const isCents = Number.isInteger(normalizedNet);
      setLedgerBalance(normalizedNet || 0);
      setLedgerBalanceIsCents(isCents);

      const normalizedLastPaymentAmount =
        summaryData?.lastPayment?.amount ??
        summaryData?.lastPaymentAmount ??
        summaryData?.payment?.amount ??
        0;
      const normalizedLastPaymentDate =
        summaryData?.lastPayment?.date ??
        summaryData?.lastPaymentDate ??
        summaryData?.paymentDate ??
        null;
      setLastPaymentAmount(normalizedLastPaymentAmount || 0);
      setLastPaymentDate(normalizedLastPaymentDate);
    } catch (error) {
      console.error("Error fetching account summary in ProfileHeader:", error);
      setLedgerBalance(0);
      setLedgerBalanceIsCents(true);
      setLastPaymentAmount(0);
      setLastPaymentDate(null);
    } finally {
      setLedgerLoading(false);
    }
  }, [memberIdForLedger, token]);

  const refreshAllData = useCallback(() => {
    const profileId = source?.id || source?._id;
    const subscriptionId =
      searchParams.get("subscriptionId") || location.state?.subscriptionId;
    if (profileId) {
      dispatch(getProfileDetailsById(profileId));
      if (subscriptionId) {
        dispatch(getSubscriptionById(subscriptionId));
      } else {
        dispatch(
          getSubscriptionByProfileId({
            profileId,
            ...profileDetailActiveSubscriptionArgs,
          }),
        );
      }
    }
    fetchAccountSummary();
  }, [
    dispatch,
    source,
    searchParams,
    location.state?.subscriptionId,
    fetchAccountSummary,
  ]);

  useEffect(() => {
    fetchAccountSummary();
  }, [fetchAccountSummary]);

  const refreshSubscriptionData = useCallback(() => {
    const profileId = source?.id || source?._id;
    const subscriptionId =
      searchParams.get("subscriptionId") || location.state?.subscriptionId;
    if (!profileId) return;
    if (subscriptionId) {
      dispatch(getSubscriptionById(subscriptionId));
    } else {
      dispatch(
        getSubscriptionByProfileId({
          profileId,
          ...profileDetailActiveSubscriptionArgs,
        }),
      );
    }
  }, [dispatch, source, searchParams, location.state?.subscriptionId]);

  const refreshProfileDetailsOnly = useCallback(() => {
    const profileId = source?.id || source?._id;
    if (profileId) dispatch(getProfileDetailsById(profileId));
  }, [dispatch, source]);

  useEffect(() => {
    const ctx = { profileId: profileIdForApps, memberId: memberIdForLedger };

    const handleProfileInvalidate = (event) => {
      const detail = event?.detail || {};
      if (!profileInvalidateMatchesContext(detail, ctx)) return;

      if (scopesInclude(detail.scopes, "all")) {
        refreshAllData();
        return;
      }
      if (scopesInclude(detail.scopes, "finance")) {
        fetchAccountSummary();
      }
      if (scopesInclude(detail.scopes, "subscription")) {
        refreshSubscriptionData();
      }
      if (scopesInclude(detail.scopes, "profile")) {
        refreshProfileDetailsOnly();
      }
    };

    window.addEventListener(PROFILE_INVALIDATE_EVENT, handleProfileInvalidate);
    return () => {
      window.removeEventListener(
        PROFILE_INVALIDATE_EVENT,
        handleProfileInvalidate,
      );
    };
  }, [
    fetchAccountSummary,
    memberIdForLedger,
    profileIdForApps,
    refreshAllData,
    refreshProfileDetailsOnly,
    refreshSubscriptionData,
  ]);

  const isSubscriptionEmpty = useMemo(() => {
    if (!ProfileSubData) return false;
    // Direct array empty
    if (Array.isArray(ProfileSubData.data) && ProfileSubData.data.length === 0)
      return true;
    // Nested array empty
    if (
      ProfileSubData.data &&
      typeof ProfileSubData.data === "object" &&
      Array.isArray(ProfileSubData.data.data) &&
      ProfileSubData.data.data.length === 0
    )
      return true;
    return false;
  }, [ProfileSubData]);

  // Helper function to safely get nested properties - a Profile field left
  // unset (e.g. gender on an attendee-only profile created via the events
  // registration flow) is stored as an explicit null, not undefined, so both
  // must fall back to defaultValue or callers doing .charAt()/.toUpperCase()
  // on the result crash.
  const getSafe = (obj, path, defaultValue = "") => {
    const keys = path.split(".");
    let result = obj;

    for (const key of keys) {
      if (result === null || result === undefined) return defaultValue;
      result = result[key];
    }

    return result !== undefined && result !== null ? result : defaultValue;
  };

  // FIXED: Derive member data from source - now properly reactive
  const memberData = useMemo(() => {
    // Personal Info
    const name = source
      ? `${getSafe(source, "personalInfo.forename", "")} ${getSafe(
          source,
          "personalInfo.surname",
          "",
        )}`.trim()
      : "";
    const forename = getSafe(source, "personalInfo.forename", "");
    const surname = getSafe(source, "personalInfo.surname", "");
    const photoUrl = resolveProfilePhotoUrl(source, getSafe);
    const initials = buildMemberInitials(forename, surname, name);
    const dob = formatDOB(getSafe(source, "personalInfo.dateOfBirth"));
    const gender = getSafe(source, "personalInfo.gender", "M")
      .charAt(0)
      .toUpperCase();
    const age =
      calculateAge(getSafe(source, "personalInfo.dateOfBirth")) || "36 Yrs";

    let status = "";
    if (isDeceased) {
      status = "Deceased";
    } else if (subscriptionData?.subscriptionStatus) {
      status = subscriptionData.subscriptionStatus;
    } else if (isSubscriptionEmpty && !ProfileSubLoading) {
      status = "Resigned";
    } else {
      status =
        getSafe(source, "membershipStatus") ||
        (getSafe(source, "deactivatedAt") ? "Inactive" : "Active Member");
    }

    // Membership Info - Use subscription end date if available, otherwise fall back
    const memberId = getSafe(source, "membershipNumber", "");
    const joined = formatDate(getSafe(source, "firstJoinedDate")) || "";
    // Expires: resignation / cancellation exit date when applicable; else subscription year end or profile deactivation
    const cancelBlock = subscriptionData?.cancellation;
    const dateCancelledRaw =
      cancelBlock && !cancelBlock.reinstated ? cancelBlock.dateCancelled : null;
    const dateResignedRaw = subscriptionData?.resignation?.dateResigned;
    let expires = "";
    if (dateResignedRaw) {
      expires = formatDate(dateResignedRaw);
    } else if (dateCancelledRaw) {
      expires = formatDate(dateCancelledRaw);
    } else {
      expires =
        subscriptionData?.endDateFormatted ||
        formatDate(getSafe(source, "deactivatedAt")) ||
        "";
    }

    // Contact Info
    const address = buildContactAddress(source?.contactInfo);

    const email =
      getSafe(source, "contactInfo.preferredEmail") === "work"
        ? getSafe(source, "contactInfo.workEmail")
        : getSafe(source, "contactInfo.personalEmail", "");

    const phone = formatMobileNumber(
      getSafe(source, "contactInfo.mobileNumber", ""),
    );

    // Professional Info
    const grade = getSafe(source, "professionalDetails.grade", " ");
    // const category = getSafe(source, 'membershipCategory', ' ');
    const category = subscriptionData?.membershipCategory || "";
    // Subscription Info
    const paymentType = subscriptionData?.paymentType || "";
    const subscriptionYear = subscriptionData?.subscriptionYear || "";

    // Financial Info - Now using fetched summary data
    // Assume ledgerBalance (net) is in Euros if it has decimal, but to be safe and consistent with previous logic,
    // let's check if we should still use centsToEuro.
    // Actually, historical code used centsToEuro. If the API changed units, we should adjust.
    // Given the example "net": 120.5, it looks like Euros.
    const numericLedgerBalance = Number(ledgerBalance || 0);
    const balanceInEuro = ledgerBalanceIsCents
      ? centsToEuro(numericLedgerBalance)
      : numericLedgerBalance;
    const balanceAmount = `€${Math.abs(balanceInEuro).toLocaleString("en-IE", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
    const balanceIndicator =
      numericLedgerBalance > 0 ? "Dr" : numericLedgerBalance < 0 ? "Cr" : "";
    const lastPayment = `€${centsToEuro(lastPaymentAmount || 0).toLocaleString("en-IE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    // Payment date only from account summary (cash receipt crediting 2020); not subscription start.
    const paymentDateRaw = lastPaymentDate || null;
    const paymentDate = paymentDateRaw ? formatDate(paymentDateRaw) : "N/A";

    // Use paymentCode from API if available, fallback to generated one
    const paymentCodeToUse = `MB-${
      subscriptionData?.subscriptionYear || dayjs().year()
    }-${getSafe(source, "membershipNumber", "001")}`;

    return {
      // Personal Info
      name,
      forename,
      surname,
      photoUrl,
      initials,
      dob,
      gender,
      age,

      // Status
      status,

      // Membership Info
      memberId,
      joined,
      expires,

      // Contact Info
      address,
      email,
      phone,

      // Professional Info
      grade,
      category,

      // Subscription Info
      paymentType,
      subscriptionYear,

      // Financial Info
      balance: balanceAmount,
      balanceIndicator,
      balanceValueClassName: "member-balance-value",
      lastPayment,
      paymentDate,
      paymentCode: paymentCodeToUse,
    };
  }, [
    source,
    subscriptionData,
    isDeceased,
    isSubscriptionEmpty,
    ProfileSubLoading,
    ledgerBalance,
    ledgerBalanceIsCents,
    lastPaymentAmount,
    lastPaymentDate,
  ]); // Now recalculates when source OR subscriptionData OR summary data changes

  const statusBadgeTooltip = useMemo(() => {
    if (isDeceased) return "";
    const statusLower = (memberData.status || "").toLowerCase();
    const subLower = (subscriptionData?.subscriptionStatus || "").toLowerCase();
    const isResignedOrCancelled =
      statusLower.includes("resign") ||
      statusLower.includes("cancel") ||
      subLower.includes("resign") ||
      subLower.includes("cancel");
    if (!isResignedOrCancelled) return "";

    const reason =
      subscriptionData?.resignation?.reason?.trim() ||
      subscriptionData?.cancellation?.reason?.trim();
    const dateRaw =
      subscriptionData?.resignation?.dateResigned ||
      subscriptionData?.cancellation?.dateCancelled;
    const dateStr = dateRaw ? formatDate(dateRaw) : "";

    const lines = [];
    if (dateStr) lines.push(`Date: ${dateStr}`);
    if (reason) lines.push(`Reason: ${reason}`);
    return lines.length ? lines.join("\n") : "";
  }, [isDeceased, memberData.status, subscriptionData]);

  const statusDotTone = useMemo(
    () => resolveStatusDotTone(memberData.status, isDeceased),
    [memberData.status, isDeceased],
  );

  useEffect(() => {
    setPhotoLoadFailed(false);
  }, [memberData.photoUrl]);

  const renderMemberAvatar = useCallback(
    ({
      variant = "",
      photoUrl = memberData.photoUrl,
      initials = memberData.initials,
      name = memberData.name,
    } = {}) => {
      const className = [
        "member-avatar",
        variant,
        `member-avatar-status-${statusDotTone}`,
      ]
        .filter(Boolean)
        .join(" ");
      const showPhoto = Boolean(photoUrl) && !photoLoadFailed;

      if (showPhoto) {
        return (
          <div className={className}>
            <img
              src={photoUrl}
              alt={name ? `${name} profile photo` : "Profile photo"}
              className="member-avatar-photo"
              onError={() => setPhotoLoadFailed(true)}
            />
          </div>
        );
      }

      return (
        <div className={`${className} member-avatar-initials`.trim()}>
          <span className="member-avatar-initials-text" aria-hidden="true">
            {initials}
          </span>
        </div>
      );
    },
    [
      memberData.photoUrl,
      memberData.initials,
      memberData.name,
      photoLoadFailed,
      statusDotTone,
    ],
  );

  const currentSubscriptionForActivate = useMemo(() => {
    const arr = ProfileSubData?.data;
    if (!Array.isArray(arr)) return null;
    return pickPrimarySubscription(arr);
  }, [ProfileSubData]);

  const mergedProfileSubscriptions = useMemo(() => {
    const fromEligibility = Array.isArray(
      profileSubscriptionsForActivateEligibility,
    )
      ? profileSubscriptionsForActivateEligibility
      : [];
    const fromProfile = Array.isArray(ProfileSubData?.data)
      ? ProfileSubData.data
      : [];
    const byId = new Map();
    [...fromEligibility, ...fromProfile].forEach((s) => {
      if (s?._id) byId.set(s._id, s);
    });
    return [...byId.values()];
  }, [profileSubscriptionsForActivateEligibility, ProfileSubData]);

  const shouldDisableActivateMembership = useMemo(() => {
    if (memberData.status !== "Resigned") return false;
    return shouldDisableActivateUnlessLatestSubscriptionByStartDate(
      currentSubscriptionForActivate,
      mergedProfileSubscriptions,
    );
  }, [
    memberData.status,
    currentSubscriptionForActivate,
    mergedProfileSubscriptions,
  ]);

  const handleHeaderLayoutChange = useCallback(
    (nextLayout) => {
      if (nextLayout === layout || typeof onLayoutChange !== "function") {
        return;
      }
      onLayoutChange(nextLayout);
    },
    [layout, onLayoutChange],
  );

  const nextHeaderLayout = layout === "top" ? "side" : "top";
  const nextHeaderLayoutLabel =
    nextHeaderLayout === "top" ? "Top view" : "Side view";

  useImperativeHandle(
    ref,
    () => ({
      openCancelMembershipModal: () => setIsCancelModalVisible(true),
      openActivateMembershipModal: () => {
        if (shouldDisableActivateMembership) return;
        setIsUndoCancelModalVisible(true);
      },
      refreshAccountSummary: () => fetchAccountSummary(),
    }),
    [shouldDisableActivateMembership, fetchAccountSummary],
  );

  useEffect(() => {
    if (typeof onMembershipHeaderActionsMetaChange !== "function") return;
    const showCancelMembership =
      showButtons &&
      !isDeceased &&
      memberData.status !== "Resigned" &&
      memberData.status !== "Lapsed" &&
      !subscriptionData?.reinstated;
    const showActivateMembership =
      showButtons && !isDeceased && memberData.status === "Resigned";
    onMembershipHeaderActionsMetaChange({
      showCancelMembership,
      showActivateMembership,
      activateMembershipDisabled: shouldDisableActivateMembership,
      activateMembershipTitle: shouldDisableActivateMembership
        ? ACTIVATE_MEMBERSHIP_DISABLED_TITLE
        : undefined,
    });
  }, [
    onMembershipHeaderActionsMetaChange,
    showButtons,
    isDeceased,
    memberData.status,
    subscriptionData?.reinstated,
    shouldDisableActivateMembership,
  ]);

  const cancellationReasons = [
    { key: "voluntary", label: "Voluntary Resignation" },
    { key: "retirement", label: "Retirement" },
    { key: "relocation", label: "Relocation" },
    { key: "financial", label: "Financial Reasons" },
    { key: "dissatisfaction", label: "Dissatisfaction with Services" },
    { key: "other", label: "Other" },
    { key: "deceased", label: "Deceased" },
  ];

  const handleCancelModalClose = () => {
    setIsCancelModalVisible(false);
    setCancelFormData({
      dateResigned: null,
      reason: "",
    });
    setIsSubmitting(false);
  };

  const handleCancelSubmit = async () => {
    if (!cancelFormData.dateResigned || !cancelFormData.reason?.trim()) {
      MyAlert("error", "Please fill all required fields");
      return;
    }

    if (!token) {
      MyAlert("error", "Authentication token is missing. Please log in again.");
      return;
    }

    const subscriptionId =
      subscriptionData?._id != null ? String(subscriptionData._id).trim() : "";
    if (!subscriptionId) {
      MyAlert(
        "error",
        "Active subscription ID not found. Cannot resign until subscription data loads.",
      );
      return;
    }

    const payload = {
      dateResigned: dayjs(cancelFormData.dateResigned).format("YYYY-MM-DD"),
      reason: cancelFormData.reason.trim(),
    };

    setIsSubmitting(true);

    try {
      const response = await axios.put(
        `${getSubscriptionServiceBaseUrl()}/subscriptions/${subscriptionId}/resign`,
        payload,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        },
      );

      MyAlert("success", "Membership cancellation submitted successfully!");
      handleCancelModalClose();
      refreshAllData();
    } catch (error) {
      const message =
        error.response?.data?.message ||
        (error.request
          ? "No response from server. Please check your connection."
          : "Error setting up request.");

      MyAlert("error", `Cancellation failed: ${message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFormChange = (field, value) => {
    setCancelFormData({ ...cancelFormData, [field]: value });
  };

  // Show loading state
  if (loading && !source) {
    return (
      <div className="member-header-container">
        <div className="member-header-single-card">
          <div className="member-header-top">
            <div className="member-profile-section">
              {renderMemberAvatar({ initials: "…" })}
              <h2 className="member-name">Loading...</h2>
              <p className="member-details">Loading profile data</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Show error state
  if (error && !source) {
    return (
      <div className="member-header-container">
        <div className="member-header-single-card">
          <div className="member-header-top">
            <div className="member-profile-section">
              {renderMemberAvatar({ initials: "?" })}
              <h2 className="member-name">Error</h2>
              <p className="member-details">Failed to load profile data</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isTopLayout = layout === "top";

  const renderCompactLine = (
    icon,
    label,
    value,
    valueClassName = "",
    lineClassName = "",
    valueStyle,
  ) => (
    <div className={`member-compact-line ${lineClassName}`.trim()}>
      <span className="member-compact-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="member-compact-text">
        {label ? <span className="member-compact-label">{label}</span> : null}
        <span
          className={`member-compact-value ${valueClassName}`.trim()}
          style={valueStyle}
        >
          {value}
        </span>
      </span>
    </div>
  );

  const renderSideDetailRow = (
    icon,
    label,
    value,
    { valueClassName = "", valueStyle } = {},
  ) => (
    <div className="detail-row">
      <span className="detail-icon-wrap" aria-hidden="true">
        {icon}
      </span>
      <div className="detail-content">
        {label ? <span className="detail-label">{label}</span> : null}
        <span
          className={`detail-value ${valueClassName}`.trim()}
          style={valueStyle}
        >
          {value}
        </span>
      </div>
    </div>
  );

  const renderCompactDualRow = (left, right, rowClassName = "") => (
    <div className={`member-compact-dual-row ${rowClassName}`.trim()}>
      {renderCompactLine(
        left.icon,
        left.label,
        left.value,
        left.valueClassName,
        left.lineClassName,
        left.valueStyle,
      )}
      {renderCompactLine(
        right.icon,
        right.label,
        right.value,
        right.valueClassName,
        right.lineClassName,
        right.valueStyle,
      )}
    </div>
  );

  const renderMetaTiles = () => {
    const topMetaTiles = isTopLayout ? (
      <>
        {memberData?.category ? (
          <div
            className="member-meta-tile member-meta-tile-category"
            title={memberData.category}
          >
            {renderCompactLine(
              <FaUsers />,
              "",
              memberData.category,
              "member-profile-badge-value",
            )}
          </div>
        ) : null}
        {memberData.grade ? (
          <div
            className="member-meta-tile member-meta-tile-grade"
            title={memberData.grade}
          >
            {renderCompactLine(
              <FaStar />,
              "",
              memberData.grade,
              "member-profile-badge-value",
            )}
          </div>
        ) : null}
        {memberData.paymentType ? (
          <div
            className="member-meta-tile member-meta-tile-payment"
            title={memberData.paymentType}
          >
            {renderCompactLine(
              <FaCreditCard />,
              "",
              memberData.paymentType,
              "member-profile-badge-value member-profile-badge-payment",
            )}
          </div>
        ) : null}
      </>
    ) : null;

    return (
      <div
        className={`member-meta-section ${isDeceased ? "member-deceased" : ""} ${
          isTopLayout ? "member-meta-section-top" : ""
        }`.trim()}
      >
        {isTopLayout ? (
          topMetaTiles
        ) : (
          <>
            {memberData?.category ? (
              <div
                className="member-meta-tile member-meta-tile-category"
                title={memberData.category}
              >
                {renderCompactLine(
                  <FaUsers />,
                  "",
                  memberData.category,
                  "member-profile-badge-value",
                )}
              </div>
            ) : null}
            {memberData.grade ? (
              <div
                className="member-meta-tile member-meta-tile-grade"
                title={memberData.grade}
              >
                {renderCompactLine(
                  <FaStar />,
                  "",
                  memberData.grade,
                  "member-profile-badge-value",
                )}
              </div>
            ) : null}
            {memberData.paymentType ? (
              <div
                className="member-meta-tile member-meta-tile-payment"
                title={memberData.paymentType}
              >
                {renderCompactLine(
                  <FaCreditCard />,
                  "",
                  memberData.paymentType,
                  "member-profile-badge-value member-profile-badge-payment",
                )}
              </div>
            ) : null}
            <div className="member-meta-tile" title={memberData.paymentCode}>
              {renderCompactLine(
                <FaBarcode />,
                "Payment Code:",
                memberData.paymentCode,
              )}
            </div>
            {subscriptionData ? (
              <>
                {memberData.subscriptionYear ? (
                  <div
                    className="member-meta-tile"
                    title={String(memberData.subscriptionYear)}
                  >
                    {renderCompactLine(
                      <FaCalendarAlt />,
                      "Sub Year:",
                      memberData.subscriptionYear,
                    )}
                  </div>
                ) : null}
              </>
            ) : null}
          </>
        )}
      </div>
    );
  };

  const statusBadgeClass = [
    "member-status-badge",
    isDeceased
      ? "member-status-deceased"
      : /resign|cancel/i.test(memberData.status || "")
        ? "member-status-resigned"
        : /lapsed/i.test(memberData.status || "")
          ? "member-status-lapsed"
          : statusDotTone === "active"
            ? "member-status-badge-active-plain"
            : "",
  ]
    .filter(Boolean)
    .join(" ");

  const showStatusDotOnName = statusDotTone === "muted";

  const membershipNo = memberIdForLedger || memberData.memberId;
  // Authoritative "is this profile a member" signal - independent of the
  // display-value fallback chain above (which can resolve via regNo/subscription
  // data), since an attendee-only profile has no membershipNumber at all.
  const isNonMember = !getSafe(source, "membershipNumber");

  const renderMemberName = () => (
    <div className="member-name-row">
      {showStatusDotOnName ? (
        <Tooltip title={memberData.status || "Unknown status"}>
          <span
            className={`member-status-dot member-status-dot-${statusDotTone}`}
            role="img"
            aria-label={`Membership status: ${memberData.status || "Unknown"}`}
          />
        </Tooltip>
      ) : null}
      <h2 className="member-name">{memberData.name}</h2>
    </div>
  );

  const renderMemberDetailsLine = () => (
    <p className="member-details">
      <span className="member-details-strong">{memberData.dob}</span> (
      <span className="member-details-strong">{memberData.gender}</span>) •{" "}
      <span className="member-details-strong">{memberData.age}</span>
    </p>
  );

  const renderStatusBadge = () => {
    if (isNonMember) {
      return (
        <Tooltip title="This profile has no membership number">
          <span className="member-status-badge member-status-badge-non-member">
            Non-Member
          </span>
        </Tooltip>
      );
    }
    return (
      <Tooltip
        title={statusBadgeTooltip || undefined}
        trigger={["hover", "focus"]}
        mouseEnterDelay={0.05}
        mouseLeaveDelay={0.05}
      >
        <span
          className={statusBadgeClass}
          style={{ cursor: statusBadgeTooltip ? "help" : undefined }}
        >
          {statusDotTone === "active" || statusDotTone === "danger" ? (
            <span
              className={`member-status-dot member-status-dot-${statusDotTone}`}
              aria-hidden="true"
            />
          ) : null}
          {memberData.status}
          {subscriptionData?.isCurrent && " (Current)"}
          {subscriptionData?.reinstated && " (Reinstated)"}
        </span>
      </Tooltip>
    );
  };

  const renderMembershipStatusRow = ({ stacked = false } = {}) => {
    const statusBadge = renderStatusBadge();
    if (isNonMember) {
      return (
        <div
          className={[
            "member-membership-status-row",
            stacked ? "member-membership-status-row-stacked" : "",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {statusBadge}
        </div>
      );
    }
    if (!membershipNo && !memberData.status) return null;

    return (
      <div
        className={[
          "member-membership-status-row",
          stacked ? "member-membership-status-row-stacked" : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        {membershipNo ? (
          <span className="member-membership-no-line">{membershipNo}</span>
        ) : null}
        {!stacked && membershipNo && statusBadge ? (
          <span className="member-membership-status-sep" aria-hidden="true">
            •
          </span>
        ) : null}
        {statusBadge}
      </div>
    );
  };

  const renderLayoutToggle = (className = "") => (
    <div
      className={`member-layout-toggle ${className}`.trim()}
      aria-label="Profile header layout"
    >
      <Tooltip title={`Switch to ${nextHeaderLayoutLabel}`}>
        <button
          type="button"
          className="member-layout-toggle-btn"
          aria-label={`Switch to ${nextHeaderLayoutLabel.toLowerCase()} profile header`}
          onClick={() => handleHeaderLayoutChange(nextHeaderLayout)}
        >
          {nextHeaderLayout === "top" ? <FaWindowMaximize /> : <FaColumns />}
        </button>
      </Tooltip>
    </div>
  );

  const renderSideLayout = () => (
    <div className="member-header-side-stack">
      <div
        className={`member-header-branded ${isDeceased ? "member-deceased" : ""}`}
      >
        <div className="member-header-hero">
          {renderLayoutToggle("member-layout-toggle-hero")}
          <div className="member-hero-content">
            {renderMemberAvatar({ variant: "member-avatar-hero" })}
            <div className="member-profile-text member-hero-text">
              {renderMemberName()}
              {renderMemberDetailsLine()}
              {renderMembershipStatusRow({ stacked: true })}
            </div>
          </div>
        </div>

        <div className="member-contact-block">
          <div className="contact-item-blue">
            <FaEnvelope className="contact-icon-blue" />
            <span>{memberData.email}</span>
          </div>
          <div className="contact-item-blue">
            <FaPhone className="contact-icon-blue" />
            <span>Cell: {memberData.phone}</span>
          </div>
          <div className="contact-item-blue contact-item-blue-address">
            <FaMapMarkerAlt className="contact-icon-blue" />
            <span className="member-contact-address">{memberData.address}</span>
          </div>
        </div>
      </div>

      <div className="member-details-block">
        {subscriptionData && memberData.subscriptionYear
          ? renderSideDetailRow(
              <FaCalendarAlt />,
              "Sub Year:",
              memberData.subscriptionYear,
            )
          : null}
        {memberData.category
          ? renderSideDetailRow(<FaUsers />, "", memberData.category, {
              valueClassName: "member-profile-detail-badge",
            })
          : null}
        {renderSideDetailRow(<FaCalendarAlt />, "Joined:", memberData.joined)}
        {renderSideDetailRow(<FaShieldAlt />, "Expires:", memberData.expires)}
        {memberData.grade
          ? renderSideDetailRow(<FaStar />, "", memberData.grade, {
              valueClassName: "member-profile-detail-badge",
            })
          : null}
        {memberData.paymentType
          ? renderSideDetailRow(<FaCreditCard />, "", memberData.paymentType, {
              valueClassName:
                "member-profile-detail-badge member-profile-detail-badge-payment",
            })
          : null}
        {renderSideDetailRow(
          <FaExclamationTriangle />,
          "Balance:",
          <>
            {memberData.balance}
            {memberData.balanceIndicator ? (
              <span className="member-balance-indicator">
                ({memberData.balanceIndicator})
              </span>
            ) : null}
          </>,
          {
            valueClassName: memberData.balanceValueClassName,
            valueStyle: {
              fontWeight: 600,
            },
          },
        )}
        {renderSideDetailRow(
          <FaWallet />,
          "Last Payment:",
          memberData.lastPayment,
        )}
        {renderSideDetailRow(
          <FaCalendarAlt />,
          "Paid On:",
          memberData.paymentDate,
        )}
        {renderSideDetailRow(
          <FaBarcode />,
          "Payment Code:",
          memberData.paymentCode,
        )}
      </div>
    </div>
  );

  const renderTopLayout = () => (
    <div
      className={`member-header-top-band ${isDeceased ? "member-deceased" : ""}`}
    >
      <div className="member-header-top">
        <div className="member-profile-section">
          {renderMemberAvatar({ variant: "member-avatar-hero" })}
          <div className="member-profile-text member-hero-text">
            {renderMemberName()}
            {renderMemberDetailsLine()}
            {renderMembershipStatusRow()}
          </div>
        </div>

        <div className="member-contact-section">
          {renderCompactDualRow(
            { icon: <FaEnvelope />, label: "", value: memberData.email },
            { icon: <FaPhone />, label: "", value: memberData.phone },
          )}
          {renderCompactLine(
            <FaMapMarkerAlt />,
            "",
            memberData.address,
            "member-contact-address",
            "member-contact-address-line",
          )}
        </div>
      </div>

      <div className="member-details-section">
        {memberData.subscriptionYear
          ? renderCompactLine(
              <FaCalendarAlt />,
              "Sub Year:",
              memberData.subscriptionYear,
            )
          : null}
        {renderCompactDualRow(
          {
            icon: <FaCalendarAlt />,
            label: "Joined:",
            value: memberData.joined,
          },
          {
            icon: <FaClock />,
            label: "Expires:",
            value: memberData.expires,
          },
        )}
      </div>

      <div className="member-financial-card">
        <div className="member-financial-grid">
          {renderCompactLine(
            <FaClock />,
            "Last Payment:",
            memberData.lastPayment,
            "",
            "member-financial-col-left",
          )}
          {renderCompactLine(
            <FaWallet />,
            "Balance:",
            <>
              {memberData.balance}
              {memberData.balanceIndicator ? (
                <span className="member-balance-indicator">
                  {" "}
                  ({memberData.balanceIndicator})
                </span>
              ) : null}
            </>,
            memberData.balanceValueClassName,
            "member-financial-col-right",
            {
              fontWeight: 500,
            },
          )}
          {renderCompactLine(
            <FaCalendarAlt />,
            "Paid On:",
            memberData.paymentDate,
            "",
            "member-financial-col-left",
          )}
          {renderCompactLine(
            <FaBarcode />,
            "Payment Code:",
            memberData.paymentCode,
            "",
            "member-financial-col-right",
          )}
        </div>
      </div>

      {renderLayoutToggle()}
      {renderMetaTiles()}
    </div>
  );

  return (
    <div
      className={`member-header-container member-header-${layout}-layout`}
      style={brandVars}
    >
      <div className={`member-header-single-card member-header-card-${layout}`}>
        {isTopLayout ? renderTopLayout() : renderSideLayout()}
      </div>

      {/* Cancel Membership Modal */}
      <Modal
        title="Cancel Membership"
        open={isCancelModalVisible}
        onCancel={handleCancelModalClose}
        footer={[
          <Button
            key="cancel"
            onClick={handleCancelModalClose}
            disabled={isSubmitting}
          >
            Cancel
          </Button>,
          <Button
            key="submit"
            type="primary"
            danger
            onClick={handleCancelSubmit}
            disabled={
              !cancelFormData.dateResigned ||
              !cancelFormData.reason ||
              isSubmitting
            }
            loading={isSubmitting}
          >
            {isSubmitting ? "Submitting..." : "Confirm Cancellation"}
          </Button>,
        ]}
        width={520}
        centered
        className="cancel-membership-modal"
      >
        <div
          style={{
            padding: "24px 16px",
            minHeight: "120px",
          }}
        >
          <div style={{ marginBottom: "20px" }}>
            <MyDatePicker
              label="Date Resigned"
              placeholder="Select date resigned"
              value={cancelFormData.dateResigned}
              onChange={(date) => handleFormChange("dateResigned", date)}
              disabled={isSubmitting}
              required
            />
          </div>
          <div>
            <CustomSelect
              label="Reason for Cancellation"
              placeholder="Select reason"
              options={cancellationReasons}
              value={cancelFormData.reason}
              onChange={(e) => handleFormChange("reason", e.target.value)}
              disabled={isSubmitting}
              required
            />
          </div>
        </div>
      </Modal>

      {/* Undo Cancellation Modal */}
      <UndoCancellationModal
        visible={isUndoCancelModalVisible}
        onClose={() => setIsUndoCancelModalVisible(false)}
        subscriptionId={subscriptionData?._id}
        onSuccess={() => {
          refreshAllData();
        }}
      />
    </div>
  );
});

export default ProfileHeader;
