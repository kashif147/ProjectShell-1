/**
 * Phase 3b-3b-1 parity: the case field sets' "Yes" checkboxes, run against antd's Checkbox
 * (CHOICE_IMPL=antd) and the kit (default) with the same assertions: the boolean passed up to
 * the parent, the dependent fields each box reveals, and the field set's `disabled` prop.
 */
import React from "react";
import { fireEvent, render as rtlRender, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import FtpFields from "./FtpFields";

jest.mock("../../ui/checkbox", () =>
  process.env.CHOICE_IMPL === "antd"
    ? { Checkbox: require("antd").Checkbox }
    : jest.requireActual("../../ui/checkbox"),
);

const IMPL = process.env.CHOICE_IMPL === "antd" ? "antd" : "kit";

// MyInput reads the countries list from the store.
const COUNTRIES = { countriesData: [{ code: "IE", name: "Ireland" }], loadingC: false };
const store = configureStore({ reducer: { countries: () => COUNTRIES } });
const render = (ui) => rtlRender(<Provider store={store}>{ui}</Provider>);

beforeAll(() => {
  if (!window.matchMedia) {
    window.matchMedia = (query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    });
  }
});

function Harness({ initial, disabled = false, onChange }) {
  const [values, setValues] = React.useState(initial);
  return (
    <FtpFields
      values={values}
      disabled={disabled}
      onChange={(name, value) => {
        onChange(name, value);
        setValues((prev) => ({ ...prev, [name]: value }));
      }}
    />
  );
}

const yesBoxes = () => screen.getAllByRole("checkbox", { name: "Yes" });

describe(`case field sets: Yes checkboxes (${IMPL})`, () => {
  it("passes the boolean up and shows / hides the dependent solicitor field", () => {
    const onChange = jest.fn();
    render(<Harness initial={{ externalSolicitorInvolved: false, membershipVerified: true }} onChange={onChange} />);
    const [solicitor, verified] = yesBoxes();
    expect(solicitor.checked).toBe(false);
    expect(verified.checked).toBe(true);
    expect(screen.queryByText("Solicitor")).toBeNull();

    fireEvent.click(solicitor);
    expect(onChange).toHaveBeenLastCalledWith("externalSolicitorInvolved", true);
    expect(yesBoxes()[0].checked).toBe(true);
    expect(screen.getByText("Solicitor")).toBeTruthy();

    fireEvent.click(yesBoxes()[0]);
    expect(onChange).toHaveBeenLastCalledWith("externalSolicitorInvolved", false);
    expect(screen.queryByText("Solicitor")).toBeNull();

    fireEvent.click(yesBoxes()[1]);
    expect(onChange).toHaveBeenLastCalledWith("membershipVerified", false);
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it("toggles from its label text", () => {
    const onChange = jest.fn();
    render(<Harness initial={{}} onChange={onChange} />);
    fireEvent.click(screen.getAllByText("Yes")[1]);
    expect(onChange).toHaveBeenLastCalledWith("membershipVerified", true);
    expect(yesBoxes()[1].checked).toBe(true);
  });

  it("is read-only when the field set is disabled", () => {
    const onChange = jest.fn();
    render(<Harness initial={{ externalSolicitorInvolved: true }} disabled onChange={onChange} />);
    const [solicitor, verified] = yesBoxes();
    expect(solicitor.disabled).toBe(true);
    expect(verified.disabled).toBe(true);
    expect(solicitor.checked).toBe(true);
    fireEvent.click(solicitor);
    fireEvent.click(verified);
    expect(onChange).not.toHaveBeenCalled();
    expect(yesBoxes()[0].checked).toBe(true);
    expect(screen.getByText("Solicitor")).toBeTruthy();
  });
});
