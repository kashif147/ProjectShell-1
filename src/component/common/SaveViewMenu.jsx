import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Button,
  Spin,
  Input,
  Divider,
} from "antd";
import { Modal } from "../../ui/modal";
import { Dropdown } from "../../ui/dropdown";
import { PopConfirm } from "../../ui/popconfirm";
import { message } from "../../ui/feedback";
import {
  SettingOutlined,
  StarOutlined,
  StarFilled,
  CloseOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import { useDispatch, useSelector } from "react-redux";
import {
  getGridTemplates,
  deleteGridTemplate,
  setDefaultGridTemplate,
} from "../../features/template/templateFiltersColumnApi";
import { useAuthorization } from "../../context/AuthorizationContext";
import {
  getViewById,
  clearSelectedView,
} from "../../features/views/ViewByIdSlice";
import {
  setActiveTemplateId,
  clearActiveTemplateId,
} from "../../features/views/ActiveTemplateSlice";
import { getApplicationsWithFilter } from "../../features/applicationwithfilterslice";
import { getPaymentFormsWithFilter } from "../../features/paymentFormsWithFilterSlice";
import { getSubscriptionsWithTemplate } from "../../features/subscription/subscriptionSlice";
import { getProfilesWithFilter } from "../../features/profiles/ProfileSlice";
import { useTableColumns } from "../../context/TableColumnsContext ";
import { useFilters } from "../../context/FilterContext";
import { useLocation } from "react-router-dom";
import axios from "axios";
import MyAlert from "./MyAlert";
import MyInput from "./MyInput";
import { resolveTemplatesApiUrl } from "../../config/gridTemplateRouting";
import {
  getLabelToKeyMap,
  normalizeViewTemplatePayload,
  transformFiltersForApi,
  transformFiltersFromApi,
} from "../../utils/filterUtils";
import {
  setTemplateId,
  initializeWithTemplate,
  resetInitialization,
} from "../../features/applicationwithfilterslice";
import {
  setPaymentFormsTemplateId,
  initializePaymentFormsWithTemplate,
  resetPaymentFormsInitialization,
} from "../../features/paymentFormsWithFilterSlice";
import { resetScreenChanged } from "../../features/views/ScreenFilterChangSlice";
import { bumpCreditNotesReload } from "../../utils/creditNotesWorkspace";
import { bumpEventsReload, bumpAttendeesReload } from "../../utils/eventsWorkspace";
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
import {
  GRID_SYSTEM_DEFAULT_PAGES,
  buildVisibleColumnKeys,
  buildColumnLabelsMap,
} from "../../config/gridColumnDefaults";
import {
  GRID_SCREEN_PATH_TO_TEMPLATE_TYPE,
  isGridTemplateRoute,
} from "../../utils/gridTemplateRoutes";
import {
  buildTemplateMetaWithVisibleFilters,
  persistVisibleFiltersToStorage,
  resolveTemplateVisibleFilters,
} from "../../utils/gridTemplateVisibleFilters";

const SaveViewMenu = ({ className, style }) => {
  const dispatch = useDispatch();
  const location = useLocation();
  const { hasAnyRole } = useAuthorization();
  const canEditGridTemplates = hasAnyRole(["ASU"]) /* Phase B / Z9: tenant administrator (SU retired) */;
  const { templates, loading, templatesFetching } = useSelector(
    (state) => state.templateFiltersColumnApi,
  );

  /** Bust Dropdown cache + drive re-render when any template’s isDefault changes after API refresh */
  const templateListRenderKey = useMemo(() => {
    if (!templates) return "none";
    const sys = templates.systemDefault
      ? `${String(templates.systemDefault._id)}:${
          templates.systemDefault.isDefault ? 1 : 0
        }`
      : "nosys";
    const user =
      (templates.userTemplates || [])
        .map(
          (t) =>
            `${String(t._id)}:${
              t && (t.isDefault === true || t.isDefault === "true") ? 1 : 0
            }`,
        )
        .join(",") || "";
    return `${sys}|${user}`;
  }, [templates]);
  const { currentTemplateId } = useSelector(
    (state) => state.applicationWithFilter,
  );
  const { currentTemplateId: paymentFormsTemplateId } = useSelector(
    (state) => state.paymentFormsWithFilter || {},
  );
  const { activeTemplateId } = useSelector((state) => state.activeTemplate);
  const { selectedView, loading: viewLoading, error: viewByIdError } = useSelector(
    (state) => state.viewById,
  );
  /** Re-run apply when getViewById content changes (application templates often need full detail for filters). */
  const keyForView = (v) =>
    v
      ? `${String(v._id)}|${JSON.stringify(v?.filters)}|${JSON.stringify(
          v?.columns,
        )}|${JSON.stringify(
          v?.meta?.visibleToolbarFilters || v?.visibleFilters,
        )}`
      : "";
  const viewTemplateDetailKey = useMemo(
    () => keyForView(selectedView),
    [selectedView],
  );
  const { columns, applyTemplate, selectedTemplates, updateSelectedTemplate } =
    useTableColumns();
  const {
    activePage,
    filtersState,
    applyTemplateFilters,
    getVisibleFiltersForSave,
    acknowledgeUserChoseNewTemplate,
    hasUserOverriddenTemplateFilters,
  } = useFilters();
  /**
   * TableColumnsContext uses "Members" for the grid; FilterContext activePage for /membership
   * is "Membership". Column defs must use "Members" for transforms + applyTemplate.
   */
  const tableColumnScreen =
    activePage === "Membership" ? "Members" : activePage;
  const isPaymentFormsPage =
    (location.pathname || "").toLowerCase() === "/paymentforms";
  const [activeView, setActiveView] = useState("Default View");
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [viewName, setViewName] = useState("");
  const [saving, setSaving] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Screen key for columns/filters must match FilterContext `activePage` (not a separate path map).

  // Determine screen name for filtering templates
  const rawScreenName = location.pathname.split("/").pop() || "application";
  const screenNameForApi = rawScreenName.toLowerCase(); // API uses 'application'

  // Application screens map to 'application' templateType
  const screenMapping = GRID_SCREEN_PATH_TO_TEMPLATE_TYPE;

  const normalizeTemplateType = (type) =>
    String(type || "")
      .trim()
      .toLowerCase();
  const targetTemplateType =
    screenMapping[screenNameForApi] || screenNameForApi;
  const isGridTemplateScreen = isGridTemplateRoute(location.pathname);
  const isMembersTemplateType =
    normalizeTemplateType(targetTemplateType) === "member" ||
    normalizeTemplateType(targetTemplateType) === "members";
  const isTemplateForCurrentType = (template) =>
    normalizeTemplateType(template?.templateType) ===
      normalizeTemplateType(targetTemplateType) ||
    (normalizeTemplateType(targetTemplateType) === "members" &&
      normalizeTemplateType(template?.templateType) === "subscription");

  const resolvedCurrentTemplateId =
    (isPaymentFormsPage ? paymentFormsTemplateId : currentTemplateId) ||
    activeTemplateId;

  const isActiveSystemDefault = useMemo(() => {
    const id = String(resolvedCurrentTemplateId || "").trim();
    if (!id) return true;
    if (!templates) return false;
    if (String(templates.systemDefault?._id) === id) return true;
    return (templates.userTemplates || []).some(
      (t) => String(t._id) === id && t.systemDefault === true,
    );
  }, [resolvedCurrentTemplateId, templates]);

  const initializeScreenWithTemplate = (templateId) => {
    if (isPaymentFormsPage) {
      dispatch(initializePaymentFormsWithTemplate(templateId));
      return;
    }
    dispatch(initializeWithTemplate(templateId));
  };

  const resetScreenInitState = () => {
    dispatch(resetInitialization());
    dispatch(resetPaymentFormsInitialization());
  };

  const setScreenTemplateId = (templateId) => {
    if (isPaymentFormsPage) {
      dispatch(setPaymentFormsTemplateId(templateId));
      return;
    }
    dispatch(setTemplateId(templateId));
  };

  const fetchListingByTemplate = (templateId) => {
    if (isMembersTemplateType) {
      dispatch(
        getSubscriptionsWithTemplate({
          templateId: templateId || "",
          page: 1,
          limit: 500,
        }),
      );
      return;
    }
    if (isPaymentFormsPage) {
      dispatch(
        getPaymentFormsWithFilter({
          templateId: templateId || "",
          page: 1,
          limit: 500,
        }),
      );
      return;
    }
    if (activePage === "Applications" && templateId) {
      dispatch(
        getApplicationsWithFilter({
          templateId,
          page: 1,
          limit: 500,
        }),
      );
      return;
    }
    if (activePage === "Profile") {
      dispatch(
        getProfilesWithFilter({
          templateId: templateId || "",
          page: 1,
          limit: 500,
        }),
      );
      return;
    }
    if (activePage === "Events") {
      bumpEventsReload();
      return;
    }
    if (activePage === "Attendees") {
      bumpAttendeesReload();
      return;
    }
    if (activePage === "CreditNotes") {
      bumpCreditNotesReload();
      return;
    }
    if (activePage === "JournalAdjustments") {
      bumpJournalAdjustmentsReload();
      return;
    }
    if (activePage === "OnlinePayment") {
      bumpOnlinePaymentsReload();
      return;
    }
    if (activePage === "Refunds") {
      bumpRefundsReload();
      return;
    }
    if (activePage === "WriteOffs") {
      bumpWriteOffsReload();
      return;
    }
    if (activePage === "GeneralLedger") {
      bumpGeneralLedgerReload();
      return;
    }
    if (activePage === "Reconciliation") {
      bumpReconciliationReload();
    }
    if (activePage === "MembershipListingReport") {
      bumpMembershipListingReportReload();
    }
    if (activePage === "StatisticsReport") {
      bumpMembershipStatisticsReportReload();
    }
    if (activePage === "WorkplaceBreakdownReport") {
      bumpWorkplaceBreakdownReportReload();
    }
    if (activePage === "CreditorsListReport") {
      bumpCreditorsListReportReload();
    }
    if (activePage === "DebtorsListReport") {
      bumpDebtorsListReportReload();
    }
  };

  const transformFiltersForApply = useCallback(
    (apiFilters) => {
      return transformFiltersFromApi(
        apiFilters,
        columns[tableColumnScreen] || [],
        { templateType: targetTemplateType },
      );
    },
    [columns, tableColumnScreen, targetTemplateType],
  );

  /** Apply a template (list item or getViewById detail) to columns + filter chips + fetches. */
  const applyViewPayloadToState = useCallback(
    (t) => {
      t = normalizeViewTemplatePayload(t);
      if (!t) return;
      const colScreen = tableColumnScreen;
      let rawFilters = t.filters || {};
      if (typeof rawFilters === "string") {
        try {
          rawFilters = JSON.parse(rawFilters);
        } catch {
          rawFilters = {};
        }
      }
      const transformedFilters = transformFiltersForApply(rawFilters);

      applyTemplate(
        colScreen,
        t.columns || [],
        templates?.systemDefault?.columns || [],
        t.columnLabels || {},
        templates?.systemDefault?.columnLabels || {},
      );
      applyTemplateFilters(transformedFilters, {
        savedVisibleFilters: resolveTemplateVisibleFilters(
          t,
          targetTemplateType,
        ),
      });
      setActiveView(t.name);
      initializeScreenWithTemplate(t._id || "");
      // Members list fetch is owned by pages/subscription/Memebers.js after init.
      if (!isMembersTemplateType) {
        fetchListingByTemplate(t._id || "");
      }
      dispatch(resetScreenChanged({ screen: activePage }));
    },
    [
      tableColumnScreen,
      applyTemplate,
      applyTemplateFilters,
      activePage,
      columns,
      dispatch,
      isMembersTemplateType,
      templates,
      transformFiltersForApply,
    ],
  );

  const buildColumnLabelsMap = (screenColumns = []) =>
    screenColumns.reduce((acc, col) => {
      const key = Array.isArray(col?.dataIndex)
        ? col.dataIndex.join(".")
        : col?.dataIndex;
      if (key) acc[String(key)] = String(col?.title || key);
      return acc;
    }, {});

  useEffect(() => {
    if (!isGridTemplateScreen) return;
    dispatch(getGridTemplates({ type: targetTemplateType }));
  }, [dispatch, targetTemplateType, isGridTemplateScreen]);

  // Consolidate Initialization Logic: Reset and Apply Template on Screen Change
  const lastScreen = React.useRef(null);
  /** Only run full applyTemplate/applyTemplateFilters when switching to a new template id — not on getViewById refetch of the same view (that was stomping user edits and hiding Save). */
  const lastAppliedTemplateIdRef = React.useRef(null);
  /** Skip re-applying list init when getGridTemplates refetches the same screen + template. */
  const lastListingInitKeyRef = React.useRef(null);
  const lastViewByIdRequestRef = React.useRef(null);
  /** When user picks a view from the menu, allow one effect run even if hasUserOverridden is true (races with other updates). */
  const viewMenuPickForceApplyRef = React.useRef(false);
  useEffect(() => {
    if (!isGridTemplateScreen) return;
    // 🛡️ Always reset immediately IF AND ONLY IF the screen actually changed
    if (lastScreen.current !== targetTemplateType) {
      lastAppliedTemplateIdRef.current = null;
      lastListingInitKeyRef.current = null;
      lastViewByIdRequestRef.current = null;
      dispatch(resetScreenChanged({}));
      resetScreenInitState();
      dispatch(clearActiveTemplateId());
      dispatch(clearSelectedView());
      lastScreen.current = targetTemplateType;
    }

    if (templatesFetching || !templates) {
      return;
    }

    // 1. Check if we have a persisted view in context for this screen
    const persistedTemplate = selectedTemplates[targetTemplateType];

    // 2. Fall back to user default or system default
    const systemView = isTemplateForCurrentType(templates.systemDefault)
      ? templates.systemDefault
      : templates.userTemplates?.find(
          (t) => t.systemDefault && isTemplateForCurrentType(t),
        ) || null;

    const userViews =
      templates.userTemplates?.filter((t) => isTemplateForCurrentType(t)) || [];

    const defaultView = userViews.find((t) => t.isDefault);

    const templateToApply =
      persistedTemplate && isTemplateForCurrentType(persistedTemplate)
        ? persistedTemplate
        : defaultView || systemView || null;

    const listingInitKey = templateToApply
      ? `${targetTemplateType}|${String(templateToApply._id)}`
      : `${targetTemplateType}|local`;

    if (lastListingInitKeyRef.current === listingInitKey) {
      return;
    }
    lastListingInitKeyRef.current = listingInitKey;

    if (templateToApply) {
      const usingPersisted =
        persistedTemplate &&
        isTemplateForCurrentType(persistedTemplate) &&
        String(persistedTemplate._id) === String(templateToApply._id);
      handleApplyView(templateToApply, !usingPersisted);
      return;
    }

    const page = GRID_SYSTEM_DEFAULT_PAGES[targetTemplateType];
    const colScreen = tableColumnScreen;
    if (page?.columns?.length) {
      const columnKeys = buildVisibleColumnKeys(page.columns);
      const labels = buildColumnLabelsMap(page.columns);
      applyTemplate(colScreen, columnKeys, columnKeys, labels, labels);
      applyTemplateFilters(transformFiltersForApply(page.filters || {}), {
        savedVisibleFilters: Array.isArray(page.visibleFilters)
          ? page.visibleFilters
          : null,
      });
    }
    setActiveView("System default (local)");
    dispatch(setActiveTemplateId(null));
    initializeScreenWithTemplate("");
    dispatch(resetScreenChanged({ screen: activePage }));
  }, [
    dispatch,
    targetTemplateType,
    templateListRenderKey,
    templatesFetching,
    isMembersTemplateType,
    isGridTemplateScreen,
  ]);

  useEffect(() => {
    if (!isGridTemplateScreen || !activeTemplateId) {
      if (!activeTemplateId) {
        lastViewByIdRequestRef.current = null;
      }
      return;
    }
    const requestKey = `${targetTemplateType}|${String(activeTemplateId)}`;
    if (lastViewByIdRequestRef.current === requestKey) {
      return;
    }
    lastViewByIdRequestRef.current = requestKey;
    dispatch(getViewById({ id: activeTemplateId, type: targetTemplateType }));
  }, [dispatch, activeTemplateId, targetTemplateType]);

  // If GET /templates/:id fails transiently, apply from the list payload so the grid can still init.
  useEffect(() => {
    if (!isGridTemplateScreen || !activeTemplateId || viewLoading) return;
    if (selectedView || !viewByIdError || !templates) return;
    const tid = String(activeTemplateId);
    const fromList = [
      templates.systemDefault,
      ...(templates.userTemplates || []),
    ].find(
      (t) =>
        t &&
        String(t._id) === tid &&
        isTemplateForCurrentType(t),
    );
    if (!fromList) return;
    applyViewPayloadToState(fromList);
  }, [
    isGridTemplateScreen,
    activeTemplateId,
    viewLoading,
    selectedView,
    viewByIdError,
    templates,
    applyViewPayloadToState,
  ]);

  // Apply template settings when view details are fetched (once per active template id)
  useEffect(() => {
    if (!isGridTemplateScreen) return;
    if (!activeTemplateId) {
      lastAppliedTemplateIdRef.current = null;
      return;
    }
    // selectedView/activeTemplateId are single global values (not scoped per
    // screen) and don't clear synchronously on route change, so on the first
    // render after switching screens this effect can still see the PREVIOUS
    // screen's stale view here even though its _id still happens to match
    // activeTemplateId (both stale from the same render). Checking the
    // fetched document's own templateType - not just timing - is what
    // actually prevents a cross-screen template (e.g. Events) from being
    // applied onto a different screen's columns (e.g. Attendees).
    if (
      !selectedView ||
      String(selectedView._id) !== String(activeTemplateId) ||
      !isTemplateForCurrentType(selectedView)
    ) {
      return;
    }
    if (viewTemplateDetailKey) {
      if (lastAppliedTemplateIdRef.current === viewTemplateDetailKey) {
        viewMenuPickForceApplyRef.current = false;
        return;
      }
    }
    const forceFromViewMenu = viewMenuPickForceApplyRef.current;
    viewMenuPickForceApplyRef.current = false;
    if (hasUserOverriddenTemplateFilters() && !forceFromViewMenu) {
      // Do not set lastAppliedTemplateIdRef — we did not apply; a later run or save flow may apply
      return;
    }
    lastAppliedTemplateIdRef.current = viewTemplateDetailKey;

    applyViewPayloadToState(normalizeViewTemplatePayload(selectedView));
  }, [
    viewTemplateDetailKey,
    activeTemplateId,
    applyViewPayloadToState,
    hasUserOverriddenTemplateFilters,
    isGridTemplateScreen,
  ]);

  const handleApplyView = (
    template,
    shouldPersist = true,
    { userPickedView = false } = {},
  ) => {
    if (userPickedView) {
      acknowledgeUserChoseNewTemplate();
      viewMenuPickForceApplyRef.current = true;
      lastListingInitKeyRef.current = null;
      lastViewByIdRequestRef.current = null;
      // Reset so the getViewById follow-up is allowed to run (list payloads often
      // omit or shallow-copy filters; the detail response is the source of truth).
      lastAppliedTemplateIdRef.current = null;
      dispatch(clearSelectedView());
      // Best-effort UI while the detail request is in flight (if list has columns/filters).
      applyViewPayloadToState(template);
      // Do NOT set lastAppliedTemplateIdRef to the new id here — if we did, the
      // effect would hit lastApplied===id and skip applying selectedView from the API.
    }
    dispatch(setActiveTemplateId(template._id || null));

    // Update context persistence
    if (shouldPersist) {
      updateSelectedTemplate(targetTemplateType, template);
    }
  };

  /** Star sets this view as the default. It is not a toggle: the filled star is informational only. */
  const handleSetAsDefaultView = (id) => {
    dispatch(
      setDefaultGridTemplate({ id, isDefault: true, type: targetTemplateType }),
    )
      .unwrap()
      .then((result) => {
        const templatesData = result?.templates;
        MyAlert("success", "Success", "Default view set successfully");
        acknowledgeUserChoseNewTemplate();
        const t =
          templatesData?.userTemplates?.find(
            (x) => String(x._id) === String(id),
          ) ||
          (templatesData?.systemDefault &&
          String(templatesData.systemDefault._id) === String(id)
            ? templatesData.systemDefault
            : null);
        if (t) {
          updateSelectedTemplate(targetTemplateType, t);
        }
        dispatch(setActiveTemplateId(id));
        fetchListingByTemplate(id);
      })
      .catch((error) => {
        console.error("Error setting default view:", error);
        MyAlert(
          "error",
          "Error",
          error?.message || "Failed to update default view",
        );
      });
  };

  const handleDeleteView = (id) => {
    dispatch(deleteGridTemplate({ id, type: targetTemplateType }))
      .unwrap()
      .then(() => {
        MyAlert("success", "Success", "View deleted successfully");

        // If the deleted view was active, we need to clear it so initialization can reset to system default
        if (id === activeTemplateId) {
          lastListingInitKeyRef.current = null;
          lastViewByIdRequestRef.current = null;
          dispatch(setActiveTemplateId(null));
          updateSelectedTemplate(targetTemplateType, null);
        }

        dispatch(getGridTemplates({ type: targetTemplateType })); // This will trigger the useEffect initialization
      })
      .catch((error) => {
        console.error("Error deleting view:", error);
        MyAlert("error", "Error", error?.message || "Failed to delete view");
      });
  };

  const handleSaveView = async () => {
    if (!viewName.trim()) {
      message.error("Please enter a view name");
      return;
    }

    const savedViewName = viewName.trim();
    setSaving(true);
    try {
      // 1. Gather and transform filters
      const activeFilters = transformFiltersForApi(
        filtersState,
        columns[tableColumnScreen] || [],
        { templateType: targetTemplateType },
      );

      // 2. Gather visible columns
      const screenColumns = columns[tableColumnScreen] || [];
      const visibleColumns = screenColumns
        .filter((col) => col.isGride === true)
        .map((col) =>
          Array.isArray(col.dataIndex)
            ? col.dataIndex.join(".")
            : col.dataIndex,
        );

      // 3. Construct payload
      const preservedVisibleFilters = getVisibleFiltersForSave();
      const payload = {
        name: savedViewName,
        templateType: targetTemplateType,
        filters: activeFilters,
        columns: visibleColumns,
        columnLabels: buildColumnLabelsMap(screenColumns),
        visibleFilters: preservedVisibleFilters,
        meta: buildTemplateMetaWithVisibleFilters(
          selectedView?.meta,
          preservedVisibleFilters,
        ),
        isDefault: isActiveSystemDefault,
      };

      const token = localStorage.getItem("token");
      const API_URL = resolveTemplatesApiUrl(targetTemplateType);

      await axios.post(API_URL, payload, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      MyAlert(
        "success",
        "Success",
        `View "${savedViewName}" saved successfully`,
      );
      setIsModalVisible(false);
      setViewName("");

      // 1. Refresh the templates list first and WAIT for it
      const templatesResponse = await dispatch(
        getGridTemplates({ type: targetTemplateType }),
      ).unwrap();

      // 2. Find the newly saved template in the refreshed list
      const savedTemplate = templatesResponse.userTemplates?.find(
        (t) => t.name === savedViewName && isTemplateForCurrentType(t),
      );

      if (savedTemplate) {
        persistVisibleFiltersToStorage(
          targetTemplateType,
          savedTemplate._id,
          preservedVisibleFilters,
        );
        const enrichedTemplate = {
          ...savedTemplate,
          visibleFilters: preservedVisibleFilters,
          meta: buildTemplateMetaWithVisibleFilters(
            savedTemplate.meta,
            preservedVisibleFilters,
          ),
        };
        handleApplyView(enrichedTemplate, true, { userPickedView: true });
        // Re-apply from the template payload: getViewById effect can skip when
        // hasUserOverriddenTemplateFilters is still true, leaving the chip UI out of sync.
        const tFilters = transformFiltersForApply(
          enrichedTemplate.filters || {},
        );
        const colScreen = tableColumnScreen;
        applyTemplate(
          colScreen,
          enrichedTemplate.columns || [],
          templatesResponse?.systemDefault?.columns || [],
          enrichedTemplate.columnLabels || {},
          templatesResponse?.systemDefault?.columnLabels || {},
        );
        applyTemplateFilters(tFilters, {
          savedVisibleFilters:
            resolveTemplateVisibleFilters(
              enrichedTemplate,
              targetTemplateType,
            ) || preservedVisibleFilters,
        });
        setActiveView(savedViewName);
        lastAppliedTemplateIdRef.current = keyForView(savedTemplate);
        initializeScreenWithTemplate(savedTemplate._id || "");
        dispatch(resetScreenChanged({ screen: activePage }));
      }

      // 3. Refresh the grid data
      fetchListingByTemplate(
        savedTemplate?._id || resolvedCurrentTemplateId || "",
      );
    } catch (error) {
      console.error("Error saving template:", error);
      const apiMsg =
        error.response?.data?.message ||
        error.response?.data?.error?.message ||
        error.response?.data?.data ||
        (typeof error.response?.data === "string" ? error.response.data : null);
      MyAlert(
        "error",
        "Error",
        apiMsg || error.message || "Failed to save template",
      );
    } finally {
      setSaving(false);
    }
  };

  const renderTemplateItem = (template, isPinned = false) => (
    <div
      key={template._id}
      style={{
        padding: "8px 12px",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        cursor: "pointer",
        background: activeView === template.name ? "#f0f7ff" : "transparent",
      }}
      onClick={() => handleApplyView(template, true, { userPickedView: true })}
    >
      <span style={{ fontSize: 14, color: "#333" }}>{template.name}</span>
      <div
        style={{ display: "flex", gap: 12, alignItems: "center" }}
        onClick={(e) => e.stopPropagation()}
      >
        {isPinned ? (
          <StarFilled
            style={{ color: "var(--app-brand-accent)", fontSize: 16, cursor: "default" }}
            title="This is your default view. Star another view to change it."
            aria-label="This is your default view"
            role="img"
          />
        ) : (
          <StarOutlined
            style={{ color: "#555", fontSize: 16, cursor: "pointer" }}
            title="Set as default view"
            onClick={() => handleSetAsDefaultView(template._id)}
            aria-label="Set as default view"
            role="button"
          />
        )}
        {canEditGridTemplates && !template.systemDefault && (
          <PopConfirm
            title="Delete this view?"
            onConfirm={() => handleDeleteView(template._id)}
            okText="Yes"
            cancelText="No"
          >
            <CloseOutlined
              style={{ color: "#555", fontSize: 16, cursor: "pointer" }}
            />
          </PopConfirm>
        )}
      </div>
    </div>
  );

  const menu = (
    <div
      style={{
        minWidth: 240,
        background: "#fff",
        border: "1px solid #f0f0f0",
        borderRadius: 4,
        boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
      }}
    >
      {loading || templatesFetching ? (
        <div style={{ padding: "20px", textAlign: "center" }}>
          <Spin size="small" />
        </div>
      ) : (
        (() => {
          const userViews =
            templates?.userTemplates?.filter((t) =>
              isTemplateForCurrentType(t),
            ) || [];
          const hasUserDefault = userViews.some(
            (t) => t.isDefault === true || t.isDefault === "true",
          );
          /** Only one filled star: user default wins over system; first user default wins if API returns duplicates */
          const defaultUserTemplate = userViews.find(
            (t) => t.isDefault === true || t.isDefault === "true",
          );
          const isSystemDefaultPinned = !hasUserDefault;

          return (
            <>
              {/* Select View Header */}
              <div
                style={{
                  padding: "8px 12px",
                  fontSize: 13,
                  color: "#999",
                  fontWeight: 500,
                }}
              >
                Select View
              </div>

              {templates?.systemDefault &&
                isTemplateForCurrentType(templates.systemDefault) &&
                renderTemplateItem(
                  templates.systemDefault,
                  isSystemDefaultPinned,
                )}

              <Divider style={{ margin: "4px 0" }} />

              {/* Manage Views Header */}
              <div
                style={{
                  padding: "8px 12px",
                  fontSize: 13,
                  color: "#999",
                  fontWeight: 500,
                }}
              >
                Manage Views
              </div>

              {canEditGridTemplates && (
                <div
                  style={{
                    padding: "6px 12px",
                    display: "flex",
                    alignItems: "center",
                    cursor: "pointer",
                    color: "#555",
                    fontSize: 14,
                  }}
                  onClick={() => setIsModalVisible(true)}
                >
                  <PlusOutlined style={{ marginRight: 8, fontSize: 16 }} /> Save
                  Current View
                </div>
              )}

              {userViews.map((template) =>
                renderTemplateItem(
                  template,
                  !!(
                    defaultUserTemplate &&
                    String(template._id) === String(defaultUserTemplate._id)
                  ),
                ),
              )}
            </>
          );
        })()
      )}
    </div>
  );

  if (!isGridTemplateScreen) {
    return null;
  }

  return (
    <div
      className={className}
      style={{ display: "flex", alignItems: "center", gap: "8px", ...style }}
    >
      <Dropdown
        key={templateListRenderKey}
        trigger={["click"]}
        placement="bottomLeft"
        open={menuOpen}
        onOpenChange={setMenuOpen}
        popupRender={() => menu}
      >
        <Button
          onClick={(e) => e.preventDefault()}
          className="butn gray-btm ms-2"
        >
          <SettingOutlined style={{ fontSize: 18, cursor: "pointer" }} />
          {activeView}
        </Button>
      </Dropdown>

      <Modal
        title="Save Current View"
        open={isModalVisible}
        onOk={handleSaveView}
        onCancel={() => setIsModalVisible(false)}
        closable={false}
        maskClosable={false}
        footer={[
          <Button key="cancel" onClick={() => setIsModalVisible(false)}>
            Cancel
          </Button>,
          <Button
            key="save"
            className="butn primary-btn"
            style={{ marginRight: 4 }}
            onClick={handleSaveView}
            loading={saving}
          >
            Save
          </Button>,
        ]}
      >
        <div style={{ margin: 16 }}>
          {/* <label style={{ display: "block", marginBottom: 8, fontWeight: 500 }}>View Name</label>
          <Input
            placeholder="Enter view name"
            value={viewName}
            onChange={(e) => setViewName(e.target.value)}
          /> */}
          <MyInput
            label="View Name"
            value={viewName}
            onChange={(e) => setViewName(e.target.value)}
          />
        </div>
      </Modal>
    </div>
  );
};

export default SaveViewMenu;
