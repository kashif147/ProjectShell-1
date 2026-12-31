import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useMemo,
  useCallback,
} from "react";
import { Tag, Button, Space } from "antd";
import { Dropdown } from "../ui/dropdown";
import { MoreOutlined, WarningOutlined, TeamOutlined } from "@ant-design/icons";
import { tableData } from "../Data";
import { useLocation, useNavigate, Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { fetchRegions } from "../features/RegionSlice";
import { getAllLookups } from "../features/LookupsSlice";
import { getContactTypes } from "../features/ContactTypeSlice";
import {
  convertToLocalTime,
  formatDateOnly,
  formatCurrency,
  formatMobileNumber,
} from "../utils/Utilities";
import { formatMembershipMovementLabel } from "../utils/membershipMovementLabels";
import { markScreenChanged } from "../features/views/ScreenFilterChangSlice";
import { getProfileDetailsById } from "../features/profiles/ProfileDetailsSlice";
import {
  getSubscriptionByProfileId,
  getSubscriptionById,
  profileDetailActiveSubscriptionArgs,
} from "../features/subscription/profileSubscriptionSlice";
import {
  buildDetailsSearch,
  buildEventDetailsSearch,
  buildIssueDetailsSearch,
} from "../utils/detailsRoute";
import reconciliationWorkspace from "../utils/reconciliationWorkspace";
import { financeLedgerActionIcon } from "../component/finanace/financeActionIcons";
import { callJournalAdjustmentApprove } from "../utils/journalAdjustmentsWorkspace";
import { callAttendeesOpenRegistration } from "../utils/eventsWorkspace";
import {
  callCreditNoteApprove,
  callCreditNoteCancel,
} from "../utils/creditNotesWorkspace";
import {
  GRID_COLUMN_DEFAULTS,
  mergeGridColumnDefaults,
  buildVisibleColumnKeys,
  buildColumnLabelsMap,
} from "../config/gridColumnDefaults";
import {
  ISSUE_GRID_SCREEN,
  normalizeIssueTemplateForRead,
} from "../utils/issueGridCompat";
import {
  callOnlinePaymentOpenFinance,
  callOnlinePaymentRefund,
  isOnlinePaymentRefundable,
} from "../utils/onlinePaymentsWorkspace";
import {
  ONLINE_PAYMENT_GRID_SCREEN,
  normalizeOnlinePaymentTemplateForRead,
} from "../utils/onlinePaymentGridCompat";
import {
  callEventsEdit,
  callEventsClone,
  callEventsDelete,
  isEventsDeletable,
} from "../utils/eventsWorkspace";
import { callWriteOffReverse } from "../utils/writeOffsWorkspace";
import { callRefundsAssociate } from "../utils/refundsWorkspace";
import {
  resolveCentsAmountEuro,
  resolveRefundAmountEuro,
} from "../utils/financeAmount";
import { Triangle } from "lucide-react";
import { Tooltip } from "../ui/tooltip";

const TableColumnsContext = createContext();

const APPLICATION_STATUS_LABELS = {
  "in-progress": "In Progress",
  submitted: "Submitted",
  processed: "Processed",
  rejected: "Rejected",
};

const EXECUTIVE_COUNCIL_STATUS_LABELS = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
};

function formatStatusLabel(value, labels) {
  if (!value) return "-";
  return labels[String(value).toLowerCase()] || value;
}

/** issue-service enums are SCREAMING_SNAKE_CASE (e.g. "ACTIVE_BEFORE_BOARD") - render as Title Case. */
function formatIssueEnumLabel(value) {
  if (!value) return "-";
  return String(value)
    .split("_")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

const ISSUE_PRIORITY_TAG_COLORS = {
  HIGH: "red",
  MEDIUM: "gold",
  LOW: "green",
};

function getIssuePriorityTagColor(priority) {
  return ISSUE_PRIORITY_TAG_COLORS[String(priority || "").toUpperCase()] || "default";
}

function getIssueStatusTagColor(status) {
  const normalized = String(status || "").toUpperCase();
  if (normalized === "CLOSED") return "default";
  if (normalized.startsWith("PENDING") || normalized === "AWAITING_OUTCOME_THIRD_PARTY")
    return "gold";
  if (normalized.startsWith("ACTIVE")) return "green";
  if (normalized === "FOR_REVIEW_BY_OFFICIAL") return "blue";
  return "default";
}

function buildCreditNotesColumns() {
  return mergeGridColumnDefaults(GRID_COLUMN_DEFAULTS.CreditNotes || [], {
    docNo: {
      render: (docNo, row) => {
        const text = docNo || "—";
        if (row?.highlight) {
          return (
            <span
              style={{
                fontWeight: 700,
                background: "#fff7e6",
                padding: "0 4px",
              }}
            >
              {text}
            </span>
          );
        }
        return text;
      },
    },
    memberId: {
      render: (mid) =>
        mid ? (
          <Link to="/Details" state={{ memberId: mid, activeTab: "2" }}>
            {mid}
          </Link>
        ) : (
          "—"
        ),
    },
    amount: {
      render: (value) => {
        if (value === "-" || value == null || Number.isNaN(Number(value))) {
          return "—";
        }
        const amountInEuros = Number(value) / 100;
        return formatCurrency(amountInEuros);
      },
    },
    status: {
      render: (st) => {
        const color =
          st === "Draft"
            ? "orange"
            : st === "Approved"
              ? "green"
              : st === "Cancelled"
                ? "red"
                : st === "Posted"
                  ? "blue"
                  : "default";
        return <Tag color={color}>{st || "—"}</Tag>;
      },
    },
    effectiveDate: {
      render: (value) => formatDateOnly(value),
    },
    createdAt: {
      render: (value) => (value ? convertToLocalTime(value) : "—"),
    },
    _actions: {
      render: (_, r) => {
        if (r.status !== "Draft") return "—";
        return (
          <Space size={4}>
            <Button
              type="link"
              size="small"
              style={{ color: "var(--app-brand-primary)", fontWeight: 500, padding: 0 }}
              onClick={() => callCreditNoteApprove(r.docNo)}
            >
              Approve
            </Button>
            <Button
              type="link"
              size="small"
              danger
              style={{ padding: 0 }}
              onClick={() => callCreditNoteCancel(r.docNo)}
            >
              Cancel
            </Button>
          </Space>
        );
      },
    },
  });
}

function buildJournalAdjustmentsColumns() {
  return mergeGridColumnDefaults(GRID_COLUMN_DEFAULTS.JournalAdjustments || [], {
    docNo: {
      render: (docNo, row) => {
        const text = docNo || "—";
        if (row?.highlight) {
          return (
            <span
              style={{
                display: "block",
                fontFamily: "ui-monospace, monospace",
                fontSize: 13,
                fontWeight: 700,
                background: "#fff7e6",
              }}
            >
              {text}
            </span>
          );
        }
        return (
          <span
            style={{
              display: "block",
              fontFamily: "ui-monospace, monospace",
              fontSize: 13,
            }}
          >
            {text}
          </span>
        );
      },
    },
    approvalStatus: {
      render: (status) => {
        const color =
          status === "Draft"
            ? "orange"
            : status === "Approved"
              ? "green"
              : status === "Cancelled"
                ? "red"
                : "default";
        return <Tag color={color}>{status || "—"}</Tag>;
      },
    },
    amount: {
      render: (value) => {
        if (value == null || Number.isNaN(Number(value))) return "—";
        return formatCurrency(Number(value) / 100);
      },
    },
    memberId: {
      render: (_, row) => {
        const mid = String(row.memberId || "").trim();
        if (!mid) return "—";
        const name = String(row.memberDisplayName || "").trim();
        const pid = String(row.memberProfileId || "").trim();
        if (name && pid) {
          return (
            <Link
              to={{
                pathname: "/Details",
                search: buildDetailsSearch(pid),
              }}
              style={{ color: "var(--app-brand-primary)", fontWeight: 500 }}
              title={`${name} (${mid})`}
            >
              {name}
            </Link>
          );
        }
        return (
          <span style={{ color: "rgba(0,0,0,0.65)" }} title={mid}>
            {mid}
          </span>
        );
      },
    },
    effectiveDate: {
      render: (value) => formatDateOnly(value),
    },
    createdAt: {
      render: (value) => (value ? convertToLocalTime(value) : "—"),
    },
    _actions: {
      render: (_, r) =>
        r.approvalStatus === "Draft" ? (
          <Button
            type="link"
            size="small"
            style={{ color: "var(--app-brand-primary)", fontWeight: 500, padding: 0 }}
            onClick={() => callJournalAdjustmentApprove(r.docNo)}
          >
            Approve
          </Button>
        ) : null,
    },
  });
}

function buildOnlinePaymentColumns() {
  const statusColor = {
    pending: "orange",
    authorised: "blue",
    captured: "green",
    cancelled: "default",
    failed: "volcano",
    refund_required: "gold",
    refunded: "red",
    partially_refunded: "magenta",
    unknown: "purple",
  };
  const euro = (value) =>
    value === null || value === undefined || !Number.isFinite(Number(value))
      ? "—"
      : formatCurrency(Number(value));
  return mergeGridColumnDefaults(GRID_COLUMN_DEFAULTS.OnlinePayment || [], {
    memberNo: {
      render: (text) => text || "—",
    },
    category: {
      render: (text) => text || "—",
    },
    fullName: {
      render: (text, record) => {
        if (!text || text === "-") return "—";
        return (
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              callOnlinePaymentOpenFinance(record);
            }}
            style={{
              color: "var(--primary-color)",
              textDecoration: "underline",
              cursor: "pointer",
            }}
          >
            {text}
          </a>
        );
      },
    },
    membershipStatus: {
      render: (text) => text || "—",
    },
    renewalDate: {
      render: (value) => (value ? formatDateOnly(value) : "—"),
    },
    transactionId: {
      // Receipt docNo when a GL Receipt exists; otherwise the Stripe payment intent reference.
      render: (text, row) => {
        const value = text || row?.paymentIntentId || "—";
        if (row?.highlight) {
          return (
            <span
              style={{
                fontWeight: 700,
                background: "#fff7e6",
                padding: "0 4px",
              }}
            >
              {value}
            </span>
          );
        }
        return value;
      },
    },
    amountEuro: {
      render: (value) => euro(value),
    },
    paidAmount: {
      // Captured amount only - an authorised hold shows 0, never as paid.
      render: (value) => euro(value),
    },
    amountRefundedEuro: {
      // null amountRefunded = refunded amount not known (no Refund rows) -> "Unknown", never 0 / "—".
      render: (value, record) =>
        record?.amountRefundedUnknown || value === null || value === undefined
          ? "Unknown"
          : euro(value),
    },
    date: {
      render: (value) => (value ? formatDateOnly(value) : "—"),
    },
    paymentMethod: {
      render: (text) => text || "—",
    },
    paymentStatus: {
      render: (label, record) => (
        <Tag color={statusColor[record?.lifecycleStatus] || "default"}>
          {label || "—"}
        </Tag>
      ),
    },
    purposeLabel: {
      render: (text) => text || "—",
    },
    chargedVia: {
      render: (text) => (text && text !== "-" ? text : "—"),
    },
    billingCycle: {
      render: (text) => text || "—",
    },
    joinDate: {
      render: (value) => (value ? formatDateOnly(value) : "—"),
    },
    _actions: {
      // Refund only when the server says so (actions.canRefund). Cancelled / failed / authorised /
      // pending / unknown rows get no action at all.
      render: (_, record) =>
        isOnlinePaymentRefundable(record) ? (
          <Dropdown
            menu={{
              items: [
                {
                  key: "Refund",
                  label: "Refund",
                  onClick: () => callOnlinePaymentRefund(record),
                },
              ],
            }}
            trigger={["click"]}
            placement="bottomRight"
          >
            <Button
              type="text"
              aria-label="Payment actions"
              icon={<MoreOutlined style={{ fontSize: "20px" }} />}
              onClick={(e) => e.stopPropagation()}
            />
          </Dropdown>
        ) : null,
    },
  });
}

function normalizeProfileDetailsRow(profileDetails) {
  if (profileDetails == null) return null;
  if (Array.isArray(profileDetails)) {
    return profileDetails.length ? profileDetails[0] : null;
  }
  return profileDetails;
}

function rowIdentifierCandidates(record) {
  if (!record || typeof record !== "object") return [];
  const raw = [
    record._id,
    record.profileId,
    record.memberId,
    record.applicationId,
    record.ApplicationId,
    record.transferRequestId,
    record.requestId,
    record.regNo,
    record.membershipNo,
    record.membershipNumber,
    record.personalDetails?.membershipNo,
    record.issueId,
    record.key,
  ].filter((v) => v != null && v !== "");
  return [...new Set(raw.map((v) => String(v)))];
}

function gridRowsMatch(row, record) {
  if (!row || !record) return false;
  if (row === record) return true;
  const a = rowIdentifierCandidates(row);
  const b = rowIdentifierCandidates(record);
  if (!a.length || !b.length) return false;
  return a.some((id) => b.includes(id));
}

function findRecordIndexInGrid(gridData, record) {
  if (!Array.isArray(gridData) || !record) return -1;
  return gridData.findIndex((row) => gridRowsMatch(row, record));
}

/** 0-based index in full gridData for prev/next (fixes paginated table page-local index bug). */
function resolveGridNavigationIndex(gridData, profileDetails) {
  if (!Array.isArray(gridData) || gridData.length === 0) return -1;
  const row = normalizeProfileDetailsRow(profileDetails);
  return findRecordIndexInGrid(gridData, row);
}

