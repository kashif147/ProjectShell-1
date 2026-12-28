/**
 * Phase 3h-5: the kit's own form contexts (./form-context) replace antd's Form.Item status context
 * and ConfigProvider componentDisabled. Every kit field is checked in each state:
 * - enabled; disabled by its prop, by a disabled kit Form and by DisabledContextProvider;
 * - an explicit disabled={false} wins over a disabled scope; a provider with `disabled` undefined
 *   keeps the enclosing value; a kit Form disabled={false} inside a disabled scope re-enables;
 * - antd's ConfigProvider componentDisabled alone no longer reaches kit fields (the contract change:
 *   TenantForm's read-only scope now also sets DisabledContextProvider);
 * - read-only (readOnly) is not disabled;
 * - validation error: the enclosing kit Form.Item's status, feedback icon, message and required mark
 *   reach the field; a field outside the item takes none.
 * Fixtures are fictional.
 */
import React from "react";
import { act, render } from "@testing-library/react";
import { ConfigProvider } from "antd";
import dayjs from "dayjs";
import { Form } from "./form";
import { DisabledContextProvider } from "./form-context";
import { Input } from "./input";
import { InputNumber } from "./input-number";
import { Select } from "./select";
import { DatePicker, RangePicker } from "./date-picker";
import { TimePicker, RangePicker as TimeRangePicker } from "./time-picker";
import { Checkbox } from "./checkbox";
import { Radio } from "./radio";
import { Switch } from "./switch";
import { Upload } from "./upload";
import { AutoComplete } from "./auto-complete";

