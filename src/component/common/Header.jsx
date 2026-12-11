import React, { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { Popover } from "antd";
import { BellIcon } from "lucide-react";
import { Button, CountBadge } from "../../ui";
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
import AppLauncher from "../shell/AppLauncher";

// The launcher lives in ../shell/AppLauncher.jsx; re-exported so existing imports keep working.
export { AppLauncher };

const initialsOf = (text) =>
  String(text || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");

/** Top bar (Concept A): apps, organisation brand, member search, notifications, account. */
function Header() {
  const dispatch = useDispatch();
  const isLoggingOutRef = useRef(false);
  const navigate = useNavigate();
  const { clearAuth: clearAuthContext } = useAuthorization();
  const { branding } = useTenantBranding();
  // Same choice as before: the dark-background logo when the brand's on-primary colour is white.
  const headerLogo =
    String(branding?.onPrimaryColor || "").toLowerCase() === "#ffffff"
      ? branding?.logoDarkUrl || branding?.logoUrl
      : branding?.logoUrl || branding?.logoDarkUrl;
  const portalTitle = branding?.portalTitle;
  const organisationName = getRememberedOrganisation()?.name || "";

  const { badge } = useNotifications();
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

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
      <div className="tw-flex tw-h-topbar tw-w-full tw-items-center tw-gap-3 tw-bg-shell-top tw-font-shell tw-pl-3 tw-pr-4 tw-text-sm tw-text-shell-fg">
        <AppLauncher />
        <div className="tw-flex tw-min-w-0 tw-flex-[0_1_auto] tw-items-center tw-gap-2.5 tw-overflow-hidden">
          {headerLogo ? (
            <span className="tw-inline-flex tw-h-[34px] tw-max-w-[160px] tw-flex-none tw-items-center">
              <img src={headerLogo} alt={brandTitle || "Organisation logo"} className="tw-max-h-[34px] tw-max-w-[160px] tw-w-auto tw-object-contain" />
            </span>
          ) : (
            <span
              aria-hidden="true"
              className="tw-grid tw-size-8 tw-flex-none tw-place-items-center tw-rounded-lg tw-border tw-border-white/45 tw-bg-shell-chip tw-text-[13px] tw-font-bold tw-tracking-[0.02em]"
            >
              {initialsOf(brandTitle) || "PS"}
            </span>
          )}
          {brandTitle ? (
            <span className="tw-flex tw-min-w-0 tw-flex-col tw-leading-[1.15]">
              <span className="tw-max-w-[240px] tw-truncate tw-text-[15px] tw-font-bold">{brandTitle}</span>
              {showOrgLine ? <span className="tw-max-w-[240px] tw-truncate tw-text-xs tw-text-shell-fg-3">{organisationName}</span> : null}
            </span>
          ) : null}
        </div>
        <span className="tw-h-6 tw-w-px tw-flex-none tw-bg-shell-line" aria-hidden="true" />
        {/* Member search is still Ant Design (AutoComplete); App.css .app-top-nav__search styles it. */}
        <div className="app-top-nav__search tw-relative tw-mx-auto tw-min-w-[200px] tw-max-w-[560px] tw-flex-1" role="search">
          <MemberSearch headerStyle={true} showStatus={false} />
        </div>

        <div className="tw-ml-auto tw-flex tw-flex-none tw-items-center tw-gap-1">
          {/* Notifications and account panels are still Ant Design popovers (their content is). */}
          <Popover
            content={
              <NotificationPopover
                isOpen={notificationOpen}
                onNavigateToAll={() => {
                  setNotificationOpen(false);
                  navigate("/UserNotifications");
                }}
                onClose={() => setNotificationOpen(false)}
              />
            }
            trigger="click"
            placement="bottomRight"
            open={notificationOpen}
            onOpenChange={(open) => setNotificationOpen(open)}
            styles={{ body: { padding: 0 } }}
          >
            <Button
              variant="shell"
              size="icon"
              className="tw-relative"
              aria-label={badge ? `Notifications, ${badge} unread` : "Notifications"}
              aria-expanded={notificationOpen}
              title="Notifications"
            >
              <BellIcon aria-hidden="true" />
              <CountBadge count={badge} />
            </Button>
          </Popover>

          <Popover
            content={
              <UserProfilePopover
                onLogout={logout}
                onClose={() => setProfileOpen(false)}
              />
            }
            trigger="click"
            open={profileOpen}
            onOpenChange={(open) => setProfileOpen(open)}
            placement="bottomRight"
            styles={{ body: { padding: 0 } }}
          >
            <Button
              variant="shell"
              size="icon"
              aria-label={displayName ? `Account: ${displayName}` : "Account"}
              aria-expanded={profileOpen}
              title="Account and sign out"
            >
              <span className="tw-grid tw-size-8 tw-place-items-center tw-rounded-full tw-border tw-border-white/45 tw-bg-shell-chip tw-text-xs tw-font-semibold tw-text-shell-fg">
                {userInitials}
              </span>
            </Button>
          </Popover>
        </div>
      </div>
    </header>
  );
}

export default Header;
