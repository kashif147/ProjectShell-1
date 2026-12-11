/**
 * MyConfirm (19 callers): Yes/No confirmation whose onConfirm may be async. A thrown or rejected
 * onConfirm keeps the dialog open (the caller shows its own error); success closes it.
 * Role-based queries, so the same test runs for the Ant Design and kit implementations.
 */
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import MyConfirm from "./MyConfirm";

const DIALOG = /^(alert)?dialog$/;
const flush = async (ms = 400) => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
};
const open = async (props) => {
  act(() => {
    MyConfirm(props);
  });
  return screen.findByRole(DIALOG, { name: props.title || "Confirm" });
};
const gone = () => waitFor(() => expect(screen.queryAllByRole(DIALOG, { hidden: true })).toHaveLength(0));

test("defaults: title Confirm, message 'Are you sure?', Yes/No", async () => {
  const d = await open({});
  expect(d).toHaveTextContent("Are you sure?");
  expect(within(d).getByRole("button", { name: "Yes" })).toBeInTheDocument();
  fireEvent.click(within(d).getByRole("button", { name: "No" }));
  await gone();
});

test("Yes runs onConfirm and closes when it resolves", async () => {
  const onConfirm = jest.fn(() => Promise.resolve());
  const d = await open({ title: "Delete contact", message: "Delete this contact?", onConfirm });
  fireEvent.click(within(d).getByRole("button", { name: "Yes" }));
  await flush();
  expect(onConfirm).toHaveBeenCalledTimes(1);
  await gone();
});

test("a failing onConfirm keeps the dialog open; No then closes it without calling it again", async () => {
  const onConfirm = jest.fn(async () => {
    throw new Error("Delete failed");
  });
  // Ant Design and the kit both re-raise the rejection from the OK button (an unhandled rejection,
  // which fails Jest). Neutralise only that call; MyConfirm's own Promise.reject must keep working.
  const realReject = Promise.reject.bind(Promise);
  const reRaised = [];
  const spy = jest.spyOn(Promise, "reject").mockImplementation((e) => {
    if (/ActionButton|dialogs\.jsx/.test(new Error().stack)) {
      reRaised.push(e);
      return Promise.resolve();
    }
    return realReject(e);
  });
  const d = await open({ title: "Delete contact", onConfirm });
  fireEvent.click(within(d).getByRole("button", { name: "Yes" }));
  await flush();
  spy.mockRestore();
  expect(reRaised.map((e) => e.message)).toEqual(["Delete failed"]);
  expect(onConfirm).toHaveBeenCalledTimes(1);
  expect(screen.getByRole(DIALOG, { name: "Delete contact" })).toBeInTheDocument();
  fireEvent.click(within(screen.getByRole(DIALOG, { name: "Delete contact" })).getByRole("button", { name: "No" }));
  await gone();
  expect(onConfirm).toHaveBeenCalledTimes(1);
});

test("danger marks a destructive confirm (red Yes, warning tone) without changing focus or buttons", async () => {
  const d = await open({ title: "Confirm Deletion", message: "Delete this item?", danger: true });
  const yes = within(d).getByRole("button", { name: "Yes" });
  expect(yes.className).toContain("tw-bg-danger");
  expect(d.querySelector("[data-tone]").getAttribute("data-tone")).toBe("danger");
  await waitFor(() => expect(yes).toHaveFocus());
  fireEvent.click(within(d).getByRole("button", { name: "No" }));
  await gone();

  const plain = await open({ title: "Assign officer", message: "Assign?" });
  expect(within(plain).getByRole("button", { name: "Yes" }).className).not.toContain("tw-bg-danger");
  expect(plain.querySelector("[data-tone]").getAttribute("data-tone")).toBe("default");
  fireEvent.click(within(plain).getByRole("button", { name: "No" }));
  await gone();
});
