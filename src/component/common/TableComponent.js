import React, {
  useEffect,
  useState,
  useRef,
  useContext,
  useMemo,
  useCallback,
} from "react";
import { Table } from "../../ui/table";
import { Form } from "../../ui/form";
import { Input } from "../../ui/input";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTableColumns } from "../../context/TableColumnsContext ";
import { BsSliders, BsThreeDotsVertical } from "react-icons/bs";
import { CgAttachment } from "react-icons/cg";
import { useDispatch, useSelector } from "react-redux";
import { MdKeyboard } from "react-icons/md";
import { ExcelContext } from "../../context/ExcelContext";
import { getApplicationById } from "../../features/ApplicationDetailsSlice";
import { buildApplicationMgtSearch } from "../../utils/applicationMgtRoute";
import { isDuplicateReviewBlockingApproval } from "../../utils/duplicateReviewApproval";
import {
  getSubscriptionByProfileId,
  getSubscriptionById,
  profileDetailActiveSubscriptionArgs,
} from "../../features/subscription/profileSubscriptionSlice";
import { Triangle, AlertCircle } from "lucide-react";
import { Tooltip } from "../../ui/tooltip";
import SimpleMenu from "./SimpleMenu";
import { useAuthorization } from "../../context/AuthorizationContext";
import RoutePermissions from "../../constants/RoutePermissions";
import {
  filterTransferById,
  fetchAndFilterTransferById,
  filterTransferFromExistingData,
  clearFilteredTransfer,
  selectFilteredTransfer,
  selectFilteredLoading,
  selectFilteredError,
} from "../../features/profiles/filterTransferSlice";
import TransferRequests from "../TransferRequests";
import { formatDateOnly } from "../../utils/Utilities";
import { DndContext, DragOverlay } from "@dnd-kit/core";
import { restrictToHorizontalAxis } from "@dnd-kit/modifiers";
import {
  SortableContext,
  useSortable,
  horizontalListSortingStrategy,
} from "@dnd-kit/sortable";
import { arrayMove } from "@dnd-kit/sortable";
import CornMarketDrawer from "../cornmarket/CornMarketDrawer";
import Gridmenu from "./Gridmenu";
import { tableData } from "../../constants/Batch";
import TrigerReminderDrawer from "../reminders/TrigerReminderDrawer";
import CancallationDrawer from "./cancallation/CancallationDrawer";
import TrigerBatchMemberDrawer from "../finanace/TrigerBatchMemberDrawer";
import MyDrawer from "./MyDrawer";
import { getProfileDetailsById } from "../../features/profiles/ProfileDetailsSlice";
import { buildDetailsSearch } from "../../utils/detailsRoute";
import UnifiedPagination, { getUnifiedPaginationConfig, getDefaultPageSize } from "./UnifiedPagination";
import { getCornMarketBatchById } from "../../features/profiles/CornMarketBatchByIdSlice";
import { isMembershipReportGridPath } from "../../constants/membershipReportRoutes";

const EditableContext = React.createContext(null);

const getColumnIdentity = (col, fallbackIndex = 0) => {
  if (!col) return `idx:${fallbackIndex}`;
  if (Array.isArray(col.dataIndex)) return `data:${col.dataIndex.join(".")}`;
  if (col.dataIndex) return `data:${col.dataIndex}`;
  if (col.key) return `key:${col.key}`;
  if (col.title) return `title:${col.title}`;
  return `idx:${fallbackIndex}`;
};

// The legacy row chrome's layout, as antd's <Space size="small"> drew it (Phase 4c; Space itself is
// Phase 7): an inline flex row, centred, 8px apart, each child that renders anything in its own item.
const RowChrome = ({ children }) => (
  <div className="ps-row-chrome" style={{ display: "inline-flex", alignItems: "center", columnGap: 8, rowGap: 8 }}>
    {React.Children.toArray(children)
      .filter((child) => child !== null && child !== undefined && child !== false && child !== "")
      .map((child, i) => (
        <div className="ps-row-chrome__item" key={child.key ?? i}>
          {child}
        </div>
      ))}
  </div>
);

const EditableRow = ({ index, ...props }) => {
  const [form] = Form.useForm();
  return (
    <Form form={form} component={false}>
      <EditableContext.Provider value={form}>
        <tr {...props} />
      </EditableContext.Provider>
    </Form>
  );
};

const EditableCell = ({
  title,
  editable,
  children,
  dataIndex,
  record,
  handleSave,
  ...restProps
}) => {
  const [editing, setEditing] = useState(false);
  const inputRef = useRef(null);
  const form = useContext(EditableContext);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
    }
  }, [editing]);

  const toggleEdit = () => {
    setEditing(!editing);
    form.setFieldsValue({
      [dataIndex]: record[dataIndex],
    });
  };

  const save = async () => {
    try {
      const values = await form.validateFields();
      toggleEdit();
      handleSave({
        ...record,
        ...values,
      });
    } catch (errInfo) { }
  };

  let childNode = children;
  if (editable) {
    childNode = editing ? (
      <Form.Item
        style={{
          margin: 0,
        }}
        name={dataIndex}
        rules={[
          {
            required: true,
            message: `${title} is required.`,
          },
        ]}
      >
        <Input ref={inputRef} onPressEnter={save} onBlur={save} />
      </Form.Item>
    ) : (
      <div
        className="editable-cell-value-wrap"
        style={{
          paddingInlineEnd: 24,
          width: "1px",
        }}
        onClick={toggleEdit}
      >
        {children}
      </div>
    );
  }
  return <td {...restProps}>{childNode}</td>;
};