beforeAll(() => {
  window.matchMedia =
    window.matchMedia ||
    (() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
});

const OPTIONS = [
  { value: "a", label: "Alpha" },
  { value: "b", label: "Beta" },
];

// each field, and the control whose disabled state is checked
const FIELDS = [
  ["Input", (p) => <Input aria-label="f" {...p} />, "input"],
  ["Input.Password", (p) => <Input.Password aria-label="f" {...p} />, "input"],
  ["Input.Search", (p) => <Input.Search aria-label="f" {...p} />, "input"],
  ["Input.TextArea", (p) => <Input.TextArea aria-label="f" {...p} />, "textarea"],
  ["InputNumber", (p) => <InputNumber aria-label="f" {...p} />, "input"],
  ["Select", (p) => <Select aria-label="f" options={OPTIONS} {...p} />, "input"],
  ["AutoComplete", (p) => <AutoComplete aria-label="f" options={OPTIONS} {...p} />, "input"],
  ["DatePicker", (p) => <DatePicker aria-label="f" {...p} />, "input"],
  ["DatePicker RangePicker", (p) => <RangePicker {...p} />, "input"],
  ["TimePicker", (p) => <TimePicker aria-label="f" {...p} />, "input"],
  ["TimePicker RangePicker", (p) => <TimeRangePicker {...p} />, "input"],
  ["Checkbox", (p) => <Checkbox {...p}>Agree</Checkbox>, "input"],
  ["Checkbox.Group", (p) => <Checkbox.Group options={["x", "y"]} {...p} />, "input"],
  ["Radio", (p) => <Radio value="r" {...p}>Pick</Radio>, "input"],
  ["Radio.Group", (p) => <Radio.Group options={["x", "y"]} {...p} />, "input"],
  ["Switch", (p) => <Switch aria-label="f" {...p} />, "button"],
  ["Upload", (p) => <Upload beforeUpload={() => false} {...p}><span>Attach</span></Upload>, "input[type='file']"],
];

const controls = (root, sel) => [...root.querySelectorAll(sel)];
// every control of the field (a range has two inputs, a group several)
const stateOf = (root, sel) => {
  const list = controls(root, sel);
  if (!list.length) throw new Error(`no ${sel} rendered`);
  const dis = list.map((c) => c.disabled);
  if (dis.every(Boolean)) return "disabled";
  if (dis.every((d) => !d)) return "enabled";
  return `mixed ${JSON.stringify(dis)}`;
};

describe.each(FIELDS)("%s: disabled state", (name, Field, sel) => {
  const check = (ui) => {
    const { container, unmount } = render(<div data-testid="root">{ui}</div>);
    const state = stateOf(container, sel);
    unmount();
    return state;
  };

  test("enabled with no scope; disabled by its own prop", () => {
    expect(check(<Field />)).toBe("enabled");
    expect(check(<Field disabled />)).toBe("disabled");
  });

  test("disabled by a disabled kit Form and by DisabledContextProvider", () => {
    expect(check(<Form disabled><Field /></Form>)).toBe("disabled");
    expect(check(<DisabledContextProvider disabled><Field /></DisabledContextProvider>)).toBe("disabled");
    // a kit Form with `disabled` undefined adds nothing
    expect(check(<Form><Field /></Form>)).toBe("enabled");
  });

  test("an explicit disabled={false} wins over a disabled scope", () => {
    expect(check(<Form disabled><Field disabled={false} /></Form>)).toBe("enabled");
    expect(check(<DisabledContextProvider disabled><Field disabled={false} /></DisabledContextProvider>)).toBe("enabled");
  });

  test("a provider with disabled undefined keeps the enclosing value; disabled={false} re-enables", () => {
    expect(check(<DisabledContextProvider disabled><DisabledContextProvider><Field /></DisabledContextProvider></DisabledContextProvider>)).toBe("disabled");
    expect(check(<DisabledContextProvider disabled><Form><Field /></Form></DisabledContextProvider>)).toBe("disabled");
    expect(check(<DisabledContextProvider disabled><Form disabled={false}><Field /></Form></DisabledContextProvider>)).toBe("enabled");
    expect(check(<DisabledContextProvider disabled><DisabledContextProvider disabled={false}><Field /></DisabledContextProvider></DisabledContextProvider>)).toBe("enabled");
  });

  // the contract change of 3h-5: antd's disabled context no longer reaches kit fields. The app's only
  // componentDisabled (TenantForm's read-only scope) also sets the kit's provider.
  test("antd's ConfigProvider componentDisabled alone does not reach it; with the kit provider it is disabled", () => {
    expect(check(<ConfigProvider componentDisabled><Field /></ConfigProvider>)).toBe("enabled");
    expect(check(<ConfigProvider componentDisabled><DisabledContextProvider disabled><Field /></DisabledContextProvider></ConfigProvider>)).toBe("disabled");
  });
});

describe.each([
  ["Input", (p) => <Input aria-label="f" {...p} />, "input"],
  ["Input.Password", (p) => <Input.Password aria-label="f" {...p} />, "input"],
  ["Input.TextArea", (p) => <Input.TextArea aria-label="f" {...p} />, "textarea"],
  ["InputNumber", (p) => <InputNumber aria-label="f" {...p} />, "input"],
])("%s: read-only", (name, Field, sel) => {
  test("readOnly is not disabled: the value shows, the control is read-only and not disabled", () => {
    const { container } = render(<Form><Field readOnly defaultValue={name === "InputNumber" ? 12 : "Example"} /></Form>);
    const el = container.querySelector(sel);
    expect(el.readOnly).toBe(true);
    expect(el.disabled).toBe(false);
    expect(el.value).toBe(name === "InputNumber" ? "12" : "Example");
  });
});

// The kit draws the item's feedback icon in Input / Password / Search, InputNumber and AutoComplete (its
// inner Input) only (antd 5 also
// in TextArea, Select, the pickers); AutoComplete takes the item's status but has no own `status`
// prop. Both are kit gaps from before 3h-5 (the same on develop's kit code) with no live consumer
// (the app's only hasFeedback items are the IBAN / BIC Inputs; MemberSearch passes no status):
// recorded in the tracker, pinned here as they are.
const SHOWS_FEEDBACK = new Set(["Input", "Input.Password", "Input.Search", "InputNumber", "AutoComplete"]);
const flush = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 50));
  });
