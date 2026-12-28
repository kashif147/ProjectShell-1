/**
 * Parity tests for InputNumber: written against Ant Design 5.29 first, then run unchanged against
 * the kit adapter (src/ui/input-number.jsx).
 *
 *   INPUT_IMPL=antd CI=true npx react-scripts test --watchAll=false src/ui/input-number.parity
 *   CI=true npx react-scripts test --watchAll=false src/ui/input-number.parity        (kit, default)
 *
 * The configurations are the ones used in the app (Phase 3c-5 inventory, 15 uses in 9 files):
 * - finance amounts: min 0.01, step 0.01, precision 2 (credit note, journal adjustment, payment form);
 * - refund / write-off: precision 2, min 0, controls false, size large, a thousands formatter that
 *   reads info.userTyping, a parser that keeps digits and ".", addonAfter "€", and a parent that
 *   rounds the value to cents in onChange;
 * - grid number filter: min 0, step 0.01, addonBefore "€";
 * - permission level: min 0, max 100 inside a Form.Item with a number rule;
 * - comparison report: year (no limits), month min 1 max 12; date filter: min 0.
 * Expected values below were observed on antd 5.29.3 (rc-input-number 9.5.0). Note what antd does:
 * with a parent feeding the value back, digits past the precision are rounded while typing
 * ("1.239" shows "1.24"), and min is applied on blur ("-5" becomes 0.01).
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";

const IMPL = process.env.INPUT_IMPL === "antd" ? "antd" : "kit";
// Each implementation inside its own form container: antd's fields in antd's Form, the kit's in the
// kit Form (from 3h-5 the kit fields read only the kit's form contexts).
const { Form } = IMPL === "antd" ? require("antd") : require("./form");
const antd = require("antd");
const InputNumber = IMPL === "antd" ? antd.InputNumber : require("./input-number").InputNumber;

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

const isError = (el) => /status-error|--error/.test(el.className);
const field = () => screen.getByRole("spinbutton");

// Types text one character at a time, as a user would (each change carries the whole field text).
const typeText = (input, text, from = "") => {
  let v = from;
  for (const ch of text) {
    v += ch;
    fireEvent.change(input, { target: { value: v } });
  }
};

// A parent that stores what onChange gives it and feeds it back (the drawers' pattern).
function Host({ onValue, round, initial = null, ...props }) {
  const [value, setValue] = React.useState(initial);
  Host.set = setValue;
  return (
    <InputNumber
      {...props}
      value={value}
      onChange={(v) => {
        onValue(v);
        if (round && v != null && typeof v === "number") setValue(Math.round(v * 100) / 100);
        else setValue(v);
      }}
    />
  );
}

const refundFormatter = (value, info) => {
  const raw = value ?? "";
  if (raw === "") return "";
  if (info?.userTyping) {
    return String(raw).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
  const n = Number.parseFloat(String(raw).replace(/,/g, ""));
  if (Number.isNaN(n)) return "";
  const [intPart, decPart] = n.toFixed(2).split(".");
  return `${intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${decPart}`;
};
const refundParser = (value) => value.replace(/[^\d.]/g, "");

// Runs one typed entry in a fresh field and records what onChange emitted, the text shown while
// typing, and after blur.
function observe(props, text, { round = false } = {}) {
  const calls = [];
  const { unmount } = render(<Host {...props} round={round} onValue={(v) => calls.push(v)} />);
  const input = field();
  fireEvent.focus(input);
  typeText(input, text);
  const typed = input.value;
  const callsTyping = calls.length;
  fireEvent.blur(input);
  const out = { typed, shown: input.value, calls: [...calls], callsTyping };
  unmount();
  return out;
}

const FINANCE = { min: 0.01, step: 0.01, precision: 2 };
const REFUND = {
  precision: 2,
  min: 0,
  controls: false,
  size: "large",
  formatter: refundFormatter,
  parser: refundParser,
  addonAfter: "€",
};

describe(`InputNumber (${IMPL})`, () => {
  test("finance amount (min 0.01, step 0.01, precision 2): values emitted while typing and after blur", () => {
    const got = {};
    for (const t of ["5", "12.", "0.0", "1.239", "10.555", "-5", "abc", "0"]) got[t] = observe(FINANCE, t);
    expect(got).toEqual({
      "0": { typed: "0", shown: "0.01", calls: [0.01], callsTyping: 0 },
      "5": { typed: "5.00", shown: "5.00", calls: [5], callsTyping: 1 },
      "12.": { typed: "12.", shown: "12.00", calls: [1,  12], callsTyping: 2 },
      "0.0": { typed: "0.0", shown: "0.01", calls: [0.01], callsTyping: 0 },
      "1.239": { typed: "1.24", shown: "1.24", calls: [1,  1.2,  1.23,  1.239,  1.24], callsTyping: 4 },
      "10.555": { typed: "10.56", shown: "10.56", calls: [1,  10,  10.5,  10.55,  10.555,  10.56], callsTyping: 5 },
      "-5": { typed: "-5", shown: "0.01", calls: [0.01], callsTyping: 0 },
      "abc": { typed: "abc", shown: "", calls: [], callsTyping: 0 },
    });
  });

  test("refund / write-off amount: formatter while typing and after blur, parent rounding to cents", () => {
    const got = {};
    for (const t of ["1234.5", "10.555", "1,234.50", "0", "12a"]) got[t] = observe(REFUND, t, { round: true });
    expect(got).toEqual({
      "0": { typed: "0.00", shown: "0.00", calls: [0], callsTyping: 1 },
      "1234.5": { typed: "1,234.50", shown: "1,234.50", calls: [1,  12,  123,  1234,  1234.5], callsTyping: 5 },
      "10.555": { typed: "10.56", shown: "10.56", calls: [1,  10,  10.5,  10.55,  10.555], callsTyping: 5 },
      "1,234.50": { typed: "1,234.50", shown: "1,234.50", calls: [1,  12,  123,  1234,  1234.5], callsTyping: 5 },
      "12a": { typed: "12a", shown: "12.00", calls: [1,  12], callsTyping: 2 },
    });
  });

  test("clearing the field emits null; the parent's reset to null empties it", () => {
    const calls = [];
    render(<Host {...REFUND} round initial={25} onValue={(v) => calls.push(v)} />);
    const input = field();
    expect(input.value).toBe("25.00");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.blur(input);
    expect(calls).toEqual([null]);
    expect(input.value).toBe("");
    act(() => Host.set(40.5));
    expect(input.value).toBe("40.50");
    act(() => Host.set(null));
    expect(input.value).toBe("");
  });

  test("the parent changes the value while the field is focused", () => {
    render(<Host {...FINANCE} initial={3} onValue={() => {}} />);
    const input = field();
    fireEvent.focus(input);
    act(() => Host.set(7.5));
    const whileFocused = input.value;
    fireEvent.blur(input);
    expect([whileFocused, input.value]).toEqual(["7.50", "7.50"]);
  });

  test("arrow keys step by 0.01 without float drift; clamped at min; step buttons", () => {
    const calls = [];
    const { container } = render(<Host {...FINANCE} onValue={(v) => calls.push(v)} />);
    const input = field();
    fireEvent.focus(input);
    fireEvent.keyDown(input, { key: "ArrowUp", code: "ArrowUp" });
    fireEvent.keyDown(input, { key: "ArrowUp", code: "ArrowUp" });
    fireEvent.keyDown(input, { key: "ArrowUp", code: "ArrowUp" });
    const afterUp = input.value;
    fireEvent.keyDown(input, { key: "ArrowDown", code: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowDown", code: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowDown", code: "ArrowDown" });
    const afterDown = input.value;
    const up = container.querySelector('[aria-label="Increase Value"]');
    fireEvent.mouseDown(up);
    fireEvent.mouseUp(up);
    expect({ afterUp, afterDown, end: input.value, calls }).toEqual({
      afterUp: "0.03",
      afterDown: "0.01",
      end: "0.02",
      calls: [0.01, 0.02, 0.03, 0.02, 0.01, 0.02],
    });
  });

  test("controls={false} has no step buttons; default has both, labelled", () => {
    const { container, rerender } = render(<InputNumber controls={false} />);
    expect(container.querySelectorAll('[role="button"]').length).toBe(0);
    rerender(<InputNumber />);
    const labels = [...container.querySelectorAll('[role="button"]')].map((b) => b.getAttribute("aria-label"));
    expect(labels).toEqual(["Increase Value", "Decrease Value"]);
  });

  test("min / max clamp on blur (permission level 0-100, month 1-12)", () => {
    const got = {};
    for (const [p, t] of [
      [{ min: 0, max: 100 }, "150"],
      [{ min: 0, max: 100 }, "-3"],
      [{ min: 0, max: 100 }, "42"],
      [{ min: 1, max: 12 }, "13"],
      [{ min: 1, max: 12 }, "0"],
      [{}, "2026"],
      [{ min: 0 }, "7"],
    ]) got[JSON.stringify(p) + t] = observe(p, t);
    expect(got).toEqual({
      '{"min":0,"max":100}150': { typed: "150", shown: "100", calls: [1, 15, 100], callsTyping: 2 },
      '{"min":0,"max":100}-3': { typed: "-3", shown: "0", calls: [0], callsTyping: 0 },
      '{"min":0,"max":100}42': { typed: "42", shown: "42", calls: [4, 42], callsTyping: 2 },
      '{"min":1,"max":12}13': { typed: "13", shown: "12", calls: [1, 12], callsTyping: 1 },
      '{"min":1,"max":12}0': { typed: "0", shown: "1", calls: [1], callsTyping: 0 },
      "{}2026": { typed: "2026", shown: "2026", calls: [2, 20, 202, 2026], callsTyping: 4 },
      '{"min":0}7': { typed: "7", shown: "7", calls: [7], callsTyping: 1 },
    });
  });

  test("className and style go to the outermost element; id, name, placeholder to the input", () => {
    const cases = [
      { addonBefore: "€" },
      { addonAfter: "€", controls: false },
      { prefix: "€" },
      {},
    ];
    for (const extra of cases) {
      const { container, unmount } = render(
        <InputNumber {...extra} className="call-site" style={{ width: "100%" }} id="amt" name="amount" placeholder="0.00" />
      );
      const root = container.firstChild;
      expect(root.className).toContain("call-site");
      expect(root.style.width).toBe("100%");
      const input = field();
      expect([input.id, input.name, input.placeholder]).toEqual(["amt", "amount", "0.00"]);
      expect(container.textContent).toBe(extra.addonBefore || extra.addonAfter || extra.prefix || "");
      unmount();
    }
  });

  test("addon text sits before or after the input as given", () => {
    const { container, rerender } = render(<InputNumber addonBefore="€" />);
    const order = () =>
      [...container.querySelectorAll("input, *")]
        .filter((n) => n.tagName === "INPUT" || (n.children.length === 0 && n.textContent === "€"))
        .map((n) => (n.tagName === "INPUT" ? "input" : "€"));
    expect(order()).toEqual(["€", "input"]);
    rerender(<InputNumber addonAfter="€" />);
    expect(order()).toEqual(["input", "€"]);
  });

  test("status prop and the enclosing Form.Item's error status", async () => {
    const { container, rerender } = render(<InputNumber status="error" />);
    expect(isError(container.firstChild)).toBe(true);
    rerender(<InputNumber status="" />);
    expect(isError(container.firstChild)).toBe(false);

    const onFinishFailed = jest.fn();
    let form;
    function F() {
      [form] = Form.useForm();
      return (
        <Form form={form} onFinishFailed={onFinishFailed}>
          <Form.Item name="level" rules={[{ type: "number", min: 0, max: 100, message: "Level must be between 0 and 100" }, { required: true, message: "Level is required" }]}>
            <InputNumber min={0} max={100} placeholder="0-100" />
          </Form.Item>
        </Form>
      );
    }
    const r = render(<F />);
    const input = r.getByPlaceholderText("0-100");
    await act(async () => {
      await form.validateFields().catch(() => {});
    });
    const wrapperWithError = [...r.container.querySelectorAll("*")].some((n) => isError(n));
    expect(wrapperWithError).toBe(true);
    expect(await r.findByText("Level is required")).toBeTruthy();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "55" } });
    fireEvent.blur(input);
    await act(async () => {
      await form.validateFields().catch(() => {});
    });
    expect(form.getFieldValue("level")).toBe(55);
    // the kit Form removes the cleared error line after 10 ms (antd's error classes do not match isError)
    await act(async () => {
      await new Promise((res) => setTimeout(res, 50));
    });
    expect([...r.container.querySelectorAll("*")].some((n) => isError(n))).toBe(false);
    act(() => form.setFieldsValue({ level: 7 }));
    expect(input.value).toBe("7");
  });

  test("Form.Item injects value; payment amount keeps precision and prefix", async () => {
    let form;
    function F() {
      [form] = Form.useForm();
      return (
        <Form form={form} initialValues={{ amount: 12.5 }}>
          <Form.Item name="amount">
            <InputNumber style={{ width: "100%" }} min={0.01} step={0.01} precision={2} prefix="€" placeholder="0.00" />
          </Form.Item>
        </Form>
      );
    }
    const r = render(<F />);
    const input = r.getByPlaceholderText("0.00");
    expect(input.value).toBe("12.50");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "99.999" } });
    fireEvent.blur(input);
    expect([input.value, form.getFieldValue("amount")]).toEqual(["100.00", 100]);
  });

  test("disabled: the prop and a disabled Form; read-only", () => {
    const { rerender } = render(<InputNumber disabled />);
    expect(field()).toBeDisabled();
    rerender(
      <Form disabled>
        <Form.Item name="x">
          <InputNumber />
        </Form.Item>
      </Form>
    );
    expect(field()).toBeDisabled();
    rerender(<InputNumber readOnly value={4} />);
    expect(field()).toHaveAttribute("readonly");
    expect(field()).not.toBeDisabled();
  });

  test("size large / small reach the element classes", () => {
    const { container, rerender } = render(<InputNumber size="large" controls={false} />);
    expect(container.innerHTML).toMatch(/-lg\b|--lg\b/);
    rerender(<InputNumber size="small" />);
    expect(container.innerHTML).toMatch(/-sm\b|--sm\b/);
  });

  test("ref exposes the native input (focus / blur / value)", () => {
    const ref = React.createRef();
    render(<InputNumber ref={ref} defaultValue={3} />);
    act(() => ref.current.focus());
    expect(document.activeElement).toBe(field());
    expect(ref.current.value).toBe("3");
  });

  test("Enter: onPressEnter is called; the value is committed (precision applied) without blur", () => {
    const onPressEnter = jest.fn();
    const calls = [];
    render(<Host {...FINANCE} onValue={(v) => calls.push(v)} onPressEnter={onPressEnter} />);
    const input = field();
    fireEvent.focus(input);
    typeText(input, "4.5");
    fireEvent.keyDown(input, { key: "Enter", code: "Enter" });
    expect(onPressEnter).toHaveBeenCalledTimes(1);
    expect([input.value, calls]).toEqual(["4.50", [4, 4.5]]);
  });
});
