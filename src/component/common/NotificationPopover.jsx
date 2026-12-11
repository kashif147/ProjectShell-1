import React, { useEffect } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import {
  useNotifications,
  getNotificationServiceUrl,
} from "../../context/NotificationContext";
import { NotificationRow } from "../notifications/notificationPresentation";
import {
  isLocalNotificationId,
  mergeNotificationLists,
  reconcileBadgeCount,
} from "../../utils/notificationListUtils";
import { LIFECYCLE_TYPES } from "../../utils/lifecycleBatchNotifications";
import { Button } from "../../ui";

const NotificationPopover = ({ isOpen, onNavigateToAll, onClose }) => {
  const navigate = useNavigate();
  const { notifications, setNotifications, setBadge, markAsRead, markAllAsRead } =
    useNotifications();
  const [clearLoading, setClearLoading] = React.useState(false);

  /** Route actionable notification rows to the relevant batch screen. */
  const navigateForNotification = (item) => {
    const meta = item?.metadata || {};
    const batchId = meta.batchDetailId || meta.batchId;

    if (
      meta.type === "DD_PREPARE_QUEUED" ||
      meta.type === "DD_PREPARE_COMPLETED"
    ) {
      const runId = meta.runId || batchId;
      if (runId) {
        onClose?.();
        navigate("/DirectDebitBatchDetails", {
          state: { runId, search: "Direct Debit Batch Details" },
        });
      }
      return;
    }

    if (
      batchId &&
      (meta.type === LIFECYCLE_TYPES.REMINDER_GENERATING ||
        meta.type === LIFECYCLE_TYPES.REMINDER_READY)
    ) {
      onClose?.();
      navigate("/RemindersDetails", {
        state: {
          reminderBatchTitle: meta.description || item.title,
          reminderBatchId: batchId,
        },
      });
      return;
    }

    if (
      batchId &&
      (meta.type === LIFECYCLE_TYPES.CANCELLATION_GENERATING ||
        meta.type === LIFECYCLE_TYPES.CANCELLATION_READY)
    ) {
      onClose?.();
      navigate("/CancellationDetail", {
        state: {
          cancellationBatchTitle: meta.description || item.title,
          cancellationBatchId: batchId,
        },
      });
    }
  };

  const handleMarkAsRead = async (notificationId, item) => {
    navigateForNotification(item);
    if (!notificationId) return;

    const target = notifications.find((n) => String(n._id) === String(notificationId));
    if (target?.isRead) return;

    // Optimistic UI update for instant feedback
    setNotifications((prev) =>
      prev.map((n) =>
        String(n._id) === String(notificationId) ? { ...n, isRead: true } : n
      )
    );
    setBadge((prev) => Math.max((Number(prev) || 0) - 1, 0));

    if (isLocalNotificationId(notificationId)) {
      return;
    }

    try {
      await axios.post(
        `${getNotificationServiceUrl().replace(/\/$/, "")}/firebase/notifications/mark-read`,
        { notificationIds: [notificationId] },
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`,
            "Content-Type": "application/json",
          },
        }
      );

      // Keep socket path for other open views/counters
      markAsRead(notificationId);
    } catch (error) {
      // Re-sync if API fails
      fetchNotifications();
      console.error("Failed to mark notification as read:", error);
    }
  };

  const fetchNotifications = async () => {
    try {
      const res = await axios.get(
        `${getNotificationServiceUrl()}/notifications?limit=20`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
        },
      );
      const { notifications: list, unreadCount } = res.data?.data ?? res.data ?? {};
      setNotifications((prev) => {
        const merged = mergeNotificationLists(list, prev);
        setBadge(reconcileBadgeCount(unreadCount, merged));
        return merged;
      });
    } catch (error) {
      console.error("Failed to fetch notifications:", error);
    }
  };

  const handleClearNotifications = async () => {
    if (clearLoading) return;
    setClearLoading(true);
    try {
      await axios.delete(
        `${getNotificationServiceUrl().replace(/\/$/, "")}/firebase/notifications`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
        }
      );
      setNotifications([]);
      setBadge(0);
      await fetchNotifications();
    } catch (error) {
      console.error("Failed to clear notifications:", error);
    } finally {
      setClearLoading(false);
    }
  };

  // 🔹 Auto-refresh when popover opens
  useEffect(() => {
    if (isOpen) {
      fetchNotifications();
    }
  }, [isOpen]);

  // Rendered inside the top bar's kit Popover (Header.jsx), so `.ps-ui` is already an ancestor.
  return (
    <div className="tw-flex tw-max-h-[min(560px,calc(100vh-80px))] tw-flex-col">
      <div className="tw-flex tw-flex-none tw-items-center tw-gap-2 tw-border-b tw-border-border tw-px-4 tw-py-3">
        <h3 className="tw-text-ps-md tw-font-semibold">Notifications</h3>
        <div className="tw-ml-auto tw-flex tw-items-center tw-gap-1">
          <Button variant="link" size="sm" className="tw-h-7 tw-px-1.5 tw-text-ps-xs" onClick={markAllAsRead}>
            Mark all as read
          </Button>
          <Button
            variant="link"
            size="sm"
            className="tw-h-7 tw-px-1.5 tw-text-ps-xs tw-text-danger"
            onClick={handleClearNotifications}
            aria-busy={clearLoading || undefined}
          >
            {clearLoading ? "Clearing..." : "Clear notifications"}
          </Button>
        </div>
      </div>

      <div className="tw-min-h-0 tw-flex-1 tw-overflow-auto">
        {notifications && notifications.length ? (
          notifications.map((item) => (
            <NotificationRow key={item._id} item={item} onRowClick={handleMarkAsRead} />
          ))
        ) : (
          <p className="tw-px-4 tw-py-8 tw-text-center tw-text-ps-sm tw-text-foreground-3">No notifications</p>
        )}
      </div>

      <div className="tw-flex-none tw-border-t tw-border-border tw-p-2">
        <Button variant="ghost" className="tw-w-full tw-text-brand-strong" onClick={() => onNavigateToAll?.()}>
          View all notifications
        </Button>
      </div>
    </div>
  );
};

export default NotificationPopover;
