import { useCallback, useEffect, useState } from "react";
import { sessionTenantId, sessionUserId } from "../../utils/tenantStorage";

// Per-user, per-organisation shell preferences (favourites, recent pages, expanded modules) kept
// in this browser only. Nothing here is security-relevant: favourites/recents are re-filtered
// against the caller's visible nav before they are shown.
const PREFIX = "ps-shell";
const safe = (fn) => {
  try {
    return (typeof fn === "function" && fn()) || "-";
  } catch {
    return "-";
  }
};
const scopeKey = (name) => `${PREFIX}:${safe(sessionTenantId)}:${safe(sessionUserId)}:${name}`;

const SHELL_EVENT = "projectshell:shell-prefs";

function read(name, fallback) {
  try {
    const raw = localStorage.getItem(scopeKey(name));
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function write(name, value) {
  try {
    localStorage.setItem(scopeKey(name), JSON.stringify(value));
  } catch {
    // Storage full or unavailable: the preference just isn't remembered.
  }
  window.dispatchEvent(new CustomEvent(SHELL_EVENT, { detail: { name } }));
}

/** A stored preference shared by every component using the same name (launcher + side nav). */
export function useShellPref(name, fallback) {
  const [value, setValue] = useState(() => read(name, fallback));
  useEffect(() => {
    const onChange = (e) => {
      if (!e.detail || e.detail.name === name) setValue(read(name, fallback));
    };
    window.addEventListener(SHELL_EVENT, onChange);
    return () => window.removeEventListener(SHELL_EVENT, onChange);
    // fallback is a literal default; re-subscribing on identity change is unnecessary
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);
  const update = useCallback(
    (next) => {
      const resolved = typeof next === "function" ? next(read(name, fallback)) : next;
      write(name, resolved);
      setValue(resolved);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [name],
  );
  return [value, update];
}

export function useFavourites() {
  const [favs, setFavs] = useShellPref("favourites", []);
  const toggleFav = useCallback(
    (id) => setFavs((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id])),
    [setFavs],
  );
  return [favs, toggleFav];
}

export function useRecents() {
  const [recents, setRecents] = useShellPref("recents", []);
  const pushRecent = useCallback(
    (id) => setRecents((r) => [id, ...r.filter((x) => x !== id)].slice(0, 6)),
    [setRecents],
  );
  return [recents, pushRecent];
}

// The collapsed rail reuses the previous sidebar's "sidebar-pinned" flag so a user who had the
// old sidebar pinned (icon-only) lands in the equivalent collapsed rail.
const COLLAPSED_KEY = "sidebar-pinned";
export function useNavCollapsed() {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(COLLAPSED_KEY) || "false") === true;
    } catch {
      return false;
    }
  });
  const update = useCallback((next) => {
    setCollapsed(next);
    localStorage.setItem(COLLAPSED_KEY, JSON.stringify(!!next));
  }, []);
  return [collapsed, update];
}
