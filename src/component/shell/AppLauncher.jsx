import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { ClockIcon, LayoutGridIcon, SearchIcon, StarIcon } from "lucide-react";
import { useAuthorization } from "../../context/AuthorizationContext";
import { updateMenuLbl } from "../../features/MenuLblSlice";
import { Button, Popover, PopoverContent, PopoverTrigger, cn } from "../../ui";
import { NAV_CATEGORIES, findItem, visibleModules } from "./navRegistry";
import { useFavourites, useRecents } from "./useShellPrefs";

const sideHeading = "tw-mb-2 tw-text-[13px] tw-font-semibold tw-text-foreground";
const hint = "tw-mt-1 tw-text-xs tw-text-foreground-3";
const linkRow =
  "tw-flex tw-w-full tw-items-center tw-gap-2 tw-rounded-[6px] tw-px-2 tw-py-1.5 tw-text-left tw-text-[13px] tw-text-foreground-2 hover:tw-bg-white/85 hover:tw-text-foreground focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-ring [&_svg]:tw-size-4 [&_svg]:tw-shrink-0";

function PageLink({ item, icon: Icon, onOpen }) {
  return (
    <button type="button" className={linkRow} onClick={() => onOpen(item)}>
      {Icon ? <Icon aria-hidden="true" /> : null}
      <span className="tw-min-w-0 tw-truncate">{item.label}</span>
      <small className="tw-ml-auto tw-whitespace-nowrap tw-text-foreground-3">{item.module.label}</small>
    </button>
  );
}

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
    <div className="tw-grid tw-max-h-[calc(100vh-80px)] tw-grid-cols-[1fr_240px] tw-text-left">
      <div className="tw-overflow-auto tw-p-4">
        <div className="tw-flex tw-h-10 tw-items-center tw-gap-2 tw-rounded-lg tw-border-2 tw-border-[#e2e8f0] tw-bg-white tw-px-3 tw-text-foreground-3 tw-shadow-[0_2px_4px_rgba(0,0,0,0.05)] focus-within:tw-border-brand-strong focus-within:tw-shadow-[0_0_0_3px_var(--ps-brand-soft)] [&_svg]:tw-size-4">
          <SearchIcon aria-hidden="true" />
          <label className="tw-sr-only" htmlFor="ps-apps-q">Find an app</label>
          <input
            id="ps-apps-q"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Find an app or module"
            autoComplete="off"
            className="tw-min-w-0 tw-flex-1 tw-bg-transparent tw-text-sm tw-text-foreground tw-outline-none placeholder:tw-text-foreground-3"
          />
        </div>
        {NAV_CATEGORIES.map((cat) => {
          const inCat = shown.filter((m) => m.category === cat);
          if (!inCat.length) return null;
          return (
            <div key={cat}>
              <div className="tw-mb-2 tw-mt-3.5 tw-text-[11px] tw-font-semibold tw-uppercase tw-tracking-[0.07em] tw-text-foreground-3">{cat}</div>
              <div className="tw-grid tw-grid-cols-[repeat(auto-fill,minmax(232px,1fr))] tw-gap-1.5">
                {inCat.map((m) => {
                  const Icon = m.icon;
                  const favId = firstItem(m) ? firstItem(m).id : null;
                  const isFav = !!favId && favs.includes(favId);
                  return (
                    <div
                      key={m.id}
                      className="tw-relative tw-flex tw-items-start tw-gap-2.5 tw-rounded-[9px] tw-border tw-border-white/30 tw-bg-white/70 tw-px-[9px] tw-py-2 tw-transition-[transform,box-shadow,background-color] tw-duration-300 focus-within:-tw-translate-y-0.5 focus-within:tw-bg-white/90 focus-within:tw-shadow-tile-hover hover:-tw-translate-y-0.5 hover:tw-bg-white/90 hover:tw-shadow-tile-hover"
                    >
                      <button
                        type="button"
                        className="tw-absolute tw-inset-0 tw-rounded-[9px] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-ring"
                        aria-label={`Open ${m.label}`}
                        onClick={() => openModule(m)}
                      />
                      <span
                        className="tw-grid tw-size-8 tw-flex-none tw-place-items-center tw-rounded-[9px] tw-bg-brand tw-text-white tw-shadow-tile [&_svg]:tw-size-[17px]"
                        style={m.color ? { backgroundColor: m.color } : undefined}
                      >
                        <Icon aria-hidden="true" />
                      </span>
                      <span className="tw-flex tw-min-w-0 tw-flex-col">
                        <span className="tw-text-sm tw-font-semibold tw-text-foreground">{m.label}</span>
                        <span className="tw-text-[13px] tw-leading-[1.35] tw-text-foreground-3">{m.description}</span>
                      </span>
                      {favId ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          className={cn(
                            "tw-relative tw-z-[1] tw-ml-auto tw-size-[30px] tw-text-foreground-3 [&_svg]:tw-size-4",
                            isFav && "tw-text-[#b7791f] hover:tw-text-[#b7791f] [&_svg]:tw-fill-current"
                          )}
                          aria-pressed={isFav}
                          aria-label={`${isFav ? "Remove" : "Add"} ${m.label} to favourites`}
                          title={`${isFav ? "Remove from" : "Add to"} favourites`}
                          onClick={() => toggleFav(favId)}
                        >
                          <StarIcon aria-hidden="true" />
                        </Button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
        {!shown.length ? <p className="tw-mt-3 tw-text-sm tw-text-foreground-3">No apps match “{q}”.</p> : null}
      </div>
      <div className="tw-overflow-auto tw-border-l tw-border-white/60 tw-bg-white/45 tw-p-4">
        <h4 className={sideHeading}>Favourites</h4>
        {favItems.length ? (
          favItems.map((i) => <PageLink key={i.id} item={i} icon={i.icon} onOpen={openItem} />)
        ) : (
          <p className={hint}>Star an app to pin it here and to the top of the side navigation.</p>
        )}
        <h4 className={cn(sideHeading, "tw-mt-4")}>Recent</h4>
        {recentItems.length ? (
          recentItems.map((i) => <PageLink key={i.id} item={i} icon={ClockIcon} onOpen={openItem} />)
        ) : (
          <p className={hint}>Pages you open from the navigation appear here.</p>
        )}
      </div>
    </div>
  );
}

/** The launcher button in the top bar and its panel. */
export default function AppLauncher() {
  const [open, setOpen] = useState(false);
  const { hasPermission, hasAnyRole } = useAuthorization();
  const modules = visibleModules(hasPermission, hasAnyRole, { keepEmpty: true });

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="shell" size="icon" aria-label="Apps" title="Apps" className="tw-flex-none">
          <LayoutGridIcon aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        role="dialog"
        aria-label="Apps"
        className="tw-w-[min(880px,calc(100vw-24px))] tw-font-shell tw-text-sm tw-animate-fade-in tw-overflow-hidden tw-rounded-xl tw-border-white/20 tw-bg-launcher tw-text-foreground tw-shadow-[0_8px_32px_rgba(0,0,0,0.1)]"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          const input = document.getElementById("ps-apps-q");
          if (input) input.focus();
        }}
      >
        <AppsPanel modules={modules} onClose={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}
