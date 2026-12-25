/**
 * Phase 3g-1 (Upload): the real call sites, once on antd's Upload (UPLOAD_IMPL=antd) and once on the
 * kit (src/ui/upload.jsx). APIs are mocked: nothing is sent anywhere. Pinned:
 * - Tenant branding: a chosen image goes to POST {policy}/tenants/:id/branding/assets as multipart
 *   (file, assetType) with the bearer header; the returned url reaches onChange; without a tenant
 *   the input is disabled; a failed upload shows its message.
 * - Create issue › Attachments (Dragger, multiple): PDF / JPEG / PNG / WEBP are queued (the same File
 *   objects), anything else is refused with a message and not listed, by choice or drop; a queued
 *   file can be removed. (That the files handed to `beforeUpload` are the chosen File objects, which
 *   Save then uploads, is pinned in src/ui/upload.parity.test.jsx.)
 *
 * Fixtures are fictional.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import axios from "axios";
import { message } from "../ui/feedback";
import TenantBrandingAssetUpload from "./tenant/TenantBrandingAssetUpload";
import CreateCasesDrawer from "./cases/CreateCasesDrawer";

// Unconditional mock that reads the switch in its factory (a jest.mock inside `if` is never applied).
jest.mock("../ui/upload", () => {
  if (process.env.UPLOAD_IMPL !== "antd") return jest.requireActual("../ui/upload");
  const { Upload } = jest.requireActual("antd");
  return { __esModule: true, Upload, default: Upload, LIST_IGNORE: Upload.LIST_IGNORE };
});
jest.mock("axios");
jest.mock("../ui/feedback", () => ({
  message: { success: jest.fn(), error: jest.fn(), warning: jest.fn(), info: jest.fn() },
}));
jest.mock("../context/TenantBrandingContext", () => ({ notifyBrandingRefresh: jest.fn() }));
jest.mock("../services/tenantBrandingService", () => ({
  clearTenantBrandingCache: jest.fn(),
  resolveTenantId: () => "T-other",
}));
// Create issue: everything but the attachments section is stubbed
jest.mock("./common/MyDrawer", () => ({ open, children }) => (open ? <div data-testid="drawer">{children}</div> : null));
jest.mock("./profile/MemberSearch", () => () => null);
jest.mock("./cases/GroupPicker", () => () => null);
jest.mock("./cases/ComplaintFields", () => () => null);
jest.mock("./cases/FtpFields", () => () => null);
jest.mock("./cases/IrFields", () => () => null);
jest.mock("./cases/DataProtectionFields", () => () => null);
jest.mock("./common/MyDatePicker1", () => () => null);
jest.mock("./common/CustomSelect", () => () => null);
jest.mock("./common/MyInput", () => () => null);
jest.mock("../services/issuesApi", () => ({ createIssue: jest.fn(), createActivity: jest.fn(), uploadIssueAttachment: jest.fn() }));
jest.mock("../hooks/useIssueLookups", () => ({
  useIssueDropdownLookups: () => ({
    issueTypeOptions: [],
    originOptions: [],
    issueSourceOptions: [],
    priorityOptions: [],
    complaintTypeOptions: [],
    criteriaLetterStatusOptions: [],
    legislationOptions: [],
    caseTypeOptions: [],
  }),
  useIssueStatusOptions: () => ({ options: [], loading: false }),
}));
jest.mock("../hooks/useTeamUsers", () => ({ useTeamUserOptions: () => ({ options: [], loading: false }) }));

const IMPL = process.env.UPLOAD_IMPL === "antd" ? "antd" : "kit";
const flush = (ms = 0) => act(() => new Promise((r) => setTimeout(r, ms)));
const fileOf = (name, type) => new File(["x"], name, { type });
const choose = async (input, files) => {
  await act(async () => {
    fireEvent.change(input, { target: { files } });
  });
  await flush();
};
const expectImpl = (root) => {
  expect(root.querySelector(IMPL === "antd" ? ".ant-upload-wrapper" : ".ps-upload-wrapper")).not.toBeNull();
};

beforeAll(() => {
  window.matchMedia =
    window.matchMedia ||
    ((query) => ({
      matches: false,
      media: query,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent: () => false,
    }));
});

beforeEach(() => {
  process.env.REACT_APP_POLICY_SERVICE_URL = "https://policy.example.test/api";
  localStorage.setItem("token", "test-token-not-real");
  jest.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe(`tenant branding upload on ${IMPL}`, () => {
  test("a chosen image is posted with its asset type; the url reaches onChange", async () => {
    axios.post.mockResolvedValue({ data: { data: { url: "https://cdn.example.test/logo.png" } } });
    const onChange = jest.fn();
    const { container } = render(
      <TenantBrandingAssetUpload label="Logo" assetType="logo" tenantId="T1" value="" onChange={onChange} />,
    );
    expectImpl(container);
    const input = container.querySelector('input[type="file"]');
    expect(input.disabled).toBe(false);
    expect(input.getAttribute("accept")).toBe("image/png,image/jpeg,image/jpg,image/webp,image/svg+xml,image/gif");
    const f = fileOf("logo.png", "image/png");
    await choose(input, [f]);
    await flush();
    expect(axios.post).toHaveBeenCalledTimes(1);
    const [url, body, config] = axios.post.mock.calls[0];
    expect(url).toBe("https://policy.example.test/api/tenants/T1/branding/assets");
    expect([...body.keys()]).toEqual(["file", "assetType"]);
    expect(body.get("file").name).toBe("logo.png");
    expect(body.get("assetType")).toBe("logo");
    expect(config).toEqual({ headers: { Authorization: "Bearer test-token-not-real", "Content-Type": "multipart/form-data" } });
    expect(onChange).toHaveBeenCalledWith("https://cdn.example.test/logo.png");
    expect(message.success).toHaveBeenCalledWith("Logo uploaded");
    // showUploadList={false}: nothing listed
    expect(container.textContent).not.toContain("logo.png");
  });

  test("without a saved tenant the chooser is disabled", () => {
    const { container } = render(<TenantBrandingAssetUpload label="Logo" assetType="logo" tenantId="" value="" onChange={jest.fn()} />);
    expect(container.querySelector('input[type="file"]').disabled).toBe(true);
    expect(screen.getByText("Save tenant to enable upload")).toBeTruthy();
  });

  test("a failed upload shows the server's message and changes nothing", async () => {
    axios.post.mockRejectedValue({ response: { data: { error: { message: "Too large" } } } });
    const onChange = jest.fn();
    const { container } = render(<TenantBrandingAssetUpload label="Logo" assetType="logo" tenantId="T1" value="" onChange={onChange} />);
    await choose(container.querySelector('input[type="file"]'), [fileOf("big.png", "image/png")]);
    await flush();
    expect(message.error).toHaveBeenCalledWith("Too large");
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe(`Create issue attachments on ${IMPL}`, () => {
  test("allowed files are queued as the chosen File objects; others are refused; a queued file can be removed", async () => {
    render(<CreateCasesDrawer open onClose={jest.fn()} />);
    const drawer = screen.getByTestId("drawer");
    expectImpl(drawer);
    const zone = drawer.querySelector(".case-upload-dragger");
    expect(zone).not.toBeNull();
    const input = zone.querySelector('input[type="file"]');
    expect(input.multiple).toBe(true);
    expect(input.disabled).toBe(false);
    const pdf = fileOf("letter.pdf", "application/pdf");
    const exe = fileOf("tool.exe", "application/x-msdownload");
    const png = fileOf("photo.png", "image/png");
    await choose(input, [pdf, exe, png]);
    expect(message.error).toHaveBeenCalledWith("tool.exe: only PDF, JPEG, PNG, or WEBP files are allowed");
    expect(screen.getByText("letter.pdf")).toBeTruthy();
    expect(screen.getByText("photo.png")).toBeTruthy();
    expect(screen.queryByText("tool.exe")).toBeNull();
    // the Upload's own list is off (showUploadList={false}): each name once, in the drawer's list
    expect(screen.getAllByText("letter.pdf")).toHaveLength(1);

    // drop: the same rules
    await act(async () => {
      fireEvent.drop(zone.querySelector(".upload-hint"), {
        dataTransfer: { files: [fileOf("scan.webp", "image/webp"), fileOf("notes.txt", "text/plain")], items: [] },
      });
    });
    await flush();
    expect(screen.getByText("scan.webp")).toBeTruthy();
    expect(message.error).toHaveBeenCalledWith("notes.txt: only PDF, JPEG, PNG, or WEBP files are allowed");
    expect(screen.queryByText("notes.txt")).toBeNull();

    // the drawer's own remove button (the row's delete icon) takes a queued file out
    const row = screen.getByText("photo.png").closest("div");
    await act(async () => {
      fireEvent.click(row.querySelector("button"));
    });
    expect(screen.queryByText("photo.png")).toBeNull();
    expect(screen.getByText("letter.pdf")).toBeTruthy();
  });
});
