import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { BellIcon, MenuIcon, SearchIcon, XIcon } from "lucide-react";
import { Avatar, Button, CountBadge, Popover, PopoverContent, PopoverTrigger, cn, initialsOf } from "../../ui";
import NotificationPopover from "./NotificationPopover";
import UserProfilePopover from "./UserProfilePopover";
import { useAuthorization } from "../../context/AuthorizationContext";
import { clearAuth } from "../../features/AuthSlice";
import axios from "axios";
import { redirectToMicrosoftLogout } from "../../utils/microsoftLogout";
import { clearTenantStorage } from "../../utils/tenantStorage";
import { getRememberedOrganisation } from "../../utils/loginOrganisation";
import MemberSearch from "../profile/MemberSearch";
import { useNotifications } from "../../context/NotificationContext";
import { useTenantBranding } from "../../context/TenantBrandingContext";
import { DEFAULT_BRANDING_ASSET_URLS } from "../../constants/brandingAssets";
import AppLauncher from "../shell/AppLauncher";
import { NARROW_TOPBAR_QUERY, useMediaQuery, useMobileNavOpen } from "../shell/mobileNav";

// The launcher lives in ../shell/AppLauncher.jsx; re-exported so existing imports keep working.
export { AppLauncher };

// The top bar is a light surface: use the tenant's standard logo. A tenant that uploaded only
// the dark-background logo (the standard one is then the default placeholder) keeps its own logo,
// shown on a brand-coloured chip.
const isDefaultAsset = (url, key) => !url || url === DEFAULT_BRANDING_ASSET_URLS[key];
export function pickHeaderLogo(branding) {
  const light = branding?.logoUrl;
  const dark = branding?.logoDarkUrl;
  if (isDefaultAsset(light, "logoUrl") && !isDefaultAsset(dark, "logoDarkUrl")) return { src: dark, onBrand: true };
  return { src: light || dark, onBrand: false };
}

// Open panels with focus on the panel itself, so a stray Enter can't trigger its first action
// (e.g. Sign out); Tab moves into it and Escape returns focus to the button.
const focusPanel = (e) => {
  e.preventDefault();
  e.currentTarget.focus();
};

