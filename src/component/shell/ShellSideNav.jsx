import React, { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { FiChevronDown, FiSidebar } from "react-icons/fi";
import { findItem } from "./navRegistry";
import { useFavourites, useNavCollapsed, useRecents, useShellPref } from "./useShellPrefs";
import { useShellNav } from "./useShellNav";

/**
 * Unified side navigation (Concept A): every module the user can access in one accordion,
 * favourites on top, the current module opened automatically, collapsible to a 64px icon rail
 * whose flyouts open on hover and on keyboard focus.
 */
export default function ShellSideNav() {
  const { modules, activeItem, currentModule, selectModule } = useShellNav();
  const [favs] = useFavourites();
  const [, pushRecent] = useRecents();
  const [collapsed, setCollapsed] = useNavCollapsed();
  const [open, setOpen] = useShellPref("open-modules", {});
  const ref = useRef(null);

  const currentId = currentModule ? currentModule.id : null;
  useEffect(() => {
    if (currentId && !open[currentId]) setOpen((o) => ({ ...o, [currentId]: true }));
    // Only when the current module changes; a user collapsing it afterwards is respected.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId]);

  const activeId = activeItem ? activeItem.id : null;
  useEffect(() => {
    const el = ref.current && ref.current.querySelector('[aria-current="page"]');
    if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" });
  }, [activeId, collapsed]);

  const onPick = (item, module) => {
    selectModule(module);
    pushRecent(item.id);
  };

  const renderItem = (item, module, { fav = false } = {}) => {
    const Icon = item.icon;
    const isActive = activeId === item.id;
    return (
      <Link
        key={(fav ? "fav-" : "") + item.id}
        to={item.path}
        state={item.state}
        className={"ps-navitem" + (isActive ? " is-active" : "")}
        aria-current={isActive && !fav ? "page" : undefined}
        onClick={() => onPick(item, module)}
      >
        {Icon ? <Icon className="ps-navitem__icon" aria-hidden="true" /> : null}
        <span className="ps-navitem__label">{item.label}</span>
        {fav ? <span className="ps-navitem__meta">{module.label}</span> : null}
      </Link>
    );
  };

  const renderGroups = (module) =>
    module.groups.map((g) => (
      <div key={g.label}>
        {module.groups.length > 1 ? <div className="ps-navgroup__title">{g.label}</div> : null}
        {g.items.map((i) => renderItem(i, module))}
      </div>
    ));

  if (collapsed) {
    return (
      <nav className="ps-sidenav is-collapsed" aria-label="Main" ref={ref}>
        <div className="ps-sidenav__scroll">
          {modules.map((m) => {
            const Icon = m.icon;
            const first = m.groups[0].items[0];
            return (
              <div key={m.id} className={"ps-rail-item" + (currentId === m.id ? " is-current" : "")}>
                <Link
                  to={first.path}
                  state={first.state}
                  aria-label={m.label}
                  aria-haspopup="true"
                  className="ps-rail-item__btn"
                  onClick={() => onPick(first, m)}
                >
                  <Icon aria-hidden="true" />
                </Link>
                <div className="ps-flyout" role="group" aria-label={m.label}>
                  <div className="ps-flyout__title">{m.label}</div>
                  {renderGroups(m)}
                </div>
              </div>
            );
          })}
        </div>
        <div className="ps-sidenav__foot">
          <button type="button" className="ps-shell-btn ps-shell-btn--ghost" aria-label="Expand navigation" title="Expand navigation" onClick={() => setCollapsed(false)}>
            <FiSidebar aria-hidden="true" />
          </button>
        </div>
      </nav>
    );
  }

  const favItems = favs
    .map((id) => findItem(modules, id))
    .filter(Boolean);
  const allOpen = modules.length > 0 && modules.every((m) => open[m.id]);

  return (
    <nav className="ps-sidenav" aria-label="Main" ref={ref}>
      <div className="ps-sidenav__scroll">
        {favItems.length ? (
          <div className="ps-favs">
            <div className="ps-sidenav__label">Favourites</div>
            {favItems.map((i) => renderItem(i, i.module, { fav: true }))}
          </div>
        ) : null}
        <div className="ps-sidenav__label ps-sidenav__label--row">
          <span>{modules.length === 1 ? "Your module" : "Your modules"}</span>
          {modules.length > 1 ? (
            <button
              type="button"
              className="ps-expandall"
              onClick={() => setOpen(Object.fromEntries(modules.map((m) => [m.id, !allOpen])))}
            >
              {allOpen ? "Collapse all" : "Expand all"}
            </button>
          ) : null}
        </div>
        {modules.map((m) => {
          const Icon = m.icon;
          const isOpen = !!open[m.id] || modules.length === 1;
          const bodyId = `ps-navmod-${m.id}`;
          return (
            <div key={m.id} className={"ps-navmod" + (isOpen ? " is-open" : "") + (currentId === m.id ? " is-current" : "")}>
              <button
                type="button"
                className="ps-navmod__head"
                aria-expanded={isOpen}
                aria-controls={bodyId}
                onClick={() => setOpen({ ...open, [m.id]: !isOpen })}
              >
                <span className="ps-navmod__icon"><Icon aria-hidden="true" /></span>
                <span className="ps-navmod__label">{m.label}</span>
                <FiChevronDown className="ps-navmod__chev" aria-hidden="true" />
              </button>
              {isOpen ? (
                <div className="ps-navmod__body" id={bodyId}>
                  {renderGroups(m)}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      <div className="ps-sidenav__foot">
        <button type="button" className="ps-shell-btn ps-shell-btn--ghost" onClick={() => setCollapsed(true)}>
          <FiSidebar aria-hidden="true" />
          <span>Collapse</span>
        </button>
      </div>
    </nav>
  );
}