function parseOutstandingBalance(value) {
  if (value == null) return 0;
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const parsed = parseFloat(String(value).replace(/[^\d.-]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

function getOutstandingBalanceColor(value) {
  return parseOutstandingBalance(value) > 0 ? "#cf1322" : "#389e0d";
}

function formatOutstandingBalanceLikeHeader(value) {
  const amount = parseOutstandingBalance(value);
  const amountText = `€${Math.abs(amount).toLocaleString("en-IE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
  const indicator = amount > 0 ? "Dr" : amount < 0 ? "Cr" : "";
  return indicator ? `${amountText} (${indicator})` : amountText;
}

/** Sync location.state fields Breadcrumb.jsx uses for /Details (regNo, membership, name). */
function profileDetailsBreadcrumbState(record) {
  if (!record || typeof record !== "object") return {};
  const membershipDisplay =
    record.personalDetails?.membershipNo ??
    record.membershipNumber ??
    record.membershipNo ??
    record.memberNo ??
    "";
  const regNo = record.regNo ?? record.personalDetails?.regNo ?? "";
  const regOrMember = regNo || membershipDisplay;
  const name =
    record.personalDetails?.fullName ??
    record.user?.userFullName ??
    record.fullName;
  const rowCode =
    record.code != null && String(record.code).trim() !== ""
      ? String(record.code)
      : null;
  const out = {};
  if (regOrMember) {
    out.regNo = regOrMember;
    out.memberId = membershipDisplay || regOrMember;
    out.membershipNumber = membershipDisplay || regOrMember;
    out.membershipNo = membershipDisplay || regOrMember;
    out.code = rowCode || membershipDisplay || regOrMember;
  } else if (rowCode) {
    out.code = rowCode;
  }
  if (name) out.name = name;
  return out;
}

const PAYMENT_FORM_SOURCE_LABELS = {
  portal: "Portal",
  mobile: "Mobile",
  crm: "CRM",
  post: "Post",
  email: "Email",
  walk_in: "Walk-in",
  phone: "Phone",
  notification: "Notification",
};

const PAYMENT_FORM_STATUS_COLORS = {
  draft: "default",
  generated: "default",
  submitted: "blue",
  verified: "purple",
  active: "green",
  rejected: "volcano",
  superseded: "default",
};

function paymentFormColumns({ includeFormType = true } = {}) {
  const cols = [
    {
      dataIndex: "membershipNumber",
      title: "Membership No",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 140,
      sorter: true,
    },
    {
      dataIndex: "memberFullName",
      title: "Member Name",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      sorter: true,
    },
  ];
  if (includeFormType) {
    cols.push({
      dataIndex: "formTypeLabel",
      title: "Form Type",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 180,
    });
  }
  cols.push(
    {
      dataIndex: "referenceMembershipNo",
      title: "Reference / UMR",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 180,
    },
    {
      dataIndex: "debtorBankName",
      title: "Bank Name",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 160,
    },
    {
      dataIndex: "debtorIbanDisplay",
      title: "IBAN",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 220,
      render: (value) => value || "—",
    },
    {
      dataIndex: "debtorBic",
      title: "BIC",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 120,
      render: (value) => value || "—",
    },
    {
      dataIndex: "paymentFrequency",
      title: "Frequency",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 120,
      render: (value) => value || "—",
    },
    {
      dataIndex: "installmentAmountEur",
      title: "Amount (€)",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 120,
      align: "right",
      render: (value, row) => {
        if (row?.installmentAmountDisplay) return row.installmentAmountDisplay;
        if (value == null || value === "") return "—";
        const num = Number(value);
        return Number.isFinite(num) ? formatCurrency(num) : "—";
      },
    },
    {
      dataIndex: "signedDate",
      title: "Signed Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 130,
      render: (value) => formatDateOnly(value),
    },
    {
      dataIndex: "status",
      title: "Status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 120,
      render: (status) => {
        if (!status) return "—";
        const color = PAYMENT_FORM_STATUS_COLORS[status] || "default";
        return <Tag color={color}>{status}</Tag>;
      },
    },
    {
      dataIndex: "source",
      title: "Received via",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 130,
      render: (value) =>
        value ? PAYMENT_FORM_SOURCE_LABELS[value] || value : "—",
    },
    {
      dataIndex: "isAuthorized",
      title: "Authorised",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 120,
      render: (value, row) => {
        if (!value) return "No";
        const mode = row?.authorisationMode;
        if (mode === "on_file")
          return <Tag color="geekblue">On file</Tag>;
        return <Tag color="green">Yes</Tag>;
      },
    },
    {
      dataIndex: "hasAttachment",
      title: "Attachment",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 110,
      align: "center",
      render: (value) => (value ? <Tag color="blue">Attached</Tag> : "—"),
    },
    {
      dataIndex: "updatedAt",
      title: "Last Updated",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 160,
      render: (value) => (value ? convertToLocalTime(value) : "—"),
    },
  );
  return cols;
}

function buildRefundsColumns() {
  return mergeGridColumnDefaults(GRID_COLUMN_DEFAULTS.Refunds || [], {
    memo: {
      ellipsis: true,
    },
    refundDate: {
      render: (value) => formatDateOnly(value),
    },
    refundAmount: {
      render: (value) => formatCurrency(value ?? 0),
    },
    refundType: {
      render: (value) => (value ? String(value).replaceAll("_", " ") : "—"),
    },
    refundSource: {
      render: (value) => (value ? String(value) : "—"),
    },
    memberNo: {
      render: (_, record) =>
        record?.memberNo ??
        record?.membershipNo ??
        record?.applicationNo ??
        record?.applicationNumber ??
        "—",
    },
    createdAt: {
      render: (value) => (value ? convertToLocalTime(value) : "—"),
    },
    _actions: {
      fixed: "right",
      render: (_, record) => (
        <Dropdown
          menu={{
            items: [
              {
                key: "associate",
                label: "Associate to member",
                onClick: () => callRefundsAssociate(record),
              },
            ],
          }}
          trigger={["click"]}
          placement="bottomRight"
        >
          <Button
            type="text"
            icon={<MoreOutlined style={{ fontSize: "20px" }} />}
          />
        </Dropdown>
      ),
    },
  });
}

function buildWriteOffsColumns() {
  return mergeGridColumnDefaults(GRID_COLUMN_DEFAULTS.WriteOffs || [], {
    writeOff: {
      render: (docNo, row) => {
        const text = docNo || "—";
        if (row?.highlight) {
          return (
            <span
              style={{
                fontWeight: 700,
                background: "#fff7e6",
                padding: "0 4px",
              }}
            >
              {text}
            </span>
          );
        }
        return text;
      },
    },
    writeOffDate: {
      render: (value) => formatDateOnly(value),
    },
    amount: {
      render: (value) => {
        if (value === "-" || value == null || Number.isNaN(Number(value))) {
          return "—";
        }
        return formatCurrency(Number(value) / 100);
      },
    },
    memberId: {
      render: (mid) =>
        mid ? (
          <Link to="/Details" state={{ memberId: mid, activeTab: "2" }}>
            {mid}
          </Link>
        ) : (
          "—"
        ),
    },
    status: {
      render: (st) => {
        const color =
          st === "Reversed" ? "red" : st === "Posted" ? "green" : "default";
        return <Tag color={color}>{st || "—"}</Tag>;
      },
    },
    _actions: {
      fixed: "right",
      render: (_, r) =>
        r.canReverse && r.status !== "Reversed" ? (
          <Button
            type="link"
            size="small"
            danger
            style={{ padding: 0 }}
            onClick={() => callWriteOffReverse(r)}
          >
            Reverse
          </Button>
        ) : (
          "—"
        ),
    },
  });
}

function buildGeneralLedgerColumns() {
  return mergeGridColumnDefaults(GRID_COLUMN_DEFAULTS.GeneralLedger || [], {
    memberId: {
      render: (_, row) => {
        const mid = String(row.memberId || "").trim();
        if (!mid) return "—";
        const name = String(row.memberDisplayName || "").trim();
        const pid = String(row.memberProfileId || "").trim();
        if (name && pid) {
          return (
            <Link
              to={{
                pathname: "/Details",
                search: buildDetailsSearch(pid),
              }}
              style={{
                color: "blue",
                textDecoration: "underline",
                cursor: "pointer",
              }}
              title={`${name} (${mid})`}
            >
              {name}
            </Link>
          );
        }
        return (
          <span style={{ color: "rgba(0,0,0,0.65)" }} title={mid}>
            {mid}
          </span>
        );
      },
    },
    date: {
      render: (value) => formatDateOnly(value) || "—",
    },
    docTypeLabel: {
      render: (value, row) => value || row.docType || "—",
    },
    docNo: {
      render: (docNo, row) => {
        const text = docNo || "—";
        if (row?.highlight) {
          return (
            <span
              style={{
                fontWeight: 700,
                background: "#fff7e6",
                padding: "0 4px",
                fontFamily: "ui-monospace, monospace",
                fontSize: 13,
              }}
            >
              {text}
            </span>
          );
        }
        return (
          <span style={{ fontFamily: "ui-monospace, monospace", fontSize: 13 }}>
            {text}
          </span>
        );
      },
    },
    debit: {
      render: (value) => {
        if (!value) return "";
        return formatCurrency(Number(value) / 100);
      },
    },
    credit: {
      render: (value) => {
        if (!value) return "";
        return formatCurrency(Number(value) / 100);
      },
    },
    approvalStatus: {
      render: (status) => {
        const s = status || "Posted";
        const color =
          s === "Draft"
            ? "orange"
            : s === "Cancelled"
              ? "red"
              : "green";
        return <Tag color={color}>{s}</Tag>;
      },
    },
    createdAt: {
      render: (value) => (value ? convertToLocalTime(value) : "—"),
    },
  });
}

function buildReconciliationColumns() {
  return mergeGridColumnDefaults(GRID_COLUMN_DEFAULTS.Reconciliation || [], {
    bankRef: {
      render: (_, r) => r.bankRef || r.externalReference || r.glDocNo || "—",
    },
    memberId: {
      render: (_, row) => {
        const mid = String(row.memberId || "").trim();
        if (!mid) return "—";
        const name = String(row.memberDisplayName || "").trim();
        const pid = String(row.memberProfileId || "").trim();
        if (name && pid) {
          return (
            <Link
              to={{
                pathname: "/Details",
                search: buildDetailsSearch(pid),
              }}
              style={{ color: "var(--app-brand-primary)", fontWeight: 500 }}
              title={`${name} (${mid})`}
            >
              {name}
            </Link>
          );
        }
        return (
          <span style={{ color: "rgba(0,0,0,0.65)" }} title={mid}>
            {mid}
          </span>
        );
      },
    },
    amount: {
      render: (value) => {
        if (value == null || Number.isNaN(Number(value))) return "—";
        return formatCurrency(Number(value) / 100);
      },
    },
    expectedAmount: {
      render: (value) => {
        if (value == null || Number.isNaN(Number(value))) return "—";
        return formatCurrency(Number(value) / 100);
      },
    },
    amountDifference: {
      render: (value) => {
        if (value == null || Number.isNaN(Number(value))) return "—";
        const n = Number(value) / 100;
        const color =
          n === 0 ? "#389e0d" : Math.abs(n) <= 0.5 ? "#1677ff" : "#cf1322";
        return (
          <span style={{ color, fontWeight: 600 }}>{formatCurrency(n)}</span>
        );
      },
    },
    matchConfidence: {
      render: (v) => {
        const color =
          v === "high"
            ? "green"
            : v === "medium"
              ? "blue"
              : v === "low"
                ? "orange"
                : "default";
        return <Tag color={color}>{v || "none"}</Tag>;
      },
    },
    suggestedAction: {
      render: (v) => v || "manual_match",
    },
    reconciliationStatus: {
      render: (st) => {
        const color =
          st === "unmatched"
            ? "orange"
            : st === "auto_matched"
              ? "cyan"
              : st === "manual_matched"
                ? "blue"
                : st === "suspense"
                  ? "purple"
                  : st === "settled"
                    ? "green"
                    : "default";
        // text in the same hue's darker antd shade (-8) where the preset's own text fails WCAG AA on its
        // tint (orange 3.33:1, cyan 3.4:1, green 3.4:1 -> 5.1, 5.8, 5.4:1); tint and border unchanged
        const ink = { orange: "#ad4e00", cyan: "#006d75", green: "#237804" }[color];
        return <Tag color={color} style={ink ? { color: ink } : undefined}>{st || "unmatched"}</Tag>;
      },
    },
    sourceType: {
      render: (v) => (v === "bank" ? "Bank" : "GL"),
    },
    _actions: {
      fixed: "right",
      width: 102,
      render: (_, record) => {
        if (record.reconciliationStatus === "settled") return "—";
        const handlers = reconciliationWorkspace.getHandlers();
        return (
          <Space size={0} onClick={(e) => e.stopPropagation()}>
            <Tooltip title="Match">
              <Button
                type="text"
                size="small"
                icon={financeLedgerActionIcon("match")}
                onClick={() => handlers.manualMatch?.(record._id)}
                aria-label="Match"
              />
            </Tooltip>
            <Tooltip title="Suspense">
              <Button
                type="text"
                size="small"
                icon={financeLedgerActionIcon("suspense")}
                onClick={() => handlers.moveSuspense?.(record._id)}
                aria-label="Suspense"
              />
            </Tooltip>
            <Tooltip title="Settle">
              <Button
                type="text"
                size="small"
                icon={financeLedgerActionIcon("settle")}
                onClick={() => handlers.settle?.(record._id)}
                aria-label="Settle"
              />
            </Tooltip>
          </Space>
        );
      },
    },
  });
}

function buildStatisticsReportColumns() {
  const withSort = (col) => ({
    ...col,
    sorter: (a, b) => {
      const key = Array.isArray(col.dataIndex)
        ? col.dataIndex.join(".")
        : col.dataIndex;
      const av = a?.[key];
      const bv = b?.[key];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === "number" && typeof bv === "number") return av - bv;
      return String(av).localeCompare(String(bv), undefined, {
        numeric: true,
        sensitivity: "base",
      });
    },
  });

  return mergeGridColumnDefaults(
    GRID_COLUMN_DEFAULTS.StatisticsReport || [],
    {},
  ).map((col) => withSort(col));
}

function buildMembershipListingReportColumns() {
  const dateRender = (value) => formatDateOnly(value) || "—";
  const amountRender = (value) => {
    if (value == null || value === "" || value === "—") return "—";
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";
    return formatCurrency(n);
  };
  const withSort = (col) => ({
    ...col,
    sorter: (a, b) => {
      const key = Array.isArray(col.dataIndex)
        ? col.dataIndex.join(".")
        : col.dataIndex;
      const av = a?.[key];
      const bv = b?.[key];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === "number" && typeof bv === "number") return av - bv;
      return String(av).localeCompare(String(bv), undefined, {
        numeric: true,
        sensitivity: "base",
      });
    },
  });

  return mergeGridColumnDefaults(
    GRID_COLUMN_DEFAULTS.MembershipListingReport || [],
    {},
  ).map((col) => {
    const key = Array.isArray(col.dataIndex)
      ? col.dataIndex.join(".")
      : col.dataIndex;
    const base = withSort(col);
    if (
      [
        "startDate",
        "expiryDate",
        "cancelledAt",
        "resignedAt",
        "processedAt",
        "renewalDate",
        "paymentDate",
      ].includes(key)
    ) {
      return { ...base, render: dateRender };
    }
    if (
      ["invoiceAmount", "arrearsAmount", "deferredAmount", "balance"].includes(
        key,
      )
    ) {
      return { ...base, render: amountRender };
    }
    return base;
  });
}

function buildWorkplaceBreakdownReportColumns() {
  return mergeGridColumnDefaults(
    GRID_COLUMN_DEFAULTS.WorkplaceBreakdownReport || [],
    {},
  );
}

function buildCreditorsListReportColumns() {
  return buildAccountsListReportColumns("CreditorsListReport", ["amount"]);
}

function buildDebtorsListReportColumns() {
  return buildAccountsListReportColumns("DebtorsListReport", [
    "amount",
    "current",
    "days30",
    "days60",
    "days90",
    "over90",
  ]);
}

function buildAccountsListReportColumns(screenKey, currencyKeys = []) {
  const amountRender = (value) => {
    if (value == null || value === "" || value === "—") return "—";
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";
    return formatCurrency(n);
  };
  const withSort = (col) => ({
    ...col,
    sorter: (a, b) => {
      const key = Array.isArray(col.dataIndex)
        ? col.dataIndex.join(".")
        : col.dataIndex;
      const av = a?.[key];
      const bv = b?.[key];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === "number" && typeof bv === "number") return av - bv;
      return String(av).localeCompare(String(bv), undefined, {
        numeric: true,
        sensitivity: "base",
      });
    },
  });

  const currencyKeySet = new Set(currencyKeys);

  return mergeGridColumnDefaults(
    GRID_COLUMN_DEFAULTS[screenKey] || [],
    {},
  ).map((col) => {
    const key = Array.isArray(col.dataIndex)
      ? col.dataIndex.join(".")
      : col.dataIndex;
    const base = withSort(col);
    if (currencyKeySet.has(key)) {
      return { ...base, render: amountRender };
    }
    return base;
  });
}

const staticColumns = {
  OnlinePayment: buildOnlinePaymentColumns(),
  Refunds: buildRefundsColumns(),
  WriteOffs: buildWriteOffsColumns(),
  CreditNotes: buildCreditNotesColumns(),
  MembershipListingReport: buildMembershipListingReportColumns(),
  StatisticsReport: buildStatisticsReportColumns(),
  StatisticsReportRegion: buildStatisticsReportColumns(),
  WorkplaceBreakdownReport: buildWorkplaceBreakdownReportColumns(),
  CreditorsListReport: buildCreditorsListReportColumns(),
  DebtorsListReport: buildDebtorsListReportColumns(),
  Reconciliation: buildReconciliationColumns(),
  JournalAdjustments: buildJournalAdjustmentsColumns(),
  GeneralLedger: buildGeneralLedgerColumns(),
  Profile: [
    // ======================= PROFILE BASICS =======================
    {
      dataIndex: "membershipNumber",
      title: "Membership No",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "isActive",
      title: "Status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 90,
      render: (value) =>
        value === true ? "Yes" : value === false ? "No" : "—",
    },
    {
      dataIndex: "fullName",
      // dataIndex: ["user", "userFullName"],
      title: "Full Name",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
    },

    {
      // dataIndex: ["contactInfo", "normalizedEmail"],
      dataIndex: "normalizedEmail",
      title: "Email",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
    },

    {
      dataIndex: ["contactInfo", "mobileNumber"],
      title: "Mobile No",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      render: (value) => formatMobileNumber(value),
    },

    {
      dataIndex: ["personalInfo", "dateOfBirth"],
      title: "Date of Birth",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      render: (value) => formatDateOnly(value),
    },

    {
      dataIndex: ["personalInfo", "gender"],
      title: "Gender",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 120,
    },

    // ======================= ADDRESS =======================
    {
      dataIndex: ["contactInfo", "fullAddress"],
      title: "Address",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
    },

    {
      dataIndex: ["contactDetails", "contactInfo", "notAtAddress"],
      title: "Not at this Address",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 180,
    },

    // ======================= MEMBERSHIP =======================
    {
      dataIndex: "membershipCategory",
      title: "Membership Category",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 180,
      render: (_, record) =>
        record?.membershipCategory ||
        record?.subscriptionDetails?.membershipCategory ||
        "",
    },

    // ======================= PROFESSIONAL =======================
    {
      dataIndex: ["professionalDetails", "workLocation"],
      title: "Work Location",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },

    {
      dataIndex: ["professionalDetails", "branch"],
      title: "Branch",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },

    {
      dataIndex: ["professionalDetails", "region"],
      title: "Region",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },

    {
      dataIndex: ["professionalDetails", "grade"],
      title: "Grade",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },

    {
      dataIndex: ["professionalDetails", "primarySection"],
      title: "Section (Primary)",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 180,
      render: (value, record) =>
        value || record?.professionalDetails?.nurseType || "-",
    },
    {
      dataIndex: ["professionalDetails", "secondarySection"],
      title: "Secondary Section",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 180,
    },

    {
      dataIndex: ["professionalDetails", "retiredDate"],
      title: "Retired Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },

    {
      dataIndex: ["professionalDetails", "pensionNo"],
      title: "Pension Number",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },

    {
      dataIndex: ["professionalDetails", "payrollNo"],
      title: "Payroll No",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },

    {
      dataIndex: ["professionalDetails", "nmbiNumber"],
      title: "NMBI No",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },

    {
      dataIndex: ["professionalDetails", "otherGrade"],
      title: "Speciality",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 180,
    },

    // ======================= OTHER UNION =======================
    {
      dataIndex: ["additionalInformation", "otherIrishTradeUnion"],
      render: (value, record) =>
        record?.additionalInformation?.otherIrishTradeUnion ? "Yes" : "No",
      title: "Another Union Member",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
    },

    // ======================= CONSENTS =======================
    {
      dataIndex: ["preferences", "consent"],
      title: "Consent",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 120,
      render: (value, record) => (record?.preferences?.consent ? "Yes" : "No"),
    },
    {
      dataIndex: ["cornMarket", "incomeProtectionScheme"],
      render: (value, record) =>
        record?.cornMarket?.incomeProtectionScheme ? "Yes" : "No",
      title: "Income Protection",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 180,
    },

    {
      dataIndex: ["cornMarket", "inmoRewards"],
      render: (value, record) =>
        record?.cornMarket?.inmoRewards ? "Yes" : "No",
      title: "INMO Rewards",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 180,
    },

    {
      dataIndex: ["preferences", "valueAddedServices"],
      title: "Partner Consent",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 180,
    },
    {
      dataIndex: "joiningDate",
      title: "Joining Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      render: (value) => formatDateOnly(value),
    },
    {
      dataIndex: "membershipFee",
      title: "Membership Fee",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      align: "right",
      render: (value) => formatCurrency(Number(value) || 0),
    },
    {
      dataIndex: "outstandingBalance",
      title: "Outstanding Balance",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      align: "right",
      render: (value) => (
        <span style={{ color: getOutstandingBalanceColor(value), fontWeight: 600 }}>
          {formatOutstandingBalanceLikeHeader(value)}
        </span>
      ),
    },
    {
      dataIndex: "reminderNo",
      title: "Reminder No",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 120,
    },
    {
      dataIndex: "reminderDate",
      title: "Reminder Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      render: (value) => formatDateOnly(value),
    },
    {
      dataIndex: "cancellationFlag",
      title: "Cancellation Flag",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 120,
      render: (value) => (value ? "Yes" : "No"),
    },
  ],
  DirectDebitAuthorization: paymentFormColumns({ includeFormType: false }),
  "Payment Forms": paymentFormColumns({ includeFormType: true }),
  ChangCateSumm: [
    {
      dataIndex: "regNo",
      title: "Membership No",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      editable: true,
    },
    {
      dataIndex: "Current Category",
      title: "Current Category",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      editable: true,
    },
    {
      dataIndex: "Change To",
      title: "Change To",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      editable: true,
    },
    {
      dataIndex: "fullName",
      title: "Full Name",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
    },
    {
      dataIndex: "rank",
      title: "Grade",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "station",
      title: "Work Location",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "distric",
      title: "Branch ",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "division",
      title: "Region",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "address",
      title: "Address",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
    },
    {
      dataIndex: "duty",
      title: "Duty",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
    },
    {
      dataIndex: "forename",
      title: "Forename",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      editable: true,
    },
    {
      dataIndex: "surname",
      title: "Surname",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      editable: true,
    },
    {
      dataIndex: "dateOfBirth",
      title: "Date Of Birth",
      ellipsis: true,
      isGride: false,
      isVisible: true,
      render: (value) => formatDateOnly(value),
      width: 150,
    },
    {
      dataIndex: "dateRetired",
      title: "Date Retired",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
    },
    {
      dataIndex: "dateAged65",
      title: "Date Aged 65",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "dateOfDeath",
      title: "Date Of Death",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "stationID",
      title: "Station ID",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "stationPhone",
      title: "Station Phone",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      render: (value) => formatMobileNumber(value),
    },
    {
      dataIndex: "pensionNo",
      title: "Pension No",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    // {
    //   dataIndex: "graMember",
    //   title: "GRA Member",
    //   ellipsis: true,
    //   isGride: true,
    //   isVisible: true,
    //   width: 150,
    // },
    {
      dataIndex: "dateJoined",
      title: "Date Joined",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "dateLeft",
      title: "Date Left",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "associateMember",
      title: "Associate Member",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "status",
      title: "Status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "updated",
      title: "Updated",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
  ],
  Applications: [
    // 🔹 Top-Level Fields
    {
      dataIndex: "membershipCategory",
      title: "Membership Category",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 250,
      editable: false,
    },
    {
      dataIndex: "applicationStatus",
      title: "Application Status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 120,
      editable: false,
      render: (status) => {
        if (!status) return "-";
        const statusLower = status.toLowerCase();
        let color = "blue"; // default color
        if (statusLower === "processed") {
          color = "green";
        } else if (statusLower === "rejected") {
          color = "volcano";
        }
        return (
          <Tag color={color}>
            {formatStatusLabel(status, APPLICATION_STATUS_LABELS)}
          </Tag>
        );
      },
    },
    {
      dataIndex: ["executiveCouncilApprovalDetails", "status"],
      title: "Executive Council Status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 190,
      editable: false,
      render: (status = "pending") => {
        const statusLower = String(status || "pending").toLowerCase();
        const color =
          statusLower === "approved"
            ? "green"
            : statusLower === "rejected"
              ? "volcano"
              : "blue";
        return (
          <Tag color={color}>
            {formatStatusLabel(statusLower, EXECUTIVE_COUNCIL_STATUS_LABELS)}
          </Tag>
        );
      },
    },
    {
      dataIndex: "submissionDate",
      title: "Submission Date",
      filterValueType: "date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      editable: false,
      render: (value) => (value ? formatDateOnly(value) : "-"),
    },
    {
      dataIndex: "joinDate",
      title: "Join Date",
      filterValueType: "date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 130,
      editable: false,
      render: (value) => (value ? formatDateOnly(value) : "-"),
    },
    {
      dataIndex: ["executiveCouncilApprovalDetails", "decisionDate"],
      title: "Executive Council Decision Date",
      filterValueType: "date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 230,
      editable: false,
      render: (value) => (value ? formatDateOnly(value) : "-"),
    },
    {
      dataIndex: "createdAt",
      title: "Created At",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 160,
      editable: false,
      render: (value) => (value ? convertToLocalTime(value) : "-"),
    },
    {
      dataIndex: "updatedAt",
      title: "Updated At",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 160,
      editable: false,
      render: (value) => (value ? convertToLocalTime(value) : "-"),
    },

    // 🔹 Personal Info
    {
      dataIndex: ["personalDetails", "personalInfo", "title"],
      title: "Title",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 100,
      editable: true,
    },
    {
      dataIndex: ["personalDetails", "personalInfo", "forename"],
      title: "Forename",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      editable: true,
    },
    {
      dataIndex: ["personalDetails", "personalInfo", "surname"],
      title: "Surname",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      editable: true,
    },
    {
      dataIndex: ["personalDetails", "personalInfo", "gender"],
      title: "Gender",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 100,
      editable: true,
    },
    {
      dataIndex: ["personalDetails", "personalInfo", "dateOfBirth"],
      title: "Date of Birth",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 140,
      editable: true,
      render: (value) => formatDateOnly(value),
    },
    {
      dataIndex: [
        "personalDetails",
        "personalInfo",
        "countryPrimaryQualification",
      ],
      title: "Country of Qualification",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      editable: true,
    },

    // 🔹 Contact Info
    {
      dataIndex: ["personalDetails", "contactInfo", "preferredAddress"],
      title: "Preferred Address",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 160,
      editable: true,
    },
    {
      dataIndex: ["personalDetails", "contactInfo", "eircode"],
      title: "Eircode",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 100,
      editable: true,
    },
    {
      dataIndex: ["personalDetails", "contactInfo", "buildingOrHouse"],
      title: "Building",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      editable: true,
    },
    {
      dataIndex: ["personalDetails", "contactInfo", "streetOrRoad"],
      title: "Street",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      editable: true,
    },
    {
      dataIndex: ["personalDetails", "contactInfo", "areaOrTown"],
      title: "Area/Town",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      editable: true,
    },
    {
      dataIndex: ["personalDetails", "contactInfo", "countyCityOrPostCode"],
      title: "County/City/PostCode",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 180,
      editable: true,
    },
    {
      dataIndex: ["personalDetails", "contactInfo", "country"],
      title: "Country",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 120,
      editable: true,
    },
    {
      dataIndex: ["personalDetails", "contactInfo", "mobileNumber"],
      title: "Mobile",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      editable: true,
      render: (value) => formatMobileNumber(value),
    },
    {
      dataIndex: ["personalDetails", "contactInfo", "telephoneNumber"],
      title: "Telephone",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      editable: true,
      render: (value) => formatMobileNumber(value),
    },
    {
      dataIndex: ["personalDetails", "contactInfo", "personalEmail"],
      title: "Personal Email",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      editable: true,
    },
    {
      dataIndex: ["personalDetails", "contactInfo", "workEmail"],
      title: "Work Email",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      editable: true,
    },
    {
      dataIndex: ["personalDetails", "contactInfo", "consent"],
      title: "Consent",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 120,
      editable: false,
      render: (value) => (value ? "Yes" : "No"),
    },
    // { dataIndex: ["personalDetails", "contactInfo", "consentEmail"], title: "Consent Email", ellipsis: true, isGride: true, isVisible: true, width: 120, editable: false },

    // 🔹 Processing Info
    {
      dataIndex: ["approvalDetails", "approvedBy"],
      title: "Processed By",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      editable: false,
    },
    {
      dataIndex: ["approvalDetails", "approvedAt"],
      title: "Processed At",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 160,
      editable: false,
      render: (value) => (value ? convertToLocalTime(value) : "-"),
    },
  ],
  members: [
    // 🔹 Top-Level Info
    // {
    // //   dataIndex: "applicationId",
    // //   title: "Application ID",
    // //   ellipsis: true,
    // //   isGride: true,
    // //   isVisible: true,
    // //   width: 220,
    // //   editable: false,
    // // },
    {
      dataIndex: "subscriptionYear",
      title: "Year",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 100,
      editable: false,
    },
    {
      dataIndex: "subscriptionStatus",
      title: "Subscription Status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 120,
      editable: false,
    },

    // 🔹 Dates
    {
      dataIndex: "startDate",
      title: "Start Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 160,
      editable: false,
      render: (value) => formatDateOnly(value),
    },

    {
      dataIndex: "endDate",
      title: "End Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 160,
      editable: false,
      render: (value) => formatDateOnly(value),
    },
    {
      dataIndex: "isCurrent",
      title: "Current",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 100,
      editable: false,
      render: (value) => (value ? "Yes" : "No"),
    },
    {
      dataIndex: "rolloverDate",
      title: "Rollover Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 160,
      editable: false,
      render: (value) => formatDateOnly(value),
    },

    // 🔹 Membership Info
    {
      dataIndex: "membershipMovement",
      title: "Membership Movement",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 180,
      editable: false,
      render: (value) => formatMembershipMovementLabel(value) || "—",
    },
    {
      dataIndex: "paymentType",
      title: "Payment Type",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 180,
      editable: false,
    },
    {
      dataIndex: "paymentFrequency",
      title: "Payment Frequency",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 160,
      editable: false,
    },

    // 🔹 Cancellation
    {
      dataIndex: ["cancellation", "reinstated"],
      title: "Reinstated",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 130,
      editable: false,
      render: (value) => (value ? "Yes" : "No"),
    },

    // 🔹 Year End Processing
    {
      dataIndex: ["yearend", "processed"],
      title: "Year End Processed",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 180,
      editable: false,
      render: (value) => (value ? "Yes" : "No"),
    },

    // 🔹 Audit
    {
      dataIndex: "createdAt",
      title: "Created At",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 160,
      editable: false,
    },
    {
      dataIndex: "updatedAt",
      title: "Updated At",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 160,
      editable: false,
    },
  ],
  // Issue Management grid (/CasesSummary) - real issue-service-backed columns.
  // Replaces the previously stale/dead `Cases` array (leftover regNo/fullName/
  // rank/station/district/division/duty fields from an unrelated old page that
  // CasesSummary.js never actually rendered - see TEMPLATE_IMPLEMENTATION_PLAYBOOK.md).
  Issues: [
    {
      dataIndex: "caseTitle",
      title: "Issue",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 260,
      render: (text, record) => {
        const label = text || record?.internalReferenceNumber || "-";
        const issueId = record?.issueId;
        // "Group issues should be visually visible on the issue list" (requirements doc,
        // Issue summary section) - small badge next to the title when this issue is linked
        // to a group (CasesSummary.js maps the base Issue schema's `groupId` onto the row).
        const groupBadge = record?.groupId ? (
          <Tag
            icon={<TeamOutlined />}
            color="purple"
            title="Linked to a group issue"
            style={{ marginLeft: 6 }}
          >
            Group
          </Tag>
        ) : null;
        if (!issueId) {
          return (
            <>
              {label}
              {groupBadge}
            </>
          );
        }
        return (
          <>
            <Link
              to={{ pathname: "/CasesDetails", search: buildIssueDetailsSearch(issueId) }}
              state={{ issueId, recordName: label }}
              onClick={(e) => e.stopPropagation()}
              style={{ color: "blue", textDecoration: "underline", cursor: "pointer" }}
            >
              {label}
            </Link>
            {groupBadge}
          </>
        );
      },
    },
    {
      // `record.memberName` / `record.memberNames` come from issue-service's server-side
      // name hydration (members[], see CasesSummary.js's row mapper), with CasesSummary.js's
      // profile-service batch lookup as a fallback; the raw linked profileId(s) show only if
      // neither resolved.
      dataIndex: "memberIds",
      title: "Member Name",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      render: (value, record) => {
        if (Array.isArray(record?.memberNames) && record.memberNames.length) {
          return record.memberNames.join(", ");
        }
        if (record?.memberName) return record.memberName;
        return Array.isArray(value) && value.length ? value.join(", ") : "-";
      },
    },
    {
      // Populated by the same profile-service batch-lookup enrichment as Member Name above
      // (membershipNumber) once it resolves; "-" placeholder until then/if unresolved.
      dataIndex: "membershipNo",
      title: "Membership No",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      render: (value) => value || "-",
    },
    {
      dataIndex: "caseFileNumber",
      title: "Case File Number",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 170,
      render: (value) => value || "-",
    },
    {
      dataIndex: "nmbiReference",
      title: "NMBI Reference No",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 170,
      render: (value) => value || "-",
    },
    {
      // Populated by the same profile-service batch-lookup enrichment as Member Name
      // above (professionalDetails.workLocation) once it resolves; "-" placeholder
      // until then/if unresolved (not on the Issue payload directly).
      dataIndex: "location",
      title: "Location",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      render: (value) => value || "-",
    },
    {
      dataIndex: "dateReceived",
      title: "Date Received",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      render: (value) => (value ? formatDateOnly(value) : "-"),
    },
    {
      dataIndex: "criteriaLetterStatus",
      title: "Criteria Letter",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 140,
      render: (value) => formatIssueEnumLabel(value),
    },
    {
      dataIndex: "legislation",
      title: "Legislation",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 140,
      render: (value) => formatIssueEnumLabel(value),
    },
    {
      dataIndex: "issueStatus",
      title: "Case Status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 190,
      render: (status) => {
        if (!status) return "-";
        return (
          <Tag color={getIssueStatusTagColor(status)}>{formatIssueEnumLabel(status)}</Tag>
        );
      },
    },
    {
      dataIndex: "priority",
      title: "Priority",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 110,
      render: (priority) => {
        if (!priority) return "-";
        return (
          <Tag color={getIssuePriorityTagColor(priority)}>{formatIssueEnumLabel(priority)}</Tag>
        );
      },
    },
    {
      // The assigned user (owner.userId), name hydrated by issue-service - filtered by the
      // "Assigned To" chip (filterUtils.js maps it to ownerName).
      dataIndex: "ownerName",
      title: "Owner",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 170,
      render: (value) => value || "Unassigned",
    },
    {
      // owner.team (Complaints / FTP / IR / Data Protection) - this column was titled
      // "Owner" before the user-level Owner column above existed.
      dataIndex: "ownerTeam",
      title: "Team",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      render: (value) => (value ? formatIssueEnumLabel(value) : "Unassigned"),
    },
    {
      dataIndex: "createdBy",
      title: "Created By",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 170,
      render: (value) => value || "-",
    },
  ],
  Claims: [
    {
      dataIndex: "regNo",
      title: "Membership No",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      editable: true,
    },
    {
      dataIndex: "fullName",
      title: "Full Name",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
    },
    {
      dataIndex: "claimNo",
      title: "Claim No",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "claimType",
      title: "ClaimType",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "startDate",
      title: "Start Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "endDate",
      title: "End Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "noOfDays_used",
      title: "No Of Days_used",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 120,
    },
    {
      dataIndex: "description",
      title: "Description",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
    },
  ],
  Transfer: [
    {
      dataIndex: ["profileId", "membershipNumber"],
      title: "Membership No",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      editable: true,
    },
    {
      dataIndex: ["profileId", "personalInfo", "forename"],
      title: "Forename",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      editable: true,
    },
    {
      dataIndex: ["profileId", "personalInfo", "surname"],
      title: "Surname",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      editable: true,
    },
    {
      dataIndex: "currentWorkLocationName",
      title: "Current Work Location",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
    },
    {
      dataIndex: "requestedWorkLocationName",
      title: "Requested Work Location",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
    },
    {
      dataIndex: "reason",
      title: "Transfer Reason",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
    },
    {
      dataIndex: "requestDate",
      title: "Transfer Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "status",
      title: "Approval Status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "address",
      title: "Address",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
    },
  ],
  Correspondence: [
    {
      dataIndex: "correspondenceID",
      title: "Correspondence ID",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "regNo",
      title: "Membership No",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "forename",
      title: "Forename",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "surname",
      title: "Surname",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "methodOfContact",
      title: "Method of Contact",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "dateOfContact",
      title: "Date of Contact",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "duration",
      title: "Duration",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "details",
      title: "Details",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 400,
    },
    {
      dataIndex: "followUpNeeded",
      title: "Follow-up Needed",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "followUpDate",
      title: "Follow-up Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "status",
      title: "Status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "nextStep",
      title: "Next Step",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
    },
  ],
  CorrespondencesSummary: [
    {
      dataIndex: "correspondenceID",
      title: "Correspondence ID",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "regNo",
      title: "Membership No",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "forename",
      title: "Forename",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "surname",
      title: "Surname",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "methodOfContact",
      title: "Method of Contact",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "dateOfContact",
      title: "Date of Contact",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "duration",
      title: "Duration",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "details",
      title: "Details",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 400,
    },
    {
      dataIndex: "followUpNeeded",
      title: "Follow-up Needed",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "followUpDate",
      title: "Follow-up Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "status",
      title: "Status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "nextStep",
      title: "Next Step",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
    },
  ],
  Sms: [
    {
      dataIndex: "correspondenceID",
      title: "Correspondence ID",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "regNo",
      title: "Membership No",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "forename",
      title: "Forename",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "surname",
      title: "Surname",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "methodOfContact",
      title: "Method of Contact",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "dateOfContact",
      title: "Date of Contact",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "duration",
      title: "Duration",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "details",
      title: "Details",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 400,
    },
    {
      dataIndex: "followUpNeeded",
      title: "Follow-up Needed",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "followUpDate",
      title: "Follow-up Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "status",
      title: "Status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "nextStep",
      title: "Next Step",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
    },
  ],
  Emails: [
    {
      dataIndex: "correspondenceID",
      title: "Correspondence ID",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "regNo",
      title: "Membership No",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "forename",
      title: "Forename",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "surname",
      title: "Surname",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "methodOfContact",
      title: "Method of Contact",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "dateOfContact",
      title: "Date of Contact",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "duration",
      title: "Duration",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "details",
      title: "Details",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 400,
    },
    {
      dataIndex: "followUpNeeded",
      title: "Follow-up Needed",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "followUpDate",
      title: "Follow-up Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "status",
      title: "Status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "nextStep",
      title: "Next Step",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
    },
  ],
  Notes: [
    {
      dataIndex: "correspondenceID",
      title: "Correspondence ID",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "regNo",
      title: "Membership No",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "forename",
      title: "Forename",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "surname",
      title: "Surname",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "methodOfContact",
      title: "Method of Contact",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "dateOfContact",
      title: "Date of Contact",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "duration",
      title: "Duration",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "details",
      title: "Details",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 400,
    },
    {
      dataIndex: "followUpNeeded",
      title: "Follow-up Needed",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "followUpDate",
      title: "Follow-up Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "status",
      title: "Status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "nextStep",
      title: "Next Step",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
    },
  ],
  Roster: [
    {
      dataIndex: "RosterID",
      title: "Roster ID",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "regNo",
      title: "Membership No",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "fullName",
      title: "Full Name",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "forename",
      title: "Forename",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "surname",
      title: "Surname",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "StartDate",
      title: "StartDate",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "EndDate",
      title: "End Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "Heading",
      title: "Details",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "Heading",
      title: "Details",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 400,
    },
  ],
  Reminders: [
    {
      dataIndex: "batchName",
      title: "Batch Name",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "batchDate",
      title: "Batch Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "batchStatus",
      title: "Batch Status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "createdAt",
      title: "Created At",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "createdBy",
      title: "Created By",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "Count",
      title: "Count",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 100,
    },
    {
      title: "Action",
      dataIndex: "action",
      width: 120,
      render: (_, record) => (
        <div className="action-buttons">
          <button>Approve</button>
          <button>Reject</button>
        </div>
      ),
    },
  ],
  Cancallation: [
    {
      dataIndex: "batchName",
      title: "Batch Name",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "batchDate",
      title: "Batch Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "batchStatus",
      title: "Batch Status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "createdAt",
      title: "Created At",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "createdBy",
      title: "Created By",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "Count",
      title: "Count",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 100,
    },
  ],
  CornGrideSummary: [
    {
      dataIndex: "batchName",
      title: "Batch Name",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "batchDate",
      title: "Batch Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "batchStatus",
      title: "Batch Status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "createdAt",
      title: "Created At",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "createdBy",
      title: "Created By",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "Count",
      title: "Count",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 100,
    },
  ],
  NewGraduate: [
    {
      dataIndex: "name",
      title: "Batch Name",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "date",
      title: "Batch Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 160,
    },
    {
      dataIndex: "batchStatus",
      title: "Batch Status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "createdAt",
      title: "Created At",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "createdBy",
      title: "Created By",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "updatedAt",
      title: "updated At",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "Count",
      title: "Count",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 100,
    },
  ],
  DirectDebitSummary: [
    {
      dataIndex: "runNo",
      title: "Run No",
      key: "runNo",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 220,
    },
    {
      dataIndex: "runType",
      title: "Type",
      key: "runType",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 120,
    },
    {
      dataIndex: "collectionDate",
      title: "Collection date",
      key: "collectionDate",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 160,
    },
    {
      dataIndex: "status",
      title: "Status",
      key: "status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: ["totals", "includedCount"],
      title: "Included",
      key: "included",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 100,
    },
    {
      dataIndex: ["totals", "includedAmountEur"],
      title: "Amount EUR",
      key: "amount",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 120,
    },
    {
      dataIndex: "createdAt",
      title: "Created At",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
  ],
  CornMarketRewards: [
    {
      dataIndex: "name",
      title: "Batch Name",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "date",
      title: "Batch Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "batchStatus",
      title: "Batch Status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "createdAt",
      title: "Created At",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "createdBy",
      title: "Created By",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "Count",
      title: "Count",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 100,
    },
  ],
  RecruitAFriend: [
    {
      dataIndex: "name",
      title: "Batch Name",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "date",
      title: "Batch Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "batchStatus",
      title: "Batch Status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "createdAt",
      title: "Created At",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "createdBy",
      title: "Created By",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
  ],
  Events: [
    {
      dataIndex: "eventName",
      title: "Event Name",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 220,
      render: (text, record) => {
        const name = text ?? record?.eventName ?? "";
        const eventId = record?.eventId;
        if (!eventId) return name || "-";
        return (
          <Link
            to={{ pathname: "/EventDetails", search: buildEventDetailsSearch(eventId) }}
            state={{ recordName: name }}
            onClick={(e) => e.stopPropagation()}
            style={{
              color: "blue",
              textDecoration: "underline",
              cursor: "pointer",
            }}
          >
            {name}
          </Link>
        );
      },
    },
    {
      dataIndex: "status",
      title: "Status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 140,
      render: (status) => {
        if (!status) return "-";
        const statusLower = String(status).toLowerCase();
        let color = "default";
        if (statusLower === "draft") color = "gold";
        else if (statusLower === "published") color = "green";
        else if (statusLower === "completed") color = "blue";
        else if (statusLower === "cancelled" || statusLower === "canceled")
          color = "red";
        return <Tag color={color}>{status}</Tag>;
      },
    },
    {
      dataIndex: "eventCategory",
      title: "Category",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "eventType",
      title: "Event Type",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "venue",
      title: "Venue",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 180,
    },
    {
      dataIndex: "startDate",
      title: "Start Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 130,
      render: (value) => (value ? formatDateOnly(value) : "-"),
    },
    {
      dataIndex: "endDate",
      title: "End Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 130,
      render: (value) => (value ? formatDateOnly(value) : "-"),
    },
    {
      dataIndex: "memberPrice",
      title: "Member Price",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 130,
      render: (value) => (value != null ? formatCurrency(value) : "-"),
    },
    {
      dataIndex: "nonMemberPrice",
      title: "Non-Member Price",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      render: (value) => (value != null ? formatCurrency(value) : "-"),
    },
    {
      dataIndex: "createdBy",
      title: "Created By",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 190,
    },
    {
      dataIndex: "createdAt",
      title: "Created At",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 140,
      render: (value) => formatDateOnly(value),
    },
    {
      dataIndex: "updatedBy",
      title: "Updated By",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 190,
    },
    {
      dataIndex: "_actions",
      title: "Actions",
      key: "actions",
      isGride: true,
      isVisible: true,
      width: 90,
      render: (_, record) => (
        <Dropdown
          menu={{
            items: [
              {
                key: "Edit",
                label: "Edit",
                onClick: () => callEventsEdit(record),
              },
              {
                key: "Clone",
                label: "Clone",
                onClick: () => callEventsClone(record),
              },
              {
                key: "Delete",
                label: "Delete",
                danger: true,
                disabled: !isEventsDeletable(record),
                onClick: () => callEventsDelete(record),
              },
            ],
          }}
          trigger={["click"]}
          placement="bottomRight"
        >
          <Button
            type="text"
            icon={<MoreOutlined style={{ fontSize: "20px" }} />}
            onClick={(e) => e.stopPropagation()}
          />
        </Dropdown>
      ),
    },
  ],
  Batches: [
    {
      dataIndex: "batchName",
      title: "Batch Name",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "batchDate",
      title: "Batch Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "batchStatus",
      title: "Batch Status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "PaymentType",
      title: "Payment Type",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "createdAt",
      title: "Created At",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "createdBy",
      title: "Created By",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
  ],
  Attendees: [
    {
      dataIndex: "eventType",
      title: "Event Type",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "eventCategory",
      title: "Event Category",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "eventName",
      title: "Event",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 210,
    },
    {
      dataIndex: "eventDate",
      title: "Event Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 140,
      filterValueType: "date",
      render: (value) => formatDateOnly(value),
    },
    {
      // Matches Registration.status in events-service: pending, confirmed,
      // cancelled, attended, no-show.
      dataIndex: "status",
      title: "Registration Status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 170,
      render: (status, record) => {
        if (!status) return "-";
        const statusLower = String(status).toLowerCase();
        let color = "default";
        if (statusLower === "confirmed" || statusLower === "attended") color = "green";
        else if (statusLower === "pending") color = "orange";
        else if (statusLower === "cancelled" || statusLower === "no-show") color = "red";
        return (
          <Space size={4}>
            <Tag
              color={color}
              style={{ cursor: "pointer" }}
              onClick={() => callAttendeesOpenRegistration(record)}
            >
              {status}
            </Tag>
            {record.approvalStatus === "pending_review" &&
              (record.duplicateReviewStatus === "POTENTIAL_MATCH" ? (
                <Tag
                  icon={<WarningOutlined />}
                  color="red"
                  style={{ cursor: "pointer" }}
                  onClick={() => callAttendeesOpenRegistration(record)}
                >
                  Possible Duplicate
                </Tag>
              ) : (
                <Tag
                  color="orange"
                  style={{ cursor: "pointer" }}
                  onClick={() => callAttendeesOpenRegistration(record)}
                >
                  Needs Review
                </Tag>
              ))}
          </Space>
        );
      },
    },
    {
      // Registration.amount is stored in cents (events-service) - convert to
      // euros for display, matching every other cent-stored money column.
      dataIndex: "totalFee",
      title: "Total Fee",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 130,
      render: (value) => formatCurrency(Number(value || 0) / 100),
    },
    {
      // Matches Registration.paymentStatus in events-service: pending,
      // succeeded, failed, waived, manual.
      dataIndex: "paymentStatus",
      title: "Payment Status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      render: (status) => {
        if (!status) return "-";
        const statusLower = String(status).toLowerCase();
        let color = "default";
        if (statusLower === "succeeded" || statusLower === "waived" || statusLower === "manual")
          color = "green";
        else if (statusLower === "pending") color = "orange";
        else if (statusLower === "failed") color = "red";
        return <Tag color={color}>{status}</Tag>;
      },
    },
    {
      dataIndex: "attendeeName",
      title: "Attendee Name",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 180,
      render: (name, record) =>
        record.profileId ? (
          <Link
            to={{ pathname: "/Details", search: buildDetailsSearch(record.profileId) }}
            style={{ color: "blue", textDecoration: "underline", cursor: "pointer" }}
          >
            {name}
          </Link>
        ) : (
          name
        ),
    },
    {
      dataIndex: "email",
      title: "Email",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 210,
    },
    {
      dataIndex: "mobileNumber",
      title: "Mobile Number",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 160,
    },
    {
      dataIndex: "fullAddress",
      title: "Full Address",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 260,
    },
    {
      dataIndex: "workLocation",
      title: "Work Location",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 180,
    },
    {
      dataIndex: "grade",
      title: "Grade",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 160,
    },
    {
      dataIndex: "membershipNo",
      title: "Membership No",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
  ],
  Popout: [
    {
      dataIndex: "code",
      title: "Code",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "lookupname",
      title: "Work Location",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "DisplayName",
      title: "Display Name",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "Parentlookup",
      title: "Branch",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
  ],

  BatchMemberSummary: [
    {
      title: "First name",
      dataIndex: "First name",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
      render: (_, record) =>
        `${record["First name"] || ""} ${record["Last name"] || ""}`.trim(),
    },
    {
      dataIndex: "First name",
      title: "Last name",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "Membership No",
      title: "Membership No",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "Value for Periods Selected",
      title: "Value for Periods Selected",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "Arrears",
      title: "Arrears",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "Comments",
      title: "Comments",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 150,
    },
    {
      dataIndex: "Advance",
      title: "Advance",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 100,
    },
    {
      dataIndex: "Total Amount",
      title: "Total Amount",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 100,
    },
  ],
  Members: [
    {
      dataIndex: ["personalDetails", "membershipNo"],
      title: "Membership No",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      editable: false,
    },
    {
      dataIndex: ["personalDetails", "fullName"],
      title: "Full Name",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      editable: false,
    },
    {
      dataIndex: "membershipCategory",
      title: "Membership Category",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      editable: false,
    },
    {
      dataIndex: "subscriptionStatus",
      title: "Membership Status",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      editable: false,
    },
    {
      dataIndex: ["user", "userEmail"],
      title: "Email",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      editable: false,
    },
    {
      dataIndex: ["personalDetails", "mobileNo"],
      title: "Mobile No",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      editable: false,
      render: (value) => formatMobileNumber(value),
    },
    {
      dataIndex: ["professionalDetails", "workLocation"],
      title: "Work Location",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      editable: false,
    },
    {
      dataIndex: ["professionalDetails", "branch"],
      title: "branch",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      editable: false,
    },
    {
      dataIndex: ["professionalDetails", "region"],
      title: "Region",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      editable: false,
    },
    {
      dataIndex: ["professionalDetails", "grade"],
      title: "Grade",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      editable: false,
    },
    {
      dataIndex: ["professionalDetails", "primarySection"],
      title: "Section (Primary)",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      editable: false,
    },
    {
      dataIndex: ["professionalDetails", "secondarySection"],
      title: "Secondary Section",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      editable: false,
    },
    {
      dataIndex: "startDate",
      title: "Joining Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      editable: false,
      render: (value) => formatDateOnly(value),
    },
    {
      dataIndex: "endDate",
      title: "Expiry Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      editable: false,
      render: (value) => formatDateOnly(value),
    },
    {
      dataIndex: ["financialDetails", "lastPaymentAmount"],
      title: "Last Payment Amount",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      editable: false,
      align: "right",
      render: (value) => formatCurrency(Number(value) || 0),
    },
    {
      dataIndex: ["financialDetails", "lastPaymentDate"],
      title: "Last Payment Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      editable: false,
      render: (value) => formatDateOnly(value),
    },
    {
      dataIndex: ["financialDetails", "membershipFee"],
      title: "Membership Fee",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      editable: false,
      align: "right",
      render: (value) => formatCurrency(Number(value) || 0),
    },
    {
      dataIndex: ["financialDetails", "outstandingBalance"],
      title: "Outstanding Balance",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      editable: false,
      align: "right",
      render: (value) => (
        <span style={{ color: getOutstandingBalanceColor(value), fontWeight: 600 }}>
          {formatOutstandingBalanceLikeHeader(value)}
        </span>
      ),
    },
    {
      dataIndex: "reminderNo",
      title: "Reminder No",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      editable: false,
    },
    {
      dataIndex: "reminderDate",
      title: "Reminder Date",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      editable: false,
      render: (value) => formatDateOnly(value),
    },
    {
      dataIndex: "CancellationFlag",
      title: "Cancellation Flag",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 200,
      editable: false,
    },
    {
      dataIndex: "createdAt",
      title: "Created At",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 160,
      editable: false,
    },
    {
      dataIndex: "updatedAt",
      title: "Updated At",
      ellipsis: true,
      isGride: true,
      isVisible: true,
      width: 160,
      editable: false,
    },
  ],
};

// EventsDashboard (KPI/chart page) filters independently from EventsSummary's
// grid but uses the identical column/dataIndex shape so date/numeric/string
// filter-type detection and label-to-key mapping stay consistent.
staticColumns.EventsDashboard = staticColumns.Events;

// Same pattern for the Issues dashboard (/IssuesManagementDashboard) - its own
// FilterContext screen key ("IssuesDashboard", see FilterContext.js), but reuses
// the Issues grid's column/dataIndex shape rather than duplicating column defs.
staticColumns.IssuesDashboard = staticColumns.Issues;

// Each of the other 5 CasesSummary.js routes (Closed, Complaints, Fitness to Practice,
// Industrial Relations, Data Protection) now has its own independent Save-View template/
// FilterContext screen key too (see FilterContext.js / gridTemplateRoutes.js), but they all
// render the same underlying Issue document shape, so they reuse this same column/dataIndex
// set rather than duplicating it 5 more times.
staticColumns.IssuesClosed = staticColumns.Issues;
staticColumns.Complaints = staticColumns.Issues;
staticColumns.FitnessToPractice = staticColumns.Issues;
staticColumns.IndustrialRelations = staticColumns.Issues;
staticColumns.DataProtection = staticColumns.Issues;

const staticSearchFilters = {
  Reconciliation: [
    {
      titleColumn: "Bank ref",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Member",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Clearing",
      isSearch: true,
      isCheck: true,
      comp: "=",
      lookups: {
        all: false,
        "1210": false,
        "1220": false,
        "1230": false,
        "1240": false,
        "1250": false,
      },
    },
    {
      titleColumn: "Status",
      isSearch: true,
      isCheck: true,
      comp: "=",
      lookups: {
        unmatched: false,
        auto_matched: false,
        manual_matched: false,
        suspense: false,
        settled: false,
      },
    },
    {
      titleColumn: "Confidence",
      isSearch: true,
      isCheck: true,
      comp: "=",
      lookups: {
        high: false,
        medium: false,
        low: false,
        none: false,
      },
    },
    {
      titleColumn: "Suggested action",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
  ],
  "Journal adjustments": [
    {
      titleColumn: "Adjustment reference",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Status",
      isSearch: true,
      isCheck: true,
      comp: "=",
      lookups: {
        Draft: false,
        Approved: false,
        Cancelled: false,
      },
    },
    {
      titleColumn: "Debit",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Credit",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Member",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Reason",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
  ],
  "General ledger": [
    {
      titleColumn: "Member",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Tx type",
      isSearch: true,
      isCheck: true,
      comp: "=",
      lookups: {
        Invoice: false,
        Receipt: false,
        "Credit Note": false,
        Refund: false,
        Adjustment: false,
        Claim: false,
        "Online payment": false,
        "Fee Adjustment": false,
        "Fee Increase": false,
        "Fee Decrease": false,
        WriteOff: false,
        "Write-off": false,
      },
    },
    {
      titleColumn: "Doc ref",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Memo",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
  ],
  "Credit notes": [
    {
      titleColumn: "CN ref",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Invoice",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Member",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Status",
      isSearch: true,
      isCheck: true,
      comp: "=",
      lookups: {
        Draft: false,
        Approved: false,
        Cancelled: false,
        Posted: false,
      },
    },
    {
      titleColumn: "Effective",
      isSearch: false,
      isCheck: false,
      lookups: {},
    },
    {
      titleColumn: "Reason",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
  ],
  onlinePayment: [
    {
      titleColumn: "Member ID",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Full Name",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Email",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Phone",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    { titleColumn: "Join Date", isSearch: false, isCheck: false, lookups: {} },
    {
      titleColumn: "Membership Category",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Membership Status",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Renewal Date",
      isSearch: false,
      isCheck: false,
      lookups: {},
    },
    {
      titleColumn: "Transaction ID",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Paid Amount",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Payment Date",
      isSearch: false,
      isCheck: false,
      lookups: {},
    },
    {
      titleColumn: "Payment Method",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Payment Status",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Billing Cycle",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
  ],
  Profile: [
    {
      titleColumn: "Membership No",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Full Name",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Email",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Mobile No",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Date of Birth",
      isSearch: false,
      isCheck: false,
      lookups: {},
    },
    {
      titleColumn: "Gender",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    { titleColumn: "Address", isSearch: false, isCheck: false, lookups: {} },
    {
      titleColumn: "NaTA",
      isSearch: false,
      isCheck: true,
      lookups: { "Not at this Adress": false },
    },
    {
      titleColumn: "Membership Category",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Work Location",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Branch",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Region",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Grade",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Section (Primary)",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Retired Date",
      isSearch: false,
      isCheck: false,
      lookups: {},
    },
    {
      titleColumn: "Pension Number",
      isSearch: false,
      isCheck: false,
      lookups: {},
    },
    {
      titleColumn: "Payroll No",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "NMBI No",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Speciality",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Another Union Member",
      isSearch: false,
      isCheck: true,
      lookups: { "Another Union Member": false },
    },
    {
      titleColumn: "Consent",
      isSearch: false,
      isCheck: true,
      lookups: { Consent: false },
    },
    {
      titleColumn: "Income Protection",
      isSearch: false,
      isCheck: true,
      lookups: { "Income Protection": false },
    },
    {
      titleColumn: "INMO Rewards",
      isSearch: false,
      isCheck: true,
      lookups: { "INMO Rewards": false },
    },
    {
      titleColumn: "Partner Consent",
      isSearch: false,
      isCheck: true,
      lookups: { "Partner Consent": false },
    },
  ],
  // Search-filter definitions for the Issues grid (/CasesSummary). Replaces the
  // previously stale/dead `Cases` array (Grade/Duty/Region/District/Station/...
  // leftovers from an unrelated old page - see TEMPLATE_IMPLEMENTATION_PLAYBOOK.md).
  Issues: [
    {
      titleColumn: "Priority",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Issue Type",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Case Status",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Team",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Assigned To",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Created By",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
  ],
  Claims: [
    {
      titleColumn: "Grade",
      isSearch: true,
      isCheck: false,
      lookups: { "All Ranks": false, "0001": false, "0021": false },
      comp: "!=",
    },
    {
      titleColumn: "Duty",
      isSearch: true,
      comp: "!=",
      isCheck: false,
      lookups: { "All Duties": false, Sargent: false, Garda: false },
    },
    {
      titleColumn: "Division",
      isSearch: true,
      isCheck: false,
      lookups: {
        "All Divisions": false,
        Northland: false,
        Southland: false,
        Eastland: false,
      },
    },
    {
      titleColumn: "District",
      isSearch: true,
      isCheck: false,
      lookups: { "All District": false },
    },
    {
      titleColumn: "Station",
      isSearch: true,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Station ID",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Pensioner",
      isSearch: false,
      isCheck: false,
      lookups: { Pensioner: false },
    },
    {
      titleColumn: "Date Of Birth",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Retired",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Aged 65",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Of Death",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Station Phone",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Distric Rep",
      isSearch: false,
      isCheck: false,
      lookups: { "Distric Rep": false },
    },
    {
      titleColumn: "Division Rep",
      isSearch: false,
      isCheck: false,
      lookups: { "Division Rep": false },
    },
    {
      titleColumn: "Pension No",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    // {
    //   titleColumn: "GRA Member",
    //   isSearch: false,
    //   isCheck: false,
    //   lookups: { Male: false, Female: false, Other: false },
    // },
    {
      titleColumn: "Date Joined",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Left",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Associate Member",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Address",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Status",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Updated",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
  ],
  Correspondence: [
    {
      titleColumn: "Grade",
      isSearch: true,
      isCheck: false,
      lookups: { "All Ranks": false, "0001": false, "0021": false },
      comp: "!=",
    },
    {
      titleColumn: "Duty",
      isSearch: true,
      comp: "!=",
      isCheck: false,
      lookups: { "All Duties": false, Sargent: false, Garda: false },
    },
    {
      titleColumn: "Division",
      isSearch: true,
      isCheck: false,
      lookups: {
        "All Divisions": false,
        Northland: false,
        Southland: false,
        Eastland: false,
      },
    },
    {
      titleColumn: "District",
      isSearch: true,
      isCheck: false,
      lookups: { "All District": false },
    },
    {
      titleColumn: "Station",
      isSearch: true,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Station ID",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Pensioner",
      isSearch: false,
      isCheck: false,
      lookups: { Pensioner: false },
    },
    {
      titleColumn: "Date Of Birth",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Retired",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Aged 65",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Of Death",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Station Phone",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Distric Rep",
      isSearch: false,
      isCheck: false,
      lookups: { "Distric Rep": false },
    },
    {
      titleColumn: "Division Rep",
      isSearch: false,
      isCheck: false,
      lookups: { "Division Rep": false },
    },
    {
      titleColumn: "Pension No",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    // {
    //   titleColumn: "GRA Member",
    //   isSearch: false,
    //   isCheck: false,
    //   lookups: { Male: false, Female: false, Other: false },
    // },
    {
      titleColumn: "Date Joined",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Left",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Associate Member",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Address",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Status",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Updated",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
  ],
  Emails: [
    {
      titleColumn: "Grade",
      isSearch: true,
      isCheck: false,
      lookups: { "All Ranks": false, "0001": false, "0021": false },
      comp: "!=",
    },
    {
      titleColumn: "Duty",
      isSearch: true,
      comp: "!=",
      isCheck: false,
      lookups: { "All Duties": false, Sargent: false, Garda: false },
    },
    {
      titleColumn: "Division",
      isSearch: true,
      isCheck: false,
      lookups: {
        "All Divisions": false,
        Northland: false,
        Southland: false,
        Eastland: false,
      },
    },
    {
      titleColumn: "District",
      isSearch: true,
      isCheck: false,
      lookups: { "All District": false },
    },
    {
      titleColumn: "Station",
      isSearch: true,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Station ID",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Pensioner",
      isSearch: false,
      isCheck: false,
      lookups: { Pensioner: false },
    },
    {
      titleColumn: "Date Of Birth",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Retired",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Aged 65",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Of Death",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Station Phone",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Distric Rep",
      isSearch: false,
      isCheck: false,
      lookups: { "Distric Rep": false },
    },
    {
      titleColumn: "Division Rep",
      isSearch: false,
      isCheck: false,
      lookups: { "Division Rep": false },
    },
    {
      titleColumn: "Pension No",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    // {
    //   titleColumn: "GRA Member",
    //   isSearch: false,
    //   isCheck: false,
    //   lookups: { Male: false, Female: false, Other: false },
    // },
    {
      titleColumn: "Date Joined",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Left",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Associate Member",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Address",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Status",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Updated",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
  ],
  Notes: [
    {
      titleColumn: "Grade",
      isSearch: true,
      isCheck: false,
      lookups: { "All Ranks": false, "0001": false, "0021": false },
      comp: "!=",
    },
    {
      titleColumn: "Duty",
      isSearch: true,
      comp: "!=",
      isCheck: false,
      lookups: { "All Duties": false, Sargent: false, Garda: false },
    },
    {
      titleColumn: "Division",
      isSearch: true,
      isCheck: false,
      lookups: {
        "All Divisions": false,
        Northland: false,
        Southland: false,
        Eastland: false,
      },
    },
    {
      titleColumn: "District",
      isSearch: true,
      isCheck: false,
      lookups: { "All District": false },
    },
    {
      titleColumn: "Station",
      isSearch: true,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Station ID",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Pensioner",
      isSearch: false,
      isCheck: false,
      lookups: { Pensioner: false },
    },
    {
      titleColumn: "Date Of Birth",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Retired",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Aged 65",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Of Death",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Station Phone",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Distric Rep",
      isSearch: false,
      isCheck: false,
      lookups: { "Distric Rep": false },
    },
    {
      titleColumn: "Division Rep",
      isSearch: false,
      isCheck: false,
      lookups: { "Division Rep": false },
    },
    {
      titleColumn: "Pension No",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    // {
    //   titleColumn: "GRA Member",
    //   isSearch: false,
    //   isCheck: false,
    //   lookups: { Male: false, Female: false, Other: false },
    // },
    {
      titleColumn: "Date Joined",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Left",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Associate Member",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Address",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Status",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Updated",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
  ],
  Sms: [
    {
      titleColumn: "Grade",
      isSearch: true,
      isCheck: false,
      lookups: { "All Ranks": false, "0001": false, "0021": false },
      comp: "!=",
    },
    {
      titleColumn: "Duty",
      isSearch: true,
      comp: "!=",
      isCheck: false,
      lookups: { "All Duties": false, Sargent: false, Garda: false },
    },
    {
      titleColumn: "Division",
      isSearch: true,
      isCheck: false,
      lookups: {
        "All Divisions": false,
        Northland: false,
        Southland: false,
        Eastland: false,
      },
    },
    {
      titleColumn: "District",
      isSearch: true,
      isCheck: false,
      lookups: { "All District": false },
    },
    {
      titleColumn: "Station",
      isSearch: true,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Station ID",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Pensioner",
      isSearch: false,
      isCheck: false,
      lookups: { Pensioner: false },
    },
    {
      titleColumn: "Date Of Birth",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Retired",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Aged 65",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Of Death",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Station Phone",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Distric Rep",
      isSearch: false,
      isCheck: false,
      lookups: { "Distric Rep": false },
    },
    {
      titleColumn: "Division Rep",
      isSearch: false,
      isCheck: false,
      lookups: { "Division Rep": false },
    },
    {
      titleColumn: "Pension No",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    // {
    //   titleColumn: "GRA Member",
    //   isSearch: false,
    //   isCheck: false,
    //   lookups: { Male: false, Female: false, Other: false },
    // },
    {
      titleColumn: "Date Joined",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Left",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Associate Member",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Address",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Status",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Updated",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
  ],
  Transfer: [
    {
      titleColumn: "Grade",
      isSearch: true,
      isCheck: false,
      lookups: { "All Ranks": false, "0001": false, "0021": false },
      comp: "!=",
    },
    {
      titleColumn: "Duty",
      isSearch: true,
      comp: "!=",
      isCheck: false,
      lookups: { "All Duties": false, Sargent: false, Garda: false },
    },
    {
      titleColumn: "Division",
      isSearch: true,
      isCheck: false,
      lookups: {
        "All Divisions": false,
        Northland: false,
        Southland: false,
        Eastland: false,
      },
    },
    {
      titleColumn: "District",
      isSearch: true,
      isCheck: false,
      lookups: { "All District": false },
    },
    {
      titleColumn: "Station",
      isSearch: true,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Station ID",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Pensioner",
      isSearch: false,
      isCheck: false,
      lookups: { Pensioner: false },
    },
    {
      titleColumn: "Date Of Birth",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Retired",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Aged 65",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Of Death",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Station Phone",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Distric Rep",
      isSearch: false,
      isCheck: false,
      lookups: { "Distric Rep": false },
    },
    {
      titleColumn: "Division Rep",
      isSearch: false,
      isCheck: false,
      lookups: { "Division Rep": false },
    },
    {
      titleColumn: "Pension No",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    // {
    //   titleColumn: "GRA Member",
    //   isSearch: false,
    //   isCheck: false,
    //   lookups: { Male: false, Female: false, Other: false },
    // },
    {
      titleColumn: "Date Joined",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Left",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Associate Member",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Address",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Status",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Updated",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
  ],
  Roster: [
    {
      titleColumn: "Grade",
      isSearch: true,
      isCheck: false,
      lookups: { "All Ranks": false, "0001": false, "0021": false },
      comp: "!=",
    },
    {
      titleColumn: "Duty",
      isSearch: true,
      comp: "!=",
      isCheck: false,
      lookups: { "All Duties": false, Sargent: false, Garda: false },
    },
    {
      titleColumn: "Division",
      isSearch: true,
      isCheck: false,
      lookups: {
        "All Divisions": false,
        Northland: false,
        Southland: false,
        Eastland: false,
      },
    },
    {
      titleColumn: "District",
      isSearch: true,
      isCheck: false,
      lookups: { "All District": false },
    },
    {
      titleColumn: "Station",
      isSearch: true,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Station ID",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Pensioner",
      isSearch: false,
      isCheck: false,
      lookups: { Pensioner: false },
    },
    {
      titleColumn: "Date Of Birth",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Retired",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Aged 65",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Of Death",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Station Phone",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Distric Rep",
      isSearch: false,
      isCheck: false,
      lookups: { "Distric Rep": false },
    },
    {
      titleColumn: "Division Rep",
      isSearch: false,
      isCheck: false,
      lookups: { "Division Rep": false },
    },
    {
      titleColumn: "Pension No",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    // {
    //   titleColumn: "GRA Member",
    //   isSearch: false,
    //   isCheck: false,
    //   lookups: { Male: false, Female: false, Other: false },
    // },
    {
      titleColumn: "Date Joined",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Left",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Associate Member",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Address",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Status",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Updated",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
  ],
  Applications: [
    {
      titleColumn: "Grade",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Work Location",
      isSearch: true,
      comp: "!=",
      isCheck: false,
      lookups: {},
    },
    {
      titleColumn: "Region",
      isSearch: true,
      comp: "!=",
      isCheck: false,
      lookups: {},
    },
    {
      titleColumn: "District",
      isSearch: true,
      isCheck: false,
      lookups: { "All District": false },
    },
    {
      titleColumn: "Station",
      isSearch: true,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Station ID",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Pensioner",
      isSearch: false,
      isCheck: false,
      lookups: { Pensioner: false },
    },
    {
      titleColumn: "Date Of Birth",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Retired",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Aged 65",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Of Death",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Station Phone",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Distric Rep",
      isSearch: false,
      isCheck: false,
      lookups: { "Distric Rep": false },
    },
    {
      titleColumn: "Division Rep",
      isSearch: false,
      isCheck: false,
      lookups: { "Division Rep": false },
    },
    {
      titleColumn: "Pension No",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    // {
    //   titleColumn: "GRA Member",
    //   isSearch: false,
    //   isCheck: false,
    //   lookups: { Male: false, Female: false, Other: false },
    // },
    {
      titleColumn: "Date Joined",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Left",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Associate Member",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Address",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Status",
      isSearch: true,
      isCheck: false,
      lookups: {
        submitted: false,
        approved: false,
        rejected: false,
        "in-progress": true,
      },
    },
    {
      titleColumn: "Updated",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
  ],
  Attendees: [
    {
      titleColumn: "Attendee ID",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Attendee Name",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Email",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Mobile Number",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Full Address",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Work Location",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Grade",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Membership No",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Event",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Event Type",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Date",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Total Fee",
      isSearch: false,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Payment Status",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Registration Status",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
  ],
  Events: [
    {
      titleColumn: "Event ID",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Event Name",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Event Type",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Created By",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Created At",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Status",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
  ],
  ChangCateSumm: [
    {
      titleColumn: "Grade",
      isSearch: true,
      isCheck: false,
      comp: "!=",
      lookups: {},
    },
    {
      titleColumn: "Duty",
      isSearch: true,
      comp: "!=",
      isCheck: false,
      lookups: {},
    },
    {
      titleColumn: "Division",
      isSearch: true,
      comp: "!=",
      isCheck: false,
      lookups: {},
    },
    {
      titleColumn: "District",
      isSearch: true,
      isCheck: false,
      lookups: { "All District": false },
    },
    {
      titleColumn: "Station",
      isSearch: true,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Station ID",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Pensioner",
      isSearch: false,
      isCheck: false,
      lookups: { Pensioner: false },
    },
    {
      titleColumn: "Date Of Birth",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Retired",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Aged 65",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Of Death",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Station Phone",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Distric Rep",
      isSearch: false,
      isCheck: false,
      lookups: { "Distric Rep": false },
    },
    {
      titleColumn: "Division Rep",
      isSearch: false,
      isCheck: false,
      lookups: { "Division Rep": false },
    },
    {
      titleColumn: "Pension No",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    // {
    //   titleColumn: "GRA Member",
    //   isSearch: false,
    //   isCheck: false,
    //   lookups: { Male: false, Female: false, Other: false },
    // },
    {
      titleColumn: "Date Joined",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Date Left",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Associate Member",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Address",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
    {
      titleColumn: "Status",
      isSearch: true,
      isCheck: false,
      lookups: { Inprogress: true, Pending: true, Rejected: true },
    },
    {
      titleColumn: "Updated",
      isSearch: false,
      isCheck: false,
      lookups: { Male: false, Female: false, Other: false },
    },
  ],
  Reminders: [
    { titleColumn: "Batch Name", isSearch: true, isCheck: true, lookups: {} },
    { titleColumn: "Batch Date", isSearch: true, isCheck: true, lookups: {} },
    {
      titleColumn: "Batch Status",
      isSearch: true,
      isCheck: true,
      lookups: {
        "In Progress": false,
        Pending: true,
        Approve: false,
        Reject: false,
      },
    },
    { titleColumn: "Created At", isSearch: true, isCheck: false, lookups: {} },
    { titleColumn: "Created By", isSearch: true, isCheck: false, lookups: {} },
    { titleColumn: "Count", isSearch: false, isCheck: false, lookups: {} },
    {
      titleColumn: "Action",
      isSearch: false,
      isCheck: false,
      lookups: {},
    },
  ],
  Cancallation: [
    { titleColumn: "Batch Name", isSearch: true, isCheck: true, lookups: {} },
    { titleColumn: "Batch Date", isSearch: true, isCheck: true, lookups: {} },
    {
      titleColumn: "Batch Status",
      isSearch: true,
      isCheck: true,
      lookups: {
        "In Progress": false,
        Pending: true,
        Approve: false,
        Reject: false,
      },
    },
    { titleColumn: "Created At", isSearch: true, isCheck: false, lookups: {} },
    { titleColumn: "Created By", isSearch: true, isCheck: false, lookups: {} },
    { titleColumn: "Count", isSearch: false, isCheck: false, lookups: {} },
    {
      titleColumn: "Action",
      isSearch: false,
      isCheck: false,
      lookups: {},
    },
  ],
  Batches: [
    { titleColumn: "Batch Name", isSearch: true, isCheck: true, lookups: {} },
    { titleColumn: "Batch Date", isSearch: true, isCheck: true, lookups: {} },
    {
      titleColumn: "Batch Status",
      isSearch: true,
      isCheck: true,
      lookups: {
        "In Progress": false,
        Pending: true,
        Approve: false,
        Reject: false,
      },
    },
    { titleColumn: "Created At", isSearch: true, isCheck: false, lookups: {} },
    { titleColumn: "Created By", isSearch: true, isCheck: false, lookups: {} },
    { titleColumn: "Count", isSearch: false, isCheck: false, lookups: {} },
    {
      titleColumn: "Action",
      isSearch: false,
      isCheck: false,
      lookups: {},
    },
  ],
  Import: [
    { titleColumn: "Batch Name", isSearch: true, isCheck: true, lookups: {} },
    { titleColumn: "Batch Date", isSearch: true, isCheck: true, lookups: {} },
    {
      titleColumn: "Batch Status",
      isSearch: true,
      isCheck: true,
      lookups: {
        "In Progress": false,
        Pending: true,
        Approve: false,
        Reject: false,
      },
    },
    { titleColumn: "Created At", isSearch: true, isCheck: false, lookups: {} },
    { titleColumn: "Created By", isSearch: true, isCheck: false, lookups: {} },
    { titleColumn: "Count", isSearch: false, isCheck: false, lookups: {} },
    {
      titleColumn: "Action",
      isSearch: false,
      isCheck: false,
      lookups: {},
    },
  ],
  Popout: [
    {
      titleColumn: "Code",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Work Location",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Display Name",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
    {
      titleColumn: "Branch",
      isSearch: true,
      isCheck: false,
      lookups: {},
      comp: "==",
    },
  ],
};

// Payment Forms columns are defined directly above as a dedicated set;
// only filters are reused from Applications for template scoping.
staticSearchFilters["Payment Forms"] = (staticSearchFilters.Applications || []).map(
  (filter) => ({
    ...filter,
    titleColumn:
      filter?.titleColumn === "Application Status"
        ? "Form Type"
        : filter?.titleColumn,
    lookups: { ...(filter.lookups || {}) },
  }),
);
const paymentFormsFormTypeFilter = staticSearchFilters["Payment Forms"].find(
  (filter) => filter?.titleColumn === "Form Type",
);
if (paymentFormsFormTypeFilter) {
  paymentFormsFormTypeFilter.lookups = {
    "Salary Deductions": false,
    "Standing Orders": false,
  };
}

export const TableColumnsProvider = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const pathScreenMap = {
    "/Applications": "Applications",
    "/PaymentForms": "Payment Forms",
    "/Summary": "Profile",
    "/members": "Members",
    "/Members": "Members",
    "/CasesSummary": "Issues",
    "/EventsSummary": "Events",
    "/Attendees": "Attendees",
  };
  const screenName =
    location?.state?.search || pathScreenMap[location?.pathname] || "";
  const [claimsDrawer, setClaimsDrawer] = useState(false);
  const [isDisable, setIsDisable] = useState(true);
  const [lookupsData, setLookupsData] = useState({
    Duties: [],
    MaritalStatus: [],
    Ranks: [],
    Titles: [],
  });
  const [menuLbl, setmenuLbl] = useState({
    Subscriptions: false,
    Finance: false,
    Correspondence: false,
    Issues: false,
    Events: false,
    Courses: false,
    "Professional Development": false,
    Settings: false,
  });

  const updateMenuLbl = useCallback((key, value) => {
    setmenuLbl((prev) => ({
      ...prev,
      [key]: value,
    }));
  }, []);

  const [selectedTemplates, setSelectedTemplates] = useState({});

  const updateSelectedTemplate = useCallback((screen, template) => {
    setSelectedTemplates((prev) => ({
      ...prev,
      [screen]: template,
    }));
  }, []);

  const [report, setReport] = useState(null);
  const [isSave, setIsSave] = useState(false);
  const [ProfileDetails, setProfileDetails] = useState([]);
  const [rowIndex, setRowIndex] = useState(0);
  const [topSearchData, setTopSearchData] = useState();
  const [ReportsTitle, setReportsTitle] = useState([]);

  // Redux selectors
  const { regions, loading } = useSelector((state) => state.regions);
  const { lookups, lookupsloading } = useSelector((state) => state.lookups);
  const { contactTypes, contactTypesloading, error } = useSelector(
    (state) => state.contactType,
  );

  // Derived state
  const [columns, setColumns] = useState(staticColumns);
  const [gridData, setGridData] = useState(tableData);
  const [searchFilters, setSearchFilters] = useState(staticSearchFilters);
  const [lookupsForSelect, setLookupsForSelect] = useState({
    Duties: [],
    MaritalStatus: [],
    Ranks: [],
    Titles: [],
  });
  const [selectLokups, setSelectLokups] = useState({
    Provinces: [],
    Counteries: [],
    Divisions: [],
    Districts: [],
    Stations: [],
    contactTypes: [],
  });
  const [regionLookups, setRegionLookups] = useState({
    gender: [],
    SpokenLanguages: [],
    Provinces: [],
    county: [],
    Divisions: [],
    Districts: [],
    Cities: [],
    Titles: [],
    Stations: [],
  });
  const addColumnToSection = (sectionKey, newColumn) => {
    setColumns((prev) => {
      const updated = { ...prev };
      if (updated[sectionKey]) {
        updated[sectionKey] = [...updated[sectionKey], newColumn];
      }
      return updated;
    });
  };

  // const filteredSearchFilters = useMemo(() => [
  //   { titleColumn: "Grade", isCheck: true },
  //   { titleColumn: "Work Location", isCheck: true },
  //   { titleColumn: "Region", isCheck: true },
  //   // { titleColumn: "Status", isCheck: true },
  //   { titleColumn: "District222", isCheck: false },
  //   { titleColumn: "Station", isCheck: false },
  //   { titleColumn: "Station ID", isCheck: false },
  //   { titleColumn: "Pensioner", isCheck: false },
  //   { titleColumn: "Date Of Birth", isCheck: false },
  //   { titleColumn: "Date Retired", isCheck: false },
  //   { titleColumn: "Date Aged 65", isCheck: false },
  //   { titleColumn: "Date Of Death", isCheck: false },
  //   { titleColumn: "Station Phone", isCheck: false },
  //   { titleColumn: "Distric Rep", isCheck: false },
  //   { titleColumn: "Division Rep", isCheck: false },
  //   { titleColumn: "Pension No", isCheck: false },
  //   { titleColumn: "GRA Member", isCheck: false },
  //   { titleColumn: "Date Joined", isCheck: false },
  //   { titleColumn: "Date Left", isCheck: false },
  //   { titleColumn: "Associate Member", isCheck: false },
  //   { titleColumn: "Address", isCheck: false },
  //   // { titleColumn: "Status", isCheck: false },
  //   { titleColumn: "Updated", isCheck: false },
  // ], []);

  const filteredSearchFilters = useMemo(
    () => [
      { titleColumn: "Grade", isCheck: true },
      { titleColumn: "Work Location", isCheck: true },
      { titleColumn: "Region", isCheck: true },
      { titleColumn: "Branch", isCheck: true },
      { titleColumn: "Gender", isCheck: false },
      { titleColumn: "Date of Birth", isCheck: false },
      { titleColumn: "NaTA", isCheck: false },
      // { titleColumn: "Membership No", isCheck: true },
      // { titleColumn: "Full Name", isCheck: true },
      // { titleColumn: "Email", isCheck: true },
      // { titleColumn: "Mobile No", isCheck: true },
      // { titleColumn: "Address", isCheck: true },
      { titleColumn: "Membership Category", isCheck: false },
      { titleColumn: "Section (Primary)", isCheck: false },
      { titleColumn: "Retired Date", isCheck: false },
      { titleColumn: "Pension Number", isCheck: false },
      { titleColumn: "Payroll No", isCheck: false },
      { titleColumn: "NMBI No", isCheck: false },
      { titleColumn: "Speciality", isCheck: false },
      { titleColumn: "Another Union Member", isCheck: false },
      { titleColumn: "Consent", isCheck: false },
      { titleColumn: "Income Protection", isCheck: false },
      { titleColumn: "INMO Rewards", isCheck: false },
      { titleColumn: "Partner Consent", isCheck: false },
      { titleColumn: "Partner Consent", isCheck: false },
    ],
    [],
  );

  const resetFtn = () => {
    setGlobleFilters(filteredSearchFilters);
  };
  const [globleFilters, setGlobleFilters] = useState(filteredSearchFilters);

  // Handlers and functions
  const handlClaimDrawerChng = useCallback(() => {
    setClaimsDrawer((prev) => !prev);
  }, []);

  const handleSaveAfterEdit = useCallback((row) => {
    setGridData((prevData) => {
      const index = prevData.findIndex((item) => row.key === item.key);
      if (index > -1) {
        const newData = [...prevData];
        newData[index] = { ...newData[index], ...row };
        return newData;
      }
      return prevData;
    });
  }, []);

  const disableFtn = useCallback((value) => {
    setIsDisable(value);
  }, []);

  const isSaveChng = useCallback((value) => {
    setIsSave(value);
  }, []);

  const handleSave = useCallback(
    (name) => {
      setReport((prevReport) => ({
        ...prevReport,
        [name]: searchFilters[screenName],
      }));

      setSearchFilters((prevFilters) => ({
        ...prevFilters,
        [name]: prevFilters[screenName].map((filter) => ({
          ...filter,
          reportData: prevFilters[name] ? prevFilters[name] : [],
        })),
      }));
    },
    [screenName, searchFilters],
  );

  const updateCompByTitleColumn = useCallback(
    (titleColumn, newComp) => {
      setSearchFilters((prevFilters) => {
        const filtersForScreen = Array.isArray(prevFilters[screenName])
          ? prevFilters[screenName]
          : [];
        const updatedFilters = filtersForScreen.map((filter) => {
          if (filter.titleColumn === titleColumn) {
            return { ...filter, comp: newComp };
          }
          return filter;
        });
        return {
          ...prevFilters,
          [screenName]: updatedFilters,
        };
      });
    },
    [screenName],
  );

  const handleCheckboxFilterChange = useCallback(
    (key, isChecked, screenName, width) => {
      const toColumnKey = (column) => {
        if (!column) return "";
        const dataIndex = column.dataIndex;
        if (Array.isArray(dataIndex)) return dataIndex.join(".");
        if (dataIndex) return String(dataIndex);
        if (column.key) return String(column.key);
        return String(column.title || "");
      };
      setColumns((prevColumns) => ({
        ...prevColumns,
        [screenName]: prevColumns[screenName].map((column) =>
          toColumnKey(column) === key || column.title === key
            ? { ...column, isGride: isChecked, width }
            : column,
        ),
      }));
      if (screenName) {
        dispatch(markScreenChanged({ screen: screenName }));
      }
    },
    [dispatch],
  );

  /** Keeps `columns[screenName]` order in sync with the grid for save / dirty state. */
  const reorderGridColumns = useCallback((targetScreenName, orderedVisibleDataIndexKeys) => {
    if (!targetScreenName || !Array.isArray(orderedVisibleDataIndexKeys)) return;
    setColumns((prev) => {
      const list = prev[targetScreenName];
      if (!list || !Array.isArray(list)) return prev;
      const toKey = (col) => {
        if (!col) return "";
        const di = col.dataIndex;
        return Array.isArray(di) ? di.join(".") : String(di);
      };
      const byKey = new Map(list.map((c) => [toKey(c), c]));
      const visibleOrdered = orderedVisibleDataIndexKeys
        .map((k) => byKey.get(String(k)))
        .filter(Boolean);
      const visibleKeySet = new Set(visibleOrdered.map(toKey));
      const remainder = list.filter((c) => !visibleKeySet.has(toKey(c)));
      return {
        ...prev,
        [targetScreenName]: [...visibleOrdered, ...remainder],
      };
    });
    dispatch(markScreenChanged({ screen: targetScreenName }));
  }, [dispatch]);

  const updateSelectedTitles = useCallback((title, isChecked) => {
    setGlobleFilters((prevFilters) =>
      prevFilters.map((item) =>
        item.titleColumn === title ? { ...item, isCheck: isChecked } : item,
      ),
    );
  }, []);

  const updateLookupValue = useCallback(
    (titleColumn, gender, value) => {
      setSearchFilters((prevFilters) => {
        const filtersForScreen = Array.isArray(prevFilters[screenName])
          ? prevFilters[screenName]
          : [];
        const updatedFilters = filtersForScreen.map((filter) => {
          if (filter.titleColumn === titleColumn) {
            return {
              ...filter,
              lookups: {
                ...filter.lookups,
                [gender]: value,
              },
            };
          }
          return filter;
        });
        return {
          ...prevFilters,
          [screenName]: updatedFilters,
        };
      });
    },
    [screenName],
  );

  const filterGridDataFtn = useCallback((columnName, value, comp) => {
    if (value === "All Ranks" && comp === "=") {
      return setGridData(tableData);
    }
    if (value === "All Ranks" && comp === "!=") {
      return setGridData([]);
    }
    if (columnName && value && comp) {
      const filteredData = tableData.filter((row) => {
        const cellValue = row[columnName]?.toString().toLowerCase();
        switch (comp) {
          case "=":
            return cellValue === value.toLowerCase();
          case "!=":
            return cellValue !== value.toLowerCase();
          default:
            return false;
        }
      });
      setGridData(filteredData);
    } else {
      setGridData(tableData);
    }
  }, []);

  const handleCompChang = useCallback(
    (title, value) => {
      setSearchFilters((prevProfile) =>
        prevProfile.map((item) =>
          item?.titleColumn === title ? { ...item, comp: value } : item,
        ),
      );
      filterGridDataFtn();
    },
    [filterGridDataFtn],
  );

  const getProfile = useCallback((row, index) => {
    setProfileDetails(row);
    setRowIndex(index);
  }, []);

  const navigationRowIndex = useMemo(
    () => resolveGridNavigationIndex(gridData, ProfileDetails),
    [gridData, ProfileDetails],
  );

  // Issue Management (/CasesDetails) prev/next - a plain issueId-keyed navigation, not the
  // Profile/Subscription-oriented flow the rest of this function does for every other detail
  // screen (buildDetailsSearch is hardcoded to profileId/subscriptionId query params, and
  // dispatching getProfileDetailsById/getSubscriptionByProfileId here makes no sense for an
  // Issue row). CasesDetails.js reads `location.state.issueId` (matching how the Issues
  // grid's row link navigates - see TableColumnsContext's own `staticColumns.Issues` "Issue"
  // column render()) with a `?issueId=` fallback for direct links/refresh.
  const navigateToIssueRecord = useCallback(
    (record, newIndex) => {
      const issueId = record?.issueId || record?._id || record?.key;
      if (!issueId) return;
      setProfileDetails([record]);
      setRowIndex(newIndex);
      navigate(
        { pathname: location.pathname, search: buildIssueDetailsSearch(issueId) },
        {
          replace: true,
          state: {
            ...location.state,
            issueId,
            recordName: record?.caseTitle || record?.internalReferenceNumber,
          },
        },
      );
    },
    [location.pathname, location.state, navigate],
  );

  const profilNextBtnFtn = useCallback(() => {
    if (!gridData?.length) return;
    const currentIndex = resolveGridNavigationIndex(gridData, ProfileDetails);
    if (currentIndex < 0) return;
    const newIndex = currentIndex + 1;
    if (newIndex < gridData.length) {
      const record = gridData[newIndex];
      if (location.pathname === "/CasesDetails") {
        navigateToIssueRecord(record, newIndex);
        return;
      }
      const profileId = record?.profileId;
      const subscriptionRowId = record?._id;
      const idToUse =
        profileId ||
        record?._id ||
        record?._Id ||
        record?.ApplicationId ||
        record?.id;
      if (idToUse) {
        dispatch(getProfileDetailsById(idToUse));
        if (screenName === "Members" && profileId && subscriptionRowId) {
          dispatch(getSubscriptionById(subscriptionRowId));
        } else {
          dispatch(
            getSubscriptionByProfileId({
              profileId: idToUse,
              ...profileDetailActiveSubscriptionArgs,
            }),
          );
        }
      }
      setProfileDetails([record]);
      setRowIndex(newIndex);
      const nextNavState = {
        ...location.state,
        ...profileDetailsBreadcrumbState(record),
      };
      if (screenName === "Members" && profileId && subscriptionRowId) {
        nextNavState.subscriptionId = subscriptionRowId;
      } else {
        delete nextNavState.subscriptionId;
      }
      const pid = profileId || idToUse;
      const sid =
        screenName === "Members" && profileId && subscriptionRowId
          ? subscriptionRowId
          : undefined;
      const searchStr = buildDetailsSearch(pid, sid);
      navigate(
        { pathname: location.pathname, search: searchStr },
        { replace: true, state: nextNavState },
      );
    }
  }, [
    gridData,
    ProfileDetails,
    dispatch,
    screenName,
    location.pathname,
    location.state,
    navigate,
    navigateToIssueRecord,
  ]);

  const profilPrevBtnFtn = useCallback(() => {
    if (!gridData?.length) return;
    const currentIndex = resolveGridNavigationIndex(gridData, ProfileDetails);
    if (currentIndex <= 0) return;
    const newIndex = currentIndex - 1;
    if (newIndex >= 0) {
      const record = gridData[newIndex];
      if (location.pathname === "/CasesDetails") {
        navigateToIssueRecord(record, newIndex);
        return;
      }
      const profileId = record?.profileId;
      const subscriptionRowId = record?._id;
      const idToUse =
        profileId ||
        record?._id ||
        record?._Id ||
        record?.["ApplicationId"] ||
        record?.id;
      if (idToUse) {
        dispatch(getProfileDetailsById(idToUse));
        if (screenName === "Members" && profileId && subscriptionRowId) {
          dispatch(getSubscriptionById(subscriptionRowId));
        } else {
          dispatch(
            getSubscriptionByProfileId({
              profileId: idToUse,
              ...profileDetailActiveSubscriptionArgs,
            }),
          );
        }
      }
      setProfileDetails([record]);
      setRowIndex(newIndex);
      const nextNavState = {
        ...location.state,
        ...profileDetailsBreadcrumbState(record),
      };
      if (screenName === "Members" && profileId && subscriptionRowId) {
        nextNavState.subscriptionId = subscriptionRowId;
      } else {
        delete nextNavState.subscriptionId;
      }
      const pid = profileId || idToUse;
      const sid =
        screenName === "Members" && profileId && subscriptionRowId
          ? subscriptionRowId
          : undefined;
      const searchStr = buildDetailsSearch(pid, sid);
      navigate(
        { pathname: location.pathname, search: searchStr },
        { replace: true, state: nextNavState },
      );
    }
  }, [
    gridData,
    ProfileDetails,
    dispatch,
    screenName,
    location.pathname,
    location.state,
    navigate,
    navigateToIssueRecord,
  ]);

  const filterByRegNo = useCallback(
    async (regNo) => {
      const data = gridData?.filter((item) => item.regNo === regNo);
      await getProfile(data);
    },
    [gridData, getProfile],
  );

  const resetFilters = useCallback(() => {
    setSearchFilters((prev) => {
      const filtersForScreen = prev[screenName];
      if (Array.isArray(filtersForScreen)) {
        const updatedFilters = filtersForScreen.map((filter) => ({
          ...filter,
          comp: "!=",
          lookups: Object.keys(filter.lookups).reduce((acc, key) => {
            acc[key] = false;
            return acc;
          }, {}),
        }));
        return {
          ...prev,
          [screenName]: updatedFilters,
        };
      }
      return prev;
    });
  }, []);

  const extractMainKeys = useCallback(() => {
    if (!report || typeof report !== "object") return [];
    return Object.keys(report);
  }, [report]);

  // Effects
  useEffect(() => {
    // Only fetch data if user is authenticated (token exists)
    const token = localStorage.getItem("token");
    if (!token) return;

    // Only fetch if data doesn't exist and not already loading
    if (!contactTypesloading && (!contactTypes || contactTypes.length === 0)) {
      dispatch(getContactTypes());
    }

    if (!loading && (!regions || regions.length === 0)) {
      dispatch(fetchRegions());
    }

    if (!lookupsloading && (!lookups || lookups.length === 0)) {
      dispatch(getAllLookups());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch]);

  useEffect(() => {
    if (report) {
      setReportsTitle(extractMainKeys());
    }
  }, [report, extractMainKeys]);

  // Region lookups processing
  const filterRegions = useCallback(
    (key, value, parentKey = null, parentValue = null) =>
      regions?.filter(
        (item) =>
          item[key] === value &&
          (!parentKey || item[parentKey] === parentValue),
      ) || [],
    [regions],
  );

  const transformLookupData = useCallback(
    (data) =>
      data?.map((item) => ({
        key: item?._id,
        label: item?.RegionName,
      })) || [],
    [],
  );

  useEffect(() => {
    if (!Array.isArray(regions)) return;

    // Phase A / A12: the legacy region-type ids that used to be filtered on here match no lookup
    // type in DEV/UAT (and the "lookuptypeId?._id" key never matched a field), so these lists were
    // always empty. They stay empty - no replacement ids are invented.
    setRegionLookups((prevState) => ({
      ...prevState,
      Provinces: [],
      county: [],
      Divisions: [],
      Districts: [],
      Cities: [],
      Stations: [],
    }));
  }, [regions, filterRegions]);

  useEffect(() => {
    setSelectLokups((prevState) => ({
      ...prevState,
      Provinces: transformLookupData(regionLookups?.Provinces),
      Counteries: transformLookupData(regionLookups?.county),
      Divisions: transformLookupData(regionLookups?.Divisions),
      Districts: transformLookupData(regionLookups?.Districts),
      Stations: transformLookupData(regionLookups?.Stations),
    }));
  }, [regionLookups, transformLookupData]);

  // General lookups processing
  useEffect(() => {
    if (lookups && Array.isArray(lookups)) {
      // Phase A / A12: lookup types by stable code (002 Gender, 016 Duties, 001 Title), not ids.
      // MaritalStatus and Ranks referenced ids that exist in no DEV/UAT data; they stay empty
      // until the lookup work maps them (no code is invented here).
      const lookupTypeCodes = {
        gender: "002",
        Duties: "016",
        MaritalStatus: null,
        Titles: "001",
        Ranks: null,
      };

      const updatedLookups = Object.keys(lookupTypeCodes).reduce((acc, key) => {
        const code = lookupTypeCodes[key];
        acc[key] = code
          ? lookups.filter((item) => item?.lookuptypeId?.code === code)
          : [];
        return acc;
      }, {});

      setLookupsData((prevState) => ({ ...prevState, ...updatedLookups }));
    }
  }, [lookups]);

  useEffect(() => {
    if (lookupsData) {
      const transformedData = ["Duties", "Ranks", "Titles", "gender"].reduce(
        (acc, key) => {
          if (lookupsData[key]) {
            acc[key] = lookupsData[key].map((item) => ({
              key: item?._id,
              label: item?.lookupname,
            }));
          }
          return acc;
        },
        {},
      );
      setLookupsForSelect((prevState) => ({
        ...prevState,
        ...transformedData,
      }));
    }
  }, [lookupsData]);

  useEffect(() => {
    if (contactTypes) {
      const transformedData = contactTypes.map((item) => ({
        value: item?._id,
        label: item?.contactType,
      }));

      setSelectLokups((prevState) => ({
        ...prevState,
        contactTypes: transformedData,
      }));
    }
  }, [contactTypes]);

  // Filter data effect
  const getFiltersWithTrueLookups = useCallback(
    (filters) => {
      const relevantFilters = filters[screenName] || [];
      return relevantFilters
        .filter((filter) =>
          Object.values(filter.lookups).some((value) => value === true),
        )
        .map((filter) => ({
          titleColumn: filter.titleColumn,
          isSearch: filter.isSearch,
          isCheck: filter.isCheck,
          lookups: filter.lookups,
          comp: filter.comp,
        }));
    },
    [screenName],
  );

  const filterData = useCallback(() => {
    const yy = getFiltersWithTrueLookups(searchFilters);
    return tableData?.filter((item) => {
      return yy?.every((filter) => {
        const { titleColumn, lookups, comp } = filter;
        const itemValue = item[titleColumn.toLowerCase()];
        if (comp === "=") {
          return lookups[itemValue] === true;
        } else if (comp === "!=") {
          return lookups[itemValue] !== true;
        }
        return false;
      });
    });
  }, [searchFilters, getFiltersWithTrueLookups]);

  useEffect(() => {
    if (searchFilters) {
      setGridData(filterData());
    }
  }, [searchFilters, filterData]);

  // Update search filters when lookups change
  const updateSearchFilters = useCallback(
    (lookupKey, titleColumn) => {
      if (!lookupsForSelect?.[lookupKey]?.length) return;

      setSearchFilters((prevState) => ({
        ...prevState,
        Profile: prevState.Profile.map((item) =>
          item.titleColumn === titleColumn
            ? {
                ...item,
                lookups: lookupsForSelect[lookupKey].reduce((acc, entry) => {
                  acc[entry.label] = false;
                  return acc;
                }, {}),
              }
            : item,
        ),
      }));
    },
    [lookupsForSelect],
  );

  const applyTemplate = useCallback((
    screenName,
    storedTemplateColumns,
    storedMasterColumns = null,
    storedTemplateColumnLabels = {},
    storedMasterColumnLabels = {},
  ) => {
    if (!screenName || !storedTemplateColumns) return;

    // Issue grids: read-time compatibility with stored views that predate the Issue Display Names
    // columns (empty column lists, legacy ownerTeam "Owner" label, no ownerName / createdBy).
    // Pure - the stored template objects are never modified or saved back (utils/issueGridCompat.js).
    const issueCompat =
      screenName === ISSUE_GRID_SCREEN
        ? normalizeIssueTemplateForRead({
            templateColumns: storedTemplateColumns,
            masterColumns: storedMasterColumns,
            templateColumnLabels: storedTemplateColumnLabels,
            masterColumnLabels: storedMasterColumnLabels,
            fallbackColumns: buildVisibleColumnKeys(GRID_COLUMN_DEFAULTS[ISSUE_GRID_SCREEN] || []),
            fallbackColumnLabels: buildColumnLabelsMap(GRID_COLUMN_DEFAULTS[ISSUE_GRID_SCREEN] || []),
          })
        : null;
    // Online Payments: stored views predate the payment-attempts grid (email/phone dropped, new
    // amount/purpose columns added) - same read-time, never-written-back approach.
    const onlinePaymentCompat =
      screenName === ONLINE_PAYMENT_GRID_SCREEN
        ? normalizeOnlinePaymentTemplateForRead({
            templateColumns: storedTemplateColumns,
            masterColumns: storedMasterColumns,
            templateColumnLabels: storedTemplateColumnLabels,
            masterColumnLabels: storedMasterColumnLabels,
            fallbackColumns: buildVisibleColumnKeys(GRID_COLUMN_DEFAULTS[ONLINE_PAYMENT_GRID_SCREEN] || []),
          })
        : null;
    const compat = issueCompat || onlinePaymentCompat;
    const templateColumns = compat ? compat.templateColumns : storedTemplateColumns;
    const masterColumns = compat ? compat.masterColumns : storedMasterColumns;
    const templateColumnLabels = compat ? compat.templateColumnLabels : storedTemplateColumnLabels;
    const masterColumnLabels = compat ? compat.masterColumnLabels : storedMasterColumnLabels;

    const normalizeTemplateColumnKey = (key) => {
      const value = String(key || "");
      if (
        ["Applications", "Profile", "Members"].includes(screenName) &&
        (value === "professionalDetails.membershipCategory" ||
          value === "subscriptionDetails.membershipCategory")
      ) {
        return "membershipCategory";
      }
      return value;
    };

    const profileTemplateKeys =
      screenName === "Profile"
        ? templateColumns.map((k) =>
            normalizeTemplateColumnKey(k).replace(/^profile\./i, ""),
          )
        : null;

    const normalizedTemplateKeys =
      screenName === "Profile"
        ? profileTemplateKeys || []
        : templateColumns.map((k) => normalizeTemplateColumnKey(k));

    const templateOrderMap = normalizedTemplateKeys.reduce(
      (acc, key, index) => {
        acc[key] = index;
        return acc;
      },
      {},
    );

    const profileColumnInTemplate = (dataIndexString) => {
      if (!profileTemplateKeys) return false;
      if (profileTemplateKeys.includes(dataIndexString)) return true;
      if (
        dataIndexString === "personalInfo.fullName" &&
        profileTemplateKeys.includes("fullName")
      ) {
        return true;
      }
      if (
        dataIndexString === "fullName" &&
        profileTemplateKeys.includes("personalInfo.fullName")
      ) {
        return true;
      }
      if (
        dataIndexString === "fullName" &&
        profileTemplateKeys.includes("personalDetails.fullName")
      ) {
        return true;
      }
      if (
        dataIndexString === "personalDetails.fullName" &&
        profileTemplateKeys.includes("fullName")
      ) {
        return true;
      }
      return false;
    };

    const toDataIndexString = (dataIndex) =>
      Array.isArray(dataIndex) ? dataIndex.join(".") : String(dataIndex);

    const canonicalizeKey = (key) => {
      const normalized = String(key || "").trim();
      if (!normalized) return "";
      if (screenName === "Profile") {
        return normalized.replace(/^profile\./i, "");
      }
      return normalized;
    };

    const formatColumnKeyToLabel = (path) => {
      const raw = String(path || "").trim();
      if (!raw) return "";
      const rightMost = raw.includes(".") ? raw.split(".").pop() : raw;
      return rightMost
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .replace(/[_-]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/\b\w/g, (char) => char.toUpperCase());
    };

    const applyLabelOverrides = (label) => {
      const normalized = String(label || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");
      const replacements = {
        "membership number": "Membership No",
        "country primary qualification": "Primary Qualification",
        "normalized email": "Email Address",
        "is active": "Active",
        "subscription status": "Membership Status",
      };
      return replacements[normalized] || label;
    };

    const getColumnLabel = (path) => {
      const key = String(path);
      const resolvedLabel =
        templateColumnLabels?.[key] ||
        templateColumnLabels?.[`profile.${key}`] ||
        masterColumnLabels?.[key] ||
        masterColumnLabels?.[`profile.${key}`] ||
        formatColumnKeyToLabel(key);
      return applyLabelOverrides(resolvedLabel);
    };

    const makeGeneratedColumn = (path) => {
      const safePath = String(path);
      return {
        title: getColumnLabel(safePath),
        dataIndex: safePath.includes(".") ? safePath.split(".") : safePath,
        ellipsis: true,
        isGride: false,
        isVisible: true,
        width: 180,
        editable: false,
      };
    };

    setColumns((prevColumns) => {
      const currentScreenColumns = prevColumns[screenName];
      if (!currentScreenColumns) return prevColumns;

      const normalizedMasterKeys = Array.isArray(masterColumns) && masterColumns.length > 0
        ? screenName === "Profile"
          ? masterColumns.map((k) =>
              normalizeTemplateColumnKey(k).replace(/^profile\./i, ""),
            )
          : masterColumns.map((k) => normalizeTemplateColumnKey(k))
        : [];

      const existingKeys = new Set(
        currentScreenColumns.map((col) =>
          canonicalizeKey(toDataIndexString(col.dataIndex)),
        ),
      );
      const generatedMasterColumns = normalizedMasterKeys
        .filter((k) => !existingKeys.has(canonicalizeKey(k)))
        .map((k) => makeGeneratedColumn(k));

      const sourceColumns =
        generatedMasterColumns.length > 0
          ? [...currentScreenColumns, ...generatedMasterColumns]
          : currentScreenColumns;

      const getBusinessFieldKey = (key) => {
        const normalized = String(key || "").trim();
        if (!normalized) return "";
        const leaf = normalized.split(".").pop().toLowerCase();
        const aliases = {
          fullname: "fullName",
          mobilenumber: "mobileNumber",
          mobileno: "mobileNumber",
          membershipnumber: "membershipNumber",
          membershipno: "membershipNumber",
          membershipcategory: "membershipCategory",
        };
        return aliases[leaf] || leaf;
      };

      const getSourcePriority = (key) => {
        const normalized = String(key || "").trim().toLowerCase();
        // Financial fields source-of-truth: prefer enriched financialDetails object.
        if (
          normalized.startsWith("financialdetails.membershipfee") ||
          normalized.startsWith("financialdetails.outstandingbalance") ||
          normalized.startsWith("financialdetails.lastpaymentamount") ||
          normalized.startsWith("financialdetails.lastpaymentdate")
        ) {
          return -3;
        }
        if (
          normalized === "membershipfee" ||
          normalized === "outstandingbalance" ||
          normalized === "lastpaymentamount" ||
          normalized === "lastpaymentdate"
        ) {
          return 2;
        }
        // Membership No source-of-truth: profile.membershipNumber.
        if (normalized === "membershipnumber") return -2;
        if (normalized.includes("personaldetails.membershipno")) return 2;
        const subscriptionTopLevelPrefixes = [
          "membershipcategory",
          "subscriptionstatus",
          "subscriptionyear",
          "paymenttype",
          "paymentfrequency",
          "membershipmovement",
          "rolloverdate",
        ];
        if (
          normalized.startsWith("subscriptiondetails.") ||
          normalized.startsWith("subscription.") ||
          subscriptionTopLevelPrefixes.some((p) => normalized.startsWith(p))
        ) {
          return 0; // subscription wins
        }
        if (
          normalized.startsWith("personalinfo.") ||
          normalized.startsWith("contactinfo.") ||
          normalized.startsWith("professionaldetails.") ||
          normalized.startsWith("preferences.") ||
          normalized.startsWith("additionalinformation.") ||
          normalized === "membershipnumber" ||
          normalized === "normalizedemail" ||
          normalized === "fullname" ||
          normalized === "mobilenumber"
        ) {
          return 1; // profile wins over application section fields
        }
        if (
          normalized.startsWith("personaldetails.") ||
          normalized.startsWith("approvaldetails.")
        ) {
          return 2;
        }
        return 3;
      };

      const mergedColumns =
        screenName === "Applications"
          ? sourceColumns
          : (() => {
              const groups = new Map();
              sourceColumns.forEach((col, idx) => {
                const key = canonicalizeKey(toDataIndexString(col.dataIndex));
                const businessKey = getBusinessFieldKey(key);
                if (!groups.has(businessKey)) groups.set(businessKey, []);
                groups.get(businessKey).push({ col, key, idx });
              });

              const selected = [];
              groups.forEach((items) => {
                if (items.length === 1) {
                  selected.push(items[0].col);
                  return;
                }
                const winner = [...items].sort((a, b) => {
                  const byPriority =
                    getSourcePriority(a.key) - getSourcePriority(b.key);
                  if (byPriority !== 0) return byPriority;
                  return a.idx - b.idx;
                })[0];
                selected.push(winner.col);
              });
              return selected;
            })();

      const isFullNameKey = (key) => /(^|\.)(fullName|fullname)$/i.test(String(key || ""));
      const allCandidateKeys = [
        ...mergedColumns.map((col) => canonicalizeKey(toDataIndexString(col.dataIndex))),
        ...normalizedTemplateKeys.map((k) => canonicalizeKey(k)),
        ...normalizedMasterKeys.map((k) => canonicalizeKey(k)),
      ].filter(Boolean);
      const pickPreferredKey = (preferredList) =>
        preferredList.find((candidate) =>
          allCandidateKeys.some((k) => k.toLowerCase() === candidate.toLowerCase()),
        );
      const preferredFullNameKey =
        screenName === "Applications"
          ? pickPreferredKey([
              "personalDetails.personalInfo.fullName",
              "personalInfo.fullName",
              "fullName",
            ])
          : screenName === "Members"
            ? pickPreferredKey([
                "personalDetails.fullName",
                "personalInfo.fullName",
                "fullName",
              ])
            : screenName === "Profile"
              ? pickPreferredKey([
                  "fullName",
                  "personalInfo.fullName",
                ])
              : pickPreferredKey(["fullName", "personalInfo.fullName"]);

      // Dedupe by canonical key to prevent duplicate logical fields in menu/grid.
      const uniqueSourceColumns = [];
      const seenCanonicalKeys = new Set();
      mergedColumns.forEach((col) => {
        const key = canonicalizeKey(toDataIndexString(col.dataIndex));
        if (!key || seenCanonicalKeys.has(key)) return;
        if (
          isFullNameKey(key) &&
          preferredFullNameKey &&
          key.toLowerCase() !== preferredFullNameKey.toLowerCase()
        ) {
          return;
        }
        seenCanonicalKeys.add(key);
        uniqueSourceColumns.push(col);
      });

      const updatedScreenColumns = uniqueSourceColumns.map(
        (col, originalIndex) => {
          // Handle dataIndex as array or string
          const dataIndexString = Array.isArray(col.dataIndex)
            ? col.dataIndex.join(".")
            : col.dataIndex;
          const canonicalDataIndexString = canonicalizeKey(dataIndexString);

          const isGride =
            screenName === "Profile"
              ? profileColumnInTemplate(canonicalDataIndexString)
              : normalizedTemplateKeys.includes(canonicalDataIndexString);

          return {
            ...col,
            title: getColumnLabel(dataIndexString),
            isGride: isGride,
            // 🛡️ Keep isVisible: true so other columns remain in the "add/remove" menu
            isVisible: true,
            __templateOrderIndex:
              templateOrderMap[canonicalDataIndexString] !== undefined
                ? templateOrderMap[canonicalDataIndexString]
                : Number.MAX_SAFE_INTEGER,
            __originalIndex: originalIndex,
          };
        },
      );

      // Ensure labels stay unique in UI when different keys collapse to same title.
      const labelCounts = updatedScreenColumns.reduce((acc, col) => {
        const label = String(col?.title || "").trim();
        if (!label) return acc;
        acc[label] = (acc[label] || 0) + 1;
        return acc;
      }, {});

      const buildUniqueContextMap = (group) => {
        const contexts = new Array(group.length).fill("");
        const segmentLists = group.map((item) => {
          const fullPath = String(item.keyPath || "");
          const parts = fullPath.split(".").filter(Boolean);
          // Use only the context portion before leaf field.
          return parts.length > 1 ? parts.slice(0, -1) : parts;
        });

        let depth = 1;
        while (depth <= 6) {
          const seenAtDepth = {};
          for (let i = 0; i < group.length; i += 1) {
            if (contexts[i]) continue;
            const segs = segmentLists[i];
            const candidate = segs.slice(0, depth).join(".") || group[i].keyPath;
            if (!seenAtDepth[candidate]) seenAtDepth[candidate] = [];
            seenAtDepth[candidate].push(i);
          }

          let assigned = 0;
          Object.entries(seenAtDepth).forEach(([candidate, idxs]) => {
            if (idxs.length === 1) {
              const idx = idxs[0];
              contexts[idx] = candidate;
              assigned += 1;
            }
          });

          if (assigned === 0) {
            // All still colliding with same prefixes: fall back to full context path.
            for (let i = 0; i < group.length; i += 1) {
              if (contexts[i]) continue;
              const segs = segmentLists[i];
              contexts[i] = segs.join(".") || group[i].keyPath;
            }
            break;
          }
          if (contexts.every(Boolean)) break;
          depth += 1;
        }

        return contexts;
      };

      const groupedByLabel = updatedScreenColumns.reduce((acc, col, index) => {
        const label = String(col?.title || "").trim();
        if (!label || labelCounts[label] <= 1) return acc;
        if (!acc[label]) acc[label] = [];
        acc[label].push({
          index,
          keyPath: toDataIndexString(col.dataIndex),
        });
        return acc;
      }, {});

      const contextByIndex = {};
      Object.values(groupedByLabel).forEach((group) => {
        const contexts = buildUniqueContextMap(group);
        group.forEach((item, idx) => {
          contextByIndex[item.index] = contexts[idx];
        });
      });

      const uniquelyLabeledColumns = updatedScreenColumns.map((col, index) => {
        const label = String(col?.title || "").trim();
        if (!label || !contextByIndex[index]) return col;
        return {
          ...col,
          title: label,
          contextLabel: contextByIndex[index],
        };
      });

      const reorderedScreenColumns = [...uniquelyLabeledColumns]
        .sort((a, b) => {
          // Keep selected columns in template order first
          if (a.__templateOrderIndex !== b.__templateOrderIndex) {
            return a.__templateOrderIndex - b.__templateOrderIndex;
          }
          // Preserve stable order for non-template columns
          return a.__originalIndex - b.__originalIndex;
        })
        .map(({ __templateOrderIndex, __originalIndex, ...rest }) => rest);

      return {
        ...prevColumns,
        [screenName]: reorderedScreenColumns,
      };
    });
  }, []);

  useEffect(() => {
    updateSearchFilters("Ranks", "Grade");
    updateSearchFilters("Duties", "Work Location");
  }, [lookupsForSelect?.Ranks, lookupsForSelect?.Duties, updateSearchFilters]);

  useEffect(() => {
    if (!selectLokups?.Divisions?.length) return;

    setSearchFilters((prevState) => ({
      ...prevState,
      Profile: prevState.Profile.map((item) =>
        item.titleColumn === "Division"
          ? {
              ...item,
              lookups: selectLokups.Divisions.reduce((acc, division) => {
                acc[division.label] = false;
                return acc;
              }, {}),
            }
          : item,
      ),
    }));
  }, [selectLokups?.Divisions]);

  // Context value
  const contextValue = useMemo(
    () => ({
      columns,
      applyTemplate,
      reorderGridColumns,
      updateColumns: () => {},
      state: { selectedOption: "!=", checkboxes: {} },
      setState: () => {},
      updateState: () => {},
      gridData,
      handleCheckboxFilterChange,
      addColumnToSection,
      searchFilters,
      updateSelectedTitles,
      updateLookupValue,
      filterGridDataFtn,
      handleCompChang,
      setGridData,
      updateCompByTitleColumn,
      ProfileDetails,
      getProfile,
      handlClaimDrawerChng,
      claimsDrawer,
      filterByRegNo,
      topSearchData,
      resetFilters,
      isSaveChng,
      handleSave,
      report,
      ReportsTitle,
      rowIndex,
      navigationRowIndex,
      profilNextBtnFtn,
      profilPrevBtnFtn,
      globleFilters,
      regionLookups,
      selectLokups,
      lookupsData,
      lookupsForSelect,
      disableFtn,
      isDisable,
      handleSaveAfterEdit,
      resetFtn,
      menuLbl,
      updateMenuLbl,
      selectedTemplates,
      updateSelectedTemplate,
    }),
    [
      columns,
      gridData,
      applyTemplate,
      reorderGridColumns,
      handleCheckboxFilterChange,
      searchFilters,
      updateSelectedTitles,
      updateLookupValue,
      filterGridDataFtn,
      handleCompChang,
      updateCompByTitleColumn,
      ProfileDetails,
      getProfile,
      handlClaimDrawerChng,
      claimsDrawer,
      filterByRegNo,
      topSearchData,
      resetFilters,
      isSaveChng,
      handleSave,
      report,
      ReportsTitle,
      rowIndex,
      navigationRowIndex,
      profilNextBtnFtn,
      profilPrevBtnFtn,
      globleFilters,
      regionLookups,
      selectLokups,
      lookupsData,
      lookupsForSelect,
      disableFtn,
      isDisable,
      handleSaveAfterEdit,
      resetFtn,
      menuLbl,
      updateMenuLbl,
      selectedTemplates,
      updateSelectedTemplate,
      addColumnToSection,
    ],
  );

  return (
    <TableColumnsContext.Provider value={contextValue}>
      {children}
    </TableColumnsContext.Provider>
  );
};

export const useTableColumns = () => {
  return useContext(TableColumnsContext);
};
