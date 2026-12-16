import React, { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import {
  Row,
  Col,
  Button,
  Divider,
} from "antd";
import { Input } from "../../ui/input";
import { Checkbox } from "../../ui/checkbox";
import { Dropdown } from "../../ui/dropdown";
import { Menu } from "../../ui/menu";
import { message } from "../../ui/feedback";
import {
  SearchOutlined,
  SaveOutlined,
  HolderOutlined,
} from "@ant-design/icons";
import { useTableColumns } from "../../context/TableColumnsContext ";
import { useDispatch, useSelector } from "react-redux";
import {
  getGridTemplates,
  updateGridTemplate,
} from "../../features/template/templateFiltersColumnApi";
import { getViewById } from "../../features/views/ViewByIdSlice";
import { getApplicationsWithFilter } from "../../features/applicationwithfilterslice";
import { getPaymentFormsWithFilter } from "../../features/paymentFormsWithFilterSlice";
import { getAllApplications } from "../../features/ApplicationSlice";
import { getSubscriptionsWithTemplate } from "../../features/subscription/subscriptionSlice";
import { useFilters } from "../../context/FilterContext";
import { transformFiltersForApi } from "../../utils/filterUtils";
import MyAlert from "./MyAlert";
import { useAuthorization } from "../../context/AuthorizationContext";
import { bumpCreditNotesReload } from "../../utils/creditNotesWorkspace";
import { bumpEventsReload } from "../../utils/eventsWorkspace";
import { bumpJournalAdjustmentsReload } from "../../utils/journalAdjustmentsWorkspace";
import { bumpOnlinePaymentsReload } from "../../utils/onlinePaymentsWorkspace";
import { bumpRefundsReload } from "../../utils/refundsWorkspace";
import { bumpWriteOffsReload } from "../../utils/writeOffsWorkspace";
import { bumpGeneralLedgerReload } from "../../utils/generalLedgerWorkspace";
import { bumpReconciliationReload } from "../../utils/reconciliationWorkspace";
import { bumpMembershipListingReportReload } from "../../utils/membershipListingReportWorkspace";
import { bumpCreditorsListReportReload } from "../../utils/creditorsListReportWorkspace";
import { bumpDebtorsListReportReload } from "../../utils/debtorsListReportWorkspace";
import { bumpMembershipStatisticsReportReload } from "../../utils/membershipStatisticsReportWorkspace";
import { bumpWorkplaceBreakdownReportReload } from "../../utils/workplaceBreakdownReportWorkspace";
import { resolveGridTemplateTypeFromPath } from "../../utils/gridTemplateRoutes";

const getColumnIdentity = (col) => {
  if (!col) return "";
  if (Array.isArray(col.dataIndex)) return col.dataIndex.join(".");
  if (col.dataIndex) return String(col.dataIndex);
  if (col.key) return String(col.key);
  return String(col.title || "");
};

function Gridmenu({
  title,
  screenName,
  setColumnsDragbe,
  columnsForFilter,
  setColumnsForFilter,
}) {
  const dispatch = useDispatch();
  const location = useLocation(); // Add location to check route
  const isMembersScreen =
    location.pathname === "/members" ||
    location.pathname === "/Members" ||
    location.pathname === "/membership";
  const isApplicationsScreen =
    (location.pathname || "").toLowerCase() === "/applications";
  const isPaymentFormsScreen =
    (location.pathname || "").toLowerCase() === "/paymentforms";
  const isEventsScreen =
    (location.pathname || "").toLowerCase() === "/eventssummary";
  const isAttendeesScreen =
    (location.pathname || "").toLowerCase() === "/attendees";
  const isCreditNotesScreen =
    (location.pathname || "").toLowerCase() === "/creditnotes";
  const isJournalAdjustmentsScreen =
    (location.pathname || "").toLowerCase() === "/journaladjustments";
  const isOnlinePaymentScreen =
    (location.pathname || "").toLowerCase() === "/onlinepayment";
  const isRefundsScreen =
    (location.pathname || "").toLowerCase() === "/refunds";
  const isWriteOffsScreen =
    (location.pathname || "").toLowerCase() === "/write-offs";
  const isGeneralLedgerScreen =
    (location.pathname || "").toLowerCase() === "/generalledger";
  const isReconciliationScreen =
    (location.pathname || "").toLowerCase() === "/reconciliation";
  const normalizedGridPath = (location.pathname || "")
    .replace(/\/$/, "")
    .toLowerCase();
  const isMembershipListingReportScreen =
    normalizedGridPath === "/membershiplistingreport";
  const isStatisticsReportScreen = normalizedGridPath === "/statisticsreport";
  const isWorkplaceBreakdownReportScreen =
    normalizedGridPath === "/workplacebreakdownreport";
  const isCreditorsListReportScreen =
    normalizedGridPath === "/creditorslistreport";
  const isDebtorsListReportScreen = normalizedGridPath === "/debtorslistreport";
  // Column-menu "Save" (PUT) had no templateType resolution for any of the 6 CasesSummary.js
  // routes at all before this - gridTemplateType fell through to undefined for them, so this
  // menu's Save silently couldn't update an Issues template. Each route now has its own
  // templateType (see Toolbar.jsx's matching fix / gridTemplateRoutes.js).
  const isIssuesScreen =
    normalizedGridPath === "/casessummary" ||
    normalizedGridPath === "/casessummary/closed" ||
    normalizedGridPath === "/complaints" ||
    normalizedGridPath === "/fitnesstopractice" ||
    normalizedGridPath === "/industrialrelations" ||
    normalizedGridPath === "/dataprotection";
  const { hasAnyRole } = useAuthorization();
  const canEditGridTemplates = hasAnyRole(["ASU"]) /* Phase B / Z9: tenant administrator (SU retired) */;
  const screenChanges = useSelector(
    (state) => state.screenFilter?.screenFilterChanged || {},
  );
  const hasUnsavedViewChanges =
    !!screenChanges[String(screenName || "").toLowerCase()];
  const {
    columns,
    updateColumns,
    handleCheckboxFilterChange,
    updateSelectedTemplate,
    reorderGridColumns,
  } = useTableColumns();
  const { filtersState, applyTemplateFilters } = useFilters();
  const { currentTemplateId } = useSelector((state) =>
    isPaymentFormsScreen
      ? state.paymentFormsWithFilter || { currentTemplateId: "" }
      : state.applicationWithFilter,
  );
  const [isUpdating, setIsUpdating] = useState(false);
  const [draggingIndex, setDraggingIndex] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const gridTemplateType = isMembersScreen
    ? "members"
    : isEventsScreen
      ? "eventssummary"
      : isIssuesScreen
        ? resolveGridTemplateTypeFromPath(location.pathname)
        : isAttendeesScreen
        ? "attendees"
        : isCreditNotesScreen
      ? "creditnotes"
      : isJournalAdjustmentsScreen
        ? "journaladjustments"
        : isOnlinePaymentScreen
          ? "onlinepayment"
          : isRefundsScreen
            ? "refunds"
            : isWriteOffsScreen
              ? "writeoffs"
              : isGeneralLedgerScreen
                ? "generalledger"
                : isReconciliationScreen
                  ? "reconciliation"
                  : isMembershipListingReportScreen
                    ? "membershiplisting"
                    : isStatisticsReportScreen
                      ? "statisticsreport"
                      : isWorkplaceBreakdownReportScreen
                        ? "workplacebreakdownreport"
                        : isCreditorsListReportScreen
                          ? "creditorslistreport"
                          : isDebtorsListReportScreen
                            ? "debtorslistreport"
                            : isPaymentFormsScreen
                              ? "payment forms"
                              : isApplicationsScreen
                                ? "application"
                                : undefined;

  const handleUpdateTemplate = async () => {
    if (!currentTemplateId) {
      message.warning("No active template selected to update.");
      return;
    }
    if (!canEditGridTemplates) {
      message.warning("You do not have permission to update templates.");
      return;
    }

    setIsUpdating(true);
    try {
      // 1. Get current visible columns dataIndexes
      const visibleColumnIndexes = columnsForFilter
        .filter((col) => col.isGride)
        .map((col) =>
          Array.isArray(col.dataIndex)
            ? col.dataIndex.join(".")
            : col.dataIndex,
        );

      // 2. Get current filters in API format
      const currentApiFilters = transformFiltersForApi(
        filtersState,
        columns[screenName] || [],
      );

      const payload = {
        columns: visibleColumnIndexes,
        filters: currentApiFilters,
        columnLabels: (columns[screenName] || []).reduce((acc, col) => {
          const key = Array.isArray(col?.dataIndex)
            ? col.dataIndex.join(".")
            : col?.dataIndex;
          if (key) acc[String(key)] = String(col?.title || key);
          return acc;
        }, {}),
      };

      await dispatch(
        updateGridTemplate({
          id: currentTemplateId,
          payload: {
            ...payload,
            ...(gridTemplateType ? { templateType: gridTemplateType } : {}),
          },
          type: gridTemplateType,
        }),
      ).unwrap();

      MyAlert("success", "Success", "Template updated successfully");

      console.log(
        "✅ Update successful, re-fetching details via viewById slice...",
      );

      // 1. Refresh the specific view details in Redux
      // This will trigger the global synchronization via SaveViewMenu's observers
      dispatch(
        getViewById({
          id: currentTemplateId,
          type: gridTemplateType,
        }),
      );

      // 2. Refresh the overall list
      dispatch(
        getGridTemplates(gridTemplateType ? { type: gridTemplateType } : {}),
      );

      if (isApplicationsScreen) {
        await dispatch(
          getApplicationsWithFilter({
            templateId: currentTemplateId,
            page: 1,
            limit: 500,
          }),
        );
      } else if (isPaymentFormsScreen) {
        await dispatch(
          getPaymentFormsWithFilter({
            templateId: currentTemplateId,
            page: 1,
            limit: 500,
          }),
        );
      } else if (isMembersScreen) {
        await dispatch(
          getSubscriptionsWithTemplate({
            templateId: currentTemplateId,
            page: 1,
            limit: 500,
          }),
        );
      } else if (isEventsScreen) {
        bumpEventsReload();
      } else if (isCreditNotesScreen) {
        bumpCreditNotesReload();
      } else if (isJournalAdjustmentsScreen) {
        bumpJournalAdjustmentsReload();
      } else if (isOnlinePaymentScreen) {
        bumpOnlinePaymentsReload();
      } else if (isRefundsScreen) {
        bumpRefundsReload();
      } else if (isWriteOffsScreen) {
        bumpWriteOffsReload();
      } else if (isGeneralLedgerScreen) {
        bumpGeneralLedgerReload();
      } else if (isReconciliationScreen) {
        bumpReconciliationReload();
      } else if (isMembershipListingReportScreen) {
        bumpMembershipListingReportReload();
      } else if (isStatisticsReportScreen) {
        bumpMembershipStatisticsReportReload();
      } else if (isWorkplaceBreakdownReportScreen) {
        bumpWorkplaceBreakdownReportReload();
      } else if (isCreditorsListReportScreen) {
        bumpCreditorsListReportReload();
      } else if (isDebtorsListReportScreen) {
        bumpDebtorsListReportReload();
      }
    } catch (error) {
      console.error("Error updating template:", error);
      MyAlert("error", "Error", error?.message || "Failed to update template");
    } finally {
      setIsUpdating(false);
    }
  };

  const handleChange = (columnKey, checked, screen, width) => {
    const updated = columnsForFilter.map((col) => {
      if (getColumnIdentity(col) === columnKey) {
        return { ...col, isGride: checked };
      }
      return col;
    });

    const changed = updated.find((col) => getColumnIdentity(col) === columnKey);
    if (!changed) return;
    const withoutChanged = updated.filter(
      (col) => getColumnIdentity(col) !== columnKey,
    );
    const selected = withoutChanged.filter((col) => col.isGride);
    const unselected = withoutChanged
      .filter((col) => !col.isGride)
      .sort((a, b) =>
        String(a?.title || "").localeCompare(
          String(b?.title || ""),
          undefined,
          {
            sensitivity: "base",
          },
        ),
      );
    const reordered = checked
      ? [...selected, changed, ...unselected]
      : [...selected, ...unselected, changed].sort((a, b) => {
          if (a.isGride && !b.isGride) return -1;
          if (!a.isGride && b.isGride) return 1;
          if (!a.isGride && !b.isGride) {
            return String(a?.title || "").localeCompare(
              String(b?.title || ""),
              undefined,
              {
                sensitivity: "base",
              },
            );
          }
          return 0;
        });

    setColumnsForFilter(reordered);
    const newData = reordered.filter((col) => col.isGride);
    setColumnsDragbe(newData);
    handleCheckboxFilterChange(columnKey, checked, screen, width);
    if (reorderGridColumns) {
      const keys = reordered
        .filter((c) => c.isGride)
        .map((c) =>
          Array.isArray(c.dataIndex) ? c.dataIndex.join(".") : c.dataIndex,
        );
      reorderGridColumns(screenName, keys);
    }
  };
  const [checkBoxData, setcheckBoxData] = useState();
  useEffect(() => {
    setcheckBoxData(columns?.[screenName]);
  }, [columns]);

  const widthMapping = {
    RegNo: 100,
    Name: 120,
    Rank: 140,
    Duty: 100,
    Station: 120,
    Distric: 120,
    Division: 120,
    Address: 220,
  };

  const getColumnWidth = (key) => widthMapping[key] || 120;

  const searchInFilters = (query) => {
    setSearchQuery(query);
    const normalizedQuery = query.trim().toLowerCase();
    const filteredResults = columnsForFilter?.map((item) => {
      return {
        ...item,
        isVisible: item.title.toLowerCase().includes(normalizedQuery),
      };
    });
    setColumnsForFilter(filteredResults);
  };

  const resetColumnMenuVisibility = () => {
    setColumnsForFilter((prev = []) =>
      prev.map((item) => ({
        ...item,
        isVisible: true,
      })),
    );
  };

  const handleDragStart = (index) => {
    setDraggingIndex(index);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = (dropIndex) => {
    if (draggingIndex === null || draggingIndex === dropIndex) {
      setDraggingIndex(null);
      return;
    }

    const reorderedColumns = [...(columnsForFilter || [])];
    const [moved] = reorderedColumns.splice(draggingIndex, 1);
    reorderedColumns.splice(dropIndex, 0, moved);

    setColumnsForFilter(reorderedColumns);
    setColumnsDragbe(reorderedColumns.filter((col) => col.isGride));
    if (reorderGridColumns) {
      const keys = reorderedColumns
        .filter((c) => c.isGride)
        .map((c) =>
          Array.isArray(c.dataIndex) ? c.dataIndex.join(".") : c.dataIndex,
        );
      reorderGridColumns(screenName, keys);
    }
    setDraggingIndex(null);
  };

  const menu = (
    <Menu>
      <Menu.Item
        key="search"
        disabled
        style={{ cursor: "default", padding: "8px" }}
      >
        <Input
          suffix={<SearchOutlined />}
          placeholder="Search columns..."
          value={searchQuery}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => searchInFilters(e.target.value)}
        />
      </Menu.Item>
      <Divider style={{ margin: "4px 0" }} />
      <div
        style={{
          maxHeight: "250px",
          overflowY: "auto",
          overflowX: "hidden",
          padding: "4px 12px",
        }}
      >
        <Row>
          {columnsForFilter?.map(
            (col, index) =>
              col.isVisible !== false && (
                <Col span={24} key={col.key || col.title || col.dataIndex}>
                  <div
                    draggable
                    onDragStart={() => handleDragStart(index)}
                    onDragOver={handleDragOver}
                    onDrop={() => handleDrop(index)}
                    onDragEnd={() => setDraggingIndex(null)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      marginBottom: "8px",
                      opacity: draggingIndex === index ? 0.5 : 1,
                      cursor: "move",
                    }}
                  >
                    <HolderOutlined
                      style={{ color: "#999", fontSize: 14, cursor: "grab" }}
                      onMouseDown={(e) => e.stopPropagation()}
                    />
                    <Checkbox
                      style={{
                        width: "100%",
                        fontSize: "13px",
                        fontWeight: 500,
                        color: "#444",
                      }}
                      onChange={(e) => {
                        handleChange(
                          getColumnIdentity(col),
                          e.target.checked,
                          screenName,
                          col?.width,
                        );
                      }}
                      onMouseDown={(e) => e.stopPropagation()} // Stop menu closure on click
                      checked={col.isGride}
                    >
                      <span title={col?.contextLabel || ""}>
                        {col?.title}
                        {col?.contextLabel ? (
                          <span style={{ color: "#777", fontSize: 12 }}>
                            {" "}
                            ({col.contextLabel})
                          </span>
                        ) : null}
                      </span>
                    </Checkbox>
                  </div>
                </Col>
              ),
          )}
        </Row>
      </div>
      {canEditGridTemplates && hasUnsavedViewChanges && (
        <>
          <Divider style={{ margin: "4px 0" }} />
          <div style={{ padding: "12px" }}>
            <Button
              className="butn primary-btn"
              icon={<SaveOutlined />}
              loading={isUpdating}
              onClick={(e) => {
                e.stopPropagation();
                handleUpdateTemplate();
              }}
              disabled={!currentTemplateId}
              style={{ width: "100%", height: "36px" }}
            >
              Update Template
            </Button>
          </div>
        </>
      )}
    </Menu>
  );
  return (
    <Dropdown
      popupRender={() => menu}
      trigger={["click"]}
      placement="bottomRight"
      open={menuOpen}
      onOpenChange={(open) => {
        setMenuOpen(open);
        if (open) {
          resetColumnMenuVisibility();
        } else {
          setSearchQuery("");
          resetColumnMenuVisibility();
        }
      }}
      overlayStyle={{
        width: 220,
        padding: "0px",
        boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
        borderRadius: "8px",
        overflow: "hidden",
      }}
    >
      <Button className="transparent-bg">{title}</Button>
    </Dropdown>
  );
}
export default Gridmenu;
