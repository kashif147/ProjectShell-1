/**
 * Parity tests for Checkbox / Checkbox.Group / Radio / Radio.Group / Radio.Button / Switch:
 * written against Ant Design first, then run unchanged against the kit adapters
 * (src/ui/checkbox.jsx, radio.jsx, switch.jsx).
 *
 *   CHOICE_IMPL=antd CI=true npx react-scripts test --watchAll=false src/ui/choice.parity
 *   CI=true npx react-scripts test --watchAll=false src/ui/choice.parity        (kit, default)
 *
 * Shapes are the ones used in the app: controlled checkboxes reading e.target.checked, table
 * checkboxes that stop propagation, indeterminate select-all, Checkbox.Group with options,
 * Radio.Group with Radio children / options / optionType="button" / Radio.Button, Switch with
 * onChange(checked), loading, checkedChildren, and Form.Item valuePropName="checked".
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Button } from "antd";

const IMPL = process.env.CHOICE_IMPL === "antd" ? "antd" : "kit";
// Each implementation inside its own form container: antd's fields in antd's Form, the kit's in the
// kit Form (from 3h-5 the kit fields read only the kit's form contexts).
const { Form } = IMPL === "antd" ? require("antd") : require("./form");
const { DisabledContextProvider } = require("./form-context");
const antd = require("antd");
const Checkbox = IMPL === "antd" ? antd.Checkbox : require("./checkbox").Checkbox;
const Radio = IMPL === "antd" ? antd.Radio : require("./radio").Radio;
const Switch = IMPL === "antd" ? antd.Switch : require("./switch").Switch;

// antd's Form reads breakpoints through matchMedia, which jsdom lacks.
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

const box = (name) => screen.getByRole("checkbox", { name });
const radio = (name) => screen.getByRole("radio", { name });
const sw = (name) => screen.getByRole("switch", { name });

describe(`Checkbox (${IMPL})`, () => {
  test("controlled: onChange gets e.target.checked / value / name; the box follows the prop", () => {
    const onChange = jest.fn();
    const { rerender } = render(
      <Checkbox checked={false} onChange={onChange} value="opt-in" name="consent">
        Consent
      </Checkbox>,
    );
    fireEvent.click(box("Consent"));
    expect(onChange).toHaveBeenCalledTimes(1);
    const e = onChange.mock.calls[0][0];
    expect(e.target.checked).toBe(true);
    expect(e.target.value).toBe("opt-in");
    expect(e.target.name).toBe("consent");
    expect(typeof e.stopPropagation).toBe("function");
    expect(typeof e.preventDefault).toBe("function");
    expect(e.nativeEvent).toBeTruthy();
    // parent didn't update: still unchecked
    expect(box("Consent")).not.toBeChecked();
    rerender(
      <Checkbox checked onChange={onChange} value="opt-in" name="consent">
        Consent
      </Checkbox>,
    );
    expect(box("Consent")).toBeChecked();
  });

  test("clicking the label text toggles it", () => {
    function Host() {
      const [v, setV] = React.useState(false);
      return (
        <Checkbox checked={v} onChange={(e) => setV(e.target.checked)}>
          Send immediately
        </Checkbox>
      );
    }
    render(<Host />);
    fireEvent.click(screen.getByText("Send immediately"));
    expect(box("Send immediately")).toBeChecked();
    fireEvent.click(screen.getByText("Send immediately"));
    expect(box("Send immediately")).not.toBeChecked();
  });

  test("uncontrolled from defaultChecked toggles itself", () => {
    const onChange = jest.fn();
    render(
      <Checkbox defaultChecked onChange={onChange}>
        Active
      </Checkbox>,
    );
    expect(box("Active")).toBeChecked();
    fireEvent.click(box("Active"));
    expect(box("Active")).not.toBeChecked();
    expect(onChange.mock.calls[0][0].target.checked).toBe(false);
  });

  test("an explicit checked={undefined} shows defaultChecked and never toggles itself", () => {
    const onChange = jest.fn();
    render(
      <Checkbox checked={undefined} onChange={onChange}>
        Is active
      </Checkbox>,
    );
    expect(box("Is active")).not.toBeChecked();
    fireEvent.click(box("Is active"));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(box("Is active")).not.toBeChecked();
  });

  test("disabled: no onChange, input disabled", () => {
    const onChange = jest.fn();
    render(
      <Checkbox disabled checked onChange={onChange}>
        Locked
      </Checkbox>,
    );
    expect(box("Locked")).toBeDisabled();
    fireEvent.click(box("Locked"));
    expect(onChange).not.toHaveBeenCalled();
    expect(box("Locked")).toBeChecked();
  });

  test("indeterminate sets the input's DOM indeterminate (read as mixed), not checked", () => {
    const { rerender } = render(
      <Checkbox indeterminate checked={false} onChange={() => {}} aria-label="Select all rows" />,
    );
    expect(box("Select all rows").indeterminate).toBe(true);
    expect(box("Select all rows")).not.toBeChecked();
    rerender(<Checkbox checked onChange={() => {}} aria-label="Select all rows" />);
    expect(box("Select all rows").indeterminate).toBe(false);
  });

  test("a table checkbox that stops propagation keeps the row click from firing", () => {
    const rowClick = jest.fn();
    const onChange = jest.fn();
    render(
      // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
      <div onClick={rowClick}>
        <Checkbox
          checked={false}
          aria-label="Select row"
          onClick={(e) => e.stopPropagation()}
          onChange={onChange}
        />
      </div>,
    );
    fireEvent.click(box("Select row"));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(rowClick).not.toHaveBeenCalled();
  });

  test("className and style go on the wrapper; id on the input", () => {
    render(
      <Checkbox className="consent-box" style={{ marginLeft: 7 }} id="consent-id" checked={false} onChange={() => {}}>
        Agree
      </Checkbox>,
    );
    const input = box("Agree");
    expect(input).toHaveAttribute("id", "consent-id");
    const wrapper = input.closest("label");
    expect(wrapper).toHaveClass("consent-box");
    expect(wrapper.style.marginLeft).toBe("7px");
  });

  test("Checkbox.Group with options: value list in option order, controlled", () => {
    const onChange = jest.fn();
    const { rerender } = render(
      <Checkbox.Group
        options={[
          { label: "Email", value: "email" },
          { label: "SMS", value: "sms" },
          { label: "Post", value: "post", disabled: true },
        ]}
        value={["sms"]}
        onChange={onChange}
      />,
    );
    expect(box("SMS")).toBeChecked();
    expect(box("Post")).toBeDisabled();
    fireEvent.click(box("Email"));
    expect(onChange).toHaveBeenLastCalledWith(["email", "sms"]);
    rerender(
      <Checkbox.Group
        options={[
          { label: "Email", value: "email" },
          { label: "SMS", value: "sms" },
          { label: "Post", value: "post", disabled: true },
        ]}
        value={["email", "sms"]}
        onChange={onChange}
      />,
    );
    fireEvent.click(box("SMS"));
    expect(onChange).toHaveBeenLastCalledWith(["email"]);
    fireEvent.click(box("Post"));
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  test("Checkbox.Group with string options and children", () => {
    const onChange = jest.fn();
    render(
      <>
        <Checkbox.Group options={["Mon", "Tue"]} defaultValue={["Tue"]} onChange={onChange} />
        <Checkbox.Group value={[]} onChange={onChange} disabled>
          <Checkbox value="a">Alpha</Checkbox>
        </Checkbox.Group>
      </>,
    );
    expect(box("Tue")).toBeChecked();
    fireEvent.click(box("Mon"));
    expect(onChange).toHaveBeenLastCalledWith(["Mon", "Tue"]);
    expect(box("Mon")).toBeChecked();
    expect(box("Alpha")).toBeDisabled();
  });
});

describe(`Radio (${IMPL})`, () => {
  function Host({ onChange, ...rest }) {
    const [v, setV] = React.useState("home");
    return (
      <Radio.Group
        value={v}
        onChange={(e) => {
          onChange(e);
          setV(e.target.value);
        }}
        {...rest}
      >
        <Radio value="home">Home</Radio>
        <Radio value="work">Work</Radio>
        <Radio value="other" disabled>
          Other
        </Radio>
      </Radio.Group>
    );
  }

  test("Radio.Group with Radio children: e.target.value, only on change", () => {
    const onChange = jest.fn();
    render(<Host onChange={onChange} />);
    expect(radio("Home")).toBeChecked();
    fireEvent.click(radio("Work"));
    expect(onChange).toHaveBeenCalledTimes(1);
    const e = onChange.mock.calls[0][0];
    expect(e.target.value).toBe("work");
    expect(e.target.checked).toBe(true);
    expect(typeof e.stopPropagation).toBe("function");
    expect(radio("Work")).toBeChecked();
    expect(radio("Home")).not.toBeChecked();
    // the selected one again: nothing
    fireEvent.click(radio("Work"));
    expect(onChange).toHaveBeenCalledTimes(1);
    // disabled option
    expect(radio("Other")).toBeDisabled();
    fireEvent.click(radio("Other"));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  test("radios in a group share a name (one tab stop, arrow keys)", () => {
    render(<Host onChange={() => {}} name="preferredAddress" />);
    expect(radio("Home")).toHaveAttribute("name", "preferredAddress");
    expect(radio("Work")).toHaveAttribute("name", "preferredAddress");
  });

  test("controlled group follows the prop, not the click", () => {
    const onChange = jest.fn();
    render(
      <Radio.Group value="a" onChange={onChange} options={["a", "b"]} />,
    );
    fireEvent.click(radio("b"));
    expect(onChange.mock.calls[0][0].target.value).toBe("b");
    expect(radio("a")).toBeChecked();
  });

  test("uncontrolled group from defaultValue; object options", () => {
    const onChange = jest.fn();
    render(
      <Radio.Group
        defaultValue={2}
        onChange={onChange}
        options={[
          { label: "One", value: 1 },
          { label: "Two", value: 2 },
          { label: "Three", value: 3, disabled: true },
        ]}
      />,
    );
    expect(radio("Two")).toBeChecked();
    fireEvent.click(radio("One"));
    expect(radio("One")).toBeChecked();
    expect(onChange.mock.calls[0][0].target.value).toBe(1);
    expect(radio("Three")).toBeDisabled();
  });

  test("disabled group: nothing selectable", () => {
    const onChange = jest.fn();
    render(<Radio.Group value="x" disabled onChange={onChange} options={["x", "y"]} />);
    expect(radio("y")).toBeDisabled();
    fireEvent.click(radio("y"));
    expect(onChange).not.toHaveBeenCalled();
  });

  test("optionType=button and Radio.Button behave as radios", () => {
    const onChange = jest.fn();
    render(
      <>
        <Radio.Group
          value="all"
          onChange={onChange}
          optionType="button"
          buttonStyle="solid"
          options={[
            { label: "All", value: "all" },
            { label: "Unread", value: "unread" },
          ]}
        />
        <Radio.Group value="m" onChange={onChange}>
          <Radio.Button value="m">Monthly</Radio.Button>
          <Radio.Button value="y">Yearly</Radio.Button>
        </Radio.Group>
      </>,
    );
    expect(radio("All")).toBeChecked();
    fireEvent.click(radio("Unread"));
    expect(onChange.mock.calls[0][0].target.value).toBe("unread");
    fireEvent.click(radio("Yearly"));
    expect(onChange.mock.calls[1][0].target.value).toBe("y");
    expect(radio("Monthly")).toBeChecked();
  });

  test("a standalone Radio: checked prop, onChange only when becoming checked", () => {
    const onChange = jest.fn();
    render(
      <Radio checked={false} onChange={onChange} value="z">
        Zed
      </Radio>,
    );
    fireEvent.click(radio("Zed"));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].target.checked).toBe(true);
    expect(onChange.mock.calls[0][0].target.value).toBe("z");
  });
});

describe(`Switch (${IMPL})`, () => {
  test("controlled: onChange(checked, event) then onClick; follows the prop", () => {
    const calls = [];
    const { rerender } = render(
      <Switch
        checked={false}
        aria-label="Active"
        onChange={(c, e) => calls.push(["change", c, !!e])}
        onClick={(c, e) => calls.push(["click", c, !!e])}
      />,
    );
    expect(sw("Active")).toHaveAttribute("aria-checked", "false");
    fireEvent.click(sw("Active"));
    expect(calls).toEqual([
      ["change", true, true],
      ["click", true, true],
    ]);
    expect(sw("Active")).toHaveAttribute("aria-checked", "false");
    rerender(<Switch checked aria-label="Active" onChange={() => {}} />);
    expect(sw("Active")).toHaveAttribute("aria-checked", "true");
  });

  test("uncontrolled from defaultChecked", () => {
    const onChange = jest.fn();
    render(<Switch defaultChecked aria-label="Auto renew" onChange={onChange} />);
    fireEvent.click(sw("Auto renew"));
    expect(onChange).toHaveBeenCalledWith(false, expect.anything());
    expect(sw("Auto renew")).toHaveAttribute("aria-checked", "false");
  });

  test("disabled and loading: no change", () => {
    const onChange = jest.fn();
    render(
      <>
        <Switch disabled checked aria-label="Locked" onChange={onChange} />
        <Switch loading checked={false} aria-label="Saving" onChange={onChange} />
      </>,
    );
    expect(sw("Locked")).toBeDisabled();
    expect(sw("Saving")).toBeDisabled();
    fireEvent.click(sw("Locked"));
    fireEvent.click(sw("Saving"));
    expect(onChange).not.toHaveBeenCalled();
  });

  test("ArrowLeft / ArrowRight set false / true (onChange even when unchanged)", () => {
    const onChange = jest.fn();
    render(<Switch checked={false} aria-label="Notify" onChange={onChange} />);
    fireEvent.keyDown(sw("Notify"), { key: "ArrowRight", keyCode: 39, which: 39 });
    expect(onChange).toHaveBeenLastCalledWith(true, expect.anything());
    fireEvent.keyDown(sw("Notify"), { key: "ArrowLeft", keyCode: 37, which: 37 });
    expect(onChange).toHaveBeenLastCalledWith(false, expect.anything());
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  test("checkedChildren / unCheckedChildren show with the state", () => {
    const { rerender } = render(
      <Switch checked={false} aria-label="Mode" checkedChildren="On" unCheckedChildren="Off" onChange={() => {}} />,
    );
    expect(sw("Mode")).toHaveTextContent("Off");
    rerender(<Switch checked aria-label="Mode" checkedChildren="On" unCheckedChildren="Off" onChange={() => {}} />);
    expect(sw("Mode")).toHaveTextContent("On");
  });

  test("a string 'checked' flips to the opposite truthiness (as rc-switch)", () => {
    const onChange = jest.fn();
    render(<Switch checked="true" aria-label="Flag" onChange={onChange} />);
    fireEvent.click(sw("Flag"));
    expect(onChange).toHaveBeenCalledWith(false, expect.anything());
  });
});

describe(`Form.Item valuePropName="checked" (${IMPL})`, () => {
  test("Switch and Checkbox values reach the submitted form values", async () => {
    const onFinish = jest.fn();
    render(
      <Form onFinish={onFinish} initialValues={{ sendImmediately: false, isActive: true }}>
        <Form.Item name="sendImmediately" label="Send immediately" valuePropName="checked">
          <Switch />
        </Form.Item>
        <Form.Item name="isActive" valuePropName="checked">
          <Checkbox>Is active</Checkbox>
        </Form.Item>
        <Button htmlType="submit">Submit</Button>
      </Form>,
    );
    expect(sw("Send immediately")).toHaveAttribute("aria-checked", "false");
    expect(box("Is active")).toBeChecked();
    fireEvent.click(sw("Send immediately"));
    fireEvent.click(box("Is active"));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Submit" }));
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(onFinish).toHaveBeenCalledWith({ sendImmediately: true, isActive: false });
  });
});

describe(`disabled context: Form disabled / ConfigProvider componentDisabled (${IMPL})`, () => {
  test("Form disabled disables Checkbox, Radio and Switch inside it", () => {
    const onChange = jest.fn();
    render(
      <Form disabled>
        <Checkbox checked={false} onChange={onChange}>
          Agree
        </Checkbox>
        <Radio.Group value="a" onChange={onChange} options={["a", "b"]} />
        <Switch checked={false} aria-label="Notify" onChange={onChange} />
      </Form>,
    );
    expect(box("Agree")).toBeDisabled();
    expect(radio("b")).toBeDisabled();
    expect(sw("Notify")).toBeDisabled();
    fireEvent.click(box("Agree"));
    fireEvent.click(radio("b"));
    fireEvent.click(sw("Notify"));
    expect(onChange).not.toHaveBeenCalled();
  });

  // antd's ConfigProvider componentDisabled for antd's controls; the kit's DisabledContextProvider
  // (its equivalent, used with ConfigProvider by TenantForm's read-only scope) for the kit's
  test("ConfigProvider componentDisabled / DisabledContextProvider disables them; an explicit disabled={false} wins", () => {
    const Scope = IMPL === "antd" ? ({ children }) => <antd.ConfigProvider componentDisabled>{children}</antd.ConfigProvider> : ({ children }) => <DisabledContextProvider disabled>{children}</DisabledContextProvider>;
    render(
      <Scope>
        <Checkbox checked={false} onChange={() => {}}>
          Ctx box
        </Checkbox>
        <Checkbox checked={false} disabled={false} onChange={() => {}}>
          Own box
        </Checkbox>
        <Radio value="r" checked={false}>
          Ctx radio
        </Radio>
        <Radio value="s" checked={false} disabled={false}>
          Own radio
        </Radio>
        <Switch checked={false} aria-label="Ctx switch" />
        <Switch checked={false} disabled={false} aria-label="Own switch" />
      </Scope>,
    );
    expect(box("Ctx box")).toBeDisabled();
    expect(box("Own box")).not.toBeDisabled();
    expect(radio("Ctx radio")).toBeDisabled();
    expect(radio("Own radio")).not.toBeDisabled();
    expect(sw("Ctx switch")).toBeDisabled();
    expect(sw("Own switch")).not.toBeDisabled();
  });
});

describe(`Radio call-site shapes (${IMPL})`, () => {
  test("Radio onClick inside a Radio.Group value=\"\": fires once per click with the input as target; the group stays empty", () => {
    const onClick = jest.fn();
    render(
      <Radio.Group value="">
        <Radio value="processed" onClick={onClick}>
          Process
        </Radio>
        <Radio value="rejected">Reject</Radio>
      </Radio.Group>,
    );
    fireEvent.click(screen.getByText("Process"));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onClick.mock.calls[0][0].target).toBe(radio("Process"));
    expect(radio("Process")).not.toBeChecked();
    fireEvent.click(radio("Process"));
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  test("Radio inside the kit PopConfirm opens it once per click and the group value does not change", () => {
    const { PopConfirm } = require("./popconfirm");
    const onChange = jest.fn();
    render(
      <Radio.Group value="" onChange={onChange}>
        <Radio value="processed">Process</Radio>
        <PopConfirm title="Are you sure you want to reject?" onConfirm={() => {}}>
          <Radio value="rejected">Reject</Radio>
        </PopConfirm>
      </Radio.Group>,
    );
    fireEvent.click(screen.getByText("Reject"));
    expect(screen.getAllByText("Are you sure you want to reject?")).toHaveLength(1);
    expect(radio("Reject")).not.toBeChecked();
  });

  test("Form.Item name wraps a children Radio.Group: selection reaches the form and shows", async () => {
    const onFinish = jest.fn();
    render(
      <Form onFinish={onFinish}>
        <Form.Item name="paymentType">
          <Radio.Group>
            <Radio value="dd">Direct debit</Radio>
            <Radio value="so">Standing order</Radio>
          </Radio.Group>
        </Form.Item>
        <Button htmlType="submit">Go</Button>
      </Form>,
    );
    fireEvent.click(radio("Standing order"));
    expect(radio("Standing order")).toBeChecked();
    await act(async () => {
      fireEvent.click(screen.getByText("Go"));
    });
    await act(async () => {});
    expect(onFinish).toHaveBeenCalledWith({ paymentType: "so" });
  });

  test("Radio.Group passes data-* and aria-* attributes to the group element", () => {
    render(<Radio.Group data-testid="grp" aria-label="Mode" value="a" options={["a", "b"]} />);
    const g = screen.getByTestId("grp");
    expect(g).toHaveAttribute("aria-label", "Mode");
    expect(radio("a")).toBeChecked();
  });

  test("block button group with defaultValue and options: uncontrolled selection", () => {
    const onChange = jest.fn();
    render(<Radio.Group block optionType="button" defaultValue="In bound" options={["In bound", "Out bound"]} onChange={onChange} />);
    expect(radio("In bound")).toBeChecked();
    fireEvent.click(radio("Out bound"));
    expect(radio("Out bound")).toBeChecked();
    expect(onChange.mock.calls[0][0].target.value).toBe("Out bound");
  });

  test("controlled standalone Radio (checked prop) calls onChange; it shows the prop", () => {
    const onChange = jest.fn();
    const { rerender } = render(<Radio checked={false} onChange={onChange} aria-label="Master" />);
    fireEvent.click(radio("Master"));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(radio("Master")).not.toBeChecked();
    rerender(<Radio checked onChange={onChange} aria-label="Master" />);
    expect(radio("Master")).toBeChecked();
  });
});

describe(`group name on the change event (${IMPL})`, () => {
  test("Radio.Group name reaches e.target.name (forms keyed by name: handleInputChange)", () => {
    const onChange = jest.fn();
    render(
      <Radio.Group name="nursingType" value="RGN" onChange={onChange}>
        <Radio value="RGN">RGN</Radio>
        <Radio value="RPN">RPN</Radio>
      </Radio.Group>,
    );
    fireEvent.click(radio("RPN"));
    expect(onChange.mock.calls[0][0].target.name).toBe("nursingType");
    expect(onChange.mock.calls[0][0].target.value).toBe("RPN");
    expect(onChange.mock.calls[0][0].target.checked).toBe(true);
  });

  test("options group with name: e.target.name and boolean values", () => {
    const onChange = jest.fn();
    render(
      <Radio.Group
        name="sendGapLetter"
        value={false}
        onChange={onChange}
        options={[
          { label: "Yes", value: true },
          { label: "No", value: false },
        ]}
      />,
    );
    fireEvent.click(radio("Yes"));
    expect(onChange.mock.calls[0][0].target.name).toBe("sendGapLetter");
    expect(onChange.mock.calls[0][0].target.value).toBe(true);
  });

  test("Checkbox inside Checkbox.Group: the group name reaches e.target.name", () => {
    const onChange = jest.fn();
    render(
      <Checkbox.Group name="channels" value={[]}>
        <Checkbox value="sms" onChange={onChange}>
          SMS
        </Checkbox>
      </Checkbox.Group>,
    );
    fireEvent.click(box("SMS"));
    expect(onChange.mock.calls[0][0].target.name).toBe("channels");
  });
});

describe(`application / membership / AddNewGarda form shapes (${IMPL})`, () => {
  // AddNewGarda: one handleInputChange keyed by e.target.name; the nurse-type group is enabled only
  // while nursingAdaptationProgramme === true (boolean values).
  function DependentForm({ onState }) {
    const [state, setState] = React.useState({ nursingAdaptationProgramme: false, nursingType: "" });
    const handleInputChange = (e) => {
      const next = { ...state, [e.target.name]: e.target.value };
      setState(next);
      onState(next);
    };
    return (
      <>
        <Radio.Group
          name="nursingAdaptationProgramme"
          value={state.nursingAdaptationProgramme}
          onChange={handleInputChange}
        >
          <Radio value={true}>Yes</Radio>
          <Radio value={false}>No</Radio>
        </Radio.Group>
        <Radio.Group
          name="nursingType"
          value={state.nursingType}
          onChange={handleInputChange}
          disabled={state.nursingAdaptationProgramme !== true}
        >
          <Radio value="generalNursing">General Nursing</Radio>
          <Radio value="midwife">Midwife</Radio>
        </Radio.Group>
      </>
    );
  }

  test("dependent group: disabled until the boolean answer is true; state keyed by group name", () => {
    const onState = jest.fn();
    render(<DependentForm onState={onState} />);
    expect(radio("Midwife").disabled).toBe(true);
    fireEvent.click(radio("Midwife"));
    expect(onState).not.toHaveBeenCalled();
    fireEvent.click(radio("Yes"));
    expect(onState).toHaveBeenLastCalledWith({ nursingAdaptationProgramme: true, nursingType: "" });
    expect(radio("Midwife").disabled).toBe(false);
    fireEvent.click(radio("Midwife"));
    expect(onState).toHaveBeenLastCalledWith({ nursingAdaptationProgramme: true, nursingType: "midwife" });
    expect(radio("Midwife").checked).toBe(true);
    fireEvent.click(radio("No"));
    expect(radio("Midwife").disabled).toBe(true);
    expect(radio("Midwife").checked).toBe(true);
  });

  test("read-only (disabled) group still shows its saved value; clicks change nothing", () => {
    const onChange = jest.fn();
    render(
      <Radio.Group value="work" disabled onChange={onChange} options={[
        { value: "home", label: "Home" },
        { value: "work", label: "Work" },
      ]} />,
    );
    expect(radio("Work").checked).toBe(true);
    expect(radio("Work").disabled).toBe(true);
    fireEvent.click(radio("Home"));
    expect(onChange).not.toHaveBeenCalled();
    expect(radio("Work").checked).toBe(true);
  });

  test("radios nested in a wrapper div keep the group; per-option className and the group className render", () => {
    function MemberStatus() {
      const [value, setValue] = React.useState("");
      return (
        <Radio.Group
          name="memberStatus"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="radio-error"
          style={{ width: "100%" }}
        >
          <div className="membership-status-options">
            {["new", "graduate"].map((v) => (
              <Radio
                key={v}
                value={v}
                className={`membership-status-option ${value === v ? "membership-status-option--selected" : ""}`}
              >
                {v}
              </Radio>
            ))}
          </div>
        </Radio.Group>
      );
    }
    const { container } = render(<MemberStatus />);
    expect(container.querySelector(".radio-error")).not.toBeNull();
    expect(container.querySelector(".radio-error").style.width).toBe("100%");
    expect(radio("new").checked).toBe(false);
    expect(radio("graduate").checked).toBe(false);
    fireEvent.click(radio("graduate"));
    expect(radio("graduate").checked).toBe(true);
    expect(radio("graduate").closest(".membership-status-option--selected")).not.toBeNull();
    expect(radio("new").closest(".membership-status-option--selected")).toBeNull();
    expect(radio("new").name).toBe(radio("graduate").name);
  });

  test("a Radio style prop reaches the option wrapper", () => {
    render(
      <Radio.Group value="a">
        <Radio value="a" style={{ whiteSpace: "normal", color: "rgb(33, 37, 41)" }}>
          General Nursing
        </Radio>
      </Radio.Group>,
    );
    const wrapper = radio("General Nursing").closest("label");
    expect(wrapper.style.whiteSpace).toBe("normal");
    expect(wrapper.style.color).toBe("rgb(33, 37, 41)");
  });
});

describe(`menu and list checkbox shapes (${IMPL})`, () => {
  test("onMouseDown goes to the input; its stopPropagation keeps a parent mousedown from firing (column chooser)", () => {
    const parent = jest.fn();
    const onChange = jest.fn();
    render(
      <div onMouseDown={parent}>
        <Checkbox checked onChange={onChange} onMouseDown={(e) => e.stopPropagation()}>
          Email
        </Checkbox>
      </div>,
    );
    fireEvent.mouseDown(box("Email"));
    expect(parent).not.toHaveBeenCalled();
    fireEvent.click(box("Email"));
    expect(onChange.mock.calls[0][0].target.checked).toBe(false);
  });

  test("select-all: checked / indeterminate from the children, onChange(e.target.checked) toggles all", () => {
    function Roles() {
      const ids = ["a", "b", "c"];
      const [sel, setSel] = React.useState(["b"]);
      const all = sel.length === ids.length;
      const some = sel.length > 0 && !all;
      return (
        <>
          <Checkbox checked={all} indeterminate={some} onChange={(e) => setSel(e.target.checked ? ids : [])}>
            All
          </Checkbox>
          {ids.map((id) => (
            <Checkbox
              key={id}
              checked={sel.includes(id)}
              onChange={(e) => setSel((s) => (e.target.checked ? [...s, id] : s.filter((x) => x !== id)))}
            >
              {id}
            </Checkbox>
          ))}
        </>
      );
    }
    render(<Roles />);
    expect(box("All").indeterminate).toBe(true);
    expect(box("All").checked).toBe(false);
    fireEvent.click(box("All"));
    expect(["a", "b", "c"].map((id) => box(id).checked)).toEqual([true, true, true]);
    expect(box("All").indeterminate).toBe(false);
    expect(box("All").checked).toBe(true);
    fireEvent.click(box("b"));
    expect(box("All").indeterminate).toBe(true);
    fireEvent.click(box("All"));
    expect(["a", "b", "c"].map((id) => box(id).checked)).toEqual([true, true, true]);
  });
});

describe(`drawer, filter and table checkbox shapes (${IMPL})`, () => {
  test("Checkbox.Group with Checkbox children (cases status filter): values in click order, untick removes", () => {
    const onChange = jest.fn();
    function Filter() {
      const [sel, setSel] = React.useState(["Closed"]);
      return (
        <Checkbox.Group
          value={sel}
          onChange={(v) => {
            onChange(v);
            setSel(v);
          }}
          style={{ display: "flex", flexDirection: "column" }}
        >
          {["Open", "In Progress", "Closed"].map((s) => (
            <Checkbox key={s} value={s} style={{ marginBottom: 8 }}>
              {s}
            </Checkbox>
          ))}
        </Checkbox.Group>
      );
    }
    render(<Filter />);
    fireEvent.click(box("Open"));
    fireEvent.click(box("In Progress"));
    fireEvent.click(box("Closed"));
    expect(onChange.mock.calls.map((c) => c[0])).toEqual([
      ["Closed", "Open"],
      ["Closed", "Open", "In Progress"],
      ["Open", "In Progress"],
    ]);
    expect(["Open", "In Progress", "Closed"].map((s) => box(s).checked)).toEqual([true, true, false]);
  });

  test("Tooltip around a checkbox opens on hover of the option (cases 'Visible to member')", async () => {
    const { Tooltip } = antd;
    render(
      <Tooltip title="Members can only see activities marked visible here">
        <Checkbox checked={false} onChange={() => {}}>
          Visible to member
        </Checkbox>
      </Tooltip>,
    );
    fireEvent.mouseEnter(screen.getByText("Visible to member").closest("label"));
    expect(await screen.findByText("Members can only see activities marked visible here")).toBeTruthy();
  });

  test("label-less checkbox in a clickable cell: one parent click per box click, checked follows the prop", () => {
    const row = jest.fn();
    function Cell({ on }) {
      return (
        <div onClick={row}>
          <Checkbox checked={on} aria-label="Active" />
        </div>
      );
    }
    const { rerender } = render(<Cell on />);
    fireEvent.click(box("Active"));
    expect(row).toHaveBeenCalledTimes(1);
    expect(box("Active").checked).toBe(true);
    rerender(<Cell on={false} />);
    expect(box("Active").checked).toBe(false);
  });
});

describe(`choice-pair and nested-label checkbox shapes (${IMPL})`, () => {
  test("two boxes used as one choice: ticking one unticks the other, re-ticking clears (payment authorisation)", () => {
    const seen = jest.fn();
    function Auth() {
      const [value, setValue] = React.useState(null);
      const set = (next) => {
        const v = next === value ? null : next;
        seen(v);
        setValue(v);
      };
      return (
        <>
          <Checkbox checked={value === "on_file"} onChange={() => set("on_file")}>
            On file
          </Checkbox>
          <Checkbox checked={value === "digital"} onChange={() => set("digital")}>
            Digital
          </Checkbox>
        </>
      );
    }
    render(<Auth />);
    fireEvent.click(box("On file"));
    expect([box("On file").checked, box("Digital").checked]).toEqual([true, false]);
    fireEvent.click(box("Digital"));
    expect([box("On file").checked, box("Digital").checked]).toEqual([false, true]);
    fireEvent.click(box("Digital"));
    expect([box("On file").checked, box("Digital").checked]).toEqual([false, false]);
    expect(seen.mock.calls.map((c) => c[0])).toEqual(["on_file", "digital", null]);
  });

  test("label-less box inside an outer label: clicking the value text picks it once (duplicate merge)", () => {
    const pick = jest.fn();
    function Row() {
      const [sel, setSel] = React.useState("APPLICATION");
      const choose = (v) => {
        pick(v);
        setSel(v);
      };
      return (
        <div>
          <label className="duplicate-merge-value-option">
            <Checkbox checked={sel === "APPLICATION"} onChange={() => choose("APPLICATION")} />
            <span>app@example.com</span>
          </label>
          <label className="duplicate-merge-value-option">
            <Checkbox checked={sel === "PROFILE"} onChange={() => choose("PROFILE")} />
            <span>member@example.com</span>
          </label>
        </div>
      );
    }
    render(<Row />);
    fireEvent.click(screen.getByText("member@example.com"));
    expect(pick.mock.calls).toEqual([["PROFILE"]]);
    const [a, p] = screen.getAllByRole("checkbox");
    expect([a.checked, p.checked]).toEqual([false, true]);
  });
});

describe(`menu-item and uncontrolled-with-value checkbox shapes (${IMPL})`, () => {
  test("checkbox inside a Menu item with its own onClick (claims cover menu): same calls either way", () => {
    const { Menu } = antd;
    const item = jest.fn();
    const change = jest.fn();
    render(
      <Menu
        items={[
          {
            key: "2",
            onClick: () => item("2"),
            label: (
              <Checkbox checked={false} onChange={(e) => change(e.target.checked)}>
                Life Assurance (Member)
              </Checkbox>
            ),
          },
        ]}
      />,
    );
    fireEvent.click(box("Life Assurance (Member)"));
    fireEvent.click(screen.getByText("Life Assurance (Member)"));
    // antd: the item's onClick runs for both clicks; the box reports checked=true each time (controlled false)
    expect(item).toHaveBeenCalledTimes(2);
    expect(change.mock.calls).toEqual([[true], [true]]);
  });

  test("uncontrolled box given a value (Bulk Registration): toggles itself, e.target.value and checked", () => {
    const seen = jest.fn();
    render(
      <Checkbox value={undefined} onChange={(e) => seen([e.target.checked, e.target.value])}>
        Bulk Registration
      </Checkbox>,
    );
    fireEvent.click(box("Bulk Registration"));
    expect(box("Bulk Registration").checked).toBe(true);
    fireEvent.click(box("Bulk Registration"));
    expect(box("Bulk Registration").checked).toBe(false);
    expect(seen.mock.calls.map((c) => c[0])).toEqual([
      [true, undefined],
      [false, undefined],
    ]);
  });
});

describe(`clicks reaching a clickable ancestor (${IMPL})`, () => {
  // antd's useBubbleLock: the label's click is followed by the browser's click on the input, which
  // antd stops bubbling; so an ancestor sees one click whether the box or the text is clicked.
  test("checkbox: one ancestor click per click on the box or on its text; own onClick once each", () => {
    const parent = jest.fn();
    const own = jest.fn();
    const change = jest.fn();
    render(
      <div onClick={parent}>
        <Checkbox onClick={own} onChange={(e) => change(e.target.checked)}>
          Email
        </Checkbox>
      </div>,
    );
    fireEvent.click(box("Email"));
    expect([parent.mock.calls.length, own.mock.calls.length, change.mock.calls]).toEqual([1, 1, [[true]]]);
    fireEvent.click(screen.getByText("Email"));
    expect([parent.mock.calls.length, own.mock.calls.length, change.mock.calls]).toEqual([2, 2, [[true], [false]]]);
  });

  test("radio: one ancestor click per click on the dot or on its text", () => {
    const parent = jest.fn();
    const change = jest.fn();
    render(
      <div onClick={parent}>
        <Radio.Group onChange={(e) => change(e.target.value)} defaultValue="a">
          <Radio value="a">Home</Radio>
          <Radio value="b">Work</Radio>
        </Radio.Group>
      </div>,
    );
    fireEvent.click(screen.getByRole("radio", { name: "Work" }));
    expect([parent.mock.calls.length, change.mock.calls]).toEqual([1, [["b"]]]);
    fireEvent.click(screen.getByText("Home"));
    expect([parent.mock.calls.length, change.mock.calls]).toEqual([2, [["b"], ["a"]]]);
  });
});

describe(`application and membership form checkbox shapes (${IMPL})`, () => {
  // MembershipForm's consent group, its handleChange reduced to the consent fields: the main box
  // reads `consent` and writes `consentCorrespondence` (which sets `consent` and all four); each option
  // sets `consentCorrespondence` when all four or none are ticked, never `consent`.
  function ConsentGroup({ initial, onMain }) {
    const [f, setF] = React.useState(initial);
    const handleChange = (field, value) => {
      const u = { ...f, [field]: value };
      if (field === "consentCorrespondence") {
        u.consent = value;
        u.consentSMS = value;
        u.consentEmail = value;
        u.consentPost = value;
        u.consentApp = value;
      }
      if (["consentSMS", "consentEmail", "consentPost", "consentApp"].includes(field)) {
        const all = u.consentSMS && u.consentEmail && u.consentPost && u.consentApp;
        const any = u.consentSMS || u.consentEmail || u.consentPost || u.consentApp;
        if (all) u.consentCorrespondence = true;
        else if (!any) u.consentCorrespondence = false;
      }
      setF(u);
    };
    const n = [f.consentSMS, f.consentEmail, f.consentPost, f.consentApp].filter(Boolean).length;
    const ind = n > 0 && n < 4;
    return (
      <div>
        <Checkbox
          checked={f.consent}
          indeterminate={ind}
          className={ind ? "consent-checkbox-indeterminate" : ""}
          onChange={(e) => {
            onMain(e.target.checked);
            handleChange("consentCorrespondence", e.target.checked);
          }}
        >
          I consent
        </Checkbox>
        {["SMS", "Email", "Post", "App"].map((k) => (
          <Checkbox key={k} checked={f[`consent${k}`]} onChange={(e) => handleChange(`consent${k}`, e.target.checked)}>
            {k}
          </Checkbox>
        ))}
        <output data-testid="consent">{`${f.consent ? 1 : 0}/${f.consentCorrespondence ? 1 : 0}`}</output>
      </div>
    );
  }
  const off = { consent: false, consentCorrespondence: false, consentSMS: false, consentEmail: false, consentPost: false, consentApp: false };
  const subs = () => ["SMS", "Email", "Post", "App"].map((k) => (box(k).checked ? 1 : 0)).join("");
  const main = () => box("I consent");
  const mainState = () => `${main().checked ? "on" : "off"}${main().indeterminate ? "+ind" : ""}`;

  test("consent: options tick one by one (partly, then all), main box from each state; indeterminate is the DOM property", () => {
    const onMain = jest.fn();
    render(<ConsentGroup initial={off} onMain={onMain} />);
    expect([mainState(), subs()]).toEqual(["off", "0000"]);
    fireEvent.click(screen.getByText("SMS"));
    expect([mainState(), subs(), screen.getByTestId("consent").textContent]).toEqual(["off+ind", "1000", "0/0"]);
    // unticked and partly ticked -> main ticks all four
    fireEvent.click(screen.getByText("I consent"));
    expect([onMain.mock.calls.at(-1)[0], mainState(), subs()]).toEqual([true, "on", "1111"]);
    // ticked and partly ticked -> main clears all four
    fireEvent.click(screen.getByText("Email"));
    expect([mainState(), subs(), screen.getByTestId("consent").textContent]).toEqual(["on+ind", "1011", "1/1"]);
    fireEvent.click(screen.getByText("I consent"));
    expect([onMain.mock.calls.at(-1)[0], mainState(), subs()]).toEqual([false, "off", "0000"]);
    // all four ticked one by one: consentCorrespondence set, main box (reads `consent`) stays unticked
    ["SMS", "Email", "Post", "App"].forEach((k) => fireEvent.click(screen.getByText(k)));
    expect([mainState(), subs(), screen.getByTestId("consent").textContent]).toEqual(["off", "1111", "0/1"]);
    fireEvent.click(main());
    expect([onMain.mock.calls.at(-1)[0], mainState(), subs(), screen.getByTestId("consent").textContent]).toEqual([true, "on", "1111", "1/1"]);
    // unticking every option leaves `consent` set: main shows ticked, not partly
    ["SMS", "Email", "Post", "App"].forEach((k) => fireEvent.click(box(k)));
    expect([mainState(), subs(), screen.getByTestId("consent").textContent]).toEqual(["on", "0000", "1/0"]);
    expect(onMain).toHaveBeenCalledTimes(3);
  });

  test("consent read-only: disabled boxes show the state and fire nothing", () => {
    const onMain = jest.fn();
    const onSub = jest.fn();
    render(
      <div>
        <Checkbox checked indeterminate disabled onChange={onMain}>
          I consent
        </Checkbox>
        <Checkbox checked disabled onChange={onSub}>
          SMS
        </Checkbox>
        <Checkbox checked={false} disabled onChange={onSub}>
          Email
        </Checkbox>
      </div>,
    );
    fireEvent.click(screen.getByText("I consent"));
    fireEvent.click(box("SMS"));
    fireEvent.click(screen.getByText("Email"));
    expect([main().disabled, main().checked, main().indeterminate, box("SMS").checked, box("Email").checked]).toEqual([true, true, true, true, false]);
    expect([onMain.mock.calls.length, onSub.mock.calls.length]).toEqual([0, 0]);
  });

  test("application toggle chips (Batch Entry / Process / Reject): e.target.name and checked, one call per text click, disabled silent", () => {
    // ApplicationMgtDrawer's handleChange reads { name, checked } from e.target.
    const seen = [];
    function Chips({ approveDisabled }) {
      const [sel, setSel] = React.useState({ Bulk: false, Approve: false, Reject: false });
      const handleChange = (e) => {
        const { name, checked } = e.target;
        seen.push([name, checked]);
        setSel((p) => ({ ...p, [name]: checked }));
      };
      return (
        <div>
          <Checkbox className="application-form-toggle-chip" name="Bulk" checked={sel.Bulk} onChange={handleChange}>
            Batch Entry
          </Checkbox>
          <Checkbox className="application-form-toggle-chip application-form-action--process" name="Approve" checked={sel.Approve} disabled={approveDisabled} onChange={handleChange}>
            Process
          </Checkbox>
          <Checkbox className="application-form-toggle-chip application-form-action--reject" name="Reject" checked={sel.Reject} onChange={handleChange}>
            Reject
          </Checkbox>
        </div>
      );
    }
    const { rerender } = render(<Chips approveDisabled />);
    fireEvent.click(screen.getByText("Batch Entry"));
    fireEvent.click(screen.getByText("Process"));
    fireEvent.click(screen.getByText("Reject"));
    expect(seen).toEqual([
      ["Bulk", true],
      ["Reject", true],
    ]);
    rerender(<Chips approveDisabled={false} />);
    fireEvent.click(screen.getByText("Process"));
    fireEvent.click(screen.getByText("Batch Entry"));
    expect(seen.slice(2)).toEqual([
      ["Approve", true],
      ["Bulk", false],
    ]);
    expect([box("Batch Entry").checked, box("Process").checked, box("Reject").checked]).toEqual([false, true, true]);
  });
});
