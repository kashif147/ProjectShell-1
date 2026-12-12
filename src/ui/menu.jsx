import React from "react";
import { theme as antdTheme } from "antd";
import { MenuPanelContext } from "./lib/menuPanel";

/**
 * Menu: compatibility stand-in for antd's <Menu> where it is the content of a custom dropdown panel
 * (`<Dropdown popupRender={() => <Menu>...</Menu>}>`): filter panels, the column chooser, the
 * "More" filters list, row / export menus built with Menu.Item children. Use it only together with
 * the kit Dropdown (ui/dropdown); plain action menus use the kit Dropdown's `menu={{ items }}`.
 *
 * Supported antd API (the subset the app uses): `items` ({ key, label, icon, danger, disabled,
 * onClick, title, className, style }, { type: "divider" }, { type: "group", label, children }) or
 * children <Menu.Item key icon danger disabled title onClick>, <Menu.ItemGroup title>,
 * <Menu.Divider className style dashed>, any other content (rendered as is); `onClick`,
 * `className`, `style` on the menu.
 *
 * Behaviour kept from antd 5.29 inside a Dropdown (rc-menu + antd's dropdown OverrideProvider):
 * - Clicking an item calls item.onClick, then menu.onClick, with { key, keyPath, item, domEvent },
 *   then closes the dropdown (onOpenChange(false, { source: "menu" })). A child that stops the
 *   click's propagation (e.stopPropagation() in its own onClick) keeps the dropdown open and the
 *   item's onClick is not called; e.domEvent.stopPropagation() inside the item's onClick does not.
 * - Disabled items ignore clicks. Content outside a Menu.Item (group bodies, plain <div>s) never
 *   closes the dropdown.
 * - Enter pressed on an item, or in a control inside one (e.g. a search box), takes the item's
 *   click path, as rc-menu's item key handler does.
 * - Same markup and class names as antd's dropdown menu (ant-dropdown-menu, -item, -item-group,
 *   -title-content...), so the app's existing CSS for them (App.css, Theme.css, MyMenu, print CSS,
 *   .filter-dropdown-menu) applies exactly as before. antd's own injected rules need its hashed
 *   popup root and do not apply: the base look is the `ps-legacy-menu` rules in tailwind.css,
 *   with antd theme tokens passed as CSS variables.
 *
 * Deliberate: arrow keys / Home / End move between items only when focus is on an item (not
 * inside a search box or other control); no type-ahead, selection state or submenus.
 */

const P = "ant-dropdown-menu";
const ItemContext = React.createContext(null);
const cls = (...names) => names.filter(Boolean).join(" ");

/** Children with fragments flattened (rc-menu parses through fragments too). */
function flatten(children) {
  const out = [];
  React.Children.forEach(children, (child) => {
    if (child === null || child === undefined || typeof child === "boolean")
      return;
    if (React.isValidElement(child) && child.type === React.Fragment)
      out.push(...flatten(child.props.children));
    else out.push(child);
  });
  return out;
}

/** Menu.Item / ItemGroup / Divider children get their React key as the event key, as in rc-menu. */
function parseChildren(children) {
  return flatten(children).map((child, index) => {
    if (!React.isValidElement(child)) return child;
    const key = child.key != null ? child.key : `tmp_key-${index}`;
    if (MENU_PARTS.has(child.type))
      return React.cloneElement(child, { key, eventKey: String(key) });
    return child.key != null ? child : React.cloneElement(child, { key });
  });
}

function withIconClass(icon) {
  if (!React.isValidElement(icon)) return icon;
  return React.cloneElement(icon, {
    className: cls(icon.props && icon.props.className, `${P}-item-icon`),
  });
}

