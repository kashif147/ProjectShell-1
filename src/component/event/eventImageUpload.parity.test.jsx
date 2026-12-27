/**
 * Phase 3g-2: the event image upload (CreateEventDrawer's markup: antd-img-crop around an Upload with
 * `accept`, `showUploadList={false}`, `customRequest`, `disabled`), once on antd's Upload
 * (UPLOAD_IMPL=antd) and once on the kit. Real antd-img-crop; jsdom has no canvas, so the 2D context
 * and `toBlob` are stubbed (the crop's pixels are not what is pinned here). Pinned:
 * - choosing an image opens the "Edit image" crop dialog and sends nothing yet;
 * - OK: customRequest gets one file, the cropped one (a new File, same name and type, the chosen
 *   file's uid), with rc-upload's option keys; the original is not sent;
 * - Cancel: the dialog closes, nothing is sent and nothing is listed; the same file can be chosen
 *   again and opens the dialog again;
 * - a non-image is still offered to the crop (antd-img-crop does not filter; the chooser's `accept`
 *   does);
 * - disabled: no dialog, no request.
 * Fixtures are fictional.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import ImgCrop from "antd-img-crop";

// antd-img-crop's CommonJS build requires antd's ES modules (and uses each result as the
// component), which Jest does not transform: give it the default export of antd's CommonJS build of
// the same component (the app's webpack build uses antd-img-crop's ES build)
jest.mock("antd/es/modal", () => jest.requireActual("antd/lib/modal").default);
jest.mock("antd/es/upload", () => jest.requireActual("antd/lib/upload").default);
jest.mock("antd/es/button", () => jest.requireActual("antd/lib/button").default);
jest.mock("antd/es/slider", () => jest.requireActual("antd/lib/slider").default);
// the same for react-easy-crop (its CommonJS module keeps the component on `default`)
jest.mock("react-easy-crop", () => jest.requireActual("react-easy-crop").default);

const IMPL = process.env.UPLOAD_IMPL === "antd" ? "antd" : "kit";
const { Upload } = IMPL === "antd" ? require("antd") : require("../../ui/upload");

const ACCEPT = "image/png,image/jpeg,image/jpg,image/webp,image/gif";
const flush = (ms = 0) => act(() => new Promise((r) => setTimeout(r, ms)));

function EventImage({ customRequest, disabled = false }) {
  return (
    <ImgCrop rotationSlider aspect={16 / 9} quality={0.9}>
      <Upload accept={ACCEPT} showUploadList={false} customRequest={customRequest} disabled={disabled}>
        <button type="button">Upload Image</button>
      </Upload>
    </ImgCrop>
  );
}

const fileInput = () => document.querySelector('input[type="file"]');
const choose = async (file) => {
  await act(async () => {
    fireEvent.change(fileInput(), { target: { files: [file] } });
  });
  // FileReader, then the dialog's 10 ms image delay
  await flush(50);
};
const dialog = () => document.querySelector(".img-crop-modal .ant-modal-content");
const press = async (label) => {
  const b = [...dialog().querySelectorAll("button")].find((x) => x.textContent.trim() === label);
  await act(async () => {
    fireEvent.click(b);
  });
  await flush(50);
};

beforeAll(() => {
  window.matchMedia =
    window.matchMedia ||
    ((query) => ({ matches: false, media: query, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false }));
});

beforeEach(() => {
  jest.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ data: new Uint8ClampedArray(4) })) });
  jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => ctx);
  jest.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb, type) => cb(new Blob(["cropped"], { type })));
});
afterEach(() => jest.restoreAllMocks());

describe(`event image upload on ${IMPL}`, () => {
  test("an image opens the crop dialog; OK sends only the cropped file, with the chosen file's uid", async () => {
    const customRequest = jest.fn();
    render(<EventImage customRequest={customRequest} />);
    expect(document.querySelector(IMPL === "antd" ? ".ant-upload-wrapper" : ".ps-upload-wrapper")).not.toBeNull();
    expect(fileInput().getAttribute("accept")).toBe(ACCEPT);
    const original = new File(["original image"], "poster.png", { type: "image/png" });
    await choose(original);
    expect(dialog()).not.toBeNull();
    expect(screen.getByText("Edit image")).toBeTruthy();
    expect(customRequest).not.toHaveBeenCalled();

    await press("OK");
    expect(customRequest).toHaveBeenCalledTimes(1);
    const [option, extra] = customRequest.mock.calls[0];
    expect(Object.keys(option).sort()).toEqual(
      ["action", "data", "file", "filename", "headers", "method", "onError", "onProgress", "onSuccess", "withCredentials"].sort(),
    );
    expect(typeof extra.defaultRequest).toBe("function");
    expect(option.file).toBeInstanceOf(File);
    expect(option.file).not.toBe(original);
    expect([option.file.name, option.file.type, option.file.uid]).toEqual(["poster.png", "image/png", original.uid]);
    const content = await new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.readAsText(option.file);
    });
    expect(content).toBe("cropped");
    expect(dialog()).toBeNull();
    // showUploadList={false}: nothing listed
    expect(document.body.textContent).not.toContain("poster.png");
  });

  test("Cancel sends nothing; the same file opens the dialog again", async () => {
    const customRequest = jest.fn();
    render(<EventImage customRequest={customRequest} />);
    const f = new File(["image"], "poster.png", { type: "image/png" });
    await choose(f);
    await press("Cancel");
    await flush(50);
    expect(dialog()).toBeNull();
    expect(customRequest).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain("poster.png");
    await choose(f);
    expect(dialog()).not.toBeNull();
    await press("Cancel");
    expect(customRequest).not.toHaveBeenCalled();
  });

  test("a non-image is offered to the crop too (only the chooser's accept filters)", async () => {
    const customRequest = jest.fn();
    render(<EventImage customRequest={customRequest} />);
    await choose(new File(["%PDF"], "brochure.pdf", { type: "application/pdf" }));
    expect(dialog()).not.toBeNull();
    await press("Cancel");
    expect(customRequest).not.toHaveBeenCalled();
  });

  test("disabled: no dialog and no request", async () => {
    const customRequest = jest.fn();
    render(<EventImage customRequest={customRequest} disabled />);
    expect(fileInput().disabled).toBe(true);
    await act(async () => {
      fireEvent.click(screen.getByText("Upload Image"));
    });
    expect(HTMLInputElement.prototype.click).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
    expect(customRequest).not.toHaveBeenCalled();
  });
});
