/**
 * Parity tests for Input / Input.TextArea / Input.Password / Input.Search: written against
 * Ant Design 5.29 first, then run unchanged against the kit adapter (src/ui/input.jsx).
 *
 *   INPUT_IMPL=antd CI=true npx react-scripts test --watchAll=false src/ui/input.parity
 *   CI=true npx react-scripts test --watchAll=false src/ui/input.parity        (kit, default)
 *
 * Shapes are the ones used in the app (Phase 3c inventory): controlled value + onChange reading
 * e.target.value / name, allowClear, prefix / suffix / addonBefore, onPressEnter, disabled (prop and
 * Form `disabled`), Form.Item validation status, Search with onSearch, Password, TextArea with rows /
 * autoSize / maxLength, refs calling focus / input / select, and props spread onto the input.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";

const IMPL = process.env.INPUT_IMPL === "antd" ? "antd" : "kit";
// Each implementation inside its own form container: antd's fields in antd's Form, the kit's in the
// kit Form (from 3h-5 the kit fields read only the kit's form contexts).
const { Form } = IMPL === "antd" ? require("antd") : require("./form");
const antd = require("antd");
const Input = IMPL === "antd" ? antd.Input : require("./input").Input;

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

const clearButton = (container) => container.querySelector('button[tabindex="-1"]');
const clearShown = (btn) => !/hidden/.test(btn.className);
const isError = (el) => /status-error|--error/.test(el.className);
const isWarning = (el) => /status-warning|--warning/.test(el.className);
const passwordToggle = (container) =>
  container.querySelector(".ant-input-password-icon, .ps-input-password__icon");

describe(`Input (${IMPL})`, () => {
  test("controlled: onChange gets the change event (value, name); the input follows the prop", () => {
    const onChange = jest.fn();
    const { rerender } = render(
      <Input name="surname" placeholder="Surname" value="Kel" onChange={onChange} />,
    );
    const input = screen.getByPlaceholderText("Surname");
    fireEvent.change(input, { target: { value: "Kell" } });
    expect(onChange).toHaveBeenCalledTimes(1);
    const e = onChange.mock.calls[0][0];
    expect(e.target.value).toBe("Kell");
    expect(e.target.name).toBe("surname");
    expect(e.type).toBe("change");
    // parent didn't update
    expect(input).toHaveValue("Kel");
    rerender(<Input name="surname" placeholder="Surname" value="Kelly" onChange={onChange} />);
    expect(input).toHaveValue("Kelly");
  });

  test("the change event's target carries the caret; setSelectionRange moves the real caret", () => {
    let seen;
    render(
      <Input
        placeholder="IBAN"
        value="IE12"
        onChange={(e) => {
          seen = { start: e.target.selectionStart, end: e.target.selectionEnd };
          e.target.setSelectionRange(1, 1);
        }}
      />,
    );
    const input = screen.getByPlaceholderText("IBAN");
    input.setSelectionRange(3, 3);
    const forwarded = jest.spyOn(input, "setSelectionRange");
    fireEvent.change(input, { target: { value: "IE123" } });
    // the caret as it was after the typed character, on the event's (cloned) target
    expect(seen).toEqual({ start: 5, end: 5 });
    // the clone's setSelectionRange acts on the real input
    expect(forwarded).toHaveBeenCalledWith(1, 1);
  });

  test("value null shows empty and stays controlled; undefined is uncontrolled from defaultValue", () => {
    const { rerender } = render(<Input placeholder="A" value={null} onChange={() => {}} />);
    const a = screen.getByPlaceholderText("A");
    expect(a).toHaveValue("");
    fireEvent.change(a, { target: { value: "x" } });
    expect(a).toHaveValue("");
    rerender(<Input placeholder="A" value={12} onChange={() => {}} />);
    expect(a).toHaveValue("12");

    render(<Input placeholder="B" defaultValue="start" />);
    const b = screen.getByPlaceholderText("B");
    expect(b).toHaveValue("start");
    fireEvent.change(b, { target: { value: "typed" } });
    expect(b).toHaveValue("typed");
  });

  test("switching between controlled and uncontrolled (the grid toolbar search across routes) shows the same values", () => {
    const seen = [];
    const onChange = jest.fn();
    const ui = (value, allowClear) => (
      <Input placeholder="search" value={value} allowClear={allowClear} onChange={onChange} />
    );
    const { rerender } = render(ui("abc", true));
    const field = () => screen.getByPlaceholderText("search");
    seen.push(field().value);
    rerender(ui(undefined, false));
    seen.push(field().value);
    fireEvent.change(field(), { target: { value: "typed" } });
    seen.push(field().value);
    rerender(ui("", true));
    seen.push(field().value);
    rerender(ui(undefined, false));
    seen.push(field().value);
    fireEvent.change(field(), { target: { value: "again" } });
    seen.push(field().value);
    rerender(ui("xyz", true));
    seen.push(field().value);
    // Observed on antd 5.29 first: going back to uncontrolled clears the field.
    expect(seen).toEqual(["abc", "", "typed", "", "", "again", "xyz"]);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  test("a host that stores e.target.value updates as the user types", () => {
    function Host() {
      const [v, setV] = React.useState("");
      return (
        <>
          <Input placeholder="Name" value={v} onChange={(e) => setV(e.target.value)} />
          <output>{v}</output>
        </>
      );
    }
    render(<Host />);
    fireEvent.change(screen.getByPlaceholderText("Name"), { target: { value: "Ann" } });
    expect(screen.getByText("Ann", { selector: "output" })).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Name")).toHaveValue("Ann");
  });

  test("allowClear: the clear button shows only with a value; it calls onChange with '' (type click) and focuses", () => {
    function Host({ spy }) {
      const [v, setV] = React.useState("abc");
      return (
        <Input
          allowClear
          name="q"
          placeholder="Search"
          value={v}
          onChange={(e) => {
            spy(e);
            setV(e.target.value);
          }}
        />
      );
    }
    const spy = jest.fn();
    const { container } = render(<Host spy={spy} />);
    const input = screen.getByPlaceholderText("Search");
    const btn = clearButton(container);
    expect(btn).toBeTruthy();
    expect(clearShown(btn)).toBe(true);
    fireEvent.click(btn);
    expect(spy).toHaveBeenCalledTimes(1);
    const e = spy.mock.calls[0][0];
    expect(e.target.value).toBe("");
    expect(e.target.name).toBe("q");
    expect(e.type).toBe("click");
    expect(input).toHaveValue("");
    expect(document.activeElement).toBe(input);
    expect(clearShown(clearButton(container))).toBe(false);
  });

  test("allowClear is hidden while disabled or read-only", () => {
    const { container, rerender } = render(<Input allowClear disabled value="x" onChange={() => {}} />);
    expect(clearShown(clearButton(container))).toBe(false);
    rerender(<Input allowClear readOnly value="x" onChange={() => {}} />);
    expect(clearShown(clearButton(container))).toBe(false);
  });

  test("onPressEnter fires once per Enter press, before onKeyDown; other keys don't fire it", () => {
    const order = [];
    const onPressEnter = jest.fn(() => order.push("enter"));
    const onKeyDown = jest.fn(() => order.push("keydown"));
    render(<Input placeholder="E" onPressEnter={onPressEnter} onKeyDown={onKeyDown} />);
    const input = screen.getByPlaceholderText("E");
    fireEvent.keyDown(input, { key: "a" });
    expect(onPressEnter).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.keyDown(input, { key: "Enter" }); // auto-repeat: no second call
    expect(onPressEnter).toHaveBeenCalledTimes(1);
    fireEvent.keyUp(input, { key: "Enter" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onPressEnter).toHaveBeenCalledTimes(2);
    expect(order.slice(0, 3)).toEqual(["keydown", "enter", "keydown"]);
    expect(onPressEnter.mock.calls[0][0].key).toBe("Enter");
  });

  test("className and style go to the input, or to the outermost wrapper with an affix or addon", () => {
    const { container: plain } = render(
      <Input className="mine" style={{ width: 120 }} placeholder="P" />,
    );
    const p = screen.getByPlaceholderText("P");
    expect(p).toHaveClass("mine");
    expect(p.style.width).toBe("120px");
    expect(plain.firstChild).toBe(p);

    const { container: affix } = render(
      <Input className="mine2" style={{ width: 140 }} prefix={<b>€</b>} placeholder="Q" />,
    );
    const q = screen.getByPlaceholderText("Q");
    expect(q).not.toHaveClass("mine2");
    expect(affix.firstChild).toHaveClass("mine2");
    expect(affix.firstChild.style.width).toBe("140px");
    expect(affix.firstChild).toContainElement(q);
    expect(affix.firstChild).toHaveTextContent("€");

    const { container: addon } = render(
      <Input className="mine3" addonBefore="IE" placeholder="R" />,
    );
    expect(addon.firstChild).toHaveClass("mine3");
    expect(addon.firstChild).toHaveTextContent("IE");
    expect(screen.getByPlaceholderText("R")).not.toHaveClass("mine3");
  });

  test("suffix renders after the input; clicking the affix wrapper focuses the input", () => {
    const { container } = render(<Input prefix={<span>P</span>} suffix={<span>kg</span>} placeholder="W" />);
    const input = screen.getByPlaceholderText("W");
    expect(container.firstChild.lastChild).toHaveTextContent("kg");
    fireEvent.click(screen.getByText("P"));
    expect(document.activeElement).toBe(input);
  });

  test("native props reach the input (id, name, maxLength, type, readOnly, aria-label, onClick, spread)", () => {
    const onClick = jest.fn();
    const extra = { "data-testid": "spread", autoComplete: "off" };
    render(
      <Input
        id="email-field"
        name="email"
        maxLength={5}
        type="email"
        readOnly
        aria-label="Email"
        onClick={onClick}
        {...extra}
      />,
    );
    const input = screen.getByLabelText("Email");
    expect(input).toHaveAttribute("id", "email-field");
    expect(input).toHaveAttribute("name", "email");
    expect(input).toHaveAttribute("maxlength", "5");
    expect(input).toHaveAttribute("type", "email");
    expect(input).toHaveAttribute("readonly");
    expect(input).toHaveAttribute("autocomplete", "off");
    expect(screen.getByTestId("spread")).toBe(input);
    fireEvent.click(input);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  test("disabled: the prop, a disabled Form, and disabled={false} inside a disabled Form", () => {
    const onChange = jest.fn();
    render(
      <>
        <Input placeholder="own" disabled value="a" onChange={onChange} />
        <Form disabled>
          <Input placeholder="ctx" />
          <Input placeholder="override" disabled={false} />
        </Form>
      </>,
    );
    expect(screen.getByPlaceholderText("own")).toBeDisabled();
    expect(screen.getByPlaceholderText("ctx")).toBeDisabled();
    expect(screen.getByPlaceholderText("override")).not.toBeDisabled();
  });

  test("status: the prop, and the enclosing Form.Item's validation status", () => {
    render(
      <>
        <Input placeholder="s1" status="error" />
        <Input placeholder="s2" status="warning" />
        <Form>
          <Form.Item validateStatus="error" help="Required">
            <Input placeholder="s3" />
          </Form.Item>
          <Form.Item validateStatus="error" help="Bad">
            <Input placeholder="s4" prefix={<b>@</b>} />
          </Form.Item>
          <Form.Item>
            <Input placeholder="s5" />
          </Form.Item>
        </Form>
      </>,
    );
    expect(isError(screen.getByPlaceholderText("s1"))).toBe(true);
    expect(isWarning(screen.getByPlaceholderText("s2"))).toBe(true);
    expect(isError(screen.getByPlaceholderText("s3"))).toBe(true);
    expect(isError(screen.getByPlaceholderText("s4").parentElement)).toBe(true);
    expect(isError(screen.getByPlaceholderText("s5"))).toBe(false);
    expect(screen.getByText("Required")).toBeInTheDocument();
  });

  test("Form.Item with name binds value and onChange, and shows the rule's message", async () => {
    let form;
    function Host() {
      const [f] = Form.useForm();
      form = f;
      return (
        <Form form={f} initialValues={{ title: "Mr" }}>
          <Form.Item name="title" rules={[{ required: true, message: "Title needed" }]}>
            <Input placeholder="Title" />
          </Form.Item>
        </Form>
      );
    }
    render(<Host />);
    const input = screen.getByPlaceholderText("Title");
    expect(input).toHaveValue("Mr");
    fireEvent.change(input, { target: { value: "Dr" } });
    expect(form.getFieldValue("title")).toBe("Dr");
    fireEvent.change(input, { target: { value: "" } });
    await act(async () => {
      await form.validateFields().catch(() => {});
    });
    expect(await screen.findByText("Title needed")).toBeInTheDocument();
    expect(isError(input)).toBe(true);
  });

  test("ref: focus(), focus({ cursor: 'end' }), blur(), select(), and .input is the element", () => {
    const ref = React.createRef();
    render(<Input ref={ref} placeholder="R" defaultValue="hello" />);
    const input = screen.getByPlaceholderText("R");
    expect(ref.current.input).toBe(input);
    act(() => ref.current.focus());
    expect(document.activeElement).toBe(input);
    act(() => ref.current.blur());
    expect(document.activeElement).not.toBe(input);
    act(() => ref.current.focus({ cursor: "end" }));
    expect(input.selectionStart).toBe(5);
    act(() => ref.current.select());
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe(5);
  });

  test("onFocus and onBlur get the events", () => {
    const onFocus = jest.fn();
    const onBlur = jest.fn();
    render(<Input placeholder="F" onFocus={onFocus} onBlur={onBlur} />);
    const input = screen.getByPlaceholderText("F");
    fireEvent.focus(input);
    fireEvent.blur(input);
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onBlur).toHaveBeenCalledTimes(1);
    expect(onFocus.mock.calls[0][0].target).toBe(input);
  });
});

describe(`Input.Search (${IMPL})`, () => {
  test("Enter calls onPressEnter then onSearch(value, event, { source: 'input' })", () => {
    const order = [];
    const onSearch = jest.fn((...a) => order.push(["search", ...a]));
    const onPressEnter = jest.fn(() => order.push(["enter"]));
    render(
      <Input.Search placeholder="Find" defaultValue="smith" onSearch={onSearch} onPressEnter={onPressEnter} />,
    );
    const input = screen.getByPlaceholderText("Find");
    expect(input).toHaveAttribute("type", "search");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(order.map((x) => x[0])).toEqual(["enter", "search"]);
    expect(onSearch.mock.calls[0][0]).toBe("smith");
    expect(onSearch.mock.calls[0][2]).toEqual({ source: "input" });
  });

  test("the search button calls onSearch with the current value", () => {
    function Host({ spy }) {
      const [v, setV] = React.useState("");
      return (
        <Input.Search placeholder="Q" value={v} onChange={(e) => setV(e.target.value)} onSearch={spy} />
      );
    }
    const spy = jest.fn();
    render(<Host spy={spy} />);
    fireEvent.change(screen.getByPlaceholderText("Q"), { target: { value: "jones" } });
    fireEvent.click(screen.getByRole("button", { name: /search/i }));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0]).toBe("jones");
    expect(spy.mock.calls[0][2]).toEqual({ source: "input" });
  });

  test("clearing calls onSearch('', e, { source: 'clear' }) and then onChange", () => {
    const order = [];
    function Host() {
      const [v, setV] = React.useState("abc");
      return (
        <Input.Search
          allowClear
          placeholder="C"
          value={v}
          onSearch={(val, e, info) => order.push(["search", val, info])}
          onChange={(e) => {
            order.push(["change", e.target.value]);
            setV(e.target.value);
          }}
        />
      );
    }
    const { container } = render(<Host />);
    fireEvent.click(clearButton(container));
    expect(order).toEqual([
      ["search", "", { source: "clear" }],
      ["change", ""],
    ]);
  });

  test("typing calls onChange only; className and style go to the outer wrapper", () => {
    const onSearch = jest.fn();
    const onChange = jest.fn();
    const { container } = render(
      <Input.Search className="srch" style={{ width: 200 }} placeholder="T" onSearch={onSearch} onChange={onChange} />,
    );
    fireEvent.change(screen.getByPlaceholderText("T"), { target: { value: "a" } });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onSearch).not.toHaveBeenCalled();
    expect(container.firstChild).toHaveClass("srch");
    expect(container.firstChild.style.width).toBe("200px");
  });

  test("loading: Enter does not search", () => {
    const onSearch = jest.fn();
    render(<Input.Search loading placeholder="L" defaultValue="x" onSearch={onSearch} />);
    fireEvent.keyDown(screen.getByPlaceholderText("L"), { key: "Enter" });
    expect(onSearch).not.toHaveBeenCalled();
  });
});

describe(`Input.Password (${IMPL})`, () => {
  test("type password; the eye shows and hides the text", () => {
    const { container } = render(<Input.Password placeholder="Password" />);
    const input = screen.getByPlaceholderText("Password");
    expect(input).toHaveAttribute("type", "password");
    fireEvent.click(passwordToggle(container));
    expect(input).toHaveAttribute("type", "text");
    fireEvent.click(passwordToggle(container));
    expect(input).toHaveAttribute("type", "password");
  });

  test("visibilityToggle={false} has no eye; disabled does not toggle", () => {
    const { container, rerender } = render(<Input.Password placeholder="P" visibilityToggle={false} />);
    expect(passwordToggle(container)).toBeNull();
    rerender(<Input.Password placeholder="P" disabled />);
    fireEvent.click(passwordToggle(container));
    expect(screen.getByPlaceholderText("P")).toHaveAttribute("type", "password");
  });

  test("onChange and prefix work as on Input", () => {
    const onChange = jest.fn();
    render(<Input.Password placeholder="PW" prefix={<span>key</span>} onChange={onChange} />);
    fireEvent.change(screen.getByPlaceholderText("PW"), { target: { value: "s3cret" } });
    expect(onChange.mock.calls[0][0].target.value).toBe("s3cret");
    expect(screen.getByText("key")).toBeInTheDocument();
  });
});

describe(`Input.TextArea (${IMPL})`, () => {
  test("rows, placeholder, maxLength, className and style on the textarea; controlled onChange", () => {
    const onChange = jest.fn();
    const { container, rerender } = render(
      <Input.TextArea
        rows={4}
        maxLength={200}
        className="notes"
        style={{ width: 300 }}
        placeholder="Notes"
        value="a"
        onChange={onChange}
      />,
    );
    const ta = screen.getByPlaceholderText("Notes");
    expect(ta.tagName).toBe("TEXTAREA");
    expect(container.firstChild).toBe(ta);
    expect(ta).toHaveAttribute("rows", "4");
    expect(ta).toHaveAttribute("maxlength", "200");
    expect(ta).toHaveClass("notes");
    expect(ta.style.width).toBe("300px");
    fireEvent.change(ta, { target: { value: "ab" } });
    expect(onChange.mock.calls[0][0].target.value).toBe("ab");
    expect(ta).toHaveValue("a");
    rerender(<Input.TextArea rows={4} placeholder="Notes" value={undefined} onChange={onChange} />);
  });

  test("uncontrolled from defaultValue; disabled from the prop and a disabled Form", () => {
    render(
      <>
        <Input.TextArea placeholder="D" defaultValue="first" />
        <Input.TextArea placeholder="E" disabled />
        <Form disabled>
          <Input.TextArea placeholder="F" />
        </Form>
      </>,
    );
    const d = screen.getByPlaceholderText("D");
    expect(d).toHaveValue("first");
    fireEvent.change(d, { target: { value: "second" } });
    expect(d).toHaveValue("second");
    expect(screen.getByPlaceholderText("E")).toBeDisabled();
    expect(screen.getByPlaceholderText("F")).toBeDisabled();
  });

  test("onPressEnter and onKeyDown (comment boxes submit on Enter)", () => {
    const onPressEnter = jest.fn();
    const onKeyDown = jest.fn();
    render(<Input.TextArea placeholder="C" onPressEnter={onPressEnter} onKeyDown={onKeyDown} />);
    fireEvent.keyDown(screen.getByPlaceholderText("C"), { key: "Enter" });
    expect(onPressEnter).toHaveBeenCalledTimes(1);
    expect(onKeyDown).toHaveBeenCalledTimes(1);
  });

  test("autoSize renders a textarea that still takes input; ref.focus() focuses it", () => {
    const ref = React.createRef();
    render(<Input.TextArea ref={ref} autoSize={{ minRows: 2, maxRows: 6 }} placeholder="A" />);
    const ta = screen.getByPlaceholderText("A");
    fireEvent.change(ta, { target: { value: "line1\nline2" } });
    expect(ta).toHaveValue("line1\nline2");
    act(() => ref.current.focus());
    expect(document.activeElement).toBe(ta);
    expect(ref.current.resizableTextArea.textArea).toBe(ta);
  });

  test("Form.Item status reaches the textarea", () => {
    render(
      <Form>
        <Form.Item validateStatus="error" help="Reason required">
          <Input.TextArea placeholder="Reason" />
        </Form.Item>
      </Form>,
    );
    expect(isError(screen.getByPlaceholderText("Reason"))).toBe(true);
  });
});
