import React from "react";

/**
 * Provided by the kit Dropdown's custom panel (`popupRender` / `dropdownRender`) to a compat Menu
 * rendered inside it: a Menu item click closes the panel, as antd's Dropdown does for an antd Menu
 * in its popup (antd OverrideProvider -> onOpenChange(false, { source: "menu" })).
 */
export const MenuPanelContext = React.createContext(null);
