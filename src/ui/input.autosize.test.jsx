/**
 * Kit TextArea autoSize height (src/ui/input.jsx). jsdom has no layout, so scrollHeight is stubbed
 * the way a browser reports it: at height "auto" an empty textarea keeps its default two rows; at
 * height 0 it reports its content (at least one line). Found in 3c-6: the chatbot box
 * (autoSize { minRows: 1, maxRows: 3 }) opened two lines tall because the kit measured at "auto";
 * antd measures at zero height and opens one line tall (checked in the browser harness).
 */
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { Input } from "./input";

const LINE = 20;
const PAD = 16;
const BORDER = 2;

let restore;
beforeAll(() => {
  const proto = window.HTMLTextAreaElement.prototype;
  const orig = Object.getOwnPropertyDescriptor(window.Element.prototype, "scrollHeight");
  const origCS = window.getComputedStyle;
  Object.defineProperty(proto, "scrollHeight", {
    configurable: true,
    get() {
      const lines = Math.max(1, (this.value || "").split("\n").length);
      const atAuto = this.style.height === "auto" || this.style.height === "";
      const shown = atAuto ? Math.max(lines, this.rows || 2) : lines;
      return shown * LINE + PAD;
    },
  });
  window.getComputedStyle = (el, ...rest) => {
    const cs = origCS(el, ...rest);
    if (el.tagName !== "TEXTAREA") return cs;
    return new Proxy(cs, {
      get(t, k) {
        if (k === "lineHeight") return `${LINE}px`;
        if (k === "paddingTop" || k === "paddingBottom") return `${PAD / 2}px`;
        if (k === "borderTopWidth" || k === "borderBottomWidth") return `${BORDER / 2}px`;
        const v = t[k];
        return typeof v === "function" ? v.bind(t) : v;
      },
    });
  };
  restore = () => {
    delete proto.scrollHeight;
    if (orig) Object.defineProperty(window.Element.prototype, "scrollHeight", orig);
    window.getComputedStyle = origCS;
  };
});
afterAll(() => restore());

const px = (n) => `${n}px`;

test("autoSize { minRows: 1, maxRows: 3 } opens one line tall, grows with lines and stops at three", () => {
  const Host = () => {
    const [v, setV] = React.useState("");
    return <Input.TextArea placeholder="Ask" value={v} onChange={(e) => setV(e.target.value)} autoSize={{ minRows: 1, maxRows: 3 }} />;
  };
  render(<Host />);
  const ta = screen.getByPlaceholderText("Ask");
  expect(ta.style.height).toBe(px(LINE + PAD + BORDER));
  fireEvent.change(ta, { target: { value: "one\ntwo" } });
  expect(ta.style.height).toBe(px(2 * LINE + PAD + BORDER));
  fireEvent.change(ta, { target: { value: "1\n2\n3\n4\n5" } });
  expect(ta.style.height).toBe(px(3 * LINE + PAD + BORDER));
  expect(ta.style.overflowY).toBe("auto");
  fireEvent.change(ta, { target: { value: "" } });
  expect(ta.style.height).toBe(px(LINE + PAD + BORDER));
  expect(ta.style.overflowY).toBe("hidden");
});

test("autoSize { minRows: 2 } keeps two lines when empty", () => {
  render(<Input.TextArea placeholder="B" autoSize={{ minRows: 2, maxRows: 6 }} />);
  expect(screen.getByPlaceholderText("B").style.height).toBe(px(2 * LINE + PAD + BORDER));
});
