/**
 * Parity for the HeaderDetails bulk-approval confirms (phase 2e): a confirm holding MyDatePicker1
 * (antd DatePicker calendar), whose OK button is driven through ref.update() and whose async onOk
 * rejects to stay open. Run against antd Modal.confirm (DIALOG_IMPL=antd) and the kit dialog.
 */
import React from "react";
import dayjs from "dayjs";
import { act, fireEvent, screen } from "@testing-library/react";
import MyDatePicker1 from "../component/common/MyDatePicker1";

const ANTD = process.env.DIALOG_IMPL === "antd";
const impl = ANTD
  ? (() => {
      const { Modal } = require("antd");
      return { confirm: (c) => Modal.confirm(c), destroyAll: () => Modal.destroyAll() };
    })()
  : require("./dialogs").dialog;

const flush = (ms = 400) => act(() => new Promise((r) => setTimeout(r, ms)));
const okButton = () => screen.getByRole("button", { name: /^Approve$/ });
const dialogs = () => screen.queryAllByRole(/^(alert)?dialog$/, { hidden: true });
const shown = (text) => dialogs().some((d) => d.textContent.includes(text));

beforeAll(() => {
  if (!window.matchMedia)
    window.matchMedia = () => ({
      matches: false,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
    });
});

afterEach(async () => {
  await act(async () => impl.destroyAll());
  await flush();
});

/** The Executive Council approval confirm from HeaderDetails, reduced to its dialog logic. */
function openApproval({ onOkResult, initial = dayjs("2026-12-01"), log }) {
  let selectedDate = initial;
  let modalRef = null;
  const valid = (d) => d && dayjs.isDayjs(d) && d.isValid();
  const syncButton = (date, { loading = false } = {}) => {
    if (!modalRef) return;
    modalRef.update({
      okButtonProps: { disabled: !valid(date) || loading, loading },
      cancelButtonProps: { disabled: loading },
    });
  };
  modalRef = impl.confirm({
    title: "Executive Council Approval",
    icon: null,
    width: 500,
    allowOverflow: true,
    content: (
      <div style={{ padding: "10px 0 20px 0" }}>
        <MyDatePicker1
          label="Decision Date"
          name="executiveCouncilDecisionDate"
          value={initial}
          onChange={(date) => {
            selectedDate = date;
            log.push(["date", date ? date.format("YYYY-MM-DD") : null]);
            syncButton(date);
          }}
          required
          placeholder="Select decision date"
          format="DD/MM/YYYY"
        />
      </div>
    ),
    okText: "Approve",
    cancelText: "Cancel",
    okButtonProps: { disabled: !valid(initial) },
    onOk: async () => {
      log.push(["ok", selectedDate.format("YYYY-MM-DD")]);
      syncButton(selectedDate, { loading: true });
      const result = await onOkResult();
      if (!result) {
        syncButton(selectedDate, { loading: false });
        // HeaderDetails returns Promise.reject(); same rejection without the (spied) helper.
        return new Promise((_, rej) => rej());
      }
      impl.destroyAll();
      return Promise.resolve();
    },
    onCancel: () => log.push(["cancel"]),
  });
  return modalRef;
}

// Focus enters the dialog once before the calendar icon is used, as a user's first click does. The
// icon moves focus into the date field (3e-1b); antd's confirm (reference only, not used in the app)
// sends the first focus that enters it to its OK button, which would close a calendar opened at once.
async function enterDialog() {
  await act(async () => screen.getByPlaceholderText("Select decision date").focus());
  await flush(150);
}

async function pickDay(day) {
  await enterDialog();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Open calendar" })));
  await flush(200);
  // MyDatePicker1's calendar: antd's (before 3e-1) or the kit's; a day of the shown month
  const cell = [
    ...document.querySelectorAll(
      ".ant-picker-dropdown td.ant-picker-cell-in-view, .ps-date__popup td[data-day]:not([data-outside])",
    ),
  ].find((td) => td.textContent === String(day));
  expect(cell).toBeTruthy();
  const target = cell.querySelector(".ant-picker-cell-inner, button");
  await act(async () => {
    fireEvent.mouseDown(target);
    fireEvent.click(target);
  });
  await flush(200);
}

describe(`bulk-approval confirm with a date picker on ${ANTD ? "antd" : "the kit"}`, () => {
  test("choosing a date reaches onChange; OK sends it; a failed save stays open and can retry", async () => {
    const log = [];
    let succeed = false;
    const results = [];
    // Both implementations re-raise a rejected onOk with Promise.reject (see dialogs.parity).
    const reRaised = [];
    const spy = jest.spyOn(Promise, "reject").mockImplementation((e) => {
      reRaised.push(e);
      return Promise.resolve();
    });
    try {
      await act(async () => {
        openApproval({ log, onOkResult: () => Promise.resolve(succeed).then((r) => (results.push(r), r)) });
      });
      await flush();
      expect(shown("Executive Council Approval")).toBe(true);
      expect(okButton().disabled).toBe(false);
      await pickDay(15);
      expect(log).toEqual([["date", "2026-12-15"]]);
      expect(screen.getByDisplayValue("15/12/2026")).toBeTruthy();

      await act(async () => fireEvent.click(okButton()));
      await flush();
      expect(shown("Executive Council Approval")).toBe(true);
      expect(okButton().disabled).toBe(false);

      succeed = true;
      await act(async () => fireEvent.click(okButton()));
      await flush();
      expect(shown("Executive Council Approval")).toBe(false);
      expect(log).toEqual([
        ["date", "2026-12-15"],
        ["ok", "2026-12-15"],
        ["ok", "2026-12-15"],
      ]);
      expect(results).toEqual([false, true]);
      expect(reRaised).toEqual([undefined]);
    } finally {
      spy.mockRestore();
    }
  });

  // The app's confirm is the kit's: it takes Escape on the document before the field sees it, so the
  // confirm is cancelled with the calendar open, as before the MyDatePicker1 Escape fix (3e-1
  // follow-up). antd's confirm (reference only, no longer used) listens on the dialog, after the
  // field, which now marks an Escape that closes its calendar handled: that confirm stays open.
  test("Escape with the calendar open: the kit confirm is cancelled (unchanged); antd's now stays open", async () => {
    const log = [];
    await act(async () => {
      openApproval({ log, onOkResult: () => Promise.resolve(true) });
    });
    await flush();
    await enterDialog();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Open calendar" })));
    await flush(200);
    const input = screen.getByPlaceholderText("Select decision date");
    await act(async () => fireEvent.keyDown(input, { key: "Escape", code: "Escape", keyCode: 27, which: 27 }));
    await flush();
    log.push(["open", shown("Executive Council Approval")]);
    expect(log).toEqual(ANTD ? [["open", true]] : [["cancel"], ["open", false]]);
  });
});
