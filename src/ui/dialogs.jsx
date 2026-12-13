/**
 * Ant Design-compatible confirmation dialogs on the kit AlertDialog (Phase 2b).
 *
 *   import { dialog } from "../../ui/dialogs";
 *   dialog.confirm({ title, content, okText, cancelText, onOk, onCancel, ... });  // was Modal.confirm
 *   dialog.info({ title, content, onOk });                                       // was Modal.info
 *   dialog.destroyAll();                                                          // was Modal.destroyAll
 *
 * Behaviour kept from Ant Design (pinned by src/ui/dialogs.parity.test.jsx, run against both):
 * - onOk returning a promise: OK shows a spinner, repeat clicks are ignored, the dialog closes when
 *   it resolves and stays open (OK usable again) when it rejects. A plain return closes at once.
 * - Cancel, the close button and Escape call onCancel and close; an outside click does nothing.
 *   Cancel while OK is pending closes; the pending work carries on.
 * - OK has focus on open, so Enter confirms (autoFocusButton "ok" | "cancel" | null).
 * - The returned handle has update(object | prev => object) and destroy(); destroy and destroyAll
 *   close without calling onOk or onCancel. Dialogs opened from another dialog stack on top.
 * Kit-only option: `allowOverflow: true` for short content holding a popup that renders inside the
 * dialog (MyDatePicker1's calendar), so it shows over the dialog edge instead of being clipped.
 * Differences (Refined Enterprise standard): every dialog is centred (className, wrapClassName,
 * style and centered are ignored), the icon follows the tone (danger when okType is "danger" or
 * okButtonProps.danger; icon: null hides it), width maps to S/M/L 400/560/720, and button style /
 * className props are ignored. A rejected onOk / onCancel is re-raised as an unhandled rejection,
 * as antd's static confirm does, so the window "unhandledrejection" handler in src/index.js
 * (chunk-load reload) and console error reporting still see it.
 *
 * Like Ant Design's static Modal.confirm, dialogs render in their own React root (no app context),
 * created on first use, so a confirm can never be lost for want of a mounted host.
 */
import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { LoaderCircle } from "lucide-react";
import { Button } from "./components/button";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
} from "./components/alert-dialog";

let seq = 0;
let entries = [];
const listeners = new Set();

const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const getSnapshot = () => entries;

let hostElement = null;
function ensureHost() {
  if (typeof document === "undefined") return;
  if (hostElement && document.body.contains(hostElement)) return;
  hostElement = document.createElement("div");
  hostElement.setAttribute("data-ps-dialog-host", "");
  document.body.appendChild(hostElement);
  createRoot(hostElement).render(<DialogHost />);
}

// Where focus goes back to when a closing dialog's own target was inside it (see open()).
const closedReturnFocus = new Map();

function forget(removed) {
  removed.forEach((entry) => closedReturnFocus.set(entry.id, entry.returnFocus));
  setTimeout(() => removed.forEach((entry) => closedReturnFocus.delete(entry.id)), 1000);
}

function remove(id) {
  const removed = entries.filter((entry) => entry.id === id);
  if (!removed.length) return;
  entries = entries.filter((entry) => entry.id !== id);
  forget(removed);
  emit();
}

/** Focus target for a new dialog: the control that had focus (Ant Design restores it too). If that
 * control is inside a dialog that is closing right now, inherit that dialog's own target. */
function returnFocusFor(active) {
  const owner = active && active.closest ? active.closest("[data-ps-dialog-id]") : null;
  if (!owner) return active;
  const ownerId = Number(owner.getAttribute("data-ps-dialog-id"));
  if (entries.some((entry) => entry.id === ownerId)) return active; // stacked on an open dialog
  return closedReturnFocus.has(ownerId) ? closedReturnFocus.get(ownerId) : active;
}

function open(kind, config = {}) {
  const id = ++seq;
  // Radix returns focus to a Dialog.Trigger; these dialogs open imperatively, so remember it here.
  const returnFocus = typeof document !== "undefined" ? returnFocusFor(document.activeElement) : null;
  entries = [...entries, { id, kind, config: { ...config }, returnFocus }];
  ensureHost();
  emit();
  return {
    destroy: () => remove(id),
    update: (next) => {
      entries = entries.map((entry) => {
        if (entry.id !== id) return entry;
        const config = typeof next === "function" ? next(entry.config) : { ...entry.config, ...next };
        return { ...entry, config };
      });
      emit();
    },
  };
}

function destroyAll() {
  if (!entries.length) return;
  forget(entries);
  entries = [];
  emit();
}

export const dialog = {
  confirm: (config) => open("confirm", config),
  info: (config) => open("info", config),
  destroyAll,
};

const isThenable = (value) => !!value && typeof value.then === "function";

