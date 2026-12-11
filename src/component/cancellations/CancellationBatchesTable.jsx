import React, { useMemo } from "react";
import { Button, Table, Tag } from "antd";
import { PopConfirm } from "../../ui/popconfirm";
import "../reminders/ReminderBatchesTable.css";
import { DeleteOutlined, RightOutlined } from "@ant-design/icons";
import { LuRefreshCw } from "react-icons/lu";
import UnifiedPagination from "../common/UnifiedPagination";
import { formatDateDdMmYyyy } from "../../utils/Utilities";
import { SOFT_BATCH_STATUS_TAGS } from "../../utils/softTagStyles";

const STACK_ROW1_H = 24;
const stackRow1 = {
  height: STACK_ROW1_H,
  minHeight: STACK_ROW1_H,
  maxHeight: STACK_ROW1_H,
  overflow: "hidden",
  display: "flex",
  alignItems: "center",
  boxSizing: "border-box",
};
const stackRow2 = {
  fontSize: 11,
  marginTop: 2,
  lineHeight: 1.3,
};

function formatCount(n) {
  const num = Number(n);
  if (Number.isNaN(num)) return n ?? "—";
  return num.toLocaleString();
}

function batchStatusDisplay(statusText, completed) {
  const s = String(statusText || "").trim().toLowerCase();
  if (s === "pending_build") return "Generating members";
  if (s === "ready") return "Ready";
  if (s === "failed") return "Build failed";
  if (s === "completed" || completed) return "Completed";
  if (s === "draft") return "Pending";
  return s
    ? s.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase())
    : "Pending";
}

function batchStatusStyle(statusText, completed) {
  const s = String(statusText || "").trim().toLowerCase();
  if (s === "completed" || completed) return SOFT_BATCH_STATUS_TAGS.completed;
  if (s === "failed") return SOFT_BATCH_STATUS_TAGS.failed || SOFT_BATCH_STATUS_TAGS.pending;
  return SOFT_BATCH_STATUS_TAGS.pending;
}

