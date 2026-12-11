import React from "react";
import { CheckCircle2Icon, ClockIcon, FileTextIcon, MailIcon, UserIcon } from "lucide-react";
import { cn } from "../../ui";

const iconBox = "tw-grid tw-size-8 tw-flex-none tw-place-items-center tw-rounded-full [&_svg]:tw-size-4";

export const iconMap = {
  DEFAULT: <span className={cn(iconBox, "tw-bg-brand-soft tw-text-brand-strong")}><FileTextIcon aria-hidden="true" /></span>,
  SUCCESS: <span className={cn(iconBox, "tw-bg-success-soft tw-text-success")}><CheckCircle2Icon aria-hidden="true" /></span>,
  USER: <span className={cn(iconBox, "tw-bg-warning-soft tw-text-warning")}><UserIcon aria-hidden="true" /></span>,
  MAIL: <span className={cn(iconBox, "tw-bg-info-soft tw-text-info")}><MailIcon aria-hidden="true" /></span>,
};

export const isBatchProcessNotification = (type) =>
  type === "BATCH_PROCESS_COMPLETED" ||
  type === "BATCH_PROCESS_QUEUED" ||
  type === "DD_PREPARE_QUEUED" ||
  type === "DD_PREPARE_COMPLETED" ||
  type === "BATCH_REMINDER_GENERATING" ||
  type === "BATCH_REMINDER_READY" ||
  type === "BATCH_CANCELLATION_GENERATING" ||
  type === "BATCH_CANCELLATION_READY";

export const isDirectDebitPrepareNotification = (type) =>
  type === "DD_PREPARE_QUEUED" || type === "DD_PREPARE_COMPLETED";

/**
 * Single notification row (Refined Enterprise), used by the top-bar panel and the full
 * notifications page. Unread rows are tinted and carry a dot; clicking calls onRowClick(id, item).
 */
export function NotificationRow({ item, onRowClick, padding = "12px 16px" }) {
  const meta = item?.metadata || {};
  const isDdPrepare = isDirectDebitPrepareNotification(meta.type);
  const includedCount = Number(meta.included || 0);
  const excludedCount = Number(meta.excluded || 0);
  const count =
    isBatchProcessNotification(meta.type) && !isDdPrepare
      ? Number(meta.totalTransactions || 0)
      : isDdPrepare && meta.type === "DD_PREPARE_COMPLETED"
        ? includedCount + excludedCount
        : null;
  const clickable = !!onRowClick;
  const activate = () => onRowClick?.(item._id, item);

  return (
    <div className="ps-ui">
      <div
        role={clickable ? "button" : undefined}
        tabIndex={clickable ? 0 : undefined}
        onClick={clickable ? activate : undefined}
        onKeyDown={
          clickable
            ? (e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  activate();
                }
              }
            : undefined
        }
        style={{ padding }}
        className={cn(
          "notification-item tw-flex tw-w-full tw-gap-2.5 tw-border-b tw-border-border tw-text-left tw-font-sans tw-text-ps-base tw-text-foreground tw-transition-colors last:tw-border-b-0",
          item.isRead ? "tw-bg-surface" : "tw-bg-brand-softer",
          clickable &&
            "tw-cursor-pointer hover:tw-bg-surface-2 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-ring"
        )}
      >
        {iconMap.DEFAULT}
        <div className="tw-min-w-0 tw-flex-1">
          <div className="tw-flex tw-items-start tw-justify-between tw-gap-2">
            <span className={cn("tw-min-w-0", item.isRead ? "tw-font-medium" : "tw-font-semibold")}>{item.title}</span>
            <span className="tw-flex tw-flex-none tw-items-center tw-gap-2">
              {count !== null ? <span className="tw-text-ps-xs tw-font-semibold tw-tabular-nums tw-text-info">{count}</span> : null}
              {!item.isRead ? (
                <span className="tw-size-2 tw-rounded-full tw-bg-brand" role="img" aria-label="Unread" />
              ) : null}
            </span>
          </div>
          <div className="tw-mt-0.5 tw-text-ps-sm tw-leading-[1.4] tw-text-foreground-2">
            {isDdPrepare ? (
              <>
                <div>{item.body}</div>
                <div>
                  Run: <strong className="tw-font-semibold tw-text-foreground">{meta.runNo || meta.referenceNumber || "-"}</strong>
                </div>
                {meta.type === "DD_PREPARE_COMPLETED" && (includedCount > 0 || excludedCount > 0) ? (
                  <div>
                    Included: <strong className="tw-font-semibold tw-text-foreground">{includedCount}</strong> | Excluded:{" "}
                    <strong className="tw-font-semibold tw-text-foreground">{excludedCount}</strong>
                  </div>
                ) : null}
              </>
            ) : isBatchProcessNotification(meta.type) ? (
              <div>{`Ref No: ${meta.referenceNumber || "-"} | Description: ${meta.description || "-"}`}</div>
            ) : (
              <div>{item.body}</div>
            )}
          </div>
          <div className="tw-mt-1 tw-flex tw-items-center tw-gap-1 tw-text-ps-xs tw-text-foreground-3 [&_svg]:tw-size-3">
            <ClockIcon aria-hidden="true" />
            {item.createdAt ? new Date(item.createdAt).toLocaleString() : "—"}
          </div>
        </div>
      </div>
    </div>
  );
}
