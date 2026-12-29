/** Option C (owner, 2026-12-29): the possible-duplicate warning's text and its confirmation. Fictional data. */
import { dialog } from "../ui/dialogs";
import { confirmPossibleDuplicate, describePossibleDuplicate, possibleDuplicateOf } from "./possibleDuplicate";

jest.mock("../ui/dialogs", () => ({ dialog: { confirm: jest.fn() } }));

const warned = (possibleDuplicate) => ({ response: { status: 409, data: { code: "POSSIBLE_DUPLICATE", possibleDuplicate } } });

test("possibleDuplicateOf: only a 409 POSSIBLE_DUPLICATE", () => {
  expect(possibleDuplicateOf(warned({ kind: "batch" }))).toEqual({ kind: "batch" });
  expect(possibleDuplicateOf(warned(undefined))).toEqual({});
  expect(possibleDuplicateOf({ response: { status: 409, data: { code: "IDEMPOTENCY_KEY_REUSED" } } })).toBeNull();
  expect(possibleDuplicateOf({ response: { status: 400, data: { code: "POSSIBLE_DUPLICATE" } } })).toBeNull();
  expect(possibleDuplicateOf(new Error("Network Error"))).toBeNull();
  expect(possibleDuplicateOf(undefined)).toBeNull();
});

test("the payment warning says what is already in the batch, when and by whom", () => {
  const text = describePossibleDuplicate({ kind: "manualPayment", count: 1, membershipNumber: "B00099", amountCents: 4100, addedAt: "2026-03-05T14:02:00.000Z", addedByMe: true });
  expect(text).toMatch(/^A payment of €41\.00 for member B00099 is already in this batch, added on 05 Mar 2026/);
  expect(text).toContain("by you");
  expect(text).toMatch(/Add another payment anyway\?$/);
  const two = describePossibleDuplicate({ kind: "manualPayment", count: 2, membershipNumber: "B00099", amountCents: 1, addedBy: "Pat Staff" });
  expect(two).toContain("€0.01");
  expect(two).toContain("(2 such payments)");
  expect(two).toContain("by Pat Staff");
});

test("the batch warning names the existing batch, its status, when and by whom", () => {
  const text = describePossibleDuplicate({ kind: "batch", referenceNumber: "BR-EXAMPLE-1", batchStatus: "pending", createdAt: "2026-03-05T14:02:00.000Z", createdBy: "Pat Staff", createdByMe: false });
  expect(text).toMatch(/^A batch "BR-EXAMPLE-1" with the same type, reference number and dates was already created on 05 Mar 2026/);
  expect(text).toContain("by Pat Staff. It is pending.");
  expect(text).toMatch(/Create another batch anyway\?$/);
});

test("confirmPossibleDuplicate resolves true only on OK; Cancel resolves false; Cancel has the focus", async () => {
  dialog.confirm.mockImplementation((config) => config.onOk());
  await expect(confirmPossibleDuplicate({ kind: "manualPayment" })).resolves.toBe(true);
  const config = dialog.confirm.mock.calls[0][0];
  expect([config.title, config.okText, config.cancelText, config.autoFocusButton]).toEqual(["Possible duplicate payment", "Add another payment", "Don't add", "cancel"]);
  dialog.confirm.mockImplementation((c) => c.onCancel());
  await expect(confirmPossibleDuplicate({ kind: "batch" })).resolves.toBe(false);
  expect(dialog.confirm.mock.calls[1][0].title).toBe("Possible duplicate batch");
});