/** Top bar (Concept A): apps, organisation brand, member search, notifications, account. */
function Header() {
  const dispatch = useDispatch();
  const isLoggingOutRef = useRef(false);
  const navigate = useNavigate();
  const { clearAuth: clearAuthContext } = useAuthorization();
  const { branding } = useTenantBranding();
  const { src: headerLogo, onBrand: logoOnBrand } = pickHeaderLogo(branding);
  const portalTitle = branding?.portalTitle;
  const organisationName = getRememberedOrganisation()?.name || "";

  const { badge } = useNotifications();
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useMobileNavOpen();
  // Below 640px the member search is behind a button and opens over the top bar.
  const narrow = useMediaQuery(NARROW_TOPBAR_QUERY);
  const [searchOpen, setSearchOpen] = useState(false);
  const showSearch = !narrow || searchOpen;
  useEffect(() => {
    if (!narrow || !searchOpen) return;
    const input = document.querySelector(".app-top-nav__search input");
    if (input) input.focus();
  }, [narrow, searchOpen]);

  // Read directly from localStorage as requested
  const userDataRaw = localStorage.getItem("userData");
  const userData = userDataRaw ? JSON.parse(userDataRaw) : {};
  const displayName =
    userData?.name || userData?.unique_name || userData?.preferred_username || "";
  const userInitials = initialsOf(displayName) || "U";

  const logout = async () => {
    if (isLoggingOutRef.current) return;
    isLoggingOutRef.current = true;

    const token = localStorage.getItem("token");

    // Clear auth state immediately for better UX
    clearAuthContext();
    dispatch(clearAuth());

    // Clear all localStorage items
    localStorage.removeItem("token");
    localStorage.removeItem("userData");
    localStorage.removeItem("userRoles");
    localStorage.removeItem("userPermissions");
    localStorage.removeItem("token_expiry");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("userdata");
    localStorage.removeItem("activeMenuModule");
    clearTenantStorage(); // Phase A / A12: tenant-keyed metadata + legacy global keys

    // Redirect to Microsoft's own logout endpoint, not just navigate("/") - clearing our
    // own localStorage doesn't end Microsoft's session cookie, so a plain in-app navigate
    // would let the next "Sign in with Microsoft" silently re-authenticate with no
    // credential prompt. See utils/microsoftLogout.js.
    redirectToMicrosoftLogout();

    // Call logout API in background with timeout (non-blocking)
    if (token) {
      const logoutTimeout = 5000;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), logoutTimeout);

      axios
        .post(
          `${process.env.REACT_APP_BASE_URL_DEV}/auth/logout`,
          {},
          {
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            signal: controller.signal,
            timeout: logoutTimeout,
          },
        )
        .then(() => {
          console.log("Logout API call successful");
        })
        .catch((error) => {
          if (error.name === "AbortError" || error.code === "ECONNABORTED") {
            console.warn("Logout API call timed out (non-critical)");
          } else {
            console.error("Logout API call failed (non-critical):", error);
          }
        })
        .finally(() => {
          clearTimeout(timeoutId);
          isLoggingOutRef.current = false;
        });
    } else {
      isLoggingOutRef.current = false;
    }
  };

  const brandTitle = portalTitle || organisationName;
  const showOrgLine = organisationName && organisationName !== brandTitle;

  return (
    // `.ps-ui` scopes the UI kit's Tailwind utilities; it is styled through its child.
    <header className="ps-ui" style={{ flex: "none", position: "relative", zIndex: 30 }}>
      <div className="tw-flex tw-h-topbar tw-w-full tw-items-center tw-gap-3 tw-border-b tw-border-border tw-bg-surface tw-pl-3 tw-pr-4 tw-font-sans tw-text-ps-base tw-text-foreground">
        <Button
          id="ps-nav-btn"
          variant="ghost"
          size="icon"
          className="tw-flex-none min-[901px]:tw-hidden"
          aria-label="Open navigation"
          aria-controls="ps-sidenav"
          aria-expanded={mobileNavOpen}
          onClick={() => setMobileNavOpen((o) => !o)}
        >
          <MenuIcon aria-hidden="true" />
        </Button>
        <AppLauncher />
        <div className="tw-flex tw-min-w-0 tw-flex-[0_1_auto] tw-items-center tw-gap-2.5 tw-overflow-hidden">
          {headerLogo ? (
            <span
              className={cn(
                "tw-inline-flex tw-h-[34px] tw-max-w-[160px] tw-flex-none tw-items-center",
                logoOnBrand && "tw-h-9 tw-rounded-menu tw-bg-brand tw-px-2"
              )}
            >
              <img src={headerLogo} alt={brandTitle || "Organisation logo"} className="tw-max-h-[34px] tw-max-w-[160px] tw-w-auto tw-object-contain" />
            </span>
          ) : (
            <span
              aria-hidden="true"
              className="tw-grid tw-size-8 tw-flex-none tw-place-items-center tw-rounded-menu tw-bg-brand tw-text-ps-sm tw-font-bold tw-text-brand-fg"
            >
              {initialsOf(brandTitle) || "PS"}
            </span>
          )}
          {brandTitle ? (
            <span className="tw-flex tw-min-w-0 tw-flex-col tw-leading-[1.15]">
              <span className="tw-max-w-[240px] tw-truncate tw-font-semibold">{brandTitle}</span>
              {showOrgLine ? (
                <span className="tw-max-w-[240px] tw-truncate tw-text-ps-xs tw-text-foreground-3 max-[900px]:tw-hidden">{organisationName}</span>
              ) : null}
            </span>
          ) : null}
        </div>
        <span className="tw-h-6 tw-w-px tw-flex-none tw-bg-border max-[900px]:tw-hidden" aria-hidden="true" />
        {/* Member search is still Ant Design (AutoComplete, shared with ~20 forms; Phase 3).
            App.css .app-top-nav__search gives it the Refined look here. */}
        {showSearch ? (
          <div
            className={cn(
              "app-top-nav__search tw-relative tw-mx-auto tw-min-w-[200px] tw-max-w-[560px] tw-flex-1",
              narrow && "tw-absolute tw-inset-x-2 tw-top-2.5 tw-z-10 tw-mx-0 tw-flex tw-w-auto tw-max-w-none tw-items-center tw-gap-1 tw-bg-surface"
            )}
            role="search"
          >
            <div className="tw-min-w-0 tw-flex-1">
              <MemberSearch headerStyle={true} showStatus={false} />
            </div>
            {narrow ? (
              <Button variant="ghost" size="icon" className="tw-flex-none" aria-label="Close search" onClick={() => setSearchOpen(false)}>
                <XIcon aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        ) : null}

        <div className="tw-ml-auto tw-flex tw-flex-none tw-items-center tw-gap-1">
          {narrow ? (
            <Button variant="ghost" size="icon" aria-label="Search members" onClick={() => setSearchOpen(true)}>
              <SearchIcon aria-hidden="true" />
            </Button>
          ) : null}
          <Popover open={notificationOpen} onOpenChange={setNotificationOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="tw-relative"
                aria-label={badge ? `Notifications, ${badge} unread` : "Notifications"}
                title="Notifications"
              >
                <BellIcon aria-hidden="true" />
                <CountBadge count={badge} />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              role="dialog"
              aria-label="Notifications"
              tabIndex={-1}
              onOpenAutoFocus={focusPanel}
              className="tw-w-[400px] tw-max-w-[calc(100vw-24px)] tw-overflow-hidden tw-p-0"
            >
              <NotificationPopover
                isOpen={notificationOpen}
                onNavigateToAll={() => {
                  setNotificationOpen(false);
                  navigate("/UserNotifications");
                }}
                onClose={() => setNotificationOpen(false)}
              />
            </PopoverContent>
          </Popover>

          <Popover open={profileOpen} onOpenChange={setProfileOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="tw-rounded-full"
                aria-label={displayName ? `Account: ${displayName}` : "Account"}
                title="Account and sign out"
              >
                <Avatar initials={userInitials} />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              role="dialog"
              aria-label="Account"
              tabIndex={-1}
              onOpenAutoFocus={focusPanel}
              className="tw-w-[300px] tw-max-w-[calc(100vw-24px)] tw-overflow-hidden tw-p-0"
            >
              <UserProfilePopover onLogout={logout} onClose={() => setProfileOpen(false)} />
            </PopoverContent>
          </Popover>
        </div>
      </div>
    </header>
  );
}

export default Header;
