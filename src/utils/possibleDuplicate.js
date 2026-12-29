/**
 * Possible duplicate warning (Option C, owner 2026-12-29). account-service answers a NEW Manual
 * Payment Entry or Create Batch Payment submission that looks identical to one already recorded with
 * 409 POSSIBLE_DUPLICATE and `possibleDuplicate` (what was recorded); nothing was created and the
 * submission's key was not used. The user decides: confirming sends the same submission again with
 * `confirmPossibleDuplicate`, declining creates nothing. Never a refusal of a legitimate separate
 * payment or batch.
 */
import { dialog } from "../ui/dialogs";
import { centsToEuroText } from "./moneyCents";

/** The API's `possibleDuplicate` for a 409 POSSIBLE_DUPLICATE, else null. */
export function possibleDuplicateOf(error) {
  const response = error?.response;
  if (response?.status !== 409 || response?.data?.code !== "POSSIBLE_DUPLICATE") return null;
  return response.data.possibleDuplicate || {};
}

function when(value) {
  const d = value ? new Date(value) : null;
  return d && !Number.isNaN(d.getTime())
    ? ` on ${d.toLocaleString("en-IE", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}`
    : "";
}
const who = (byMe, name) => (byMe ? " by you" : name ? ` by ${name}` : "");

export function describePossibleDuplicate(d) {
  if (d?.kind === "batch") {
    const ref = d.referenceNumber ? ` "${d.referenceNumber}"` : "";
    const status = d.batchStatus ? ` It is ${d.batchStatus}.` : "";
    return `A batch${ref} with the same type, reference number and dates was already created${when(d.createdAt)}${who(d.createdByMe, d.createdBy)}.${status} Create another batch anyway?`;
  }
  const amount = Number.isSafeInteger(d?.amountCents) ? ` of €${centsToEuroText(d.amountCents)}` : "";
  const member = d?.membershipNumber ? ` for member ${d.membershipNumber}` : "";
  const more = d?.count > 1 ? ` (${d.count} such payments)` : "";
  return `A payment${amount}${member} is already in this batch${more}, added${when(d?.addedAt)}${who(d?.addedByMe, d?.addedBy)}. Add another payment anyway?`;
}

/** Asks the user; resolves true only on an explicit confirmation. */
export function confirmPossibleDuplicate(d) {
  const batch = d?.kind === "batch";
  return new Promise((resolve) => {
    dialog.confirm({
      title: batch ? "Possible duplicate batch" : "Possible duplicate payment",
      content: describePossibleDuplicate(d),
      okText: batch ? "Create another batch" : "Add another payment",
      cancelText: batch ? "Don't create" : "Don't add",
      autoFocusButton: "cancel",
      onOk: () => resolve(true),
      onCancel: () => resolve(false),
    });
  });
}