const isError = (el) => /(^|\s)ps-[a-z-]+--error(\s|$)|status-error/.test(String(el.className)) && !/ps-form-item/.test(String(el.className));
const fieldHasError = (root) => [...root.querySelectorAll("*")].some(isError);

describe.each([
  ["Input", (p) => <Input aria-label="f" {...p} />],
  ["Input.Password", (p) => <Input.Password aria-label="f" {...p} />],
  ["Input.Search", (p) => <Input.Search aria-label="f" {...p} />],
  ["Input.TextArea", (p) => <Input.TextArea aria-label="f" {...p} />],
  ["InputNumber", (p) => <InputNumber aria-label="f" {...p} />],
  ["Select", (p) => <Select aria-label="f" options={OPTIONS} {...p} />],
  ["AutoComplete", (p) => <AutoComplete aria-label="f" options={OPTIONS} {...p} />],
  ["DatePicker", (p) => <DatePicker aria-label="f" {...p} />],
  ["DatePicker RangePicker", (p) => <RangePicker {...p} />],
  ["TimePicker", (p) => <TimePicker aria-label="f" {...p} />],
  ["TimePicker RangePicker", (p) => <TimeRangePicker {...p} />],
])("%s: validation status", (name, Field) => {
  test("the item's error status, feedback icon and message reach the field; the required mark shows; a field outside the item has none", () => {
    const { container } = render(
      <Form>
        <div data-testid="in">
          <Form.Item label="Field" required validateStatus="error" help="Example error" hasFeedback>
            <Field />
          </Form.Item>
        </div>
        <div className="outside">
          <Field />
        </div>
      </Form>,
    );
    const item = container.querySelector(".ps-form-item");
    expect(fieldHasError(item)).toBe(true);
    expect(Boolean(item.querySelector(".ps-form-item__feedback-icon--error"))).toBe(SHOWS_FEEDBACK.has(name));
    expect(item.querySelector(".ps-form-item__explain-item--error").textContent).toBe("Example error");
    expect(item.querySelector(".ps-form-item__label-text--required")).toBeTruthy();
    const outside = container.querySelector(".outside");
    expect(fieldHasError(outside)).toBe(false);
    expect(outside.querySelector(".ps-form-item__feedback-icon")).toBeNull();
  });

  test("its own status prop without an item; a disabled field in an error item keeps the error status", () => {
    const own = render(<Field status="error" />);
    expect(fieldHasError(own.container)).toBe(name !== "AutoComplete");
    own.unmount();
    const { container } = render(
      <Form disabled>
        <Form.Item validateStatus="error" help="Example error">
          <Field />
        </Form.Item>
      </Form>,
    );
    expect(fieldHasError(container)).toBe(true);
  });

  test("a rule's failure sets the status; fixing the value clears it", async () => {
    let form;
    function F() {
      [form] = Form.useForm();
      return (
        <Form form={form}>
          <Form.Item name="v" label="Value" rules={[{ required: true, message: "Value is required" }]}>
            <Field />
          </Form.Item>
        </Form>
      );
    }
    const { container } = render(<F />);
    expect(container.querySelector(".ps-form-item__label-text--required")).toBeTruthy();
    await act(async () => {
      await form.validateFields().catch(() => {});
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(fieldHasError(container)).toBe(true);
    await flush(); // the error line's debounce starts when the act above commits
    expect(container.querySelector(".ps-form-item__explain-item--error").textContent).toBe("Value is required");
    const value = /Range/.test(name) ? [dayjs("2027-01-04T09:00:00"), dayjs("2027-01-05T10:00:00")] : /Picker/.test(name) ? dayjs("2027-01-04T09:00:00") : name === "InputNumber" ? 5 : "a";
    await act(async () => {
      form.setFieldsValue({ v: value });
      await form.validateFields().catch(() => {});
      await new Promise((r) => setTimeout(r, 100));
    });
    await flush(); // the cleared line goes after 10 ms
    expect(form.getFieldError("v")).toEqual([]);
    expect(fieldHasError(container)).toBe(false);
    expect(container.querySelector(".ps-form-item__explain-item--error")).toBeNull();
  });
});
