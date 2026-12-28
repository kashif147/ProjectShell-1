/**
 * Phase 3g-3: the payment form drawer's uploads, on antd's Upload (UPLOAD_IMPL=antd) and on the kit
 * (default), in the real drawer with the payment form API mocked. Same assertions both ways:
 * - Signature evidence panel ("Upload paper / scan", "Upload signed PDF"): no accept filter, one
 *   file; choosing a file posts it at once through the same API call (form id + the chosen file,
 *   unchanged), then the form is reloaded and the parent told; a second choice replaces the first
 *   (maxCount 1) and is posted; a failed post shows "Upload failed"; removing the listed file is
 *   pinned as antd does it (see the test); the panel is not offered on a read-only (active) form;
 * - "Authorisation on file" scan (AuthorisationChoice): choosing a file sends nothing, it is listed
 *   by name (controlled list), Remove clears it; Save then posts the same File to upload-signed
 *   after the update, and without a pending file Save asks for the scan and sends nothing.
 * Fixtures are fictional.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import * as api from "../../api/paymentFormApi";
import { message } from "../../ui/feedback";
import PaymentFormDetailDrawer from "./PaymentFormDetailDrawer";

jest.mock("antd/es/input/TextArea", () => require("antd/lib/input/TextArea"));
jest.mock("../../ui/form", () =>
  process.env.FORM_IMPL === "antd" ? { Form: require("antd").Form } : jest.requireActual("../../ui/form"),
);
jest.mock("../../ui/upload", () =>
  process.env.UPLOAD_IMPL === "antd" ? { Upload: require("antd").Upload } : jest.requireActual("../../ui/upload"),
);
jest.mock("../../api/paymentFormApi");
jest.mock("../../ui/feedback", () => ({
  message: { success: jest.fn(), error: jest.fn(), warning: jest.fn(), info: jest.fn() },
}));
const mockState = { lookups: { branchOptions: [], workLocationOptions: [{ label: "x" }] }, countries: { countriesOptions: [] } };
const mockDispatch = () => {};
jest.mock("react-redux", () => ({ useDispatch: () => mockDispatch, useSelector: (fn) => fn(mockState) }));
jest.mock("../profile/MemberSearch", () => () => <input aria-label="Member search" />);

const IMPL = process.env.UPLOAD_IMPL === "antd" ? "antd" : "kit";
const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const button = (label) => screen.queryAllByRole("button").find((b) => b.textContent.trim() === label);
const listNames = (root) =>
  [...root.querySelectorAll(IMPL === "antd" ? ".ant-upload-list-item-name" : ".ps-upload-list__name")].map((e) =>
    e.textContent.trim(),
  );
const removeIn = (root) =>
  root.querySelector(IMPL === "antd" ? ".ant-upload-list-item-action, [title='Remove file']" : ".ps-upload-list__remove");
// the upload whose trigger button has this label: its wrapper and its file input
const uploadOf = (label) => {
  const b = button(label);
  const wrap = b && b.closest(IMPL === "antd" ? ".ant-upload-wrapper" : ".ps-upload-wrapper");
  return { wrap, input: wrap && wrap.querySelector('input[type="file"]') };
};
const choose = async (input, file) => {
  await act(async () => {
    fireEvent.change(input, { target: { files: [file] } });
  });
  await wait(30);
};
const readText = (f) =>
  new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.readAsText(f);
  });

const draft = { _id: "f1", status: "draft", formType: "STANDING_ORDER", membershipNumber: "B1", standingOrder: {} };
const sdOnFile = {
  _id: "f2",
  status: "draft",
  formType: "SALARY_DEDUCTION",
  membershipNumber: "B2",
  salaryDeduction: {
    memberFullName: "Alex Example",
    employedAt: "Example Hospital",
    payrollStaffNo: "P-0001",
    commencingDate: "2027-01-01T00:00:00.000Z",
    signedDate: "2026-12-01T00:00:00.000Z",
    authorisationMode: "on_file",
  },
};

beforeAll(() => {
  window.matchMedia =
    window.matchMedia ||
    ((query) => ({ matches: false, media: query, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  window.scrollTo = () => {};
});
beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
  api.getPaymentForm.mockResolvedValue(draft);
  api.uploadPaperPaymentForm.mockResolvedValue(draft);
  api.uploadSignedPaymentForm.mockResolvedValue(draft);
});
afterEach(() => jest.restoreAllMocks());

const renderDrawer = (props = {}) => {
  const onUpdated = jest.fn();
  render(<PaymentFormDetailDrawer open formId="f1" onClose={jest.fn()} onUpdated={onUpdated} {...props} />);
  return { onUpdated };
};

describe(`payment form uploads on ${IMPL}`, () => {
  test("Signature evidence: no accept filter, one file; choosing posts the chosen file at once, then reloads", async () => {
    const { onUpdated } = renderDrawer();
    await wait(50);
    const paper = uploadOf("Upload paper / scan");
    const signed = uploadOf("Upload signed PDF");
    expect(paper.input && signed.input).toBeTruthy();
    // no file-type filter (antd writes accept="", which filters nothing)
    expect([paper.input.accept, paper.input.multiple, signed.input.accept, signed.input.multiple]).toEqual(["", false, "", false]);
    const f = new File(["paper scan"], "scan-1.pdf", { type: "application/pdf" });
    await choose(paper.input, f);
    expect(api.uploadPaperPaymentForm).toHaveBeenCalledTimes(1);
    const [id, sent] = api.uploadPaperPaymentForm.mock.calls[0];
    expect(id).toBe("f1");
    expect(sent).toBeInstanceOf(File);
    expect([sent.name, sent.type, sent.size]).toEqual(["scan-1.pdf", "application/pdf", f.size]);
    expect(await readText(sent)).toBe("paper scan");
    expect(api.uploadSignedPaymentForm).not.toHaveBeenCalled();
    expect(message.success).toHaveBeenCalledWith("Paper form uploaded");
    expect(api.getPaymentForm).toHaveBeenCalledTimes(2);
    expect(onUpdated).toHaveBeenCalledTimes(1);
    expect(listNames(paper.wrap)).toEqual(["scan-1.pdf"]);

    // maxCount 1: a second choice replaces the first and is posted
    // the input is replaced after each change (rc-upload resets it; so does the kit): query it again
    await choose(uploadOf("Upload paper / scan").input, new File(["second"], "scan-2.pdf", { type: "application/pdf" }));
    expect(api.uploadPaperPaymentForm).toHaveBeenCalledTimes(2);
    expect(api.uploadPaperPaymentForm.mock.calls[1][1].name).toBe("scan-2.pdf");
    expect(listNames(uploadOf("Upload paper / scan").wrap)).toEqual(["scan-2.pdf"]);

    await choose(uploadOf("Upload signed PDF").input, new File(["signed"], "signed.pdf", { type: "application/pdf" }));
    expect(api.uploadSignedPaymentForm).toHaveBeenCalledTimes(1);
    expect(api.uploadSignedPaymentForm.mock.calls[0][0]).toBe("f1");
    expect(api.uploadSignedPaymentForm.mock.calls[0][1].name).toBe("signed.pdf");
    expect(message.success).toHaveBeenCalledWith("Signed PDF uploaded");
    expect(api.uploadPaperPaymentForm).toHaveBeenCalledTimes(2);
  });

  test("Signature evidence: removing the listed file calls onChange again, which posts the file again (as antd)", async () => {
    renderDrawer();
    await wait(50);
    const paper = uploadOf("Upload paper / scan");
    await choose(paper.input, new File(["paper scan"], "scan-1.pdf", { type: "application/pdf" }));
    expect(api.uploadPaperPaymentForm).toHaveBeenCalledTimes(1);
    await act(async () => {
      fireEvent.click(removeIn(paper.wrap));
    });
    await wait(30);
    expect(listNames(paper.wrap)).toEqual([]);
    // the existing handler does not look at the status: the removed file is posted a second time.
    // Recorded as a functional defect, kept as it is in this migration.
    expect(api.uploadPaperPaymentForm).toHaveBeenCalledTimes(2);
    const sent = api.uploadPaperPaymentForm.mock.calls[1][1];
    expect([sent.name, sent.type]).toEqual(["scan-1.pdf", "application/pdf"]);
    expect(await readText(sent)).toBe("paper scan");
  });

  test("Signature evidence: a failed post shows the same error", async () => {
    api.uploadPaperPaymentForm.mockRejectedValue(new Error("x"));
    renderDrawer();
    await wait(50);
    await choose(uploadOf("Upload paper / scan").input, new File(["p"], "scan.pdf", { type: "application/pdf" }));
    expect(message.error).toHaveBeenCalledWith("Upload failed");
  });

  test("a read-only (active) form offers no upload", async () => {
    api.getPaymentForm.mockResolvedValue({ ...draft, status: "active" });
    renderDrawer();
    await wait(50);
    expect(button("Download PDF copy")).toBeTruthy();
    expect(button("Upload paper / scan")).toBeUndefined();
    expect(button("Upload signed PDF")).toBeUndefined();
    expect(document.querySelectorAll('input[type="file"]').length).toBe(0);
  });

  test("Authorisation on file: choosing sends nothing and lists the file; Remove clears it; Save posts the same File after the update", async () => {
    api.getPaymentForm.mockResolvedValue(sdOnFile);
    api.updatePaymentForm.mockResolvedValue(sdOnFile);
    api.uploadSignedPaymentForm.mockResolvedValue(sdOnFile);
    renderDrawer({ formId: "f2" });
    await wait(80);
    const scan = uploadOf("Upload signed salary deduction form");
    expect(scan.input).toBeTruthy();
    expect([scan.input.accept, scan.input.multiple]).toEqual(["", false]);
    const f1 = new File(["first"], "mandate-1.pdf", { type: "application/pdf" });
    await choose(scan.input, f1);
    expect(api.uploadSignedPaymentForm).not.toHaveBeenCalled();
    expect(api.uploadPaperPaymentForm).not.toHaveBeenCalled();
    expect(listNames(uploadOf("Upload signed salary deduction form").wrap)).toEqual(["mandate-1.pdf"]);

    await act(async () => {
      fireEvent.click(removeIn(uploadOf("Upload signed salary deduction form").wrap));
    });
    await wait(30);
    expect(listNames(uploadOf("Upload signed salary deduction form").wrap)).toEqual([]);
    expect(api.uploadSignedPaymentForm).not.toHaveBeenCalled();

    // without a pending scan (and none on the record) Save asks for it and sends nothing
    await act(async () => fireEvent.click(button("Save draft")));
    await wait(80);
    expect(message.error).toHaveBeenCalledWith("Upload the scanned form to use 'Authorisation on file'.");
    expect(api.updatePaymentForm).not.toHaveBeenCalled();

    const f2 = new File(["second"], "mandate-2.pdf", { type: "application/pdf" });
    await choose(uploadOf("Upload signed salary deduction form").input, f2);
    expect(listNames(uploadOf("Upload signed salary deduction form").wrap)).toEqual(["mandate-2.pdf"]);
    await act(async () => fireEvent.click(button("Save draft")));
    await wait(80);
    expect(api.updatePaymentForm).toHaveBeenCalledTimes(1);
    expect(api.updatePaymentForm.mock.calls[0][0]).toBe("f2");
    expect(api.uploadSignedPaymentForm).toHaveBeenCalledTimes(1);
    const [id, sent] = api.uploadSignedPaymentForm.mock.calls[0];
    expect(id).toBe("f2");
    expect(sent).toBe(f2);
    expect(api.uploadPaperPaymentForm).not.toHaveBeenCalled();
  });
});