function MenuItem({
  eventKey,
  children,
  icon,
  danger,
  disabled,
  title,
  className,
  style,
  onClick,
  onKeyDown,
  onMouseEnter,
  onMouseLeave,
  // antd-only props, accepted and ignored.
  itemIcon,
  extra,
  ...rest
}) {
  const ctx = React.useContext(ItemContext);
  const key = eventKey !== undefined ? eventKey : "";
  const fire = (domEvent) => {
    const info = { key, keyPath: [key], item: null, domEvent };
    if (onClick) onClick(info);
    if (ctx) ctx.onItemClick(info);
  };
  const childCount = flatten(children).length;
  return (
    <li
      {...rest}
      role="menuitem"
      tabIndex={disabled ? undefined : -1}
      aria-disabled={disabled ? true : undefined}
      data-menu-id={key}
      title={typeof title === "string" ? title : undefined}
      className={cls(
        `${P}-item`,
        danger && `${P}-item-danger`,
        (icon ? childCount + 1 : childCount) === 1 && `${P}-item-only-child`,
        disabled && `${P}-item-disabled`,
        className,
      )}
      style={style}
      onClick={(event) => {
        if (!disabled) fire(event);
      }}
      onKeyDown={(event) => {
        if (onKeyDown) onKeyDown(event);
        if (event.key === "Enter") fire(event);
      }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      {icon ? withIconClass(icon) : null}
      <span className={`${P}-title-content`}>{children}</span>
    </li>
  );
}

function MenuItemGroup({ title, children, className, style, eventKey, ...rest }) {
  return (
    <li
      {...rest}
      role="presentation"
      className={cls(`${P}-item-group`, className)}
      style={style}
    >
      <div
        role="presentation"
        className={`${P}-item-group-title`}
        title={typeof title === "string" ? title : undefined}
      >
        {title}
      </div>
      <ul role="group" className={`${P}-item-group-list`}>
        {parseChildren(children)}
      </ul>
    </li>
  );
}

function MenuDivider({ className, style, dashed, eventKey, ...rest }) {
  return (
    <li
      {...rest}
      role="separator"
      className={cls(
        `${P}-item-divider`,
        dashed && `${P}-item-divider-dashed`,
        className,
      )}
      style={style}
    />
  );
}

const MENU_PARTS = new Set([MenuItem, MenuItemGroup, MenuDivider]);

function renderItems(items) {
  return (items || []).filter(Boolean).map((item, index) => {
    const key = item.key != null ? item.key : `tmp-${index}`;
    if (item.type === "divider")
      return (
        <MenuDivider
          key={key}
          className={item.className}
          style={item.style}
          dashed={item.dashed}
        />
      );
    if (item.type === "group")
      return (
        <MenuItemGroup
          key={key}
          title={item.label}
          className={item.className}
          style={item.style}
        >
          {renderItems(item.children)}
        </MenuItemGroup>
      );
    return (
      <MenuItem
        key={key}
        eventKey={String(key)}
        icon={item.icon}
        danger={item.danger}
        disabled={item.disabled}
        title={item.title}
        className={item.className}
        style={item.style}
        onClick={item.onClick}
      >
        {item.label}
      </MenuItem>
    );
  });
}

const NAV_KEYS = new Set(["ArrowDown", "ArrowUp", "Home", "End"]);

export function Menu({
  items,
  children,
  className,
  style,
  onClick,
  onKeyDown,
  // antd-only props, accepted and ignored (dropdown menus are vertical and not selectable).
  mode,
  theme,
  selectable,
  selectedKeys,
  defaultSelectedKeys,
  openKeys,
  defaultOpenKeys,
  multiple,
  inlineCollapsed,
  rootClassName,
  ...rest
}) {
  const panel = React.useContext(MenuPanelContext);
  const { token } = antdTheme.useToken();
  const onClickRef = React.useRef(onClick);
  onClickRef.current = onClick;
  const itemContext = React.useMemo(
    () => ({
      onItemClick: (info) => {
        if (onClickRef.current) onClickRef.current(info);
        if (panel) panel.onMenuClick(info);
      },
    }),
    [panel],
  );

  const handleKeyDown = (event) => {
    if (onKeyDown) onKeyDown(event);
    if (!NAV_KEYS.has(event.key)) return;
    const list = event.currentTarget;
    const target = event.target;
    const onItem =
      target === list ||
      (target instanceof Element && target.getAttribute("role") === "menuitem");
    if (!onItem) return;
    const enabled = [
      ...list.querySelectorAll('[role="menuitem"]:not([aria-disabled="true"])'),
    ];
    if (!enabled.length) return;
    event.preventDefault();
    const at = enabled.indexOf(target);
    let next;
    if (event.key === "Home") next = enabled[0];
    else if (event.key === "End") next = enabled[enabled.length - 1];
    else if (event.key === "ArrowDown")
      next = enabled[at < 0 ? 0 : (at + 1) % enabled.length];
    else
      next =
        enabled[at < 0 ? enabled.length - 1 : (at - 1 + enabled.length) % enabled.length];
    next.focus();
  };

  const paddingBlock = (token.controlHeight - token.fontSize * token.lineHeight) / 2;
  return (
    <ItemContext.Provider value={itemContext}>
      <ul
        {...rest}
        role="menu"
        tabIndex={0}
        className={cls(
          P,
          `${P}-root`,
          `${P}-vertical`,
          `${P}-light`,
          "ps-legacy-menu",
          className,
        )}
        style={{
          "--ps-am-bg": token.colorBgElevated,
          "--ps-am-radius": `${token.borderRadiusLG}px`,
          "--ps-am-item-radius": `${token.borderRadiusSM}px`,
          "--ps-am-shadow": token.boxShadowSecondary,
          "--ps-am-pad": `${token.paddingXXS}px`,
          "--ps-am-item-pad": `${paddingBlock}px ${token.controlPaddingHorizontal}px`,
          "--ps-am-text": token.colorText,
          "--ps-am-hover": token.controlItemBgHover,
          "--ps-am-disabled": token.colorTextDisabled,
          "--ps-am-description": token.colorTextDescription,
          "--ps-am-split": token.colorSplit,
          "--ps-am-error": token.colorError,
          "--ps-am-on-error": token.colorTextLightSolid,
          "--ps-am-margin-xs": `${token.marginXS}px`,
          "--ps-am-margin-xxs": `${token.marginXXS}px`,
          "--ps-am-font-size": `${token.fontSize}px`,
          "--ps-am-font-size-sm": `${token.fontSizeSM}px`,
          "--ps-am-line-height": token.lineHeight,
          "--ps-am-motion": token.motionDurationMid,
          ...style,
        }}
        onKeyDown={handleKeyDown}
      >
        {items ? renderItems(items) : parseChildren(children)}
      </ul>
    </ItemContext.Provider>
  );
}

Menu.Item = MenuItem;
Menu.ItemGroup = MenuItemGroup;
Menu.Divider = MenuDivider;

export default Menu;
