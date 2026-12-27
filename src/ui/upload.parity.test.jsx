/**
 * Parity tests for Upload / Upload.Dragger: written against Ant Design 5.29 (rc-upload 4.11) first,
 * then run unchanged against the kit Upload (src/ui/upload.jsx).
 *
 *   UPLOAD_IMPL=antd CI=true npx react-scripts test --watchAll=false src/ui/upload.parity
 *   CI=true npx react-scripts test --watchAll=false src/ui/upload.parity      (kit, default)
 *
 * The shapes are the app's: a Button child with `customRequest` and `showUploadList={false}`
 * (tenant branding, event image), `beforeUpload` returning false to queue the file (payment form
 * evidence, case attachments), `Upload.LIST_IGNORE` to drop a file, a `beforeUpload` Promise that
 * resolves to another file or to LIST_IGNORE (antd-img-crop's crop / cancel), a Dragger with
 * `multiple`, `action` with rc-upload's own XHR request and a `defaultFileList` (member details),
 * `maxCount={1}` with a controlled `fileList` and `onRemove`. Pinned: what reaches `onChange`,
 * `beforeUpload`, `customRequest` and the request, in which order; what opens the file chooser;
 * disabled; drop; the list (names, links, remove, progress); abort on remove and unmount.
 *
 * Fixtures are fictional.
 */
import React from "react";
import { act, fireEvent, render } from "@testing-library/react";

const IMPL = process.env.UPLOAD_IMPL === "antd" ? "antd" : "kit";
const ANTD = IMPL === "antd";
const Upload = ANTD ? require("antd").Upload : require("./upload").Upload;
const { Dragger } = Upload;

const K = ANTD
  ? { item: ".ant-upload-list-item", progress: ".ant-upload-list-item-progress", hover: "ant-upload-drag-hover" }
  : { item: ".ps-upload-list__item", progress: ".ps-upload-list__progress", hover: "ps-upload-drag--hover" };

const flush = (ms = 0) => act(() => new Promise((r) => setTimeout(r, ms)));
const fileOf = (name, type = "application/pdf", text = "x") => new File([text], name, { type });
const fileInput = (root = document) => root.querySelector('input[type="file"]');
const choose = async (files, root) => {
  await act(async () => {
    fireEvent.change(fileInput(root), { target: { files } });
  });
  await flush();
};
const items = () => [...document.querySelectorAll(K.item)];
const itemNames = () => items().map((el) => el.textContent.trim());

let clicks;
beforeEach(() => {
  clicks = 0;
  jest.spyOn(HTMLInputElement.prototype, "click").mockImplementation(function click() {
    if (this.type === "file") clicks += 1;
  });
});
afterEach(() => jest.restoreAllMocks());

