import React, { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ChevronDownIcon, PanelLeftCloseIcon, PanelLeftOpenIcon } from "lucide-react";
import { Button, cn } from "../../ui";
import { findItem } from "./navRegistry";
import { useFavourites, useNavCollapsed, useRecents, useShellPref } from "./useShellPrefs";
import { useShellNav } from "./useShellNav";
import { MOBILE_NAV_QUERY, useMediaQuery, useMobileNavOpen } from "./mobileNav";

const focusRing = "focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-ring";
const sectionLabel = "tw-px-2.5 tw-pb-1.5 tw-pt-3 tw-text-[11px] tw-font-semibold tw-uppercase tw-tracking-[0.07em] tw-text-foreground-3";

/**
 * Unified side navigation (Concept A): every module the user can access in one accordion,
 * favourites on top, the current module opened automatically, collapsible to a 64px icon rail
 * whose flyouts open on hover and on keyboard focus. At <= 900px it is an off-canvas drawer opened
 * from the top bar's menu button (closed by Escape, the scrim, or picking a page).
 */
export default function ShellSideNav() {
  const { modules, activeItem, currentModule, selectModule } = useShellNav();
  const [favs] = useFavourites();
  const [, pushRecent] = useRecents();
  const [storedCollapsed, setCollapsed] = useNavCollapsed();
  const isMobile = useMediaQuery(MOBILE_NAV_QUERY);
  const [mobileOpen, setMobileOpen] = useMobileNavOpen();
  const collapsed = storedCollapsed && !isMobile;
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
    if (isMobile) setMobileOpen(false);
  };

  useEffect(() => {
    if (!isMobile && mobileOpen) setMobileOpen(false);
  }, [isMobile, mobileOpen, setMobileOpen]);

  // Mobile drawer: focus moves in on open; Escape closes it and returns focus to the menu button.
  useEffect(() => {
    if (!isMobile || !mobileOpen) return undefined;
    // After the slide-in starts: a visibility:hidden panel can't take focus.
    const t = setTimeout(() => {
      const first = ref.current && ref.current.querySelector("a[href], button:not([disabled])");
      if (first) first.focus();
    }, 50);
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      setMobileOpen(false);
      const btn = document.getElementById("ps-nav-btn");
      if (btn) btn.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener("keydown", onKey);
    };
  }, [isMobile, mobileOpen, setMobileOpen]);

  const renderItem = (item, module, { fav = false, inBody = false } = {}) => {
    const Icon = item.icon;
    const isActive = activeId === item.id;
    return (
      <Link
        key={(fav ? "fav-" : "") + item.id}
        to={item.path}
        state={item.state}
        aria-current={isActive && !fav ? "page" : undefined}
        onClick={() => onPick(item, module)}
        className={cn(
          "tw-relative tw-flex tw-min-h-8 tw-w-full tw-items-center tw-gap-2 tw-rounded-control tw-px-2.5 tw-py-1 tw-leading-[1.3] tw-text-foreground-2 tw-no-underline tw-transition-colors hover:tw-bg-surface-3 hover:tw-text-foreground hover:tw-no-underline [&_svg]:tw-size-4 [&_svg]:tw-shrink-0",
          focusRing,
          isActive &&
            "tw-bg-brand-soft tw-font-semibold tw-text-brand-strong hover:tw-bg-brand-soft hover:tw-text-brand-strong",
          isActive &&
            inBody &&
            "before:tw-absolute before:-tw-left-[19px] before:tw-bottom-1.5 before:tw-top-1.5 before:tw-w-0.5 before:tw-rounded-sm before:tw-bg-brand-strong before:tw-content-['']"
        )}
      >
        {Icon ? <Icon aria-hidden="true" /> : null}
        <span className="tw-min-w-0 tw-truncate">{item.label}</span>
        {fav ? (
          <span className={cn("tw-ml-auto tw-whitespace-nowrap tw-text-[11px] tw-font-normal", isActive ? "tw-text-brand-strong" : "tw-text-foreground-3")}>
            {module.label}
          </span>
        ) : null}
      </Link>
    );
  };

  const renderGroups = (module, opts) =>
    module.groups.map((g) => (
      <div key={g.label}>
        {module.groups.length > 1 ? (
          <div
            className={cn(
              "tw-px-2.5 tw-pb-[3px] tw-pt-2 tw-text-[11px] tw-font-semibold tw-tracking-[0.04em] tw-text-foreground-3"
            )}
          >
            {g.label}
          </div>
        ) : null}
        {g.items.map((i) => renderItem(i, module, opts))}
      </div>
    ));

  // `.ps-ui` scopes the kit's utilities and can't use them itself, so the panel is its child.
  const frame = (body) => (
    <nav className="ps-ui" aria-label="Main" ref={ref} id="ps-sidenav" style={{ display: "flex", flex: "none", minHeight: 0 }}>
      {isMobile && mobileOpen ? (
        <div
          aria-hidden="true"
          className="tw-fixed tw-inset-x-0 tw-bottom-0 tw-top-[var(--ps-top)] tw-z-[25] tw-bg-[rgba(17,24,39,0.35)]"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}
      <div
        className={cn(
          "tw-relative tw-z-20 tw-flex tw-min-h-0 tw-flex-col tw-border-r tw-border-border tw-bg-surface tw-text-left tw-font-sans tw-text-ps-base tw-text-foreground",
          collapsed ? "tw-w-rail" : "tw-w-nav",
          isMobile &&
            "tw-fixed tw-bottom-0 tw-left-0 tw-top-[var(--ps-top)] tw-z-30 tw-w-[min(300px,86vw)] tw-shadow-overlay tw-transition-[transform,visibility] tw-duration-200 motion-reduce:tw-transition-none",
          isMobile && (mobileOpen ? "tw-visible tw-translate-x-0" : "tw-invisible -tw-translate-x-[102%]")
        )}
      >
        {body}
      </div>
    </nav>
  );

  if (collapsed) {
    return frame(
      <>
        <div className="tw-min-h-0 tw-flex-1 tw-px-2 tw-py-2.5">
          {modules.map((m) => {
            const Icon = m.icon;
            const first = m.groups[0].items[0];
            const isCurrent = currentId === m.id;
            return (
              <div key={m.id} className="tw-group tw-relative">
                <Link
                  to={first.path}
                  state={first.state}
                  aria-label={m.label}
                  aria-haspopup="true"
                  onClick={() => onPick(first, m)}
                  className={cn(
                    "tw-grid tw-h-11 tw-w-12 tw-place-items-center tw-rounded-control tw-text-foreground-2 hover:tw-bg-surface-3 hover:tw-text-foreground group-focus-within:tw-bg-surface-3 group-focus-within:tw-text-foreground [&_svg]:tw-size-5",
                    focusRing,
                    isCurrent &&
                      "tw-bg-brand-soft tw-text-brand-strong hover:tw-bg-brand-soft hover:tw-text-brand-strong group-focus-within:tw-bg-brand-soft group-focus-within:tw-text-brand-strong"
                  )}
                >
                  <Icon aria-hidden="true" />
                </Link>
                <div
                  role="group"
                  aria-label={m.label}
                  className="tw-absolute tw-left-[54px] tw-top-0 tw-z-40 tw-hidden tw-max-h-[calc(100vh-var(--ps-top)-24px)] tw-min-w-[240px] tw-overflow-auto tw-rounded-card tw-border tw-border-border tw-bg-surface tw-p-2 tw-text-foreground tw-shadow-overlay before:tw-absolute before:-tw-left-2 before:tw-bottom-0 before:tw-top-0 before:tw-w-2 before:tw-content-[''] group-focus-within:tw-block group-hover:tw-block"
                >
                  <div className="tw-px-2.5 tw-pb-1.5 tw-pt-1 tw-font-semibold tw-text-foreground">{m.label}</div>
                  {renderGroups(m, {})}
                </div>
              </div>
            );
          })}
        </div>
        <div className="tw-flex tw-flex-none tw-border-t tw-border-border tw-p-2">
          <Button
            variant="ghost"
            size="icon"
            className="tw-flex-1 [&_svg]:tw-size-[18px]"
            aria-label="Expand navigation"
            title="Expand navigation"
            onClick={() => setCollapsed(false)}
          >
            <PanelLeftOpenIcon aria-hidden="true" />
          </Button>
        </div>
      </>
    );
  }

  const favItems = favs.map((id) => findItem(modules, id)).filter(Boolean);
  const allOpen = modules.length > 0 && modules.every((m) => open[m.id]);

  return frame(
    <>
      <div className="tw-min-h-0 tw-flex-1 tw-overflow-auto tw-px-2 tw-py-3 tw-[scrollbar-width:none] [&::-webkit-scrollbar]:tw-hidden">
        {favItems.length ? (
          <div>
            <div className={sectionLabel}>Favourites</div>
            {favItems.map((i) => renderItem(i, i.module, { fav: true }))}
          </div>
        ) : null}
        <div className={cn(sectionLabel, "tw-flex tw-items-center tw-justify-between tw-gap-2")}>
          <span>{modules.length === 1 ? "Your module" : "Your modules"}</span>
          {modules.length > 1 ? (
            <button
              type="button"
              className={cn(
                "tw-rounded-[4px] tw-px-1.5 tw-py-1 tw-text-ps-xs tw-font-semibold tw-normal-case tw-tracking-normal tw-text-brand-strong hover:tw-bg-brand-soft",
                focusRing
              )}
              onClick={() => setOpen(Object.fromEntries(modules.map((m) => [m.id, !allOpen])))}
            >
              {allOpen ? "Collapse all" : "Expand all"}
            </button>
          ) : null}
        </div>
        {modules.map((m) => {
          const Icon = m.icon;
          const isOpen = !!open[m.id] || modules.length === 1;
          const isCurrent = currentId === m.id;
          const bodyId = `ps-navmod-${m.id}`;
          return (
            <div key={m.id} className="tw-mb-0.5">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={bodyId}
                onClick={() => setOpen({ ...open, [m.id]: !isOpen })}
                className={cn(
                  "tw-flex tw-h-9 tw-w-full tw-items-center tw-gap-2.5 tw-rounded-control tw-px-2.5 tw-text-left tw-font-semibold hover:tw-bg-surface-3",
                  isCurrent ? "tw-text-brand-strong" : "tw-text-foreground",
                  focusRing
                )}
              >
                <span
                  className={cn(
                    "tw-grid tw-size-[26px] tw-flex-none tw-place-items-center tw-rounded-md [&_svg]:tw-size-[15px]",
                    isCurrent ? "tw-bg-brand-soft tw-text-brand-strong" : "tw-bg-surface-3 tw-text-foreground-2"
                  )}
                >
                  <Icon aria-hidden="true" />
                </span>
                <span className="tw-min-w-0 tw-truncate">{m.label}</span>
                <ChevronDownIcon
                  aria-hidden="true"
                  className={cn("tw-ml-auto tw-size-4 tw-flex-none tw-text-foreground-3 tw-transition-transform tw-duration-150 motion-reduce:tw-transition-none", isOpen && "tw-rotate-180")}
                />
              </button>
              {isOpen ? (
                <div id={bodyId} className="tw-ml-3 tw-border-l tw-border-border tw-pb-2 tw-pl-[18px] tw-pt-0.5">
                  {renderGroups(m, { inBody: true })}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      <div className={cn("tw-flex tw-flex-none tw-border-t tw-border-border tw-p-2", isMobile && "tw-hidden")}>
        <Button
          variant="ghost"
          className="tw-flex-1 tw-justify-start [&_svg]:tw-size-[18px]"
          onClick={() => setCollapsed(true)}
        >
          <PanelLeftCloseIcon aria-hidden="true" />
          <span>Collapse</span>
        </Button>
      </div>
    </>
  );
}
