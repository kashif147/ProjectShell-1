import React, { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ChevronDownIcon, PanelLeftCloseIcon, PanelLeftOpenIcon } from "lucide-react";
import { Button, cn } from "../../ui";
import { findItem } from "./navRegistry";
import { useFavourites, useNavCollapsed, useRecents, useShellPref } from "./useShellPrefs";
import { useShellNav } from "./useShellNav";

const focusRing = "focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2";
const sectionLabel = "tw-px-2.5 tw-pb-1.5 tw-pt-3 tw-text-[11px] tw-font-semibold tw-uppercase tw-tracking-[0.07em] tw-text-shell-fg-3";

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

  // `tone`: "dark" in the side nav itself, "light" inside a rail flyout.
  const renderItem = (item, module, { fav = false, tone = "dark", inBody = false } = {}) => {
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
          "tw-relative tw-flex tw-min-h-8 tw-w-full tw-items-center tw-gap-2 tw-rounded-[8px] tw-border tw-border-transparent tw-px-2.5 tw-py-1 tw-text-sm tw-leading-[1.3] tw-no-underline tw-transition-[background-color,transform] tw-duration-200 hover:tw-no-underline [&_svg]:tw-size-4 [&_svg]:tw-shrink-0",
          focusRing,
          tone === "dark"
            ? "tw-text-shell-fg-2 tw-outline-white hover:tw-translate-x-0.5 hover:tw-bg-shell-hover hover:tw-text-shell-fg"
            : "tw-text-foreground-2 tw-outline-ring hover:tw-bg-surface-3 hover:tw-text-foreground",
          isActive &&
            "tw-border-[var(--ps-shell-selected-line)] tw-bg-shell-selected tw-font-semibold tw-text-shell-selected-fg hover:tw-bg-shell-selected hover:tw-text-shell-selected-fg",
          isActive && tone === "dark" && "tw-translate-x-0.5 tw-shadow-selected",
          isActive &&
            inBody &&
            tone === "dark" &&
            "before:tw-absolute before:-tw-left-[19px] before:tw-bottom-1.5 before:tw-top-1.5 before:tw-w-0.5 before:tw-rounded-sm before:tw-bg-shell-fg before:tw-content-['']"
        )}
      >
        {Icon ? <Icon aria-hidden="true" /> : null}
        <span className="tw-min-w-0 tw-truncate">{item.label}</span>
        {fav ? (
          <span className={cn("tw-ml-auto tw-whitespace-nowrap tw-text-[11px] tw-font-normal", isActive ? "tw-text-shell-selected-fg" : "tw-text-shell-fg-3")}>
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
              "tw-px-2.5 tw-pb-[3px] tw-pt-2 tw-text-[11px] tw-font-semibold tw-tracking-[0.04em]",
              opts.tone === "light" ? "tw-text-foreground-3" : "tw-text-shell-fg-3"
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
    <nav className="ps-ui" aria-label="Main" ref={ref} style={{ display: "flex", flex: "none", minHeight: 0 }}>
      <div
        className={cn(
          "tw-relative tw-z-20 tw-flex tw-min-h-0 tw-flex-col tw-font-shell tw-border-r tw-border-[var(--ps-shell-nav-edge)] tw-bg-shell-nav tw-text-left tw-text-sm tw-text-shell-fg tw-shadow-[2px_0_8px_rgba(0,0,0,0.1)]",
          collapsed ? "tw-w-rail" : "tw-w-nav"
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
                    "tw-grid tw-h-11 tw-w-12 tw-place-items-center tw-rounded-xl tw-text-shell-fg tw-outline-white hover:tw-bg-shell-hover group-focus-within:tw-bg-shell-hover [&_svg]:tw-size-[22px]",
                    focusRing,
                    isCurrent && "tw-bg-shell-selected tw-text-shell-selected-fg tw-shadow-selected hover:tw-bg-shell-selected group-focus-within:tw-bg-shell-selected"
                  )}
                >
                  <Icon aria-hidden="true" />
                </Link>
                <div
                  role="group"
                  aria-label={m.label}
                  className="tw-absolute tw-left-[54px] tw-top-0 tw-z-40 tw-hidden tw-max-h-[calc(100vh-var(--ps-top)-24px)] tw-min-w-[240px] tw-overflow-auto tw-rounded-[10px] tw-border tw-border-border tw-bg-surface tw-p-2 tw-text-foreground tw-shadow-pop before:tw-absolute before:-tw-left-2 before:tw-bottom-0 before:tw-top-0 before:tw-w-2 before:tw-content-[''] group-focus-within:tw-block group-hover:tw-block"
                >
                  <div className="tw-px-2.5 tw-pb-1.5 tw-pt-1 tw-font-semibold tw-text-foreground">{m.label}</div>
                  {renderGroups(m, { tone: "light" })}
                </div>
              </div>
            );
          })}
        </div>
        <div className="tw-flex tw-flex-none tw-border-t tw-border-shell-line tw-p-2">
          <Button
            variant="shell"
            size="icon"
            className="tw-flex-1 tw-text-shell-fg-2 hover:tw-text-shell-fg [&_svg]:tw-size-[18px]"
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
                "tw-rounded-[4px] tw-px-1.5 tw-py-1 tw-text-xs tw-font-semibold tw-normal-case tw-tracking-normal tw-text-shell-fg-2 tw-outline-white hover:tw-bg-shell-hover hover:tw-text-shell-fg",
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
                  "tw-flex tw-h-9 tw-w-full tw-items-center tw-gap-2.5 tw-rounded-[8px] tw-px-2.5 tw-text-left tw-text-sm tw-font-semibold tw-text-shell-fg tw-outline-white hover:tw-bg-shell-hover",
                  focusRing
                )}
              >
                <span
                  className={cn(
                    "tw-grid tw-size-[26px] tw-flex-none tw-place-items-center tw-rounded-md [&_svg]:tw-size-[15px]",
                    isCurrent ? "tw-bg-shell-selected tw-text-shell-selected-fg" : "tw-bg-white/[0.12] tw-text-shell-fg"
                  )}
                >
                  <Icon aria-hidden="true" />
                </span>
                <span className="tw-min-w-0 tw-truncate">{m.label}</span>
                <ChevronDownIcon
                  aria-hidden="true"
                  className={cn("tw-ml-auto tw-size-4 tw-flex-none tw-text-shell-fg-3 tw-transition-transform tw-duration-150", isOpen && "tw-rotate-180")}
                />
              </button>
              {isOpen ? (
                <div id={bodyId} className="tw-ml-3 tw-border-l tw-border-shell-line tw-pb-2 tw-pl-[18px] tw-pt-0.5">
                  {renderGroups(m, { tone: "dark", inBody: true })}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      <div className="tw-flex tw-flex-none tw-border-t tw-border-shell-line tw-p-2">
        <Button
          variant="shell"
          className="tw-flex-1 tw-justify-start tw-text-shell-fg-2 hover:tw-text-shell-fg [&_svg]:tw-size-[18px]"
          onClick={() => setCollapsed(true)}
        >
          <PanelLeftCloseIcon aria-hidden="true" />
          <span>Collapse</span>
        </Button>
      </div>
    </>
  );
}