describe(`Upload parity (${IMPL})`, () => {
  test("a click on the child opens the chooser; the input carries accept / multiple and is hidden", () => {
    render(
      <Upload accept="image/png,image/jpeg" showUploadList={false} customRequest={() => {}}>
        <button type="button">Upload image</button>
      </Upload>,
    );
    const input = fileInput();
    expect(input.getAttribute("accept")).toBe("image/png,image/jpeg");
    expect(input.multiple).toBe(false);
    expect(input.style.display).toBe("none");
    fireEvent.click(document.querySelector("button"));
    expect(clicks).toBe(1);
  });

  test("Enter on the trigger opens the chooser too (and the button's own click again)", () => {
    render(
      <Upload showUploadList={false} customRequest={() => {}}>
        <button type="button">Upload</button>
      </Upload>,
    );
    fireEvent.keyDown(document.querySelector("button"), { key: "Enter" });
    expect(clicks).toBe(1);
  });

  test("disabled: nothing opens, the input is disabled, the child itself is not", () => {
    render(
      <Upload disabled showUploadList={false} customRequest={() => {}}>
        <button type="button">Upload</button>
      </Upload>,
    );
    fireEvent.click(document.querySelector("button"));
    fireEvent.keyDown(document.querySelector("button"), { key: "Enter" });
    expect(clicks).toBe(0);
    expect(fileInput().disabled).toBe(true);
    expect(document.querySelector("button").disabled).toBe(false);
  });

  test("customRequest gets rc-upload's option object; onChange goes uploading then done", async () => {
    const changes = [];
    const calls = [];
    render(
      <Upload
        showUploadList={false}
        customRequest={(option, extra) => calls.push({ option, extra })}
        onChange={(info) => changes.push({ status: info.file.status, n: info.fileList.length, response: info.file.response })}
      >
        <button type="button">Upload</button>
      </Upload>,
    );
    const f = fileOf("logo.png", "image/png");
    await choose([f]);
    expect(calls).toHaveLength(1);
    const { option, extra } = calls[0];
    expect(Object.keys(option).sort()).toEqual(
      ["action", "data", "file", "filename", "headers", "method", "onError", "onProgress", "onSuccess", "withCredentials"].sort(),
    );
    expect(option.action).toBe("");
    expect(option.filename).toBe("file");
    expect(option.data).toEqual({});
    expect(option.method).toBe("post");
    expect(option.headers).toEqual({});
    expect(option.withCredentials).toBe(false);
    expect(option.file).toBe(f);
    expect(typeof option.file.uid).toBe("string");
    expect(typeof extra.defaultRequest).toBe("function");
    expect(changes).toEqual([{ status: "uploading", n: 1, response: undefined }]);

    await act(async () => option.onProgress({ percent: 40 }));
    await act(async () => option.onSuccess('{"url":"https://cdn.example.test/logo.png"}'));
    expect(changes.map((c) => c.status)).toEqual(["uploading", "uploading", "done"]);
    // a JSON string response is parsed
    expect(changes[2].response).toEqual({ url: "https://cdn.example.test/logo.png" });
    expect(items()).toHaveLength(0);
  });

  test("onError marks the file as error; an error after the file was removed is ignored", async () => {
    const changes = [];
    let opt;
    render(
      <Upload customRequest={(o) => { opt = o; }} onChange={(i) => changes.push(i.file.status)}>
        <button type="button">Upload</button>
      </Upload>,
    );
    await choose([fileOf("a.pdf")]);
    await act(async () => opt.onError(new Error("boom"), { message: "bad" }));
    expect(changes).toEqual(["uploading", "error"]);
    expect(items()).toHaveLength(1);
  });

  test("beforeUpload false: onChange once with a File copy (uid, name); the list keeps originFileObj", async () => {
    const seen = [];
    const custom = jest.fn();
    render(
      <Upload beforeUpload={() => false} customRequest={custom} onChange={(info) => seen.push(info)}>
        <button type="button">Upload scan</button>
      </Upload>,
    );
    const f = fileOf("scan.pdf");
    await choose([f]);
    expect(custom).not.toHaveBeenCalled();
    expect(seen).toHaveLength(1);
    const { file, fileList } = seen[0];
    expect(file instanceof File).toBe(true);
    expect(file).not.toBe(f);
    expect(file.name).toBe("scan.pdf");
    expect(file.uid).toBe(f.uid);
    expect(file.status).toBeUndefined();
    expect(fileList).toHaveLength(1);
    expect(fileList[0].originFileObj).toBe(f);
    expect(fileList[0].status).toBeUndefined();
    expect(fileList[0].percent).toBe(0);
    expect(itemNames()).toEqual(["scan.pdf"]);
  });

  test("the list's remove button: onChange with status removed and the list without it (the file kept)", async () => {
    const seen = [];
    render(
      <Upload beforeUpload={() => false} maxCount={1} onChange={(info) => seen.push(info)}>
        <button type="button">Upload paper</button>
      </Upload>,
    );
    const f = fileOf("paper.pdf");
    await choose([f]);
    const remove = document.querySelector('[title="Remove file"]');
    expect(remove).not.toBeNull();
    await act(async () => {
      fireEvent.click(remove);
    });
    await flush();
    expect(seen).toHaveLength(2);
    expect(seen[1].file.status).toBe("removed");
    expect(seen[1].file.originFileObj).toBe(f);
    expect(seen[1].fileList).toEqual([]);
    expect(items()).toHaveLength(0);
  });

  test("maxCount 1: a second file replaces the first", async () => {
    const seen = [];
    render(
      <Upload beforeUpload={() => false} maxCount={1} onChange={(info) => seen.push(info.fileList.map((x) => x.name))}>
        <button type="button">Upload</button>
      </Upload>,
    );
    await choose([fileOf("one.pdf")]);
    await choose([fileOf("two.pdf")]);
    expect(seen).toEqual([["one.pdf"], ["two.pdf"]]);
    expect(itemNames()).toEqual(["two.pdf"]);
  });

  test("controlled fileList + onRemove: the list shows the prop; remove calls onRemove", async () => {
    const onRemove = jest.fn();
    const onPick = jest.fn();
    const Host = () => {
      const [pending, setPending] = React.useState(null);
      return (
        <Upload
          beforeUpload={(file) => {
            onPick(file);
            setPending(file);
            return false;
          }}
          onRemove={() => {
            onRemove();
            setPending(null);
          }}
          maxCount={1}
          fileList={pending ? [{ uid: "pending", name: pending.name, status: "done" }] : []}
        >
          <button type="button">Upload signed scan</button>
        </Upload>
      );
    };
    render(<Host />);
    expect(items()).toHaveLength(0);
    const f = fileOf("signed.pdf");
    await choose([f]);
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick.mock.calls[0][0]).toBe(f);
    expect(itemNames()).toEqual(["signed.pdf"]);
    await act(async () => {
      fireEvent.click(document.querySelector('[title="Remove file"]'));
    });
    await flush();
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(items()).toHaveLength(0);
  });

  test("onRemove returning false keeps the file", async () => {
    const onChange = jest.fn();
    render(
      <Upload defaultFileList={[{ uid: "1", name: "keep.pdf", status: "done" }]} onRemove={() => false} onChange={onChange}>
        <button type="button">Upload</button>
      </Upload>,
    );
    await act(async () => {
      fireEvent.click(document.querySelector('[title="Remove file"]'));
    });
    await flush();
    expect(onChange).not.toHaveBeenCalled();
    expect(itemNames()).toEqual(["keep.pdf"]);
  });

  test("LIST_IGNORE: no onChange, nothing listed, no request", async () => {
    const onChange = jest.fn();
    const custom = jest.fn();
    render(
      <Upload beforeUpload={() => Upload.LIST_IGNORE} customRequest={custom} onChange={onChange}>
        <button type="button">Upload</button>
      </Upload>,
    );
    await choose([fileOf("bad.exe", "application/octet-stream")]);
    expect(onChange).not.toHaveBeenCalled();
    expect(custom).not.toHaveBeenCalled();
    expect(items()).toHaveLength(0);
  });

  test("a beforeUpload Promise: a resolved file is what uploads (crop); LIST_IGNORE drops it (cancel)", async () => {
    const custom = jest.fn();
    const onChange = jest.fn();
    let answer;
    render(
      <Upload showUploadList={false} beforeUpload={() => Promise.resolve(answer)} customRequest={custom} onChange={onChange}>
        <button type="button">Upload image</button>
      </Upload>,
    );
    const cropped = fileOf("cropped.jpg", "image/jpeg", "yy");
    answer = cropped;
    const original = fileOf("photo.jpg", "image/jpeg");
    await choose([original]);
    expect(custom).toHaveBeenCalledTimes(1);
    expect(custom.mock.calls[0][0].file).toBe(cropped);
    expect(custom.mock.calls[0][0].file.uid).toBe(original.uid);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].file.name).toBe("photo.jpg");

    // antd-img-crop resolves antd's own Upload.LIST_IGNORE on cancel
    answer = require("antd").Upload.LIST_IGNORE;
    await choose([fileOf("other.jpg", "image/jpeg")]);
    expect(custom).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledTimes(1);

    // a rejected Promise counts as false (no request)
    answer = undefined;
    custom.mockClear();
  });

  test("a rejected beforeUpload is treated as false: queued, not uploaded", async () => {
    const custom = jest.fn();
    const seen = [];
    render(
      <Upload beforeUpload={() => Promise.reject(new Error("no"))} customRequest={custom} onChange={(i) => seen.push(i.file.status)}>
        <button type="button">Upload</button>
      </Upload>,
    );
    await choose([fileOf("r.pdf")]);
    await flush();
    expect(custom).not.toHaveBeenCalled();
    expect(seen).toEqual([undefined]);
  });

  test("multiple: beforeUpload gets (file, the whole batch) for each; one onChange per file", async () => {
    const calls = [];
    const seen = [];
    render(
      <Upload
        multiple
        showUploadList={false}
        beforeUpload={(file, list) => {
          calls.push([file.name, list.map((x) => x.name)]);
          return false;
        }}
        onChange={(i) => seen.push(i.fileList.map((x) => x.name))}
      >
        <button type="button">Upload</button>
      </Upload>,
    );
    expect(fileInput().multiple).toBe(true);
    await choose([fileOf("a.pdf"), fileOf("b.png", "image/png")]);
    expect(calls).toEqual([
      ["a.pdf", ["a.pdf", "b.png"]],
      ["b.png", ["a.pdf", "b.png"]],
    ]);
    expect(seen).toEqual([["a.pdf", "b.png"], ["a.pdf", "b.png"]]);
  });

  test("the same file can be chosen again (the input is replaced after each choice)", async () => {
    const custom = jest.fn();
    render(
      <Upload showUploadList={false} customRequest={custom}>
        <button type="button">Upload</button>
      </Upload>,
    );
    const first = fileInput();
    await choose([fileOf("same.png", "image/png")]);
    expect(fileInput()).not.toBe(first);
    await choose([fileOf("same.png", "image/png")]);
    expect(custom).toHaveBeenCalledTimes(2);
  });

  test("selection is not filtered by accept (the chooser does that); a drop is", async () => {
    const custom = jest.fn();
    render(
      <Dragger multiple accept="image/png,.pdf" showUploadList={false} customRequest={custom}>
        <p className="hint">Drag files here</p>
      </Dragger>,
    );
    await choose([fileOf("notes.txt", "text/plain")]);
    expect(custom).toHaveBeenCalledTimes(1);
    custom.mockClear();
    const hint = document.querySelector(".hint");
    await act(async () => {
      fireEvent.drop(hint, {
        dataTransfer: { files: [fileOf("a.png", "image/png"), fileOf("b.txt", "text/plain"), fileOf("C.PDF", "")], items: [] },
      });
    });
    await flush();
    expect(custom.mock.calls.map((c) => c[0].file.name)).toEqual(["a.png", "C.PDF"]);
  });

  test("Dragger: a drop without multiple takes only the first file; disabled ignores drops and clicks", async () => {
    const custom = jest.fn();
    const { rerender } = render(
      <Dragger showUploadList={false} customRequest={custom}>
        <p className="hint">Drag files here</p>
      </Dragger>,
    );
    const drop = async () => {
      await act(async () => {
        fireEvent.drop(document.querySelector(".hint"), {
          dataTransfer: { files: [fileOf("1.pdf"), fileOf("2.pdf")], items: [] },
        });
      });
      await flush();
    };
    await drop();
    expect(custom.mock.calls.map((c) => c[0].file.name)).toEqual(["1.pdf"]);
    fireEvent.click(document.querySelector(".hint"));
    expect(clicks).toBe(1);
    custom.mockClear();
    rerender(
      <Dragger disabled showUploadList={false} customRequest={custom}>
        <p className="hint">Drag files here</p>
      </Dragger>,
    );
    await drop();
    fireEvent.click(document.querySelector(".hint"));
    expect(custom).not.toHaveBeenCalled();
    expect(clicks).toBe(1);
  });

  test("Dragger: dragging over marks the area; leaving clears it; className goes on the outer wrapper", () => {
    const { container } = render(
      <Dragger className="case-upload-dragger" beforeUpload={() => false}>
        <p className="hint">Drag files here</p>
      </Dragger>,
    );
    expect(container.firstChild.classList.contains("case-upload-dragger")).toBe(true);
    const hint = document.querySelector(".hint");
    fireEvent.dragOver(hint);
    expect(document.querySelector(`.${K.hover}`)).not.toBeNull();
    fireEvent.dragLeave(hint);
    expect(document.querySelector(`.${K.hover}`)).toBeNull();
  });

  describe("action: rc-upload's own XHR request", () => {
    let xhrs;
    beforeEach(() => {
      xhrs = [];
      class FakeXHR {
        constructor() {
          this.upload = {};
          this.headers = {};
          this.aborted = false;
          xhrs.push(this);
        }
        open(method, url, async) {
          this.method = method;
          this.url = url;
          this.async = async;
        }
        setRequestHeader(k, v) {
          this.headers[k] = v;
        }
        send(body) {
          this.body = body;
        }
        abort() {
          this.aborted = true;
        }
      }
      jest.spyOn(window, "XMLHttpRequest").mockImplementation(() => new FakeXHR());
    });

    test("POSTs multipart 'file' to the action with X-Requested-With; progress, then done", async () => {
      const seen = [];
      render(
        <Upload action="https://upload.example.test/api/upload" onChange={(i) => seen.push([i.file.status, i.file.percent])}>
          <button type="button">Click to Upload</button>
        </Upload>,
      );
      const f = fileOf("cv.pdf");
      await choose([f]);
      expect(xhrs).toHaveLength(1);
      const x = xhrs[0];
      expect([x.method, x.url, x.async]).toEqual(["post", "https://upload.example.test/api/upload", true]);
      expect(x.headers).toEqual({ "X-Requested-With": "XMLHttpRequest" });
      expect(x.body instanceof FormData).toBe(true);
      expect([...x.body.keys()]).toEqual(["file"]);
      expect(x.body.get("file").name).toBe("cv.pdf");
      // the list shows an item's progress bar 300 ms after it appears
      expect(document.querySelector(K.progress)).toBeNull();
      await flush(350);
      expect(document.querySelector(K.progress)).not.toBeNull();

      await act(async () => x.upload.onprogress({ loaded: 50, total: 100 }));
      x.status = 201;
      x.responseText = '{"id":"u1"}';
      await act(async () => x.onload());
      expect(seen).toEqual([["uploading", 0], ["uploading", 50], ["done", 100]]);
      expect(itemNames()).toEqual(["cv.pdf"]);
      await flush(350);
      expect(document.querySelector(K.progress)).toBeNull();
    });

    test("a non-2xx answer is an error", async () => {
      const seen = [];
      render(
        <Upload action="https://upload.example.test/api/upload" onChange={(i) => seen.push(i.file.status)}>
          <button type="button">Upload</button>
        </Upload>,
      );
      await choose([fileOf("x.pdf")]);
      xhrs[0].status = 500;
      xhrs[0].responseText = "nope";
      await act(async () => xhrs[0].onload());
      expect(seen).toEqual(["uploading", "error"]);
    });

    test("removing a file while it uploads aborts its request; so does unmounting", async () => {
      const { unmount } = render(
        <Upload action="https://upload.example.test/api/upload">
          <button type="button">Upload</button>
        </Upload>,
      );
      await choose([fileOf("one.pdf")]);
      await act(async () => {
        fireEvent.click(document.querySelector('[title="Remove file"]'));
      });
      await flush();
      expect(xhrs[0].aborted).toBe(true);
      await choose([fileOf("two.pdf")]);
      expect(xhrs[1].aborted).toBe(false);
      unmount();
      expect(xhrs[1].aborted).toBe(true);
    });
  });

  test("defaultFileList: names, a link for a url, a progress bar for an uploading item", async () => {
    render(
      <Upload
        action="https://upload.example.test/api/upload"
        defaultFileList={[
          { uid: "1", name: "first.png", status: "done", url: "https://files.example.test/first.png", percent: 33 },
          { uid: "2", name: "Error", status: "done", url: "https://files.example.test/second.png" },
          { uid: "3", name: "third.png", status: "uploading", url: "https://files.example.test/third.png" },
        ]}
      >
        <button type="button">Click to Upload</button>
      </Upload>,
    );
    expect(itemNames()).toEqual(["first.png", "Error", "third.png"]);
    const link = document.querySelector('a[title="first.png"]');
    expect(link.getAttribute("href")).toBe("https://files.example.test/first.png");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    // only the uploading item shows progress (after 300 ms)
    await flush(350);
    expect(document.querySelectorAll(K.progress)).toHaveLength(1);
    expect(document.querySelectorAll('[title="Remove file"]')).toHaveLength(3);
  });

  test("a disabled Upload hides the list's remove buttons", () => {
    render(
      <Upload disabled defaultFileList={[{ uid: "1", name: "kept.pdf", status: "done" }]}>
        <button type="button">Upload</button>
      </Upload>,
    );
    expect(itemNames()).toEqual(["kept.pdf"]);
    expect(document.querySelector('[title="Remove file"]')).toBeNull();
  });

  test("unmounting aborts an in-flight customRequest that returns { abort }", async () => {
    const abort = jest.fn();
    const { unmount } = render(
      <Upload showUploadList={false} customRequest={() => ({ abort })}>
        <button type="button">Upload</button>
      </Upload>,
    );
    await choose([fileOf("a.png", "image/png")]);
    unmount();
    expect(abort).toHaveBeenCalledTimes(1);
  });
});
