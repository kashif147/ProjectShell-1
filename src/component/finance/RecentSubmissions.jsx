/**
 * Recent submissions (Option B, owner 2026-12-29): after an uncertain Manual Payment Entry or Create
 * Batch Payment submission the user checks here, on any device, whether it was recorded before
 * submitting again. Read-only lists from account-service:
 *   - RecentManualPayments: GET /batch-details/:id/recent-manual-payments (the batch's Manual Payment
 *     entries, newest first; never file rows, never keys);
 *   - RecentBatches: GET /batch-details?mine=1&summary=1 (the signed-in user's own batches, newest
 *     first, without their payment rows).
 * A failure to load is shown in the list and never blocks the form.
 */
import { useEffect, useState } from "react";
import axios from "axios";
import { getAccountServiceBaseUrl } from "../../config/serviceUrls";
import { centsToEuroText } from "../../utils/moneyCents";

const LIMIT = 5;

function when(value) {
  if (!value) return "time not recorded";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "time not recorded";
  return d.toLocaleString("en-IE", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function useRecent(url, refreshKey) {
  const [state, setState] = useState({
    loading: Boolean(url),
    rows: [],
    failed: false,
  });
  useEffect(() => {
    if (!url) return undefined;
    let live = true;
    setState((s) => ({ ...s, loading: true, failed: false }));
    Promise.resolve()
      .then(() =>
        axios.get(url, {
          headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
        }),
      )
      .then((res) => {
        if (!live) return;
        const rows = Array.isArray(res?.data?.data) ? res.data.data : [];
        setState({
          loading: false,
          rows,
          failed: false,
          total: res?.data?.totalManualPayments,
        });
      })
      .catch(() => {
        if (live) setState({ loading: false, rows: [], failed: true });
      });
    return () => {
      live = false;
    };
  }, [url, refreshKey]);
  return state;
}

function Panel({ title, hint, state, empty, children }) {
  return (
    // `ps-ui` scopes the kit utilities (tailwind.config.js); the scope element itself takes none
    <div className="ps-ui">
      <section
        className="tw-mt-4 tw-rounded-card tw-border tw-border-border tw-bg-surface tw-p-3"
        aria-label={title}
      >
        <h4 className="tw-m-0 tw-text-ps-sm tw-font-semibold tw-text-foreground">
          {title}
        </h4>
        {hint ? (
          <p className="tw-m-0 tw-mt-1 tw-text-ps-xs tw-text-foreground-2">
            {hint}
          </p>
        ) : null}
        {state.loading ? (
          <p className="tw-m-0 tw-mt-2 tw-text-ps-xs tw-text-foreground-3">
            Loading…
          </p>
        ) : state.failed ? (
          <p className="tw-m-0 tw-mt-2 tw-text-ps-xs tw-text-danger">
            Could not be loaded. Check the batch list before submitting again.
          </p>
        ) : state.rows.length === 0 ? (
          <p className="tw-m-0 tw-mt-2 tw-text-ps-xs tw-text-foreground-3">
            {empty}
          </p>
        ) : (
          <ul className="tw-m-0 tw-mt-2 tw-list-none tw-p-0 tw-text-ps-xs tw-text-foreground">
            {children}
          </ul>
        )}
      </section>
    </div>
  );
}

/** The batch's most recent Manual Payment entries. `refreshKey` reloads it (after each submission). */
export function RecentManualPayments({
  batchId,
  refreshKey = 0,
  uncertain = false,
}) {
  const url = batchId
    ? `${getAccountServiceBaseUrl()}/batch-details/${encodeURIComponent(batchId)}/recent-manual-payments?limit=${LIMIT}`
    : null;
  const state = useRecent(url, refreshKey);
  return (
    <Panel
      title="Recent payments in this batch"
      hint={
        uncertain
          ? "Your last submission's outcome is unknown. Check whether it is listed here before submitting it again."
          : null
      }
      state={state}
      empty="No Manual Payment Entry payments in this batch yet."
    >
      {state.rows.map((row, i) => (
        <li
          key={`${row.membershipNumber}-${row.addedAt}-${i}`}
          className="tw-flex tw-justify-between tw-gap-3 tw-border-t tw-border-border tw-py-1 first:tw-border-t-0"
        >
          <span>
            {row.membershipNumber || "—"}
            {row.memberName ? ` · ${row.memberName}` : ""}
          </span>
          <span className="tw-whitespace-nowrap">
            {Number.isSafeInteger(row.amountCents)
              ? `€${centsToEuroText(row.amountCents)}`
              : "—"}{" "}
            · {when(row.addedAt)} ·{" "}
            {row.addedByMe
              ? "by you"
              : row.addedBy
                ? `by ${row.addedBy}`
                : "by another user"}
          </span>
        </li>
      ))}
    </Panel>
  );
}

/** The signed-in user's most recently created batches. */
export function RecentBatches({ refreshKey = 0, uncertain = false }) {
  const url = `${getAccountServiceBaseUrl()}/batch-details?mine=1&summary=1&limit=${LIMIT}&page=1`;
  const state = useRecent(url, refreshKey);
  const importText = (s) =>
    s === "failed"
      ? "file import failed"
      : s === "importing"
        ? "file importing"
        : s === "completed"
          ? "file imported"
          : null;
  return (
    <Panel
      title="Your recent batches"
      hint={
        uncertain
          ? "Your last submission's outcome is unknown. Check whether the batch is listed here before creating it again."
          : null
      }
      state={state}
      empty="You have not created any batches yet."
    >
      {state.rows.map((b) => (
        <li
          key={b._id}
          className="tw-flex tw-justify-between tw-gap-3 tw-border-t tw-border-border tw-py-1 first:tw-border-t-0"
        >
          <span>
            {b.referenceNumber || "—"}
            {b.type ? ` · ${b.type}` : ""}
          </span>
          <span className="tw-whitespace-nowrap">
            {when(b.createdAt)}
            {b.batchStatus ? ` · ${b.batchStatus}` : ""}
            {importText(b.fileImportStatus)
              ? ` · ${importText(b.fileImportStatus)}`
              : ""}
          </span>
        </li>
      ))}
    </Panel>
  );
}