const SIZE_FOR_WIDTH = (width) => {
  const px = typeof width === "number" ? width : parseInt(width, 10);
  if (!px || px <= 440) return "s";
  if (px <= 620) return "m";
  return "l";
};

function DialogHost() {
  const list = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return list.map((entry) => <ConfirmDialog key={entry.id} entry={entry} onDone={() => remove(entry.id)} />);
}

function ConfirmDialog({ entry, onDone }) {
  const { kind, config } = entry;
  const [okPending, setOkPending] = useState(false);
  const [cancelPending, setCancelPending] = useState(false);
  const okPendingRef = useRef(false);
  const doneRef = useRef(false);
  const mountedRef = useRef(true);
  const okRef = useRef(null);
  const cancelRef = useRef(null);
  const contentRef = useRef(null);

  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    []
  );

  const okProps = config.okButtonProps || {};
  const cancelProps = config.cancelButtonProps || {};
  const danger = config.okType === "danger" || okProps.danger === true;
  const tone = danger ? "danger" : kind === "info" ? "info" : "default";
  const okBusy = okPending || okProps.loading === true;
  const showCancel = kind === "confirm";

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onDone();
  };

  const handleOk = () => {
    if (okPendingRef.current || okProps.disabled) return;
    const fn = config.onOk;
    if (typeof fn !== "function") {
      finish();
      return;
    }
    okPendingRef.current = true;
    let result;
    try {
      result = fn();
    } catch (error) {
      okPendingRef.current = false;
      throw error;
    }
    if (!isThenable(result)) {
      okPendingRef.current = false;
      finish();
      return;
    }
    setOkPending(true);
    result.then(
      () => {
        okPendingRef.current = false;
        if (mountedRef.current) setOkPending(false);
        finish();
      },
      (error) => {
        // Rejected: stay open so the user can correct and retry (Ant Design behaviour), and
        // re-raise like antd's ActionButton.
        okPendingRef.current = false;
        if (mountedRef.current) setOkPending(false);
        return Promise.reject(error);
      }
    );
  };

  const handleCancel = () => {
    if (cancelPending || cancelProps.disabled) return;
    const fn = config.onCancel;
    const result = typeof fn === "function" ? fn() : undefined;
    if (!isThenable(result)) {
      finish();
      return;
    }
    setCancelPending(true);
    result.then(finish, (error) => {
      if (mountedRef.current) setCancelPending(false);
      return Promise.reject(error);
    });
  };

  const hasContent = config.content !== undefined && config.content !== null;
  const autoFocus = config.autoFocusButton === undefined ? "ok" : config.autoFocusButton;

  return (
    <AlertDialog open>
      <AlertDialogContent
        ref={contentRef}
        size={SIZE_FOR_WIDTH(config.width)}
        allowOverflow={!!config.allowOverflow}
        data-ps-dialog={kind}
        data-ps-dialog-id={entry.id}
        {...(hasContent ? {} : { "aria-describedby": undefined })}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          const target = autoFocus === "cancel" && showCancel ? cancelRef.current : autoFocus === "ok" ? okRef.current : null;
          (target || contentRef.current)?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const target = entry.returnFocus;
          if (!target || target === document.body || !document.body.contains(target)) return;
          // Another dialog is still open (or opened as this one closed): leave focus with it, unless
          // the target is inside the dialog now on top (a confirm stacked on another).
          const top = entries[entries.length - 1];
          if (top) {
            const holder = target.closest && target.closest("[data-ps-dialog-id]");
            if (!holder || Number(holder.getAttribute("data-ps-dialog-id")) !== top.id) return;
          }
          target.focus();
        }}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          handleCancel();
        }}
      >
        <AlertDialogHeader
          tone={tone}
          showIcon={config.icon !== null}
          allowOverflow={!!config.allowOverflow}
          title={config.title}
          onClose={handleCancel}
        >
          {hasContent ? (
            <AlertDialogDescription asChild>
              <div>{config.content}</div>
            </AlertDialogDescription>
          ) : null}
        </AlertDialogHeader>
        <AlertDialogFooter>
          {showCancel ? (
            <Button
              ref={cancelRef}
              variant="outline"
              disabled={cancelProps.disabled}
              aria-busy={cancelPending || undefined}
              onClick={handleCancel}
            >
              {cancelPending ? <Spinner /> : null}
              {config.cancelText ?? "Cancel"}
            </Button>
          ) : null}
          <Button
            ref={okRef}
            variant={danger ? "destructive" : "default"}
            disabled={okProps.disabled}
            aria-busy={okBusy || undefined}
            onClick={handleOk}
          >
            {okBusy ? <Spinner /> : null}
            {config.okText ?? "OK"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function Spinner() {
  return <LoaderCircle aria-hidden="true" className="tw-size-4 tw-animate-spin motion-reduce:tw-animate-none" />;
}
