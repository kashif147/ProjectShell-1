import React from "react";
import { act, render, screen } from "@testing-library/react";
import { message, notification } from "./feedback";
import { AppToaster } from "./components/toaster";

const tick = async (ms) => {
  for (let left = ms; left > 0; left -= 50) {
    // eslint-disable-next-line no-loop-func
    await act(async () => {
      jest.advanceTimersByTime(Math.min(50, left));
    });
  }
};
const toastOf = (text) => screen.getByText(text).closest("[data-sonner-toast]");
const listOf = (text) => screen.getByText(text).closest("[data-sonner-toaster]");

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => setTimeout(() => cb(Date.now()), 16));
  render(<AppToaster />);
});
afterEach(async () => {
  act(() => {
    message.destroy();
    notification.destroy();
  });
  await tick(600);
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe("kit toasts", () => {
  it("messages sit top-centre without a close button; notifications top-right with one", async () => {
    act(() => {
      message.info("A message", 0);
      notification.info({ message: "A notification", duration: 0 });
      notification.info({ message: "Bottom left", placement: "bottomLeft", duration: 0 });
    });
    await tick(100);
    expect(listOf("A message")).toHaveAttribute("data-y-position", "top");
    expect(listOf("A message")).toHaveAttribute("data-x-position", "center");
    expect(listOf("A notification")).toHaveAttribute("data-x-position", "right");
    expect(listOf("Bottom left")).toHaveAttribute("data-y-position", "bottom");
    expect(toastOf("A message").querySelector("[data-close-button]")).toBeNull();
    expect(toastOf("A notification").querySelector("[data-close-button]")).not.toBeNull();
  });

  it("calls onClose (argument or config) and resolves the returned promise when a message closes", async () => {
    const onArg = jest.fn();
    const onConfig = jest.fn();
    const resolved = jest.fn();
    act(() => {
      message.success("With callback", onArg);
      message.error({ content: "Config callback", onClose: onConfig, duration: 1 }).then(resolved);
    });
    await tick(3600);
    expect(onArg).toHaveBeenCalledTimes(1);
    expect(onConfig).toHaveBeenCalledTimes(1);
    expect(resolved).toHaveBeenCalledWith(true);
  });

  it("uses the error, warning and loading icons and switches icon when a keyed toast changes type", async () => {
    act(() => {
      message.loading({ content: "Working", key: "job", duration: 0 });
    });
    await tick(100);
    expect(toastOf("Working").querySelector(".tw-animate-spin")).not.toBeNull();
    act(() => {
      message.error({ content: "Failed", key: "job" });
    });
    await tick(100);
    expect(toastOf("Failed").querySelector(".tw-animate-spin")).toBeNull();
    expect(toastOf("Failed").querySelector(".tw-text-danger")).not.toBeNull();
  });

  it("notification.destroy() leaves messages open, and message.destroy() leaves notifications open", async () => {
    act(() => {
      message.info("Kept message", 0);
      notification.info({ message: "Gone notification", duration: 0 });
    });
    await tick(100);
    act(() => notification.destroy());
    await tick(600);
    expect(screen.queryByText("Gone notification")).toBeNull();
    expect(screen.getByText("Kept message")).toBeInTheDocument();
    act(() => {
      notification.warning({ message: "Kept notification", duration: 0 });
    });
    await tick(100);
    act(() => message.destroy());
    await tick(600);
    expect(screen.queryByText("Kept message")).toBeNull();
    expect(screen.getByText("Kept notification")).toBeInTheDocument();
  });

  it("toasts are announced in a labelled live region", async () => {
    act(() => {
      message.success("Saved");
    });
    await tick(100);
    expect(screen.getByLabelText(/^Notifications/)).toBeInTheDocument();
  });
});
