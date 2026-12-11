import React from "react";
import { act, render, screen } from "@testing-library/react";
// Parity suite for toasts. Written against Ant Design's static `message` / `notification` first
// (IMPL = "antd"), then pointed at the kit adapter (IMPL = "kit") without changing any assertion.
const IMPL = process.env.FEEDBACK_IMPL || "kit";
const { message, notification } = IMPL === "antd" ? require("antd") : require("./feedback");
const Host = IMPL === "antd" ? () => null : require("./components/toaster").AppToaster;

// Advance the fake clock in 50ms steps so React renders between steps, as a browser would; one
// large step would hold back state updates (and the timers they start) until the end.
const tick = async (ms) => {
  for (let left = ms; left > 0; left -= 50) {
    // eslint-disable-next-line no-loop-func
    await act(async () => {
      jest.advanceTimersByTime(Math.min(50, left));
    });
  }
};
const shown = (text) => {
  const el = screen.queryByText(text);
  // Sonner keeps over-limit toasts in the DOM but hides them; treat those as not shown.
  return !!el && !el.closest('[data-visible="false"]');
};

beforeEach(() => {
  jest.useFakeTimers();
  // Jest 27's fake clock doesn't drive requestAnimationFrame; route it through the fake clock so
  // frame-scheduled work (Sonner's dismiss, antd's motion) advances with tick().
  jest.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => setTimeout(() => cb(Date.now()), 16));
  jest.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => clearTimeout(id));
  render(<Host />);
});
afterEach(async () => {
  act(() => {
    message.destroy();
    notification.destroy();
  });
  await tick(1000);
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe(`toast parity (${IMPL})`, () => {
  it("message.success shows the text and hides after the default 3s", async () => {
    act(() => {
      message.success("Saved the record");
    });
    await tick(100);
    expect(shown("Saved the record")).toBe(true);
    await tick(2000);
    expect(shown("Saved the record")).toBe(true);
    await tick(2500);
    expect(shown("Saved the record")).toBe(false);
  });

  it("a duration of 0 keeps the message open", async () => {
    act(() => {
      message.error("Stays open", 0);
    });
    await tick(15000);
    expect(shown("Stays open")).toBe(true);
  });

  it("accepts a config object, and the same key replaces the message in place", async () => {
    act(() => {
      message.loading({ content: "Processing 3 application(s)...", key: "bulk", duration: 0 });
    });
    await tick(100);
    expect(shown("Processing 3 application(s)...")).toBe(true);
    act(() => {
      message.success({ content: "Done", key: "bulk" });
    });
    await tick(600);
    expect(shown("Done")).toBe(true);
    expect(shown("Processing 3 application(s)...")).toBe(false);
    await tick(4000);
    expect(shown("Done")).toBe(false);
  });

  it("destroy(key) closes only that message; destroy() closes every message", async () => {
    act(() => {
      message.info({ content: "First", key: "a", duration: 0 });
      message.info({ content: "Second", key: "b", duration: 0 });
      message.warning("Third", 0);
    });
    await tick(100);
    act(() => {
      message.destroy("a");
    });
    await tick(600);
    expect(shown("First")).toBe(false);
    expect(shown("Second")).toBe(true);
    expect(shown("Third")).toBe(true);
    act(() => {
      message.destroy();
    });
    await tick(600);
    expect(shown("Second")).toBe(false);
    expect(shown("Third")).toBe(false);
  });

  it("loading returns a hide function; loading also closes after 3s by default", async () => {
    let hide;
    act(() => {
      hide = message.loading("Downloading file...", 0);
    });
    act(() => {
      message.loading("Short wait");
    });
    await tick(100);
    expect(typeof hide).toBe("function");
    expect(shown("Downloading file...")).toBe(true);
    act(() => {
      hide();
    });
    await tick(600);
    expect(shown("Downloading file...")).toBe(false);
    await tick(3500);
    expect(shown("Short wait")).toBe(false);
  });

  it("several messages at once are all visible", async () => {
    act(() => {
      ["Error 1", "Error 2", "Error 3", "Error 4", "Error 5"].forEach((t) => message.error(t, 0));
    });
    await tick(100);
    ["Error 1", "Error 2", "Error 3", "Error 4", "Error 5"].forEach((t) => expect(shown(t)).toBe(true));
  });

  it("notification shows title and description, closes after 4.5s by default, and honours duration", async () => {
    act(() => {
      notification.error({ message: "Upload failed", description: "File is too large", placement: "topRight" });
      notification.success({ message: "Batch created", description: "12 rows", duration: 6 });
    });
    await tick(100);
    expect(shown("Upload failed")).toBe(true);
    expect(shown("File is too large")).toBe(true);
    await tick(5000);
    expect(shown("Upload failed")).toBe(false);
    expect(shown("Batch created")).toBe(true);
    await tick(1600);
    expect(shown("Batch created")).toBe(false);
  });

  it("notification can be closed by the user", async () => {
    act(() => {
      notification.warning({ message: "Check the dates", duration: 0 });
    });
    await tick(100);
    const close = screen.getAllByLabelText(/^close/i)[0];
    act(() => {
      close.click();
    });
    await tick(600);
    expect(shown("Check the dates")).toBe(false);
  });

  it("MyAlert shows a notification and ignores an invalid type", async () => {
    const { default: MyAlert } = await import("../component/common/MyAlert");
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    act(() => {
      MyAlert("success", "Contact added", "Saved to the profile");
      MyAlert("bogus", "Never shown");
    });
    await tick(100);
    expect(shown("Contact added")).toBe(true);
    expect(shown("Saved to the profile")).toBe(true);
    expect(shown("Never shown")).toBe(false);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
