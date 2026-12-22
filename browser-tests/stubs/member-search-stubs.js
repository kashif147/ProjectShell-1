// Stands in (browser-tests/run.cjs, member search page only) for the modules MemberSearch reaches
// outside the UI: Redux, the router, axios, the profile / subscription slices and the unsaved-form
// guard. The search answers from a fictional list; every request and navigation lands on window.__ms.
const MEMBERS = [
  { _id: "p-ann", membershipNumber: "EX102", personalInfo: { forename: "Ann", surname: "Example" }, contactInfo: { personalEmail: "ann@example.com" } },
  { _id: "p-bob", membershipNumber: "EX10", personalInfo: { forename: "Bob", surname: "Sample" }, contactInfo: { personalEmail: "bob@example.com" } },
  { _id: "p-cat", membershipNumber: "ZZ100", personalInfo: { forename: "Cat", surname: "Test" }, contactInfo: {} },
];
const log = () => (window.__ms = window.__ms || { requests: [], dispatched: [], navigated: [] });

const axios = {
  get(url) {
    log().requests.push(url);
    const q = decodeURIComponent(String(url).split("?q=")[1] || "").toLowerCase();
    const results = q.startsWith("nobody")
      ? []
      : MEMBERS.filter((m) => `${m.personalInfo.forename} ${m.personalInfo.surname} ${m.membershipNumber}`.toLowerCase().includes(q.slice(0, 2)));
    return new Promise((resolve) => setTimeout(() => resolve({ data: { data: { results } } }), 50));
  },
  post: () => Promise.resolve({ data: {} }),
  create() {
    return axios;
  },
  interceptors: { request: { use() {} }, response: { use() {} } },
  defaults: { headers: { common: {} } },
};
export default axios;

export const useDispatch = () => (action) => {
  log().dispatched.push(action);
  return { unwrap: () => Promise.resolve({}) };
};
export const useSelector = (fn) => fn({});
export const useNavigate = () => (to) => log().navigated.push(to);
export const useLocation = () => ({ pathname: "/" });
export const getSubscriptionByProfileId = (args) => ({ type: "getSubscriptionByProfileId", args });
export const profileDetailActiveSubscriptionArgs = { isCurrent: "true", subscriptionStatus: "Active", fallbackAllIfEmpty: true };
export const searchProfiles = (term) => ({ type: "searchProfiles", term });
export const useConfirmUnsavedLeave = () => () => Promise.resolve(true);
export const useAllowNextNavigationAfterConfirm = () => () => {};
