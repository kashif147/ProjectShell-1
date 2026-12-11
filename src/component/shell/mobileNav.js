import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

// Shell breakpoints (Concept A): at <= 900px the side nav becomes an off-canvas drawer opened
// from the top bar; at < 640px the member search collapses behind a button.
export const MOBILE_NAV_QUERY = "(max-width: 900px)";
export const NARROW_TOPBAR_QUERY = "(max-width: 639px)";

/** True while `query` matches (false where matchMedia is unavailable, e.g. tests). */
export function useMediaQuery(query) {
  const get = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(query).matches;
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return undefined;
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    if (mql.addEventListener) mql.addEventListener("change", onChange);
    else mql.addListener(onChange);
    return () => {
      if (mql.removeEventListener) mql.removeEventListener("change", onChange);
      else mql.removeListener(onChange);
    };
  }, [query]);
  return matches;
}

// Open state of the mobile nav drawer, shared by the top bar's menu button and the side nav.
let navOpen = false;
const listeners = new Set();
const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const setNavOpenValue = (next) => {
  const value = typeof next === "function" ? next(navOpen) : next;
  if (value === navOpen) return;
  navOpen = value;
  listeners.forEach((fn) => fn());
};

export function useMobileNavOpen() {
  const open = useSyncExternalStore(subscribe, () => navOpen, () => false);
  const setOpen = useCallback((next) => setNavOpenValue(next), []);
  return [open, setOpen];
}