function CancellationBatchesTable({
  dataSource,
  onOpenBatch,
  onDeleteBatch,
  deletingBatchId,
  total,
  current,
  pageSize,
  onPageChange,
  onShowSizeChange,
  sortColumnKey,
  sortOrder,
  onSortChange,
}) {
  const columns = useMemo(
    () => [
      {
        title: "Batch name",
        key: "batchName",
        dataIndex: "title",
        width: 280,
        ellipsis: true,
        sorter: () => 0,
        sortOrder:
          sortColumnKey === "batchName" ? (sortOrder ?? undefined) : undefined,
        onCell: () => ({
          className: "reminder-batches-table__cell-stack",
        }),
        render: (_, record) => (
          <>
            <div style={stackRow1}>
              <div
                style={{
                  fontWeight: 600,
                  fontSize: 13,
                  color: "#262626",
                  lineHeight: 1.3,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  width: "100%",
                }}
              >
                {record.title}
              </div>
            </div>
            <div style={{ ...stackRow2, color: "var(--theme-text-muted)" }}>
              ID: {record.batchCode}
            </div>
          </>
        ),
      },
      {
        title: "Status",
        key: "status",
        width: 128,
        onCell: () => ({
          className: "reminder-batches-table__cell-stack",
        }),
        render: (_, record) => {
          const completed = Boolean(record.processed);
          const statusLabel = record.statusLabel || (completed ? "completed" : "pending");
          return (
            <div>
              <div style={stackRow1}>
                <Tag
                  bordered={false}
                  style={batchStatusStyle(statusLabel, completed)}
                >
                  {batchStatusDisplay(statusLabel, completed)}
                </Tag>
              </div>
              <div
                style={{
                  ...stackRow2,
                  color: completed ? "#722ed1" : "#bfbfbf",
                }}
              >
                {completed
                  ? formatDateDdMmYyyy(record.processed)
                  : "Not processed"}
              </div>
            </div>
          );
        },
      },
      {
        title: "Created by",
        key: "createdDate",
        dataIndex: "user",
        width: 168,
        sorter: () => 0,
        sortOrder:
          sortColumnKey === "createdDate"
            ? (sortOrder ?? undefined)
            : undefined,
        onCell: () => ({
          className: "reminder-batches-table__cell-stack",
        }),
        render: (_, record) => (
          <div>
            <div style={stackRow1}>
              <div
                style={{
                  fontWeight: 500,
                  fontSize: 13,
                  color: "#262626",
                  lineHeight: 1.3,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  width: "100%",
                }}
              >
                {record.user}
              </div>
            </div>
            <div style={{ ...stackRow2, color: "var(--theme-text-muted)" }}>
              {formatDateDdMmYyyy(record.date)}
            </div>
          </div>
        ),
      },
      {
        title: "Batch Total",
        key: "batchTotal",
        width: 200,
        sorter: () => 0,
        sortOrder:
          sortColumnKey === "batchTotal" ? (sortOrder ?? undefined) : undefined,
        onCell: () => ({
          className: "reminder-batches-table__cell-stack",
        }),
        render: (_, record) => {
          const bt = Number(record.batchTotal) || 0;
          const r3 = Number(record.r3Count ?? 0) || 0;
          const batchExceedsR3 =
            record.hasCancellationDetail === true && bt > r3;
          const alertColor = "#cf1322";
          return (
            <div
              title={
                batchExceedsR3
                  ? "Batch total is higher than Reminder 3 total — review this batch."
                  : undefined
              }
            >
              <div style={stackRow1}>
                <div
                  style={{
                    fontWeight: 600,
                    fontSize: 13,
                    color: batchExceedsR3 ? alertColor : "#262626",
                    lineHeight: 1.3,
                  }}
                >
                  {formatCount(record.batchTotal)}
                </div>
              </div>
              <div
                style={{
                  ...stackRow2,
                  color: batchExceedsR3 ? alertColor : "var(--theme-text-muted)",
                }}
              >
                {batchExceedsR3
                  ? "Exceeds Reminder 3 — check data"
                  : "In cancellation batch"}
              </div>
            </div>
          );
        },
      },
      {
        title: "Reminder 3 Totals",
        key: "reminder3Totals",
        width: 200,
        sorter: () => 0,
        sortOrder:
          sortColumnKey === "reminder3Totals"
            ? (sortOrder ?? undefined)
            : undefined,
        onCell: () => ({
          className: "reminder-batches-table__cell-stack",
        }),
        render: (_, record) => (
          <div>
            <div style={stackRow1}>
              <div
                style={{
                  fontWeight: 600,
                  fontSize: 13,
                  color: "#262626",
                  lineHeight: 1.3,
                }}
              >
                {formatCount(record.r3Count ?? 0)}
              </div>
            </div>
            <div style={{ ...stackRow2, color: "var(--theme-text-muted)" }}>
              Reminder 3 members
            </div>
          </div>
        ),
      },
      {
        title: "",
        key: "actions",
        width: 72,
        fixed: "right",
        align: "center",
        onCell: () => ({
          className: "reminder-batches-table__cell-stack",
          style: { verticalAlign: "top" },
        }),
        render: (_, record) => (
          <div
            style={{
              ...stackRow1,
              justifyContent: "center",
              gap: 4,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {record.isDraft && onDeleteBatch ? (
              <PopConfirm
                title="Delete draft batch?"
                description="This permanently removes the batch and cannot be undone."
                okText="Delete"
                cancelText="Cancel"
                okButtonProps={{ danger: true }}
                onConfirm={() => onDeleteBatch(record)}
              >
                <Button
                  type="text"
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  loading={deletingBatchId === record.id}
                  aria-label="Delete draft batch"
                />
              </PopConfirm>
            ) : null}
            <RightOutlined style={{ color: "#d9d9d9", fontSize: 12 }} />
          </div>
        ),
      },
    ],
    [sortColumnKey, sortOrder, onDeleteBatch, deletingBatchId],
  );

  const handleTableChange = (_pagination, _filters, sorter) => {
    const s = Array.isArray(sorter) ? sorter[0] : sorter;
    if (!s?.order) {
      onSortChange?.(null, null);
      return;
    }
    const colKey =
      s.columnKey ??
      (typeof s.column?.key === "string" ? s.column.key : null) ??
      (s.field === "title"
        ? "batchName"
        : s.field === "date" || s.field === "user"
          ? "createdDate"
          : s.field === "batchTotal"
            ? "batchTotal"
            : null);
    if (colKey) {
      onSortChange?.(colKey, s.order);
    }
  };

  return (
    <div
      className="common-table "
      style={{
        paddingLeft: "34px",
        paddingRight: "34px",
        width: "100%",
        overflowX: "auto",
        paddingBottom: "80px",
      }}
    >
      <div className="reminder-batches-table-wrap">
        <Table
          rowKey={(r) => String(r.id)}
          rowClassName={() => ""}
          columns={columns}
          dataSource={dataSource}
          pagination={false}
          bordered
          tableLayout="fixed"
          sticky
          scroll={{ x: "max-content", y: "calc(100vh - 380px)" }}
          size="small"
          locale={{ emptyText: "No Data" }}
          onChange={handleTableChange}
          onRow={(record) => ({
            onClick: () => onOpenBatch(record),
            style: { cursor: "pointer" },
          })}
        />
      </div>
      <div
        className="d-flex justify-content-center align-items-center tbl-footer"
        style={{
          marginTop: "10px",
          padding: "8px 0",
          backgroundColor: "#fafafa",
          borderTop: "none",
          position: "relative",
          zIndex: 10,
        }}
      >
        <UnifiedPagination
          total={total}
          current={current}
          pageSize={pageSize}
          onChange={onPageChange}
          onShowSizeChange={onShowSizeChange}
          itemName="batches"
          style={{ margin: 0, padding: 0 }}
          showTotalFormatter={(tot, range) => {
            const start = isNaN(range[0]) ? 0 : range[0];
            const end = isNaN(range[1]) ? 0 : range[1];
            const totalCount = isNaN(tot) ? 0 : tot;
            return (
              <span
                style={{
                  fontSize: "14px",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                }}
              >
                {`${start}-${end} of ${totalCount} batches`}
                <LuRefreshCw
                  style={{
                    cursor: "pointer",
                    fontSize: "14px",
                    color: "var(--app-brand-primary)",
                    transition: "color 0.3s ease",
                    marginLeft: "4px",
                  }}
                  onClick={() => window.location.reload()}
                  title="Refresh"
                  onMouseEnter={(e) => {
                    e.currentTarget.style.color = "var(--app-brand-accent)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.color = "var(--app-brand-primary)";
                  }}
                />
              </span>
            );
          }}
        />
      </div>
    </div>
  );
}

export default CancellationBatchesTable;