const DraggableHeaderCell = ({ id, style, children, ...props }) => {
  const { attributes, listeners, setNodeRef, isDragging } = useSortable({ id });
  const customStyle = {
    cursor: "move",
    border: `2px solid green`,
    ...(isDragging
      ? {
        position: "relative",
        zIndex: 9999,
        userSelect: "none",
        backgroundColor: "red",
        color: "white",
      }
      : {}),
  };
  return (
    <div
      className="custom-header"
      ref={setNodeRef}
      style={customStyle}
      {...attributes}
      {...listeners}
      {...props}
    >
      {children}
    </div>
  );
};

const TableComponent = ({
  data,
  screenName,
  redirect,
  isGrideLoading,
  rowSelection = null,
  selectedRowKeys,
  onSelectionChange,
  selectionType = "checkbox",
  enableRowSelection: enableRowSelectionProp = true,
  hideLegacyRowChrome: hideLegacyRowChromeProp = false,
  rowActionsInGridmenu = false,
  selectionToolbar = null,
  onRowClick: externalOnRowClick = null,
  disableDefaultRowClick = false,
  disableRowFn = null,
  onDuplicateReviewRequest = null,
  ...props
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const isReportGrid = isMembershipReportGridPath(location.pathname);
  const enableRowSelection = isReportGrid
    ? false
    : enableRowSelectionProp;
  const hideLegacyRowChrome = isReportGrid
    ? true
    : hideLegacyRowChromeProp;
  const {
    selectedRowIndex,
    setSelectedRowIndex,
    selectedRowData,
    setSelectedRowData,
    setExcelData,
  } = useContext(ExcelContext);
  const [TriggerReminderDrawer, setTriggerReminderDrawer] = useState(false);
  const [transferDrawerOpen, setTransferDrawerOpen] = useState(false);
  const [selectedTransferRecord, setSelectedTransferRecord] = useState(null);
  const mainData = useSelector((state) => state.transferRequest.data);
  const { hasPermission } = useAuthorization();
  const { applications, applicationsLoading } = useSelector(
    (state) => state.applications
  );
  const [manualPayment, setmanualPayment] = useState(false);
  const {
    columns,
    gridData,
    setGridData,
    getProfile,
    profilNextBtnFtn,
    ColumnProp,
    disableFtn,
    reorderGridColumns,
  } = useTableColumns();
  const [dataSource, setdataSource] = useState(data);
  // Internal state for row selection when not provided via props
  const [internalSelectedRowKeys, setInternalSelectedRowKeys] = useState([]);

  // Determine if selection is externally controlled
  // Only consider it external if BOTH selectedRowKeys and onSelectionChange are explicitly provided
  const isExternallyControlled =
    selectedRowKeys !== undefined && onSelectionChange !== undefined;

  useEffect(() => {
    if (data && Array.isArray(data)) {
      setGridData(data);
    }
  }, [data, setGridData]);

  useEffect(() => {
    if (JSON.stringify(dataSource) !== JSON.stringify(data)) {
      setdataSource(data);
    }
    // When data changes, filter out selected keys that no longer exist
    if (!isExternallyControlled && internalSelectedRowKeys.length > 0) {
      const validKeys = internalSelectedRowKeys.filter(
        (key) =>
          data &&
          data.some((item) => {
            const itemKey = item.applicationId || item.key || item.id || item._id;
            return itemKey === key || String(itemKey) === String(key);
          })
      );
      if (validKeys.length !== internalSelectedRowKeys.length) {
        setInternalSelectedRowKeys(validKeys);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, isExternallyControlled]);

  const [iscancellationOpen, setIscancellationOpen] = useState(false);
  const [isCornMarOpen, setisCornMarOpen] = useState(false);
  const [isBatchmemberOpen, setIsBatchmemberOpen] = useState(false);
  const [transferreq, settransferreq] = useState(false);

  const [columnsDragbe, setColumnsDragbe] = useState(() =>
    (columns?.[screenName] || [])
      ?.filter((item) => item?.isGride)
      ?.map((item, index) => ({
        ...item,
        key: getColumnIdentity(item, index),
        onHeaderCell: () => ({ id: getColumnIdentity(item, index) }),
        onCell: () => ({ id: getColumnIdentity(item, index) }),
      })) || []
  );

  const dispatch = useDispatch();
  const { permissions = [] } = useSelector((state) => state.auth);
  const fileInputRef = useRef(null);

  // **UPDATED: Row click handler that can be overridden by props**
  const handleRowClick = useCallback((record, rowIndex) => {
    // Call external handler first if provided
    if (externalOnRowClick) {
      externalOnRowClick(record, rowIndex);
      // If external handler is provided and we want to skip default behavior
      if (disableDefaultRowClick) {
        return;
      }
    }

    // Default behavior (only if not disabled)
    if (!disableDefaultRowClick) {
      setSelectedRowData([record]);
      setSelectedRowIndex(rowIndex);
    }
  }, [externalOnRowClick, disableDefaultRowClick, setSelectedRowData, setSelectedRowIndex]);

  // Alternative: Separate handlers for different scenarios
  const handleRowClickWithDefault = (record, rowIndex) => {
    // Always call external handler if provided
    if (externalOnRowClick) {
      externalOnRowClick(record, rowIndex);
    }

    // Always do default behavior
    setSelectedRowData([record]);
    setSelectedRowIndex(rowIndex);
  };

  // Handle file upload
  const handleUploadClick = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  const handleFileUpload = (event, key) => {
    const file = event.target.files[0];
    if (file) {
      addAttributeToTableData(key);
    }
  };

  const [columnsForFilter, setColumnsForFilter] = useState(() =>
    (columns?.[screenName] || [])?.map((item, index) => ({
      ...item,
      key: getColumnIdentity(item, index),
      onHeaderCell: () => ({ id: getColumnIdentity(item, index) }),
      onCell: () => ({ id: getColumnIdentity(item, index) }),
    })) || []
  );

  const getColumnStableKey = useCallback((col, fallbackIndex = 0) => {
    return getColumnIdentity(col, fallbackIndex);
  }, []);

  const sortUnselectedAlphabetically = useCallback((list = []) => {
    return [...list].sort((a, b) =>
      String(a?.title || "").localeCompare(String(b?.title || ""), undefined, {
        sensitivity: "base",
      }),
    );
  }, []);

  const buildMenuOrder = useCallback(
    (incoming = [], previous = []) => {
      const incomingByKey = new Map(
        incoming.map((col, idx) => [getColumnStableKey(col, idx), col]),
      );
      const previousSelectedOrder = previous
        .filter((col) => col?.isGride)
        .map((col, idx) => getColumnStableKey(col, idx))
        .filter((key) => incomingByKey.has(key));

      const selected = [];
      const used = new Set();
      previousSelectedOrder.forEach((key) => {
        const col = incomingByKey.get(key);
        if (col?.isGride && !used.has(key)) {
          selected.push(col);
          used.add(key);
        }
      });

      incoming.forEach((col, idx) => {
        const key = getColumnStableKey(col, idx);
        if (col?.isGride && !used.has(key)) {
          selected.push(col);
          used.add(key);
        }
      });

      const unselected = sortUnselectedAlphabetically(
        incoming.filter((col, idx) => {
          const key = getColumnStableKey(col, idx);
          return !col?.isGride && !used.has(key);
        }),
      );

      return [...selected, ...unselected];
    },
    [getColumnStableKey, sortUnselectedAlphabetically],
  );

  // **Sync columns when screenName or global columns change**
  useEffect(() => {
    const rawMenuColumns = (columns?.[screenName] || []).map((item, index) => ({
      ...item,
      key: getColumnIdentity(item, index),
      isVisible: item.isVisible !== false,
    }));

    setColumnsForFilter((prev) => {
      const orderedMenu = buildMenuOrder(rawMenuColumns, prev || []);
      const gridColumns = orderedMenu
        .filter((item) => item?.isGride)
        .map((item) => ({
          ...item,
          onHeaderCell: () => ({ id: item.key }),
          onCell: () => ({ id: item.key }),
        }));
      setColumnsDragbe(gridColumns);
      return orderedMenu;
    });
  }, [screenName, columns, buildMenuOrder]);

  const [dragIndex, setDragIndex] = useState({ active: null, over: null });

  const getRenderableCellValue = useCallback((value, col, record) => {
    if (value == null) return "-";
    if (typeof value === "string" || typeof value === "number") return value;
    if (typeof value === "boolean") return value ? "Yes" : "No";
    if (Array.isArray(value)) {
      return value
        .map((item) =>
          typeof item === "string" || typeof item === "number" ? item : "",
        )
        .filter(Boolean)
        .join(", ") || "-";
    }
    if (typeof value === "object") {
      const colKey = Array.isArray(col?.dataIndex)
        ? col.dataIndex.join(".")
        : String(col?.dataIndex || "");
      if (/(^|\.)(personalDetails|personalInfo)$/i.test(colKey)) {
        return (
          value?.fullName ||
          value?.personalInfo?.fullName ||
          [value?.personalInfo?.forename, value?.personalInfo?.surname]
            .filter(Boolean)
            .join(" ")
            .trim() ||
          record?.personalDetails?.fullName ||
          "-"
        );
      }
      return "-";
    }
    return String(value);
  }, []);

  // Handle drag and drop
  const onDragEnd = ({ active, over }) => {
    if (active.id !== over?.id) {
      setColumnsDragbe((prevColumns) => {
        const activeIndex = prevColumns.findIndex(
          (column) => column.key === active.id
        );
        const overIndex = prevColumns.findIndex(
          (column) => column.key === over.id
        );
        const next = arrayMove(prevColumns, activeIndex, overIndex);
        if (reorderGridColumns) {
          const keys = next.map((col) => {
            const di = col?.dataIndex;
            return Array.isArray(di) ? di.join(".") : String(di);
          });
          reorderGridColumns(screenName, keys);
        }
        return next;
      });
    }
    setDragIndex({ active: null, over: null });
  };

  const onDragOver = ({ active, over }) => {
    const activeIndex = columnsDragbe.findIndex(
      (column) => column.key === active.id
    );
    const overIndex = columnsDragbe.findIndex(
      (column) => column.key === over?.id
    );
    setDragIndex({
      active: active.id,
      over: over?.id,
      direction: overIndex > activeIndex ? "right" : "left",
    });
  };

  const addAttributeToTableData = (key) => {
    setdataSource(
      dataSource?.map((item) =>
        item.key === key ? { ...item, isAttachment: true } : item
      )
    );
  };

  // Memoized onChange handler to prevent unnecessary re-renders
  const handleSelectionChange = useCallback(
    (selectedKeys, selectedRows) => {
      if (isExternallyControlled) {
        // External control - call provided handler
        onSelectionChange(selectedKeys, selectedRows);
      } else {
        // Internal control - update internal state
        setInternalSelectedRowKeys(selectedKeys);
      }
    },
    [isExternallyControlled, onSelectionChange]
  );

  // **UPDATED: Fixed rowSelectionConfig with proper height and alignment**
  const rowSelectionConfig = useMemo(() => {
    if (!enableRowSelection) return null;

    // Use internal state if external props are not provided
    const currentSelectedKeys = isExternallyControlled
      ? selectedRowKeys || []
      : internalSelectedRowKeys;

    const config = {
      type: selectionType,
      selectedRowKeys: currentSelectedKeys,
      onChange: handleSelectionChange,
      onSelect: (record, selected, selectedRows) => {
        // Trigger row click logic only when checkbox is clicked
        console.log("Row clicked:", record); // ✅ your row clicked log
        setSelectedRowData([record]);
        setSelectedRowIndex(
          dataSource.findIndex((r) => {
            const rKey = r.applicationId || r.key || r.id || r._id;
            const recordKey = record.applicationId || record.key || record.id || record._id;
            return rKey === recordKey || String(rKey) === String(recordKey);
          })
        );
      },
      onSelectAll: (selected, selectedRows, changeRows) => {
        console.log("Select all triggered:", selectedRows);
        // Optional: handle select all logic
      },
      columnWidth: 40,
      fixed: true,
      // Optional: align checkbox properly
      columnStyle: { padding: "0 8px", verticalAlign: "middle" },
      getCheckboxProps: (record) => ({
        disabled: disableRowFn ? disableRowFn(record) : false,
      }),
    };

    // Remove dropdown menu in header
    config.selections = undefined;

    return config;
  }, [
    enableRowSelection,
    isExternallyControlled,
    selectedRowKeys,
    internalSelectedRowKeys,
    selectionType,
    handleSelectionChange,
    dataSource,
    disableRowFn
  ]);

  // Build columns
  const draggableColumns = useMemo(() => {
    const actionsColumn = rowActionsInGridmenu
      ? columnsDragbe.find(
          (c) => c.dataIndex === "_actions" || c.key === "actions",
        )
      : null;
    const dataColumns = rowActionsInGridmenu
      ? columnsDragbe.filter(
          (c) => c.dataIndex !== "_actions" && c.key !== "actions",
        )
      : columnsDragbe;

    return [
    {
      title: (
        <Gridmenu
          title={
            <BsSliders
              style={{
                fontSize: "20px",
                color: "var(--app-table-header-text)",
                fontWeight: 600,
              }}
            />
          }
          columnsForFilter={columnsForFilter}
          setColumnsForFilter={setColumnsForFilter}
          screenName={screenName}
          data={columnsDragbe}
          setColumnsDragbe={setColumnsDragbe}
        />
      ),
      key: "gridmenu",
      width: rowActionsInGridmenu ? 102 : 75,
      fixed: "left",
      render: (record, index) => {
        if (rowActionsInGridmenu && actionsColumn?.render) {
          return actionsColumn.render(null, record, index);
        }
        if (hideLegacyRowChrome) return null;
        return (
        <RowChrome>
          <CgAttachment
            style={{
              fontSize: "15px",
              fontWeight: 500,
              color: record?.isAttachment ? "green" : "inherit",
            }}
          />
          <input
            type="file"
            ref={fileInputRef}
            onChange={(e) => handleFileUpload(e, record?.key)}
            style={{ display: "none" }}
          />
          {/* Three dots menu */}
          <SimpleMenu
            title={
              <BsThreeDotsVertical
                style={{ fontSize: "15px", fontWeight: 500 }}
              />
            }
            data={{
              Delete: "false",
              Attached: "false",
              View: "false",
              "Print Label": "false",
              "Transfer Requests": false,
              "Career Break": false,
              "Generate NFC tag": false,
              "Category Changes": false,
            }}
            isCheckBox={false}
            isSearched={false}
            isTransparent={true}
            actions={() => { }}
            attachedFtn={() => {
              handleUploadClick();
            }}
            record={record}
            index={index}
          />
          {location?.pathname === "/BatchMemberSummary" && (
            <MdKeyboard
              style={{ fontSize: "15px", color: "var(--theme-text-muted)" }}
              onClick={() => {
                setmanualPayment(!isBatchmemberOpen);
                handleRowClick(record, index);
              }}
            />
          )}
        </RowChrome>
        );
      },
    },
    ...dataColumns.map((col) => ({
      ...col,
      title: (
        <DraggableHeaderCell id={col.key} key={col.key}>
          {col.title}
        </DraggableHeaderCell>
      ),
      render: col.render
        ? col.render
        : (text, record, index) => {

          const currentPath = location.pathname.toLowerCase();
          const isApplicationsPage =
            currentPath.includes('/applications') ||
            currentPath.includes('/paymentforms');
          const isMembersPage = currentPath.includes('/members');
          const isProfilePage = currentPath.includes('/summary');
          const safeText = getRenderableCellValue(text, col, record);
          const normalizedTitle = String(col?.title || "")
            .replace(/\s*\([^)]*\)\s*$/, "")
            .trim();
          switch (normalizedTitle) {
            case "Full Name":
              const resolvedFromDisplayValue =
                typeof safeText === "string" || typeof safeText === "number"
                  ? String(safeText)
                  : "";
              const resolvedFullName = isApplicationsPage
                ? resolvedFromDisplayValue ||
                  record?.personalDetails?.personalInfo?.fullName ||
                  record?.personalDetails?.fullName ||
                  `${record?.personalDetails?.personalInfo?.forename || ""} ${record?.personalDetails?.personalInfo?.surname || ""}`.trim() ||
                  "-"
                : (isMembersPage || isProfilePage)
                  ? resolvedFromDisplayValue ||
                    record?.personalDetails?.fullName ||
                    record?.personalInfo?.fullName ||
                    `${record?.personalInfo?.forename || ""} ${record?.personalInfo?.surname || ""}`.trim() ||
                    "-"
                  : resolvedFromDisplayValue ||
                    record?.personalDetails?.fullName ||
                    record?.personalInfo?.fullName ||
                    `${record?.personalInfo?.forename || ""} ${record?.personalInfo?.surname || ""}`.trim() ||
                    "-";
              // On the Summary page the name links to the member Details page, so it uses the same access
              // check as that page (RoutePermissions.Details = profile:read), not the legacy crm:member_read.
              const isFullNameOnSummaryPage = location.pathname.toLowerCase().includes('/summary');
              const hasMemberReadPermission = hasPermission(RoutePermissions.Details);
              // On Summary page, only show link if user can open the member Details page
              if (isFullNameOnSummaryPage && !hasMemberReadPermission) {
                return (
                  <span style={{ textOverflow: "ellipsis" }}>
                    {resolvedFullName}
                  </span>
                );
              }

              // Otherwise show the link (for all other pages or if user has permission)
              const memberProfileId =
                record?.profileId ||
                record?.profile?._id ||
                record?.personalDetails?.profileId ||
                record?.user?.profileId;
              const profileIdForUrl = isMembersPage
                ? memberProfileId
                : record?._id;
              const subscriptionIdForUrl =
                isMembersPage && memberProfileId && record?._id
                  ? record._id
                  : undefined;

              return (
                <Link
                  to={{
                    pathname: "/Details",
                    search: buildDetailsSearch(profileIdForUrl, subscriptionIdForUrl),
                  }}
                  state={{
                    search: screenName,
                    name: resolvedFullName,
                    code: record?.personalDetails?.membershipNo || record?.regNo,
                    memberId: record?.personalDetails?.membershipNo || record?.membershipNumber,
                    applicationId: record?.applicationId || record?.ApplicationId,
                    ...(isMembersPage &&
                    memberProfileId &&
                    record?._id && {
                      subscriptionId: record._id,
                    }),
                  }}
                  onClick={() => {
                    handleRowClick(record, index);
                    const profileId = memberProfileId;
                    const subscriptionRowId = record?._id;
                    const idToUse = isMembersPage
                      ? profileId
                      : record?._id;
                    if (idToUse) {
                      dispatch(getProfileDetailsById(idToUse));
                    }
                    if (
                      isMembersPage &&
                      profileId &&
                      subscriptionRowId
                    ) {
                      dispatch(getSubscriptionById(subscriptionRowId));
                    } else if (idToUse) {
                      dispatch(
                        getSubscriptionByProfileId({
                          profileId: idToUse,
                          ...profileDetailActiveSubscriptionArgs,
                        })
                      );
                    }
                    getProfile([record], index);
                  }}
                  style={{ color: "blue", textDecoration: "underline", cursor: "pointer" }}
                >
                  <span style={{ textOverflow: "ellipsis" }}>{resolvedFullName}</span>
                </Link>
              );

            case "Subscription Status": // <-- NEW CASE
              return (
                <Link
                  to={{
                    pathname: "/Details",
                    search: buildDetailsSearch(
                      isMembersPage
                        ? (record?.profileId ||
                          record?.profile?._id ||
                          record?.personalDetails?.profileId ||
                          record?.user?.profileId)
                        : record?._id,
                      isMembersPage &&
                        (record?.profileId ||
                          record?.profile?._id ||
                          record?.personalDetails?.profileId ||
                          record?.user?.profileId) &&
                        record?._id
                        ? record._id
                        : undefined
                    ),
                  }}
                  state={{
                    search: screenName,
                    name: isMembersPage
                      ? record?.personalDetails?.fullName ||
                        record?.user?.userFullName ||
                        record?.fullName
                      : record?.user?.userFullName || record?.fullName,
                    code: record?.personalDetails?.membershipNo || record?.regNo,
                    memberId: record?.personalDetails?.membershipNo || record?.membershipNumber || record?.regNo || record?._id,
                    applicationId: record?.applicationId || record?.ApplicationId,
                    ...(isMembersPage &&
                    (record?.profileId ||
                      record?.profile?._id ||
                      record?.personalDetails?.profileId ||
                      record?.user?.profileId) &&
                    record?._id && {
                      subscriptionId: record._id,
                    }),
                  }}
                  onClick={() => {
                    handleRowClick(record, index);
                    const profileId =
                      record?.profileId ||
                      record?.profile?._id ||
                      record?.personalDetails?.profileId ||
                      record?.user?.profileId;
                    const subscriptionRowId = record?._id;
                    if (profileId) {
                      dispatch(getProfileDetailsById(profileId));
                    }
                    if (
                      isMembersPage &&
                      profileId &&
                      subscriptionRowId
                    ) {
                      dispatch(getSubscriptionById(subscriptionRowId));
                    } else if (profileId) {
                      dispatch(
                        getSubscriptionByProfileId({
                          profileId,
                          ...profileDetailActiveSubscriptionArgs,
                        })
                      );
                    }
                    getProfile([record], index);
                    // dispatch(getProfileDetailsById(record?._id))
                  }}
                  style={{
                    color: "blue",
                    textDecoration: "underline",
                    cursor: "pointer",
                  }}
                >
                  <span>{safeText}</span>
                </Link>
              );

            case "Claim No":
              return (
                <Link
                  to="/ClaimsById"
                  state={{
                    search: screenName,
                    name: record?.user?.userFullName || record?.fullName,
                    code: record?.personalDetails?.membershipNo || record?.regNo,
                    Forename: record?.user?.userFullName || record?.forename,
                    Fullname: record?.user?.userFullName || record?.surname,
                    DateOfBirth: record?.personalDetails?.dateOfBirth || record?.dateOfBirth,
                  }}
                  onClick={(e) => {
                    e.preventDefault();
                    handleRowClick(record, index);
                    getProfile([record], index);
                  }}
                  style={{ color: "blue", textDecoration: "underline", cursor: "pointer" }}
                >
                  <span style={{ textOverflow: "ellipsis" }}>{safeText}</span>
                </Link>
              );

            case "Roster ID":
              return (
                <Link
                  to="/Roster"
                  state={{
                    search: screenName,
                    name: record?.user?.userFullName || record?.fullName,
                    code: record?.personalDetails?.membershipNo || record?.regNo,
                    Forename: record?.user?.userFullName || record?.forename,
                    Fullname: record?.user?.userFullName || record?.surname,
                    DateOfBirth: record?.personalDetails?.dateOfBirth || record?.dateOfBirth,
                  }}
                  onClick={(e) => {
                    e.preventDefault();
                    handleRowClick(record, index);
                    getProfile([record], index);
                  }}
                  style={{ color: "blue", textDecoration: "underline", cursor: "pointer" }}
                >
                  <span style={{ textOverflow: "ellipsis" }}>{safeText}</span>
                </Link>
              );

            case "Membership Category":
              const isPotentialDuplicate =
                !!record?.isPotentialDuplicate ||
                !!record?.personalDetails?.duplicateDetection?.isPotentialDuplicate;
              // Links to the member Details page: same access check as that page (profile:read), not crm:access.
              const hasProfileRead = hasPermission(RoutePermissions.Details);
            
              const isSummaryPage = currentPath.includes("summary");

              let content;

              if (isApplicationsPage) {
                content = (
                  <span
                    style={{ color: "blue", cursor: "pointer", textDecoration: "underline" }}
                    onClick={(e) => {
                      e.stopPropagation();
                      const { applicationStatus } = record || {};
                      const id = record?.applicationId;
                      if (applicationStatus === "Draft") {
                        dispatch(
                          getApplicationById({
                            id: "draft",
                            draftId: id,
                          })
                        );
                        navigate({
                          pathname: "/applicationMgt",
                          search: buildApplicationMgtSearch({ draftId: id, edit: true }),
                        });
                      } else {
                        if (id) {
                          dispatch(getApplicationById({ id: id }));
                          navigate({
                            pathname: "/applicationMgt",
                            search: buildApplicationMgtSearch({
                              applicationId: id,
                              edit: true,
                            }),
                          });
                        } else {
                          console.error("No valid application ID found in record:", record);
                        }
                      }
                    }}
                  >
                    <span style={{ textOverflow: "ellipsis" }}>{safeText}</span>
                  </span>
                );
              } else if (isSummaryPage && hasProfileRead) {
                const summaryProfileId = record?.profileId || record?._id;
                content = (
                  <Link
                    to={{
                      pathname: "/Details",
                      search: buildDetailsSearch(summaryProfileId, undefined),
                    }}
                    state={{
                      search: screenName,
                      name: record?.user?.userFullName || record?.fullName,
                      code: record?.personalDetails?.membershipNo || record?.regNo,
                      memberId: record?.personalDetails?.membershipNo || record?.membershipNumber || record?.regNo || record?._id,
                      applicationId: record?.applicationId || record?.ApplicationId,
                    }}
                    onClick={() => {
                      handleRowClick(record, index);
                      const idToUse = record?.profileId || record?._id;
                      if (idToUse) {
                        dispatch(getProfileDetailsById(idToUse));
                        dispatch(
                          getSubscriptionByProfileId({
                            profileId: idToUse,
                            ...profileDetailActiveSubscriptionArgs,
                          })
                        );
                      }
                      getProfile([record], index);
                    }}
                    style={{ color: "blue", textDecoration: "underline", cursor: "pointer" }}
                  >
                    <span style={{ textOverflow: "ellipsis" }}>{safeText}</span>
                  </Link>
                );
              } else if (isMembersPage) {
                content = (
                  <span style={{ textOverflow: "ellipsis" }}>{safeText}</span>
                );
              } else {
                content = (
                  <span style={{ textOverflow: "ellipsis" }}>
                    {safeText}
                  </span>
                );
              }

              return (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {content}
                  {isPotentialDuplicate && (
                    <Tooltip
                      title={
                        onDuplicateReviewRequest
                          ? "Open Duplicate Profile Review — click to review"
                          : isDuplicateReviewBlockingApproval(
                                record?.duplicateReviewStatus,
                              )
                            ? "Potential Duplicate — review required before approval"
                            : "Potential Duplicate Detected"
                      }
                    >
                      <div
                        role={onDuplicateReviewRequest ? "button" : undefined}
                        tabIndex={onDuplicateReviewRequest ? 0 : undefined}
                        onClick={
                          onDuplicateReviewRequest
                            ? (e) => {
                                e.stopPropagation();
                                onDuplicateReviewRequest(record);
                              }
                            : undefined
                        }
                        onKeyDown={
                          onDuplicateReviewRequest
                            ? (e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  onDuplicateReviewRequest(record);
                                }
                              }
                            : undefined
                        }
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          width: "22px",
                          height: "22px",
                          backgroundColor: "#fff1f0",
                          border: "1px solid #ffa39e",
                          borderRadius: "4px",
                          color: "#f5222d",
                          flexShrink: 0,
                          cursor: onDuplicateReviewRequest ? "pointer" : "default",
                        }}
                      >
                        <AlertCircle size={14} fill="#f5222d" fillOpacity={0.1} />
                      </div>
                    </Tooltip>
                  )}
                </div>
              );

            case "Change To":
              return (
                <Link
                  to="/ChangeCatById"
                  state={{
                    search: screenName,
                    name: record?.user?.userFullName || record?.fullName,
                    code: record?.personalDetails?.membershipNo || record?.regNo,
                    Forename: record?.user?.userFullName || record?.forename,
                    Fullname: record?.user?.userFullName || record?.surname,
                    DateOfBirth: record?.personalDetails?.dateOfBirth || record?.dateOfBirth,
                  }}
                  onClick={(e) => {
                    e.preventDefault();
                    handleRowClick(record, index);
                    getProfile([record], index);
                  }}
                  style={{ color: "blue", textDecoration: "underline", cursor: "pointer" }}
                >
                  <span style={{ textOverflow: "ellipsis" }}>{safeText}</span>
                </Link>
              );

            case "Batch Name":
              const simpleBatchPaths = [
                "/CornMarket",
                "/NewGraduate",
                "/CornMarketRewards",
                "/RecruitAFriend",
              ];
              const isDirectDebit = location.pathname === "/DirectDebit";
              const isSimpleBatch = simpleBatchPaths.includes(location.pathname);

              let targetPath = "/BatchMemberSummary";
              if (isDirectDebit) {
                targetPath = "/DirectDebitBatchDetails";
              } else if (isSimpleBatch) {
                targetPath = "/SimpleBatchMemberSummary";
              }

              return (
                <Link
                  to={targetPath}
                  state={{
                    search: screenName,
                    batchName: text,
                    batchId: record?.id || record?.key,
                    batchStatus: record?.batchStatus || record?.status,
                  }}
                  style={{ color: "blue", textDecoration: "underline", cursor: "pointer" }}
                  onClick={() => {
                    console.log(record?._original?._id, "recordid");

                    dispatch(getCornMarketBatchById(record?._original?._id))
                  }

                  }
                >

                  {safeText}
                </Link>
              );

            case "Correspondence ID":
              return (
                <Link
                  to="/CorspndncDetail"
                  state={{
                    search: screenName,
                    name: record?.user?.userFullName || record?.fullName,
                    code: record?.personalDetails?.membershipNo || record?.regNo,
                    Forename: record?.user?.userFullName || record?.forename,
                    Fullname: record?.user?.userFullName || record?.surname,
                    DateOfBirth: record?.personalDetails?.dateOfBirth || record?.dateOfBirth,
                  }}
                  onClick={(e) => {
                    e.preventDefault();
                    handleRowClick(record, index);
                    getProfile([record], index);
                  }}
                  style={{ color: "blue", textDecoration: "underline", cursor: "pointer" }}
                >
                  <span style={{ textOverflow: "ellipsis" }}>{safeText}</span>
                </Link>
              );

            // case "Membership No":
            //   return (
            //     <span
            //       style={{ color: "blue", cursor: "pointer" }}
            //       onClick={(e) => {
            //         e.stopPropagation();
            //         const transferId = record?._id;
            //         if (transferId) {
            //           dispatch(fetchAndFilterTransferById(transferId));
            //           settransferreq(!transferreq);
            //         }
            //       }}
            //     >
            //       {text || "View"}
            //     </span>
            //   );

            case "Date of Birth":
            case "Date Of Birth":
              return (
                <span
                  style={{ textOverflow: "ellipsis" }}
                  onClick={() => !disableDefaultRowClick && handleRowClick(record, index)}
                >
                  {formatDateOnly(text)}
                </span>
              );

            default:
              return (
                <span
                  style={{ textOverflow: "ellipsis" }}
                  onClick={() => !disableDefaultRowClick && handleRowClick(record, index)}
                >
                  {safeText}
                </span>
              );
          }
        },
      sorter:
        (String(col?.title || "")
          .replace(/\s*\([^)]*\)\s*$/, "")
          .trim() === "Full Name" ||
          /(^|\.)(fullName|fullname)$/i.test(
            Array.isArray(col?.dataIndex)
              ? col.dataIndex.join(".")
              : String(col?.dataIndex || ""),
          ))
          ? {
            compare: (a, b) =>
              a[col.dataIndex]?.localeCompare(b[col.dataIndex]),
            multiple: 3,
          }
          : col.title === "Station"
            ? {
              compare: (a, b) =>
                a[col.dataIndex]?.localeCompare(b[col.dataIndex]),
              multiple: 2,
            }
            : col.title === "Duty"
              ? {
                compare: (a, b) =>
                  a[col.dataIndex]?.localeCompare(b[col.dataIndex]),
                multiple: 1,
              }
              : col.title === "Membership No"
                ? {
                  compare: (a, b) =>
                    a[col.dataIndex]?.localeCompare(b[col.dataIndex]),
                  multiple: 1,
                }
                : col.title === "Correspondence ID"
                  ? {
                    compare: (a, b) =>
                      a[col.dataIndex]?.localeCompare(b[col.dataIndex]),
                    multiple: 1,
                  }
                  : undefined,
      sortDirections: ["ascend", "descend"],
      filters:
        col.title === "Station" || col.title === "Current Station"
          ? [
            { text: "GALC", value: "GALC" },
            { text: "DUBC", value: "DUBC" },
            { text: "STOC", value: "STOC" },
          ]
          : col.title === "Division"
            ? [
              { text: "0026", value: "0026" },
              { text: "0031", value: "0031" },
              { text: "0045", value: "0045" },
            ]
            : col.title === "Approval Status"
              ? [
                { text: "Approved", value: "APPROVED" },
                { text: "Pending", value: "Pending" },
                { text: "Rejected", value: "Rejected" },
              ]
              : col.title === "Current Station"
                ? [
                  { text: "0026", value: "0026" },
                  { text: "0031", value: "0031" },
                  { text: "0045", value: "0045" },
                ]
                : col.title === "Method of Contact"
                  ? [
                    { text: "Call", value: "Call" },
                    { text: "Email", value: "Email" },
                    { text: "Letter", value: "Letter" },
                  ]
                  : undefined,
      onFilter: (value, record) => {
        if (col.title === "Station" || col.title === "Current Station")
          return record[col.dataIndex] === value;
        if (col.title === "Division") return record[col.dataIndex] === value;
        if (col.title === "Approval Status")
          return record[col.dataIndex] === value;
        if (col.title === "Method of Contact")
          return record[col.dataIndex] === value;
        return true;
      },
    })),
  ];
  }, [columnsDragbe, columnsForFilter, screenName, location?.pathname, handleRowClick, dispatch, navigate, getProfile, hideLegacyRowChrome, rowActionsInGridmenu, onDuplicateReviewRequest]);

  // Pagination logic with UnifiedPagination
  const defaultPageSize = useMemo(() => getDefaultPageSize(dataSource.length), [dataSource.length]);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [currentPageData, setCurrentPageData] = useState([]);

  useEffect(() => {
    const startIndex = (currentPage - 1) * pageSize;
    const endIndex = startIndex + pageSize;
    setCurrentPageData(dataSource.slice(startIndex, endIndex));
  }, [currentPage, pageSize, dataSource]);

  // Reset to page 1 when dataSource changes significantly
  useEffect(() => {
    setCurrentPage(1);
    const newDefaultPageSize = getDefaultPageSize(dataSource.length);
    setPageSize(newDefaultPageSize);
  }, [dataSource.length]);

  const getBatchById = (batchId) => {
    if (!Array.isArray(tableData)) return null;
    const batch = tableData.find((b) => b.id === batchId) || null;
    if (batch) setExcelData(batch);
    return batch;
  };


  const handleSave = useCallback((row) => {
    const newData = [...dataSource];
    const index = newData.findIndex((item) => row.key === item.key);
    const item = newData[index];
    newData.splice(index, 1, {
      ...item,
      ...row,
    });
    setGridData(newData);
  }, [dataSource, setGridData]);

  const components = useMemo(() => ({
    body: {
      row: EditableRow,
      cell: EditableCell,
    },
  }), []);

  const editableColumns = useMemo(() => draggableColumns.map((col) => {
    if (!col.editable) {
      return col;
    }
    return {
      ...col,
      onCell: (record) => ({
        record,
        editable: col.editable,
        dataIndex: col.dataIndex,
        title: col.title,
        handleSave,
      }),
    };
  }), [draggableColumns, handleSave]);

  // Calculate minimum width based on header text length for auto-sizing columns
  const calculateMinWidth = useCallback((title) => {
    if (!title) return 80; // Default minimum
    // Estimate width: ~8px per character for typical font, plus padding (20px total)
    // Add extra space for sorting/filter icons if present (~30px)
    const baseWidth = title.toString().length * 8 + 20;
    // Minimum width should be at least the header text width
    return Math.max(baseWidth, 80); // Minimum 80px
  }, []);

  // Ensure columns retain their widths and set minWidth for those without it
  const processedColumns = useMemo(() => editableColumns.map((col) => {
    const minWidth = calculateMinWidth(col.title);
    return {
      ...col,
      width: col.width || (col.fixed ? undefined : minWidth),
      minWidth: minWidth,
    };
  }), [editableColumns, calculateMinWidth]);

  return (
    <DndContext
      modifiers={[restrictToHorizontalAxis]}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
    >
      <SortableContext
        items={columnsDragbe.map((column) => column.key)}
        strategy={horizontalListSortingStrategy}
      >
        <div
          className={`common-table ${screenName === "Applications" ? "applications-table" : ""}`}
          style={{
            paddingLeft: "34px",
            paddingRight: "34px",
            width: "100%",
            overflowX: "auto",
            paddingBottom: "80px", // Add padding to ensure pagination is visible
          }}
        >
          {selectionToolbar}
          <Table
            rowKey={(record) => record.applicationId || record.key || record.id || record._id}
            rowClassName={() => ""}
            loading={isGrideLoading}
            components={components}
            columns={processedColumns}
            dataSource={currentPageData || []}
            // **FIXED: Using the updated getRowSelectionConfig**
            rowSelection={rowSelectionConfig}
            pagination={false}
            style={{}}
            tableLayout="fixed"
            sticky
            // antd's y: 590 was the body's height, its header sat above it; the kit's scroll.y caps
            // header + body, so the header's measured height is added (same footer position as antd)
            scroll={{ x: "max-content", y: "calc(590px + var(--ps-table-head-h, 0px))" }}
            size="middle"
            locale={{
              emptyText: "No Data"
            }}
            // **UPDATED: Row click handler uses the prop-controlled function**
            onRow={(record, index) => ({
              onClick: () => !disableDefaultRowClick && handleRowClick(record, index),
            })}
          />
          <div
            className="d-flex justify-content-center align-items-center tbl-footer"
            style={{
            marginTop: "10px",
            padding: "8px 0",
              backgroundColor: "var(--app-table-surface-bg, #ffffff)",
              borderTop: "none",
              position: "relative",
              zIndex: 10
            }}
          >
            <UnifiedPagination
              total={dataSource.length}
              current={currentPage}
              pageSize={pageSize}
              onChange={(page, size) => {
                setCurrentPage(page);
                if (size !== pageSize) {
                  setPageSize(size);
                }
              }}
              onShowSizeChange={(current, size) => {
                setCurrentPage(1);
                setPageSize(size);
              }}
              itemName="items"
              style={{ margin: 0, padding: 0 }}
              showTotalFormatter={(total, range) => {
                const start = isNaN(range[0]) ? 0 : range[0];
                const end = isNaN(range[1]) ? 0 : range[1];
                const totalCount = isNaN(total) ? 0 : total;
                return (
                  <span style={{ fontSize: "14px", display: "flex", alignItems: "center", gap: "8px" }}>
                    {`${start}-${end} of ${totalCount} items`}
                  </span>
                );
              }}
            />
          </div>
        </div>
      </SortableContext>
      <DragOverlay>
        {dragIndex.active && (
          <th style={{ backgroundColor: "lightgrey", padding: 16 }}>
            {
              columnsDragbe.find((column) => column.key === dragIndex.active)
                ?.title
            }
          </th>
        )}
      </DragOverlay>
      <TrigerReminderDrawer
        isOpen={TriggerReminderDrawer}
        onClose={() => setTriggerReminderDrawer(!TriggerReminderDrawer)}
      />
      <CancallationDrawer
        isOpen={iscancellationOpen}
        onClose={() => setIscancellationOpen(!iscancellationOpen)}
      />
      <TrigerBatchMemberDrawer
        isOpen={isBatchmemberOpen}
        onClose={() => setIsBatchmemberOpen(!isBatchmemberOpen)}
      />
      <CornMarketDrawer
        isOpen={isCornMarOpen}
        onClose={() => setisCornMarOpen(!isCornMarOpen)}
      />
      <MyDrawer
        open={manualPayment}
        onClose={() => setmanualPayment(!manualPayment)}
        title={"Manual Payment Entry"}
        width={850}
        isManual={true}
      >
        <div className="drawer-main-cntainer p-4">
          {/* <ManualPaymentEntry /> */}
        </div>
      </MyDrawer>
      <TransferRequests
        open={transferreq}
        onClose={() => {
          settransferreq(false);
          dispatch(clearFilteredTransfer());
        }}
        isSearch={false}
        isChangeCat={true}
      />
    </DndContext>
  );
};

export default TableComponent;
