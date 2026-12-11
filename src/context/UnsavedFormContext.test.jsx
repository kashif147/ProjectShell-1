/**
 * Unsaved-changes protection: in-app navigation away from a dirty form asks first, and only "Yes,
 * continue" lets it through. Role-based queries, so the test is the same for the Ant Design and kit
 * confirmation dialogs.
 */
import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import { UnsavedFormProvider, confirmUnsavedLeave, useRegisterUnsavedFormGuard } from "./UnsavedFormContext";

const DIALOG = /^(alert)?dialog$/;
const flush = async (ms = 400) => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
};
const confirmDialog = () => screen.findByRole(DIALOG, { name: "Unsaved changes" });
const noDialogs = () =>
  waitFor(() =>
    expect(
      screen.queryAllByRole(DIALOG, { hidden: true }).filter((d) => d.textContent.includes("Unsaved information"))
    ).toHaveLength(0)
  );

function Form({ dirty }) {
  useRegisterUnsavedFormGuard("test-form", dirty);
  const navigate = useNavigate();
  return (
    <>
      <h1>Form page</h1>
      <button type="button" onClick={() => navigate("/other")}>
        Leave
      </button>
    </>
  );
}

const renderApp = (dirty) =>
  render(
    <MemoryRouter initialEntries={["/form"]}>
      <UnsavedFormProvider>
        <Routes>
          <Route path="/form" element={<Form dirty={dirty} />} />
          <Route path="/other" element={<h1>Other page</h1>} />
        </Routes>
      </UnsavedFormProvider>
    </MemoryRouter>
  );

test("confirmUnsavedLeave resolves true for 'Yes, continue' and false for 'No'", async () => {
  let answer;
  act(() => {
    confirmUnsavedLeave().then((v) => (answer = v));
  });
  let d = await confirmDialog();
  expect(d).toHaveTextContent("Unsaved information will be lost. Do you want to continue?");
  fireEvent.click(within(d).getByRole("button", { name: "Yes, continue" }));
  await flush();
  expect(answer).toBe(true);
  await noDialogs();

  act(() => {
    confirmUnsavedLeave().then((v) => (answer = v));
  });
  d = await confirmDialog();
  fireEvent.click(within(d).getByRole("button", { name: "No" }));
  await flush();
  expect(answer).toBe(false);
  await noDialogs();
});

test("a clean form navigates without asking", async () => {
  renderApp(false);
  fireEvent.click(screen.getByRole("button", { name: "Leave" }));
  expect(await screen.findByRole("heading", { name: "Other page" })).toBeInTheDocument();
  expect(screen.queryByRole(DIALOG)).not.toBeInTheDocument();
});

test("a dirty form asks; 'No' stays on the form, 'Yes, continue' leaves", async () => {
  renderApp(true);
  fireEvent.click(screen.getByRole("button", { name: "Leave" }));
  let d = await confirmDialog();
  fireEvent.click(within(d).getByRole("button", { name: "No" }));
  await flush();
  await noDialogs();
  expect(screen.getByRole("heading", { name: "Form page", hidden: true })).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Leave" }));
  d = await confirmDialog();
  fireEvent.click(within(d).getByRole("button", { name: "Yes, continue" }));
  expect(await screen.findByRole("heading", { name: "Other page" })).toBeInTheDocument();
  await noDialogs();
});

test("Escape on the unsaved-changes dialog stays on the form", async () => {
  renderApp(true);
  fireEvent.click(screen.getByRole("button", { name: "Leave" }));
  const d = await confirmDialog();
  await waitFor(() => expect(within(d).getByRole("button", { name: "Yes, continue" })).toHaveFocus());
  fireEvent.keyDown(document.activeElement, { key: "Escape", code: "Escape", keyCode: 27 });
  await flush();
  await noDialogs();
  expect(screen.getByRole("heading", { name: "Form page", hidden: true })).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Other page", hidden: true })).not.toBeInTheDocument();
});
