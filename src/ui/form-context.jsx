/**
 * The kit's own form contexts (Phase 3h-5). They replace the two antd contexts the kit read until
 * then: antd's Form.Item status context (`Form.Item.useStatus.Context`) and antd's disabled context
 * (`ConfigProvider componentDisabled` / Form `disabled`). Same shapes and defaults as antd's, so the
 * fields behave as they did.
 *
 * - FormItemStatusContext: the enclosing kit Form.Item's status for its field ({ status, errors,
 *   warnings, hasFeedback, feedbackIcon, isFormItemInput, name }); `{}` outside an item.
 * - DisabledContext: true when an enclosing kit Form (`disabled`) or DisabledContextProvider
 *   disables its fields; a field's own `disabled` prop wins (`disabled ?? context`).
 */
import React from "react";

export const FormItemStatusContext = React.createContext({});

export const DisabledContext = React.createContext(false);

// as antd's DisabledContextProvider: an undefined `disabled` keeps the enclosing value
export function DisabledContextProvider({ disabled, children }) {
  const origin = React.useContext(DisabledContext);
  return <DisabledContext.Provider value={disabled ?? origin}>{children}</DisabledContext.Provider>;
}
