// Toasts for the whole app: drop-in replacements for Ant Design's static `message` and `notification`
// APIs, rendered by Sonner through <AppToaster /> (mounted once in App.js).
//
// Kept from antd (see feedback.parity.test.jsx): durations in seconds (message 3s, notification
// 4.5s, 0 = stays open), `loading` closes after 3s unless given 0, `key` updates a toast in place,
// `destroy(key)` / `destroy()` (messages and notifications are cleared separately), the hide
// function returned by every message call, and the `content` / `message` + `description` config
// objects. `placement`, `style` and `className` are accepted; styling follows the Refined design.
import React from "react";
import { toast } from "sonner";
import { CircleCheck, CircleAlert, Info, TriangleAlert, LoaderCircle } from "lucide-react";

export const MESSAGE_DEFAULT_SECONDS = 3;
export const NOTIFICATION_DEFAULT_SECONDS = 4.5;

const TYPES = ["success", "error", "info", "warning", "loading"];

const ICONS = {
  success: <CircleCheck aria-hidden className="tw-size-4 tw-text-success" />,
  error: <CircleAlert aria-hidden className="tw-size-4 tw-text-danger" />,
  warning: <TriangleAlert aria-hidden className="tw-size-4 tw-text-warning" />,
  info: <Info aria-hidden className="tw-size-4 tw-text-info" />,
  loading: (
    <LoaderCircle
      aria-hidden
      className="tw-size-4 tw-animate-spin tw-text-brand-strong motion-reduce:tw-animate-none"
    />
  ),
};

const PLACEMENTS = {
  top: "top-center",
  topLeft: "top-left",
  topRight: "top-right",
  bottom: "bottom-center",
  bottomLeft: "bottom-left",
  bottomRight: "bottom-right",
};

function toMilliseconds(seconds, fallbackSeconds) {
  const s = seconds === undefined || seconds === null ? fallbackSeconds : Number(seconds);
  if (!Number.isFinite(s) || s <= 0) return s === 0 ? Infinity : fallbackSeconds * 1000;
  return s * 1000;
}

let sequence = 0;
const nextId = (kind) => `ps-${kind}-${++sequence}`;

// Sonner's `toast.loading` never closes on its own, so every type goes through `toast()` with an
// explicit icon. Passing the icon on every call also stops an in-place update (same key) from
// keeping the previous type's icon.
function show({ kind, type, id, title, description, durationMs, position, onClose, closeButton }) {
  const sonnerType = type === "loading" ? "default" : type;
  let settle;
  const closed = new Promise((resolve) => {
    settle = resolve;
  });
  const done = () => {
    settle(true);
    if (typeof onClose === "function") onClose();
  };
  const options = {
    id,
    description,
    duration: durationMs,
    position,
    icon: ICONS[type],
    closeButton,
    onDismiss: done,
    onAutoClose: done,
    className: `ps-toast ps-toast--${kind}`,
  };
  if (sonnerType === "default") toast(title, options);
  else toast[sonnerType](title, options);
  const hide = () => toast.dismiss(id);
  hide.then = (resolve, reject) => closed.then(resolve, reject);
  return hide;
}

// ----- message -----------------------------------------------------------------------------------

const openMessages = new Set();

function messageCall(type) {
  return (contentOrConfig, durationOrOnClose, maybeOnClose) => {
    const isConfig =
      contentOrConfig !== null &&
      typeof contentOrConfig === "object" &&
      !React.isValidElement(contentOrConfig) &&
      "content" in contentOrConfig;
    const config = isConfig ? contentOrConfig : { content: contentOrConfig };
    let seconds = config.duration;
    let onClose = config.onClose;
    if (!isConfig) {
      if (typeof durationOrOnClose === "function") onClose = durationOrOnClose;
      else {
        seconds = durationOrOnClose;
        if (typeof maybeOnClose === "function") onClose = maybeOnClose;
      }
    }
    const id = config.key !== undefined && config.key !== null ? `ps-message-key-${config.key}` : nextId("message");
    openMessages.add(id);
    return show({
      kind: "message",
      type,
      id,
      title: config.content,
      durationMs: toMilliseconds(seconds, MESSAGE_DEFAULT_SECONDS),
      position: "top-center",
      closeButton: false,
      onClose: () => {
        openMessages.delete(id);
        if (typeof onClose === "function") onClose();
      },
    });
  };
}

export const message = {
  ...Object.fromEntries(TYPES.map((t) => [t, messageCall(t)])),
  warn: messageCall("warning"),
  open: (config = {}) => messageCall(TYPES.includes(config.type) ? config.type : "info")(config),
  destroy(key) {
    if (key !== undefined && key !== null) {
      toast.dismiss(`ps-message-key-${key}`);
      openMessages.delete(`ps-message-key-${key}`);
      return;
    }
    openMessages.forEach((id) => toast.dismiss(id));
    openMessages.clear();
  },
};

// ----- notification ------------------------------------------------------------------------------

const openNotifications = new Set();

function notificationCall(type) {
  return (config = {}) => {
    const id =
      config.key !== undefined && config.key !== null ? `ps-notification-key-${config.key}` : nextId("notification");
    openNotifications.add(id);
    show({
      kind: "notification",
      type: type === "open" ? (TYPES.includes(config.type) ? config.type : "info") : type,
      id,
      title: config.message,
      description: config.description,
      durationMs: toMilliseconds(config.duration, NOTIFICATION_DEFAULT_SECONDS),
      position: PLACEMENTS[config.placement] || "top-right",
      closeButton: config.closable !== false,
      onClose: () => {
        openNotifications.delete(id);
        if (typeof config.onClose === "function") config.onClose();
      },
    });
  };
}

export const notification = {
  success: notificationCall("success"),
  error: notificationCall("error"),
  info: notificationCall("info"),
  warning: notificationCall("warning"),
  warn: notificationCall("warning"),
  open: notificationCall("open"),
  destroy(key) {
    if (key !== undefined && key !== null) {
      toast.dismiss(`ps-notification-key-${key}`);
      openNotifications.delete(`ps-notification-key-${key}`);
      return;
    }
    openNotifications.forEach((id) => toast.dismiss(id));
    openNotifications.clear();
  },
};
