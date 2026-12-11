import { Link } from "react-router-dom";
import { LogOutIcon, SettingsIcon, ShieldCheckIcon, UserIcon } from "lucide-react";
import { Avatar } from "../../ui";

const UserProfilePopover = ({ onLogout, onClose }) => {
  // Read directly from localStorage as requested
  const userDataRaw = localStorage.getItem("userData");
  const userData = userDataRaw ? JSON.parse(userDataRaw) : {};
  
  const userRolesRaw = localStorage.getItem("userRoles");
  const userRolesArr = userRolesRaw ? JSON.parse(userRolesRaw) : [];

  // Get initial from name or email
  const getInitial = () => {
    const name =
      userData?.name ||
      userData?.unique_name ||
      userData?.preferred_username ||
      "User";
    return name.charAt(0).toUpperCase();
  };

  const displayName = userData?.name || userData?.unique_name || "User";
  const displayEmail =
    userData?.email || userData?.preferred_username || userData?.upn || "";

  // Format roles for display
  // Based on the screenshot, userData has a roles array of objects or userRoles is an array of strings
  const displayRole =
    userData && Array.isArray(userData.roles) && userData.roles.length > 0
      ? userData.roles[0].name || userData.roles[0].code
      : userRolesArr && userRolesArr.length > 0
      ? userRolesArr[0]
      : "Member";

  const item =
    "tw-flex tw-w-full tw-items-center tw-gap-3 tw-rounded-control tw-px-2.5 tw-py-2 tw-text-left tw-text-foreground tw-no-underline hover:tw-bg-surface-3 hover:tw-text-foreground hover:tw-no-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-[-2px] focus-visible:tw-outline-ring [&_svg]:tw-size-[18px] [&_svg]:tw-flex-none";
  const desc = "tw-block tw-text-ps-xs tw-text-foreground-3";

  // Rendered inside the top bar's kit Popover (Header.jsx), so `.ps-ui` is already an ancestor.
  return (
    <div>
      <div className="tw-flex tw-items-center tw-gap-3 tw-border-b tw-border-border tw-p-4">
        <Avatar initials={getInitial()} size="lg" tone="brand" />
        <div className="tw-min-w-0">
          <div className="tw-truncate tw-font-semibold">{displayName}</div>
          {displayEmail ? <div className="tw-truncate tw-text-ps-sm tw-text-foreground-3">{displayEmail}</div> : null}
          <span className="tw-mt-1.5 tw-inline-flex tw-items-center tw-gap-1 tw-rounded-full tw-bg-surface-3 tw-px-2 tw-py-0.5 tw-text-ps-xs tw-font-medium tw-text-foreground-2 [&_svg]:tw-size-3">
            <ShieldCheckIcon aria-hidden="true" />
            {displayRole}
          </span>
        </div>
      </div>

      <div className="tw-p-1.5">
        <Link to="/Settings" className={item} onClick={onClose}>
          <UserIcon aria-hidden="true" className="tw-text-foreground-2" />
          <span>
            <span className="tw-block tw-font-medium">My Profile</span>
            <span className={desc}>Account settings and more</span>
          </span>
        </Link>
        <Link to="/Settings" className={item} onClick={onClose}>
          <SettingsIcon aria-hidden="true" className="tw-text-foreground-2" />
          <span>
            <span className="tw-block tw-font-medium">Settings</span>
            <span className={desc}>Preferences and security</span>
          </span>
        </Link>
        <div className="tw-mx-1 tw-my-1.5 tw-h-px tw-bg-border" role="separator" />
        <button
          type="button"
          className={item}
          onClick={() => {
            onLogout();
            onClose();
          }}
        >
          <LogOutIcon aria-hidden="true" className="tw-text-danger" />
          <span>
            <span className="tw-block tw-font-medium tw-text-danger">Sign Out</span>
            <span className={desc}>Safely leave your session</span>
          </span>
        </button>
      </div>
    </div>
  );
};

export default UserProfilePopover;
