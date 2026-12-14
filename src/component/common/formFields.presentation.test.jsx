/**
 * Phase 3a: Refined Enterprise field presentation in the shared wrappers.
 * Label on top with the required mark (decorative; the control carries aria-required), the
 * parent's error text under the control, linked with aria-describedby and aria-invalid.
 * Behaviour contracts are in formFields.parity.test.jsx.
 */
import React from "react";
import { render, screen } from "@testing-library/react";
import MyInput from "./MyInput";
import CustomSelect from "./CustomSelect";
import MyDatePicker from "./MyDatePicker";
import MyDatePicker1 from "./MyDatePicker1";

const mockState = { countries: { countriesData: [], loadingC: false } };
jest.mock("react-redux", () => ({
  useDispatch: () => jest.fn(),
  useSelector: (fn) => fn(mockState),
}));
jest.mock("../../features/CountriesSlice", () => ({
  fetchCountries: () => ({ type: "countries/fetch" }),
}));

const OPTIONS = [{ key: "a", label: "Alpha" }];

function expectErrorUnder(control, text) {
  const field = control.closest(".ps-field");
  expect(field).not.toBeNull();
  const error = field.querySelector(".my-input-error");
  expect(error).not.toBeNull();
  expect(error.textContent).toBe(text);
  // after the control in document order, not inside the label
  expect(control.compareDocumentPosition(error) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(field.querySelector("label").textContent).not.toContain(text);
  expect(control.getAttribute("aria-invalid")).toBe("true");
  expect(control.getAttribute("aria-describedby")).toBe(error.id);
  expect(error.querySelector("svg")).not.toBeNull();
}

test.each([
  ["MyInput", (p) => <MyInput label="Forename" name="forename" value="" onChange={() => {}} {...p} />, "Forename"],
  ["MyInput textarea", (p) => <MyInput label="Notes" name="notes" type="textarea" value="" onChange={() => {}} {...p} />, "Notes"],
  ["MyInput mobile", (p) => <MyInput label="Mobile" name="mobile" type="mobile" value="" onChange={() => {}} {...p} />, "Mobile"],
  ["MyInput iban", (p) => <MyInput label="IBAN" name="iban" type="iban" value="" onChange={() => {}} {...p} />, "IBAN"],
  ["CustomSelect native", (p) => <CustomSelect label="Grade" name="grade" options={OPTIONS} value="" onChange={() => {}} allowClear={false} {...p} />, "Grade"],
  ["MyDatePicker1", (p) => <MyDatePicker1 label="Joined" name="joined" value={null} onChange={() => {}} {...p} />, "Joined"],
])("%s: required mark, error under the control, linked", (_name, make, label) => {
  const { rerender } = render(make({ required: true }));
  const control = screen.getByLabelText(new RegExp(label));
  expect(control.getAttribute("aria-required")).toBe("true");
  expect(control.getAttribute("aria-invalid")).toBeNull();
  const star = control.closest(".ps-field").querySelector(".required-star");
  expect(star.textContent).toBe("*");
  expect(star.getAttribute("aria-hidden")).toBe("true");

  rerender(make({ required: true, hasError: true, errorMessage: `${label} is required` }));
  expectErrorUnder(screen.getByLabelText(new RegExp(label)), `${label} is required`);
});

test("CustomSelect with search (antd): error under the box", () => {
  const { container } = render(
    <CustomSelect label="County" name="county" options={OPTIONS} value="" onChange={() => {}} showSearch hasError errorMessage="Choose a county" />,
  );
  const error = container.querySelector(".ps-field .my-input-error");
  expect(error.textContent).toBe("Choose a county");
  expect(container.querySelector(".my-input-container").compareDocumentPosition(error) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test("MyDatePicker: label points at the picker input; error under the box", () => {
  render(<MyDatePicker label="Start" name="start" value={null} onChange={() => {}} required hasError errorMessage="Start is required" />);
  expectErrorUnder(screen.getByLabelText(/Start/), "Start is required");
});

test("MyInput's own message (invalid email) uses the same inline error", () => {
  const { container } = render(<MyInput label="Email" name="email" type="email" value="x" onChange={() => {}} />);
  const input = screen.getByLabelText(/Email/);
  // trigger the internal check
  require("@testing-library/react").fireEvent.change(input, { target: { value: "ann@" } });
  expectErrorUnder(input, "Invalid email address");
  expect(container.textContent).not.toContain("ⓘ");
});

test("disabled hides the parent's error for selects and dates (unchanged), not for MyInput (unchanged)", () => {
  const { container } = render(
    <>
      <CustomSelect label="S" name="s" options={OPTIONS} value="" onChange={() => {}} disabled hasError errorMessage="E1" />
      <MyDatePicker1 label="D" name="d" value={null} onChange={() => {}} disabled hasError errorMessage="E2" />
      <MyInput label="I" name="i" value="" onChange={() => {}} disabled hasError errorMessage="E3" />
    </>,
  );
  const errors = [...container.querySelectorAll(".my-input-error")].map((e) => e.textContent);
  expect(errors).toEqual(["E3"]);
});

test("every wrapper root carries ps-field, with or without the bottom margin", () => {
  const { container } = render(
    <>
      <CustomSelect label="A" name="a1" options={OPTIONS} value="" onChange={() => {}} isMarginBtm={false} />
      <MyDatePicker label="B" name="b1" value={null} onChange={() => {}} isMarginBtm={false} />
      <MyDatePicker1 label="C" name="c1" value={null} onChange={() => {}} isMarginBtm={false} />
      <MyInput label="D" name="d1" value="" onChange={() => {}} />
    </>,
  );
  const roots = [...container.children];
  expect(roots.every((r) => r.classList.contains("ps-field"))).toBe(true);
  expect(roots.map((r) => r.classList.contains("my-input-wrapper"))).toEqual([false, false, false, true]);
});

test("the label row stays in the DOM, empty, where it always rendered (screen grids count it)", () => {
  const { container } = render(
    <>
      <CustomSelect name="a2" options={OPTIONS} value="" onChange={() => {}} />
      <MyDatePicker name="b2" value={null} onChange={() => {}} />
      <MyDatePicker1 name="c2" value={null} onChange={() => {}} />
      <MyInput name="d2" value="" onChange={() => {}} />
      <MyInput name="e2" value="" onChange={() => {}} hasError errorMessage="E" />
    </>,
  );
  const firstChildRow = [...container.children].map((root) =>
    root.firstElementChild.classList.contains("my-input-label-row"),
  );
  // As develop: selects and date pickers always render the row; MyInput only with a label,
  // required mark, error or extra.
  expect(firstChildRow).toEqual([true, true, true, false, true]);
  const empties = container.querySelectorAll(".my-input-label-row--empty");
  expect(empties).toHaveLength(4);
  empties.forEach((row) => expect(row.children).toHaveLength(0));
  // legacy classes screen stylesheets select on
  empties.forEach((row) => expect(row.className).toContain("d-flex justify-content-between"));
});

test("extra keeps the label-extra class screen stylesheets select on", () => {
  render(<CustomSelect label="S" name="s3" options={OPTIONS} value="" onChange={() => {}} extra={<a href="#h">Help</a>} />);
  expect(screen.getByText("Help").parentElement.className).toContain("label-extra");
});
