/**
 * Phase 3a parity: the contracts call sites rely on in the shared field wrappers
 * (`MyInput`, `CustomSelect`, `MySelect`, `MyDatePicker`, `MyDatePicker1`).
 *
 * Written against the components before the Refined field presentation and kept green after it:
 * values and change events, formatting (mobile / IBAN / BIC / typed dates), the wrappers' own
 * validation messages, clear, disabled, and that every control keeps an accessible label, the
 * required mark and the parent's error text. Presentation-only assertions live in
 * `formFields.presentation.test.jsx`.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import dayjs from "dayjs";
import MyInput from "./MyInput";
import CustomSelect from "./CustomSelect";
import MySelect from "./MySelect";
import MyDatePicker from "./MyDatePicker";
import MyDatePicker1 from "./MyDatePicker1";

const mockDispatch = jest.fn();
const mockState = { countries: { countriesData: [], loadingC: false } };
jest.mock("react-redux", () => ({
  useDispatch: () => mockDispatch,
  useSelector: (fn) => fn(mockState),
}));
jest.mock("../../features/CountriesSlice", () => ({
  fetchCountries: () => ({ type: "countries/fetch" }),
}));

const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const lastTarget = (fn) => {
  const e = fn.mock.calls[fn.mock.calls.length - 1][0];
  return { name: e.target.name, value: e.target.value };
};

beforeEach(() => {
  mockState.countries = { countriesData: [], loadingC: false };
});

describe("MyInput", () => {
  test("text: labelled control, change event passed through, required mark, error text", () => {
    const onChange = jest.fn();
    const { rerender } = render(
      <MyInput label="Forename" name="forename" value="" onChange={onChange} required />,
    );
    const input = screen.getByLabelText(/Forename/);
    expect(input.id).toBe("forename");
    expect(screen.getByText("*")).toBeInTheDocument();
    fireEvent.change(input, { target: { value: "Ann" } });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].target).toBe(input);
    expect(screen.queryByText(/Required/)).toBeNull();

    rerender(
      <MyInput label="Forename" name="forename" value="" onChange={onChange} required hasError errorMessage="Forename is required" />,
    );
    expect(screen.getByText(/Forename is required/)).toBeInTheDocument();
  });

  test("id prop wins over name; aria-label from the placeholder when there is no label or name", () => {
    render(
      <>
        <MyInput label="Surname" id="sn" name="surname" value="" onChange={() => {}} />
        <MyInput placeholder="Search members" value="" onChange={() => {}} />
      </>,
    );
    expect(screen.getByLabelText("Surname").id).toBe("sn");
    expect(screen.getByLabelText("Search members").tagName).toBe("INPUT");
  });

  test("email: own message while the address is invalid, cleared once valid", () => {
    const onChange = jest.fn();
    render(<MyInput label="Email" name="email" type="email" value="" onChange={onChange} />);
    const input = screen.getByLabelText(/Email/);
    fireEvent.change(input, { target: { value: "ann@" } });
    expect(screen.getByText(/Invalid email address/)).toBeInTheDocument();
    fireEvent.change(input, { target: { value: "ann@example.ie" } });
    expect(screen.queryByText(/Invalid email address/)).toBeNull();
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  test("mobile: national number shown grouped, value composed with the calling code", () => {
    const onChange = jest.fn();
    const { rerender } = render(
      <MyInput label="Mobile" name="mobile" type="mobile" value="+353871234567" onChange={onChange} />,
    );
    const input = screen.getByLabelText(/Mobile/);
    expect(input.value).toBe("87 123 4567");
    expect(screen.getByLabelText("Country calling code")).toBeInTheDocument();
    fireEvent.change(input, { target: { value: "0861112222" } });
    expect(lastTarget(onChange)).toEqual({ name: "mobile", value: "+353861112222" });

    rerender(<MyInput label="Mobile" name="mobile" type="mobile" value="" onChange={onChange} />);
    expect(screen.getByLabelText(/Mobile/).value).toBe("");
  });

  test("iban: compact value up, grouped display, own error while invalid", () => {
    const onChange = jest.fn();
    function Host() {
      const [v, setV] = React.useState("");
      return (
        <MyInput
          label="IBAN"
          name="iban"
          type="iban"
          value={v}
          onChange={(e) => {
            onChange(e);
            setV(e.target.value);
          }}
        />
      );
    }
    render(<Host />);
    const input = screen.getByLabelText(/IBAN/);
    fireEvent.change(input, { target: { value: "ie29 aibk 9311 5212 3456 78" } });
    expect(lastTarget(onChange)).toEqual({ name: "iban", value: "IE29AIBK93115212345678" });
    expect(input.value).toBe("IE29 AIBK 9311 5212 3456 78");
    expect(screen.queryByText(/Invalid IBAN/)).toBeNull();
    fireEvent.change(input, { target: { value: "IE00AIBK9311" } });
    expect(screen.getByText(/Invalid IBAN/)).toBeInTheDocument();
  });

  test("bic: upper-cased compact value", () => {
    const onChange = jest.fn();
    render(<MyInput label="BIC" name="bic" type="bic" value="" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText(/BIC/), { target: { value: "aibkie2d" } });
    expect(lastTarget(onChange)).toEqual({ name: "bic", value: "AIBKIE2D" });
  });

  test("allowClear: × sends an empty value, or calls onClear when given", () => {
    const onChange = jest.fn();
    const onClear = jest.fn();
    const { rerender } = render(
      <MyInput label="Ref" name="ref" value="ABC" onChange={onChange} allowClear />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(lastTarget(onChange)).toEqual({ name: "ref", value: "" });
    rerender(<MyInput label="Ref" name="ref" value="ABC" onChange={onChange} allowClear onClear={onClear} />);
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(onClear).toHaveBeenCalledTimes(1);
    rerender(<MyInput label="Ref" name="ref" value="ABC" onChange={onChange} allowClear disabled />);
    expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
  });

  test("textarea, prefix, extra, disabled, maxLength", () => {
    render(
      <>
        <MyInput label="Notes" name="notes" type="textarea" rows={6} value="x" onChange={() => {}} />
        <MyInput label="Amount" name="amount" prefix="€" value="" onChange={() => {}} extra={<span>Help</span>} />
        <MyInput label="Locked" name="locked" value="v" onChange={() => {}} disabled maxLength={5} />
      </>,
    );
    const notes = screen.getByLabelText(/Notes/);
    expect(notes.tagName).toBe("TEXTAREA");
    expect(notes.getAttribute("rows")).toBe("6");
    expect(screen.getByText("€")).toBeInTheDocument();
    expect(screen.getByText("Help")).toBeInTheDocument();
    const locked = screen.getByLabelText(/Locked/);
    expect(locked).toBeDisabled();
    expect(locked.getAttribute("maxlength")).toBe("5");
  });

  test("blur and focus handlers reach the caller", () => {
    const onBlur = jest.fn();
    const onFocus = jest.fn();
    render(<MyInput label="Town" name="town" value="" onChange={() => {}} onBlur={onBlur} onFocus={onFocus} />);
    const input = screen.getByLabelText(/Town/);
    fireEvent.focus(input);
    fireEvent.blur(input);
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onBlur).toHaveBeenCalledTimes(1);
  });
});

const OPTIONS = [
  { key: "id-b", label: "Bravo" },
  { key: "id-a", label: "Alpha" },
  { key: "id-c", label: "Charlie" },
];

// CustomSelect's searchable branch is the kit Select from 3d-2 (MySelect is still antd until 3d-3);
// the same assertions run against whichever is rendered.
const kitSel = () => !!document.querySelector(".ps-select");
const SEL = () =>
  kitSel()
    ? { control: ".ps-select__control", option: ".ps-select__option", clear: ".ps-select__clear", search: ".ps-select__input" }
    : { control: ".ant-select-selector", option: ".ant-select-item-option", clear: ".ant-select-clear", search: ".ant-select-selection-search-input" };
async function openAntdSelect(container) {
  await act(async () => fireEvent.mouseDown(container.querySelector(SEL().control)));
}
const selectOptions = () => [...document.querySelectorAll(SEL().option)];
const antdOption = (text) => selectOptions().find((el) => el.textContent === text);

describe("CustomSelect", () => {
  test("native select when clearing is off: labelled, placeholder first, the DOM change event passed through", () => {
    const onChange = jest.fn();
    render(
      <CustomSelect label="Grade" name="grade" options={OPTIONS} value="" onChange={onChange} allowClear={false} required />,
    );
    const select = screen.getByLabelText(/Grade/);
    expect(select.tagName).toBe("SELECT");
    expect([...select.options].map((o) => o.textContent)).toEqual(["Select...", "Bravo", "Alpha", "Charlie"]);
    expect(screen.getByText("*")).toBeInTheDocument();
    fireEvent.change(select, { target: { value: "Alpha" } });
    expect(onChange.mock.calls[0][0].target).toBe(select);
  });

  test("native: isIDs uses option keys; isObjectValue sends the option object", () => {
    // Read the value at call time: a controlled select is reset by React once the handler returns.
    const sent = [];
    const onChange = jest.fn((e) => sent.push(e.target.value));
    render(
      <>
        <CustomSelect label="By id" name="byid" options={OPTIONS} value="" onChange={onChange} allowClear={false} isIDs />
        <CustomSelect label="As object" name="obj" options={OPTIONS} value={{ label: "Alpha" }} onChange={onChange} allowClear={false} isObjectValue />
      </>,
    );
    fireEvent.change(screen.getByLabelText(/By id/), { target: { value: "id-c" } });
    expect(sent[0]).toBe("id-c");
    expect(screen.getByLabelText(/As object/).value).toBe("Alpha");
    fireEvent.change(screen.getByLabelText(/As object/), { target: { value: "Charlie" } });
    expect(sent[1]).toMatchObject({ key: "id-c", label: "Charlie", optionValue: "Charlie" });
  });

  test("disabled always uses the native select, disabled", () => {
    render(<CustomSelect label="Status" name="status" options={OPTIONS} value="Alpha" onChange={() => {}} disabled />);
    const select = screen.getByLabelText(/Status/);
    expect(select.tagName).toBe("SELECT");
    expect(select).toBeDisabled();
    expect(select.value).toBe("Alpha");
  });

  test("searchable / clearable: choose sends {target:{name,value}}, clear sends an empty value", async () => {
    const onChange = jest.fn();
    function Host() {
      const [v, setV] = React.useState("");
      return (
        <CustomSelect
          label="County"
          name="county"
          options={OPTIONS}
          value={v}
          showSearch
          sortOptions
          onChange={(e) => {
            onChange(e);
            setV(e.target.value);
          }}
        />
      );
    }
    const { container } = render(<Host />);
    expect(screen.getByLabelText(/County/)).toBeInTheDocument();
    await openAntdSelect(container);
    expect(selectOptions().map((o) => o.textContent)).toEqual(["Alpha", "Bravo", "Charlie"]);
    await act(async () => fireEvent.click(antdOption("Bravo")));
    expect(lastTarget(onChange)).toEqual({ name: "county", value: "Bravo" });
    await act(async () => fireEvent.mouseDown(container.querySelector(SEL().clear)));
    expect(lastTarget(onChange)).toEqual({ name: "county", value: "" });
  });

  test("searchable: typing filters options by label", async () => {
    const { container } = render(
      <CustomSelect label="Town" name="town" options={OPTIONS} value="" onChange={() => {}} showSearch />,
    );
    await openAntdSelect(container);
    const input = container.querySelector(SEL().search);
    await act(async () => fireEvent.change(input, { target: { value: "ar" } }));
    expect(selectOptions().map((o) => o.textContent)).toEqual(["Charlie"]);
  });

  test("error text shown unless disabled", () => {
    const { rerender } = render(
      <CustomSelect label="Region" name="region" options={OPTIONS} value="" onChange={() => {}} hasError errorMessage="Pick a region" allowClear={false} />,
    );
    expect(screen.getByText(/Pick a region/)).toBeInTheDocument();
    rerender(
      <CustomSelect label="Region" name="region" options={OPTIONS} value="" onChange={() => {}} hasError errorMessage="Pick a region" disabled />,
    );
    expect(screen.queryByText(/Pick a region/)).toBeNull();
  });
});

describe("MySelect", () => {
  test("value is the option label; onChange gets the label", async () => {
    const onChange = jest.fn();
    const { container } = render(
      <MySelect placeholder="Choose" options={[{ value: "a", label: "Alpha" }, { value: "b", label: "Bravo" }]} onChange={onChange} />,
    );
    await openAntdSelect(container);
    await act(async () => fireEvent.click(antdOption("Bravo")));
    expect(onChange.mock.calls[0][0]).toBe("Bravo");
  });
});

describe("MyDatePicker", () => {
  test("labelled picker, value shown DD/MM/YYYY, error text", () => {
    render(
      <MyDatePicker label="Start date" name="start" value={dayjs("2026-03-05")} onChange={() => {}} required hasError errorMessage="Start date is required" />,
    );
    expect(screen.getByDisplayValue("05/03/2026")).toBeInTheDocument();
    expect(screen.getByText(/Start date is required/)).toBeInTheDocument();
    expect(screen.getByText("*")).toBeInTheDocument();
    expect(screen.getByText(/Start date/, { selector: "label" })).toBeInTheDocument();
  });

  test("clear sends null", async () => {
    const onChange = jest.fn();
    const { container } = render(<MyDatePicker label="End" name="end" value={dayjs("2026-03-05")} onChange={onChange} />);
    // antd's clear icon or the kit's (3e-1)
    const clear = container.querySelector(".ant-picker-clear, .ps-date__clear");
    await act(async () => fireEvent.mouseDown(clear));
    await act(async () => fireEvent.mouseUp(clear));
    await act(async () => fireEvent.click(clear));
    expect(onChange).toHaveBeenCalled();
    expect(onChange.mock.calls[0][0]).toBeNull();
  });
});

describe("MyDatePicker1", () => {
  test("typed digits are formatted; null while incomplete, a dayjs date at 10 characters", () => {
    const onChange = jest.fn();
    render(<MyDatePicker1 label="Date of birth" name="dob" value={null} onChange={onChange} required />);
    const input = screen.getByLabelText(/Date of birth/);
    fireEvent.change(input, { target: { value: "0102" } });
    expect(input.value).toBe("01/02");
    expect(onChange).toHaveBeenLastCalledWith(null);
    fireEvent.change(input, { target: { value: "01022025" } });
    expect(input.value).toBe("01/02/2025");
    const d = onChange.mock.calls[onChange.mock.calls.length - 1][0];
    expect(dayjs.isDayjs(d) && d.format("YYYY-MM-DD")).toBe("2025-02-01");
    expect(screen.getByText("*")).toBeInTheDocument();
  });

  test("shows the value; an incomplete date is cleared on blur", async () => {
    const onChange = jest.fn();
    const { rerender } = render(<MyDatePicker1 label="Joined" name="joined" value={dayjs("2024-12-31")} onChange={onChange} />);
    const input = screen.getByLabelText(/Joined/);
    expect(input.value).toBe("31/12/2024");
    rerender(<MyDatePicker1 label="Joined" name="joined" value={null} onChange={onChange} />);
    fireEvent.change(input, { target: { value: "3112" } });
    fireEvent.blur(input);
    await wait(150);
    expect(input.value).toBe("");
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  test("error text and disabled", () => {
    render(<MyDatePicker1 label="Left" name="left" value={null} onChange={() => {}} hasError errorMessage="Date required" disabled />);
    expect(screen.getByLabelText(/Left/)).toBeDisabled();
    expect(screen.queryByText(/Date required/)).toBeNull();
  });
});
