import React, { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { Popover, Badge } from "antd";
import { FiBell } from "react-icons/fi";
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
import "../../styles/AppShell.css";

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
    <header className="ps-topbar bg">
      <AppLauncher />
      <div className="ps-topbar__brand">
        {headerLogo ? (
          <span className="ps-topbar__logo">
            <img src={headerLogo} alt={brandTitle || "Organisation logo"} />
          </span>
        ) : (
          <span className="ps-tenant-mark" aria-hidden="true">
            {initialsOf(brandTitle) || "PS"}
          </span>
        )}
        {brandTitle ? (
          <span className="ps-topbar__titles">
            <span className="ps-topbar__portal">{brandTitle}</span>
            {showOrgLine ? <span className="ps-topbar__tenant">{organisationName}</span> : null}
          </span>
        ) : null}
      </div>
      <span className="ps-topbar__divider" aria-hidden="true" />
      <div className="ps-topbar__search app-top-nav__search" role="search">
        <MemberSearch headerStyle={true} showStatus={false} />
      </div>

      <div className="ps-topbar__actions">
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
          <button
            type="button"
            className="ps-iconbtn"
            aria-label={badge ? `Notifications, ${badge} unread` : "Notifications"}
            aria-expanded={notificationOpen}
            title="Notifications"
          >
            <Badge count={badge} size="small" offset={[2, -2]}>
              <FiBell aria-hidden="true" className="ps-iconbtn__glyph" />
            </Badge>
          </button>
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
          <button
            type="button"
            className="ps-iconbtn"
            aria-label={displayName ? `Account: ${displayName}` : "Account"}
            aria-expanded={profileOpen}
            title="Account and sign out"
          >
            <span className="ps-avatar">{userInitials}</span>
          </button>
        </Popover>
      </div>
    </header>
  );
}

export default Header;
