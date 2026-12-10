import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { FiClock, FiGrid, FiSearch, FiStar } from "react-icons/fi";
import { useAuthorization } from "../../context/AuthorizationContext";
import { updateMenuLbl } from "../../features/MenuLblSlice";
import { NAV_CATEGORIES, findItem, visibleModules } from "./navRegistry";
import { useFavourites, useRecents } from "./useShellPrefs";

/**
 * Apps panel (Concept A): every module the user can access, by category, with search,
 * favourites and recent pages. Every app here is also in the side nav - the launcher is for
 * discovery, not a required step.
 */
function AppsPanel({ modules, onClose }) {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [q, setQ] = useState("");
  const [favs, toggleFav] = useFavourites();
  const [recents, pushRecent] = useRecents();
  const inputRef = useRef(null);
  useEffect(() => {
    if (inputRef.current) inputRef.current.focus();
  }, []);

  const query = q.trim().toLowerCase();
  const shown = modules.filter((m) => !query || `${m.label} ${m.description}`.toLowerCase().includes(query));
  const firstItem = (m) => (m.groups[0] ? m.groups[0].items[0] : null);

  const openModule = (m) => {
    dispatch(updateMenuLbl({ key: m.menuKey, value: true }));
    navigate(m.home);
    onClose();
  };
  const openItem = (item) => {
    dispatch(updateMenuLbl({ key: item.module.menuKey, value: true }));
    pushRecent(item.id);
    navigate(item.path, { state: item.state });
    onClose();
  };

  const favItems = favs.map((id) => findItem(modules, id)).filter(Boolean);
  const recentItems = recents.map((id) => findItem(modules, id)).filter(Boolean);

  return (
    <div className="ps-apps" role="dialog" aria-label="Apps">
      <div className="ps-apps__main">
        <div className="ps-lsearch ps-apps__search">
          <FiSearch aria-hidden="true" />
          <label className="ps-visually-hidden" htmlFor="ps-apps-q">Find an app</label>
          <input
            id="ps-apps-q"
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Find an app or module"
            autoComplete="off"
          />
        </div>
        {NAV_CATEGORIES.map((cat) => {
          const inCat = shown.filter((m) => m.category === cat);
          if (!inCat.length) return null;
          return (
            <div key={cat}>
              <div className="ps-apps__cat">{cat}</div>
              <div className="ps-apps__grid">
                {inCat.map((m) => {
                  const Icon = m.icon;
                  const favId = firstItem(m) ? firstItem(m).id : null;
                  const isFav = !!favId && favs.includes(favId);
                  return (
                    <div key={m.id} className="ps-apptile">
                      <button type="button" className="ps-apptile__open" aria-label={`Open ${m.label}`} onClick={() => openModule(m)} />
                      <span className="ps-apptile__icon" style={m.color ? { backgroundColor: m.color } : undefined}><Icon aria-hidden="true" /></span>
                      <span className="ps-apptile__text">
                        <span className="ps-apptile__name">{m.label}</span>
                        <span className="ps-apptile__desc">{m.description}</span>
                      </span>
                      {favId ? (
                        <button
                          type="button"
                          className={"ps-iconbtn ps-apptile__star" + (isFav ? " is-on" : "")}
                          aria-pressed={isFav}
                          aria-label={`${isFav ? "Remove" : "Add"} ${m.label} to favourites`}
                          title={`${isFav ? "Remove from" : "Add to"} favourites`}
                          onClick={() => toggleFav(favId)}
                        >
                          <FiStar aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
        {!shown.length ? <p className="ps-muted">No apps match “{q}”.</p> : null}
      </div>
      <div className="ps-apps__side">
        <h4>Favourites</h4>
        {favItems.length ? (
          favItems.map((i) => {
            const Icon = i.icon;
            return (
              <button type="button" key={i.id} className="ps-recent" onClick={() => openItem(i)}>
                {Icon ? <Icon aria-hidden="true" /> : null}
                <span>{i.label}</span>
                <small>{i.module.label}</small>
              </button>
            );
          })
        ) : (
          <p className="ps-muted ps-apps__hint">Star an app to pin it here and to the top of the side navigation.</p>
        )}
        <h4 className="ps-apps__side-head">Recent</h4>
        {recentItems.length ? (
          recentItems.map((i) => (
            <button type="button" key={i.id} className="ps-recent" onClick={() => openItem(i)}>
              <FiClock aria-hidden="true" />
              <span>{i.label}</span>
              <small>{i.module.label}</small>
            </button>
          ))
        ) : (
          <p className="ps-muted ps-apps__hint">Pages you open from the navigation appear here.</p>
        )}
      </div>
    </div>
  );
}

/** The launcher button in the top bar and its panel. */
export default function AppLauncher() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const { hasPermission, hasAnyRole } = useAuthorization();
  const modules = visibleModules(hasPermission, hasAnyRole, { keepEmpty: true });

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="ps-launcher" ref={ref}>
      <button
        type="button"
        className="ps-iconbtn"
        aria-label="Apps"
        aria-expanded={open}
        title="Apps"
        onClick={() => setOpen((o) => !o)}
      >
        <FiGrid aria-hidden="true" />
      </button>
      {open ? <AppsPanel modules={modules} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}
