/**
 * Phase 3h-1: the kit Form against antd 5.29's Form (FORM_IMPL=antd), with the kit fields inside
 * both (as the call sites have them) until 3h-5; from 3h-5 (the kit fields read only the kit's form
 * contexts) each container has its own fields: antd's Input / Checkbox in antd's Form, the kit's in
 * the kit Form. Same assertions both ways: initial values, programmatic
 * updates, reset, validation messages (antd's defaults and the rules' own), required marks and
 * aria, ids and label targets, valuePropName, dependencies and useWatch, submit (button and Enter,
 * once per submit, nothing when invalid), disabled, scrollToField, component={false}, the item
 * status reaching the field, and the child's own handlers. Fixtures are fictional.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Button, ConfigProvider } from "antd";

const IMPL = process.env.FORM_IMPL === "antd" ? "antd" : "kit";
const { Form } = IMPL === "antd" ? require("antd") : require("./form");
const { Input } = IMPL === "antd" ? require("antd") : require("./input");
const { Checkbox } = IMPL === "antd" ? require("antd") : require("./checkbox");
const K = IMPL === "antd" ? { item: ".ant-form-item", req: ".ant-form-item-required", explain: ".ant-form-item-explain-error", hide: "ant-form-hide-required-mark", form: ".ant-form" } : { item: ".ps-form-item", req: ".ps-form-item__label-text--required", explain: ".ps-form-item__explain-item--error", hide: "ps-form--hide-required-mark", form: ".ps-form" };

const wait = (ms = 30) => act(() => new Promise((r) => setTimeout(r, ms)));
const typeIn = (el, value) => fireEvent.change(el, { target: { value } });
const errorsOf = (label) => {
  const item = screen.getByText(label, { selector: "label" }).closest(K.item);
  return [...item.querySelectorAll(K.explain)].map((e) => e.textContent.trim());
};
const markedRequired = (label) => {
  const el = screen.getByText(label, { selector: "label" });
  return el.matches(K.req) && !el.closest(K.form).classList.contains(K.hide) && !el.className.includes("required-mark-hidden");
};

beforeAll(() => {
  window.matchMedia =
    window.matchMedia ||
    ((query) => ({ matches: false, media: query, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
});

let api;
function Harness({ formProps = {}, children, expose }) {
  const [form] = Form.useForm();
  api = form;
  expose?.(form);
  // inside a ConfigProvider, as the app (App.js) renders every form: antd takes its default
  // validation messages from it
  return (
    <ConfigProvider>
      <Form form={form} layout="vertical" {...formProps}>
        {children}
      </Form>
    </ConfigProvider>
  );
}

describe(`Form on ${IMPL}`, () => {
  test("initial values, setFieldsValue / setFieldValue, getFieldsValue, resetFields back to the initial values", async () => {
    render(
      <Harness formProps={{ initialValues: { first: "Ann", count: "3" } }}>
        <Form.Item name="first" label="First name">
          <Input />
        </Form.Item>
        <Form.Item name="last" label="Last name" initialValue="Example">
          <Input />
        </Form.Item>
        <Form.Item name="count" label="Count">
          <Input />
        </Form.Item>
      </Harness>,
    );
    const first = screen.getByLabelText("First name");
    expect(first.value).toBe("Ann");
    expect(screen.getByLabelText("Last name").value).toBe("Example");
    expect(api.getFieldsValue()).toEqual({ first: "Ann", last: "Example", count: "3" });
    await act(async () => api.setFieldsValue({ first: "Bea" }));
    expect(first.value).toBe("Bea");
    await act(async () => api.setFieldValue("count", "9"));
    expect(screen.getByLabelText("Count").value).toBe("9");
    typeIn(first, "Cara");
    expect(api.getFieldValue("first")).toBe("Cara");
    expect(api.isFieldsTouched()).toBe(true);
    await act(async () => api.resetFields());
    expect(api.getFieldsValue()).toEqual({ first: "Ann", last: "Example", count: "3" });
    expect(api.isFieldsTouched()).toBe(false);
  });

  test("ids, label targets and aria: id = name (or form name + name), aria-required for a required rule", async () => {
    render(
      <Harness formProps={{ name: "member" }}>
        <Form.Item name="email" label="Email" rules={[{ required: true, message: "Email is required" }]}>
          <Input />
        </Form.Item>
        <Form.Item name="note" label="Note">
          <Input id="own-id" />
        </Form.Item>
      </Harness>,
    );
    const email = screen.getByLabelText("Email");
    expect(email.id).toBe("member_email");
    expect(email.getAttribute("aria-required")).toBe("true");
    expect(screen.getByText("Email", { selector: "label" }).getAttribute("for")).toBe("member_email");
    expect(screen.getByText("Email", { selector: "label" }).getAttribute("title")).toBe("Email");
    // a child's own id wins (and the label still points at the generated one, as antd)
    expect(document.getElementById("own-id")).not.toBeNull();
    expect(screen.getByText("Note", { selector: "label" }).getAttribute("for")).toBe("member_note");
  });

  test("required marks: rule, required prop, none; requiredMark={false} hides them", () => {
    const items = (
      <>
        <Form.Item name="a" label="Alpha" rules={[{ required: true, message: "x" }]}>
          <Input />
        </Form.Item>
        <Form.Item label="Beta" required>
          <Input />
        </Form.Item>
        <Form.Item name="c" label="Gamma" rules={[{ required: true, warningOnly: true, message: "w" }]}>
          <Input />
        </Form.Item>
        <Form.Item name="d" label="Delta">
          <Input />
        </Form.Item>
      </>
    );
    const { unmount } = render(<Harness>{items}</Harness>);
    expect(["Alpha", "Beta", "Gamma", "Delta"].map(markedRequired)).toEqual([true, true, false, false]);
    unmount();
    render(<Harness formProps={{ requiredMark: false }}>{items}</Harness>);
    expect(["Alpha", "Beta", "Gamma", "Delta"].map(markedRequired)).toEqual([false, false, false, false]);
  });

  test("validateFields: the same rejection shape and messages (antd defaults where a rule has none)", async () => {
    render(
      <Harness>
        <Form.Item name="name" label="Name" rules={[{ required: true }]}>
          <Input />
        </Form.Item>
        <Form.Item name="email" label="Email" rules={[{ type: "email" }]}>
          <Input />
        </Form.Item>
        <Form.Item name="code" label="Code" rules={[{ min: 3 }, { pattern: /^[A-Z]+$/, message: "Capitals only" }]}>
          <Input />
        </Form.Item>
        <Form.Item
          name="amount"
          label="Amount"
          rules={[{ validator: (_, v) => (Number(v) > 0 ? Promise.resolve() : Promise.reject(new Error("Must be above zero"))) }]}
        >
          <Input />
        </Form.Item>
        <Form.Item name="ref" rules={[{ required: true }]}>
          <Input aria-label="Reference" />
        </Form.Item>
      </Harness>,
    );
    typeIn(screen.getByLabelText("Email"), "not-an-email");
    typeIn(screen.getByLabelText("Code"), "ab");
    let rejection;
    await act(async () => {
      rejection = await api.validateFields().catch((e) => e);
    });
    await wait();
    expect(Object.keys(rejection).sort()).toEqual(["errorFields", "outOfDate", "values"]);
    expect(rejection.outOfDate).toBe(false);
    expect(rejection.errorFields.map((f) => [f.name, f.errors])).toEqual([
      [["name"], ["Please enter Name"]],
      [["email"], ["Email is not a valid email"]],
      [["code"], ["Code must be at least 3 characters", "Capitals only"]],
      [["amount"], ["Must be above zero"]],
      [["ref"], ["Please enter ref"]],
    ]);
    expect(errorsOf("Name")).toEqual(["Please enter Name"]);
    expect(errorsOf("Code")).toEqual(["Code must be at least 3 characters", "Capitals only"]);
    expect(screen.getByLabelText("Name").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByLabelText("Name").getAttribute("aria-describedby")).toBe("name_help");
    expect(document.getElementById("name_help").textContent).toContain("Please enter Name");

    // fixing a field clears its error on change; the item status reaches the input
    expect(screen.getByLabelText("Name").closest(".ps-input-wrapper, .ps-input, .ps-input-affix-wrapper, .ant-input-affix-wrapper, .ant-input").className).toMatch(/error/);
    typeIn(screen.getByLabelText("Name"), "Ann");
    // the error is cleared (antd lets its line fade out, which jsdom never finishes; the kit removes
    // it after 10 ms: the line itself is compared in the browser)
    await wait();
    expect(api.getFieldError("name")).toEqual([]);
    expect(screen.getByLabelText("Name").getAttribute("aria-invalid")).toBeNull();
  });

  test("an error keeps the item's own bottom margin and cancels it with an offset: the error line takes its place (antd 5)", async () => {
    render(
      <Harness>
        <Form.Item name="code" label="Code" style={{ marginBottom: 12 }} rules={[{ required: true, message: "Code is required" }]}>
          <Input />
        </Form.Item>
      </Harness>,
    );
    const offsets = () => [...document.querySelectorAll("div")].filter((d) => d.style.marginBottom === "-12px");
    expect(offsets()).toHaveLength(0);
    await act(async () => {
      await api.validateFields().catch(() => {});
    });
    await wait(50);
    const it = screen.getByText("Code", { selector: "label" }).closest(K.item);
    expect(it.style.marginBottom).toBe("12px");
    // one offset, the item's last child, of minus the margin; the error area is at least the margin high
    expect(offsets()).toHaveLength(1);
    expect(it.lastElementChild).toBe(offsets()[0]);
    expect([...it.querySelectorAll("div")].some((d) => d.style.minHeight === "12px")).toBe(true);
    // fixed: the offset goes once the line has gone (antd after its motion)
    typeIn(screen.getByLabelText("Code"), "ABC");
    for (let t = 0; t < 30 && offsets().length; t++) await wait(100);
    expect(offsets()).toHaveLength(0);
  });

  test("valuePropName checked, and the child's own onChange still runs after the form's", async () => {
    const own = jest.fn();
    render(
      <Harness formProps={{ initialValues: { active: true } }}>
        <Form.Item name="active" label="Active" valuePropName="checked">
          <Checkbox onChange={own}>Active member</Checkbox>
        </Form.Item>
        <Form.Item name="city" label="City">
          <Input onChange={own} />
        </Form.Item>
      </Harness>,
    );
    const box = screen.getByRole("checkbox");
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    expect(api.getFieldValue("active")).toBe(false);
    typeIn(screen.getByLabelText("City"), "Exampletown");
    expect(api.getFieldValue("city")).toBe("Exampletown");
    expect(own).toHaveBeenCalledTimes(2);
  });

  test("dependencies re-validate the dependent field; a render-function item follows its dependency; useWatch", async () => {
    let watched;
    function Watcher() {
      watched = Form.useWatch("mode", api);
      return null;
    }
    render(
      <Harness formProps={{ initialValues: { mode: "now" } }}>
        <Form.Item name="mode" label="Mode">
          <Input />
        </Form.Item>
        <Form.Item
          name="when"
          label="When"
          dependencies={["mode"]}
          rules={[({ getFieldValue }) => ({ required: getFieldValue("mode") === "later", message: "Pick a time" })]}
        >
          <Input />
        </Form.Item>
        <Form.Item noStyle dependencies={["mode"]}>
          {({ getFieldValue }) => (getFieldValue("mode") === "later" ? <p>Scheduled</p> : null)}
        </Form.Item>
        <Watcher />
      </Harness>,
    );
    await wait();
    expect(watched).toBe("now");
    expect(screen.queryByText("Scheduled")).toBeNull();
    expect(markedRequired("When")).toBe(false);
    typeIn(screen.getByLabelText("When"), "x");
    typeIn(screen.getByLabelText("When"), "");
    typeIn(screen.getByLabelText("Mode"), "later");
    await wait(120);
    expect(watched).toBe("later");
    expect(screen.getByText("Scheduled")).toBeTruthy();
    expect(markedRequired("When")).toBe(true);
    // the dependency changed after "When" was touched: "When" is validated again
    expect(api.getFieldError("when")).toEqual(["Pick a time"]);
    // and shown under the field (antd's line enters with its motion, 1 s or more in jsdom)
    for (let t = 0; t < 30 && !errorsOf("When").length; t++) await wait(100);
    expect(errorsOf("When")).toEqual(["Pick a time"]);
  });

  test("submit: a submit button and a form submit event each call onFinish once with the values; invalid calls onFinishFailed instead", async () => {
    const onFinish = jest.fn();
    const onFinishFailed = jest.fn();
    render(
      <Harness formProps={{ onFinish, onFinishFailed }}>
        <Form.Item name="title" label="Title" rules={[{ required: true, message: "Title is required" }]}>
          <Input />
        </Form.Item>
        <Button htmlType="submit">Create</Button>
      </Harness>,
    );
    await act(async () => fireEvent.click(screen.getByText("Create")));
    await wait();
    expect(onFinish).not.toHaveBeenCalled();
    expect(onFinishFailed).toHaveBeenCalledTimes(1);
    expect(errorsOf("Title")).toEqual(["Title is required"]);
    typeIn(screen.getByLabelText("Title"), "Annual meeting");
    await act(async () => fireEvent.click(screen.getByText("Create")));
    await wait();
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith({ title: "Annual meeting" });
    await act(async () => fireEvent.submit(screen.getByLabelText("Title").closest("form")));
    await wait();
    expect(onFinish).toHaveBeenCalledTimes(2);
    // two clicks before validation settles: the older validation is out of date, so onFinish runs
    // once (rc-field-form; antd the same) - a double click does not submit twice
    onFinish.mockClear();
    await act(async () => {
      fireEvent.click(screen.getByText("Create"));
      fireEvent.click(screen.getByText("Create"));
    });
    await wait();
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  // antd's Form disables antd's Button inside it; the kit Form disables its fields only (from 3h-5 it
  // no longer fills antd's disabled context): an antd Button inside a disabled kit Form stays enabled.
  // The one kit Form with `disabled` (the payment form drawer) renders no antd Button while disabled
  // (pinned in paymentFormContainer.parity).
  test("disabled: the fields inside are disabled (antd's Form also its Button); disabled={false} keeps them enabled", () => {
    const { unmount } = render(
      <Harness formProps={{ disabled: true }}>
        <Form.Item name="a" label="Alpha">
          <Input />
        </Form.Item>
        <Form.Item name="b" label="Beta" valuePropName="checked">
          <Checkbox>Beta box</Checkbox>
        </Form.Item>
        <Button htmlType="submit">Save</Button>
      </Harness>,
    );
    expect(screen.getByLabelText("Alpha").disabled).toBe(true);
    expect(screen.getByRole("checkbox").disabled).toBe(true);
    expect(screen.getByText("Save").closest("button").disabled).toBe(IMPL === "antd");
    unmount();
    render(
      <Harness formProps={{ disabled: false }}>
        <Form.Item name="a" label="Alpha">
          <Input />
        </Form.Item>
        <Button>Save</Button>
      </Harness>,
    );
    expect(screen.getByLabelText("Alpha").disabled).toBe(false);
    expect(screen.getByText("Save").closest("button").disabled).toBe(false);
  });

  // here: focus, and nothing for an unknown name. The scroll itself is NOT proven by this test (jsdom
  // has no layout; antd scrolls through scroll-into-view-if-needed, the kit through the native
  // scrollIntoView with block "nearest"): no 3h-1 site calls scrollToField; it is checked in a
  // browser with the first site that does
  test("scrollToField with focus: true focuses the field; an unknown name does nothing", async () => {
    render(
      <Harness>
        <Form.Item name="iban" label="IBAN">
          <Input />
        </Form.Item>
      </Harness>,
    );
    await act(async () => api.scrollToField("iban", { focus: true }));
    expect(document.activeElement).toBe(screen.getByLabelText("IBAN"));
    await act(async () => api.scrollToField("missing"));
    expect(document.activeElement).toBe(screen.getByLabelText("IBAN"));
  });

  test("component={false}: no <form>, items still bind; useFormInstance gives the form inside", async () => {
    let inner;
    function Cell() {
      inner = Form.useFormInstance();
      return null;
    }
    const { container } = render(
      <Harness formProps={{ component: false, layout: undefined }}>
        <table>
          <tbody>
            <tr>
              <td>
                <Form.Item name="amount" style={{ margin: 0 }} rules={[{ required: true, message: "Amount is required" }]}>
                  <Input aria-label="Amount" />
                </Form.Item>
                <Cell />
              </td>
            </tr>
          </tbody>
        </table>
      </Harness>,
    );
    expect(container.querySelector("form")).toBeNull();
    typeIn(screen.getByLabelText("Amount"), "12");
    expect(inner.getFieldValue("amount")).toBe("12");
    expect(inner.getFieldValue).toBe(api.getFieldValue);
  });
});
