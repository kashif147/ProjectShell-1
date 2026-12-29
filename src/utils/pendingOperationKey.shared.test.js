/**
 * Option A (owner, 2026-12-29): an uncertain submission key is recoverable from another tab or a
 * restarted browser of the same user on this machine. Clearing sessionStorage stands in for "another
 * tab" (localStorage is shared, sessionStorage is not). Fictional tenant and user ids only.
 */
import { pendingOperationKey } from "./pendingOperationKey";

const TENANT = "aaaaaaaaaaaaaaaaaaaaaaaa";
const OTHER_TENANT = "bbbbbbbbbbbbbbbbbbbbbbbb";
const USER = "cccccccccccccccccccccccc";
const OTHER_USER = "dddddddddddddddddddddddd";
const SCOPE = "ps.manualPaymentEntry.pendingKey.batch-1";

const b64url = (o) => btoa(JSON.stringify(o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const signIn = (tenantId = TENANT, id = USER) =>
  window.localStorage.setItem("token", `${b64url({ alg: "HS256" })}.${b64url({ id, sub: id, tenantId })}.sig`);
const anotherTab = () => window.sessionStorage.clear();
const slot = (scope = SCOPE, tenantId = TENANT, userId = USER) => `${scope}:unresolved:v1:${tenantId}:${userId}`;
const shared = (s = slot()) => JSON.parse(window.localStorage.getItem(s) || "null");
const noResponse = Object.assign(new Error("Network Error"), { response: undefined });
const refused = (status, data = {}) => Object.assign(new Error(String(status)), { response: { status, data } });

/** One submission: take a key, then settle with the given outcome (undefined = success). */
function submit(outcome, scope = SCOPE) {
  const handle = pendingOperationKey(scope);
  const key = handle.take();
  if (outcome !== "in flight") handle.settle(outcome);
  return key;
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  signIn();
});

test("an uncertain key is shared under the tenant, user, operation and batch, with only the key and a timestamp", () => {
  const key = submit(noResponse);
  const value = shared();
  expect(value.keys).toHaveLength(1);
  expect(Object.keys(value)).toEqual(["keys"]);
  expect(Object.keys(value.keys[0]).sort()).toEqual(["at", "key"]);
  expect(value.keys[0].key).toBe(key);
  expect(Number.isFinite(value.keys[0].at)).toBe(true);
  // nothing else was written to localStorage besides the session token
  expect(Object.keys(window.localStorage).sort()).toEqual([slot(), "token"].sort());
});

test("another tab adopts the unresolved key; its success resolves it for every tab", () => {
  const key = submit(noResponse);
  anotherTab();
  expect(submit(undefined)).toBe(key);
  expect(shared()).toBeNull();
  anotherTab();
  expect(submit("in flight")).not.toBe(key);
});

test("a restarted browser (new session, signed in again) adopts it too", () => {
  const key = submit(refused(503));
  window.localStorage.removeItem("token"); // signed out
  anotherTab();
  signIn();
  expect(submit("in flight")).toBe(key);
});

test("a key in flight is not shared: two tabs entering payments at the same time use different keys", () => {
  const first = submit("in flight");
  anotherTab();
  const second = submit("in flight");
  expect(second).not.toBe(first);
  expect(shared()).toBeNull();
});

test("a late answer in one tab never clears another tab's uncertain key", () => {
  const tabA = pendingOperationKey(SCOPE);
  const keyA = tabA.take(); // tab A sends, answer still pending
  anotherTab();
  const keyB = submit(noResponse); // tab B: own key, outcome uncertain
  expect(keyB).not.toBe(keyA);
  tabA.settle(undefined); // tab A's late success
  expect(shared().keys.map((e) => e.key)).toEqual([keyB]);
});

test("two uncertain keys in one batch are both kept; a new tab takes the oldest; resolving one leaves the other", () => {
  const nowSpy = jest.spyOn(Date, "now");
  nowSpy.mockReturnValue(1000);
  const tabA = pendingOperationKey(SCOPE);
  const keyA = tabA.take();
  anotherTab();
  const tabB = pendingOperationKey(SCOPE);
  const keyB = tabB.take();
  tabA.settle(noResponse);
  nowSpy.mockReturnValue(2000);
  tabB.settle(noResponse);
  nowSpy.mockRestore();
  expect(shared().keys.map((e) => e.key)).toEqual([keyA, keyB]);
  anotherTab();
  const tabC = pendingOperationKey(SCOPE);
  expect(tabC.take()).toBe(keyA);
  tabC.settle(refused(409, { code: "IDEMPOTENCY_KEY_REUSED", keyOutcome: { applied: true } }));
  expect(shared().keys.map((e) => e.key)).toEqual([keyB]);
  anotherTab();
  expect(submit("in flight")).toBe(keyB);
});

test("a refusal that says nothing about the key (400, 403, 404, 409 without an outcome) keeps the adopted key shared", () => {
  const key = submit(noResponse);
  for (const error of [refused(400), refused(403), refused(404), refused(409, { code: "IDEMPOTENCY_KEY_REUSED" })]) {
    anotherTab();
    expect(submit(error)).toBe(key);
    expect(shared().keys.map((e) => e.key)).toEqual([key]);
  }
});

test("a 409 that releases the key resolves it", () => {
  submit(noResponse);
  anotherTab();
  submit(refused(409, { code: "IDEMPOTENCY_KEY_REUSED", keyOutcome: { applied: false, released: true } }));
  expect(shared()).toBeNull();
});

test("keep() (a batch whose file import failed) shares the key", () => {
  const handle = pendingOperationKey("ps.createBatchPayment.pendingKey");
  const key = handle.take();
  handle.keep();
  expect(shared(slot("ps.createBatchPayment.pendingKey")).keys.map((e) => e.key)).toEqual([key]);
});

test("another user, another tenant, another batch or the other operation never sees the key", () => {
  const key = submit(noResponse);
  for (const [tenantId, id, scope] of [
    [TENANT, OTHER_USER, SCOPE],
    [OTHER_TENANT, USER, SCOPE],
    [TENANT, USER, "ps.manualPaymentEntry.pendingKey.batch-2"],
    [TENANT, USER, "ps.createBatchPayment.pendingKey"],
  ]) {
    anotherTab();
    signIn(tenantId, id);
    expect(submit("in flight", scope)).not.toBe(key);
  }
});

test("without a usable tenant or user in the session token nothing is shared", () => {
  window.localStorage.removeItem("token");
  submit(noResponse);
  signIn("default", USER);
  anotherTab();
  submit(noResponse);
  expect(Object.keys(window.localStorage)).toEqual(["token"]);
});

test("a key kept in this tab by the earlier version (plain string) is still used, and shared once uncertain", () => {
  window.sessionStorage.setItem(SCOPE, "legacy-key-0001");
  const handle = pendingOperationKey(SCOPE);
  expect(handle.take()).toBe("legacy-key-0001");
  handle.settle(noResponse);
  anotherTab();
  expect(submit("in flight")).toBe("legacy-key-0001");
});

test("isUncertain() in another tab reports the unresolved shared key before it is taken (the drawer's note)", () => {
  submit(noResponse);
  anotherTab();
  expect(pendingOperationKey(SCOPE).isUncertain()).toBe(true);
  anotherTab();
  submit(undefined); // adopted and resolved
  anotherTab();
  expect(pendingOperationKey(SCOPE).isUncertain()).toBe(false);
  // a tab with its own key in flight is not uncertain because of nothing shared
  window.localStorage.removeItem(slot());
  const handle = pendingOperationKey(SCOPE);
  handle.take();
  expect(handle.isUncertain()).toBe(false);
});

test("an uncertain key this tab already held (kept before shared recovery) is shared when it is next taken", () => {
  window.sessionStorage.setItem(SCOPE, JSON.stringify({ key: "earlier-uncertain-0001", uncertain: true }));
  const handle = pendingOperationKey(SCOPE);
  expect(handle.take()).toBe("earlier-uncertain-0001");
  expect(shared().keys.map((e) => e.key)).toEqual(["earlier-uncertain-0001"]);
  anotherTab();
  expect(submit("in flight")).toBe("earlier-uncertain-0001");
});
