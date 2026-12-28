/**
 * Upload and Upload.Dragger with Ant Design 5's API (Phase 3g), drawn to the Refined standard
 * (Inter, 6px rows in the file list, a dashed drop area on surface-2 that takes the brand colour
 * on hover or while a file is dragged over it). Styles: src/ui/styles/upload.css (plain classes,
 * so it works outside `.ps-ui`).
 *
 * Kept from antd 5.29 (components/upload) and rc-upload 4.11, pinned by upload.parity.test.jsx:
 * - The child (usually a Button) opens the hidden file input on click, and on Enter; the input is
 *   replaced after each choice so the same file can be chosen again. A click on a button child
 *   blurs it (as rc-upload). Disabled (the prop, else the kit's disabled context): no click, key or
 *   drop handling, the input is disabled, the child is left as it is, the list has no remove button.
 * - Each chosen or dropped file gets a uid, then `beforeUpload(file, batch)`: false or a rejected
 *   Promise queues it without a request (onChange gets a File copy with the uid, the list item keeps
 *   `originFileObj`); `Upload.LIST_IGNORE` (also antd's own, which antd-img-crop resolves when the
 *   crop is cancelled) drops it; a File / Blob (or a Promise of one) is what gets uploaded, under
 *   the original uid.
 * - The request is `customRequest(option, { defaultRequest })` with rc-upload's option object
 *   ({ action, filename: name ("file"), data ({}), file, headers ({}), withCredentials (false),
 *   method ("post"), onProgress, onSuccess, onError }), else rc-upload's XHR: multipart `name`
 *   field, X-Requested-With, 2xx is success, the body parsed as JSON when it can be. Whatever the
 *   request returns with an `abort()` is aborted when its file is removed or the Upload unmounts.
 * - onChange({ file, fileList, event? }): "uploading" when a request starts, then "uploading" with
 *   `percent` on progress, "done" (percent 100, response, xhr) or "error"; "removed" from the list's
 *   remove button after `onRemove` (false, or a Promise of false, keeps the file). Answers for a
 *   file no longer in the list are ignored. `maxCount` 1 keeps the newest file; a larger maxCount
 *   keeps the first n and skips onChange for a file that did not fit.
 * - fileList controlled when given (missing uids filled in), else from defaultFileList.
 * - The chooser is not filtered by `accept` (the browser does that); a drop is, and a drop without
 *   `multiple` takes only the first file.
 * - Dragger: `type="drag"`, `height` into the style; className on the outer wrapper.
 * - File list (listType "text"): an icon, the name (a new-tab link when the file has a url), a
 *   "Remove file" button, a progress bar under an uploading item 300 ms after it appears; an
 *   error item shows its message as a tooltip (title).
 * Not implemented (no call site): listType picture / picture-card, previews, download, directory,
 * pastable, itemRender, iconRender.
 */
import React from "react";
import { flushSync } from "react-dom";
import { DisabledContext } from "./form-context";
import { LoaderCircle, Paperclip, Trash2 } from "lucide-react";
import "./styles/upload.css";

const cx = (...a) => a.flat().filter(Boolean).join(" ");

export const LIST_IGNORE = `__LIST_IGNORE_${Date.now()}__`;
// antd's Upload.LIST_IGNORE has the same shape (antd-img-crop resolves it on cancel)
const isListIgnore = (v) => v === LIST_IGNORE || (typeof v === "string" && /^__LIST_IGNORE_\d+__$/.test(v));

const NOW = Date.now();
let uidIndex = 0;
const getUid = () => `ps-upload-${NOW}-${++uidIndex}`;

// rc-upload's attr-accept
function attrAccept(file, accept) {
  if (!file || !accept) return true;
  const list = Array.isArray(accept) ? accept : accept.split(",");
  const fileName = file.name || "";
  const mimeType = file.type || "";
  const baseMimeType = mimeType.replace(/\/.*$/, "");
  return list.some((type) => {
    const validType = type.trim();
    if (/^\*(\/\*)?$/.test(type)) return true;
    if (validType.charAt(0) === ".") {
      const lowerName = fileName.toLowerCase();
      const lowerType = validType.toLowerCase();
      const affixes = lowerType === ".jpg" || lowerType === ".jpeg" ? [".jpg", ".jpeg"] : [lowerType];
      return affixes.some((affix) => lowerName.endsWith(affix));
    }
    if (/\/\*$/.test(validType)) return baseMimeType === validType.replace(/\/.*$/, "");
    if (mimeType === validType) return true;
    if (/^\w+$/.test(validType)) return true;
    return false;
  });
}

// rc-upload's request
function getBody(xhr) {
  const text = xhr.responseText || xhr.response;
  if (!text) return text;
  try {
    return JSON.parse(text);
  } catch (e) {
    return text;
  }
}

export function defaultRequest(option) {
  const xhr = new XMLHttpRequest();
  if (option.onProgress && xhr.upload) {
    xhr.upload.onprogress = (e) => {
      if (e.total > 0) e.percent = (e.loaded / e.total) * 100;
      option.onProgress(e);
    };
  }
  const formData = new FormData();
  if (option.data) {
    Object.keys(option.data).forEach((key) => {
      const value = option.data[key];
      if (Array.isArray(value)) {
        value.forEach((item) => formData.append(`${key}[]`, item));
        return;
      }
      formData.append(key, value);
    });
  }
  if (option.file instanceof Blob) formData.append(option.filename, option.file, option.file.name);
  else formData.append(option.filename, option.file);
  xhr.onerror = (e) => option.onError(e);
  xhr.onload = () => {
    if (xhr.status < 200 || xhr.status >= 300) {
      const err = new Error(`cannot ${option.method} ${option.action} ${xhr.status}'`);
      err.status = xhr.status;
      err.method = option.method;
      err.url = option.action;
      return option.onError(err, getBody(xhr));
    }
    return option.onSuccess(getBody(xhr), xhr);
  };
  xhr.open(option.method, option.action, true);
  if (option.withCredentials && "withCredentials" in xhr) xhr.withCredentials = true;
  const headers = option.headers || {};
  if (headers["X-Requested-With"] !== null) xhr.setRequestHeader("X-Requested-With", "XMLHttpRequest");
  Object.keys(headers).forEach((h) => {
    if (headers[h] !== null) xhr.setRequestHeader(h, headers[h]);
  });
  xhr.send(formData);
  return {
    abort() {
      xhr.abort();
    },
  };
}

// antd's upload utils
function file2Obj(file) {
  return {
    ...file,
    lastModified: file.lastModified,
    lastModifiedDate: file.lastModifiedDate,
    name: file.name,
    size: file.size,
    type: file.type,
    uid: file.uid,
    percent: 0,
    originFileObj: file,
  };
}

function updateFileList(file, fileList) {
  const next = [...fileList];
  const index = next.findIndex(({ uid }) => uid === file.uid);
  if (index === -1) next.push(file);
  else next[index] = file;
  return next;
}

const matchKeyOf = (file) => (file.uid !== undefined ? "uid" : "name");

function getFileItem(file, fileList) {
  const key = matchKeyOf(file);
  return fileList.filter((item) => item[key] === file[key])[0];
}

function removeFileItem(file, fileList) {
  const key = matchKeyOf(file);
  const removed = fileList.filter((item) => item[key] !== file[key]);
  return removed.length === fileList.length ? null : removed;
}

function ListItem({ file, showRemove, onRemove }) {
  const status = file.status;
  // as antd: a progress bar only for an item that has been on screen for 300 ms
  const [showProgress, setShowProgress] = React.useState(false);
  React.useEffect(() => {
    const timer = setTimeout(() => setShowProgress(true), 300);
    return () => clearTimeout(timer);
  }, []);
  const message =
    status === "error"
      ? (typeof file.response === "string" && file.response) || file.error?.statusText || file.error?.message || "Upload error"
      : undefined;
  const name = file.url ? (
    <a className="ps-upload-list__name" title={file.name} href={file.url} target="_blank" rel="noopener noreferrer">
      {file.name}
    </a>
  ) : (
    <span className="ps-upload-list__name" title={file.name}>
      {file.name}
    </span>
  );
  return (
    <div className={cx("ps-upload-list__item", `ps-upload-list__item--${status || "idle"}`)} title={message}>
      <span className="ps-upload-list__icon" aria-hidden="true">
        {status === "uploading" ? <LoaderCircle className="ps-upload-list__spin" /> : <Paperclip />}
      </span>
      {name}
      {showRemove ? (
        <button type="button" className="ps-upload-list__remove" title="Remove file" aria-label="Remove file" onClick={() => onRemove(file)}>
          <Trash2 aria-hidden="true" />
        </button>
      ) : null}
      {showProgress && status === "uploading" ? (
        <div className="ps-upload-list__progress">
          {"percent" in file ? (
            <div
              className="ps-upload-list__bar"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(Number(file.percent) || 0)}
              style={{ width: `${Math.max(0, Math.min(100, Number(file.percent) || 0))}%` }}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

const InternalUpload = React.forwardRef(function Upload(props, ref) {
  const {
    fileList,
    defaultFileList,
    showUploadList = true,
    onDrop,
    disabled: customDisabled,
    className,
    rootClassName,
    style,
    type = "select",
    children,
    maxCount,
    multiple = false,
    accept = "",
    name = "file",
    openFileDialogOnClick = true,
    onClick,
    onMouseEnter,
    onMouseLeave,
    id,
  } = props;
  // onChange, onRemove, beforeUpload, customRequest, action, data, headers, withCredentials and
  // method are read from `latest` when they are used, so a request started earlier gets the
  // current props (as rc-upload reads this.props)
  const componentDisabled = React.useContext(DisabledContext);
  const disabled = Boolean(customDisabled ?? componentDisabled);

  // fileList: controlled when the prop is given (null counts as []), else from defaultFileList
  const controlled = fileList !== undefined;
  const [inner, setInner] = React.useState(() => defaultFileList || []);
  React.useMemo(() => {
    const timestamp = Date.now();
    (fileList || []).forEach((file, index) => {
      if (!file.uid && !Object.isFrozen(file)) file.uid = `__AUTO__${timestamp}_${index}__`;
    });
  }, [fileList]);
  const merged = controlled ? fileList ?? [] : inner;
  const listRef = React.useRef(merged);
  listRef.current = merged;

  const [dragState, setDragState] = React.useState("drop");
  const [inputKey, setInputKey] = React.useState(getUid);
  const inputRef = React.useRef(null);
  const wrapRef = React.useRef(null);
  const reqs = React.useRef({});
  const mounted = React.useRef(false);
  const ignored = React.useRef(new WeakSet());

  // the latest props for answers that arrive later (as rc-upload reads this.props)
  const latest = React.useRef(props);
  latest.current = props;

  const onInternalChange = (file, changedFileList, event) => {
    let cloneList = [...changedFileList];
    let exceedMaxCount = false;
    if (maxCount === 1) {
      cloneList = cloneList.slice(-1);
    } else if (maxCount) {
      exceedMaxCount = cloneList.length > maxCount;
      cloneList = cloneList.slice(0, maxCount);
    }
    flushSync(() => setInner(cloneList));
    listRef.current = controlled ? latest.current.fileList ?? [] : cloneList;
    const info = { file, fileList: cloneList };
    if (event) info.event = event;
    if (!exceedMaxCount || file.status === "removed" || cloneList.some((f) => f.uid === file.uid)) {
      flushSync(() => latest.current.onChange?.(info));
    }
  };

  const abort = (file) => {
    const all = reqs.current;
    if (file) {
      const uid = file.uid ? file.uid : file;
      all[uid]?.abort?.();
      delete all[uid];
    } else {
      Object.keys(all).forEach((uid) => {
        all[uid]?.abort?.();
        delete all[uid];
      });
    }
  };

  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSuccess = (response, file, xhr) => {
    let parsed = response;
    try {
      if (typeof parsed === "string") parsed = JSON.parse(parsed);
    } catch (e) {
      /* keep the text */
    }
    if (!getFileItem(file, listRef.current)) return;
    const target = file2Obj(file);
    target.status = "done";
    target.percent = 100;
    target.response = parsed;
    target.xhr = xhr;
    onInternalChange(target, updateFileList(target, listRef.current));
  };

  const handleProgress = (e, file) => {
    if (!getFileItem(file, listRef.current)) return;
    const target = file2Obj(file);
    target.status = "uploading";
    target.percent = e.percent;
    onInternalChange(target, updateFileList(target, listRef.current), e);
  };

  const handleError = (error, response, file) => {
    if (!getFileItem(file, listRef.current)) return;
    const target = file2Obj(file);
    target.error = error;
    target.response = response;
    target.status = "error";
    onInternalChange(target, updateFileList(target, listRef.current));
  };

  const handleRemove = (file) => {
    const remove = latest.current.onRemove;
    Promise.resolve(typeof remove === "function" ? remove(file) : remove).then((ret) => {
      if (ret === false) return;
      const removedList = removeFileItem(file, listRef.current);
      if (!removedList) return;
      const current = { ...file, status: "removed" };
      listRef.current.forEach((item) => {
        const key = current.uid !== undefined ? "uid" : "name";
        if (item[key] === current[key] && !Object.isFrozen(item)) item.status = "removed";
      });
      abort(current);
      onInternalChange(current, removedList);
    });
  };

  // antd's mergedBeforeUpload: false / LIST_IGNORE -> false; an object -> the file to upload
  const mergedBeforeUpload = async (file, batch) => {
    const before = latest.current.beforeUpload;
    let parsedFile = file;
    if (before) {
      const result = await before(file, batch);
      if (result === false) return false;
      ignored.current.delete(file);
      if (isListIgnore(result)) {
        ignored.current.add(file);
        return false;
      }
      if (typeof result === "object" && result) parsedFile = result;
    }
    return parsedFile;
  };

  // rc-upload's processFile
  const processFile = async (file, batch) => {
    let transformed = file;
    try {
      transformed = await mergedBeforeUpload(file, batch);
    } catch (e) {
      transformed = false;
    }
    if (transformed === false) return { origin: file, parsedFile: null, action: null, data: null };
    const currentAction = latest.current.action ?? "";
    const mergedAction = typeof currentAction === "function" ? await currentAction(file) : currentAction;
    const currentData = latest.current.data ?? {};
    const mergedData = typeof currentData === "function" ? await currentData(file) : currentData;
    const parsedData = (typeof transformed === "object" || typeof transformed === "string") && transformed ? transformed : file;
    const parsedFile = parsedData instanceof File ? parsedData : new File([parsedData], file.name, { type: file.type });
    parsedFile.uid = file.uid;
    return { origin: file, data: mergedData, parsedFile, action: mergedAction };
  };

  // antd's onBatchStart
  const onBatchStart = (batch) => {
    const filtered = batch.filter((info) => !ignored.current.has(info.file));
    if (!filtered.length) return;
    const objects = filtered.map((info) => file2Obj(info.file));
    let newFileList = [...listRef.current];
    objects.forEach((obj) => {
      newFileList = updateFileList(obj, newFileList);
    });
    objects.forEach((obj, index) => {
      let trigger = obj;
      if (!filtered[index].parsedFile) {
        const { originFileObj } = obj;
        let clone;
        try {
          clone = new File([originFileObj], originFileObj.name, { type: originFileObj.type });
        } catch (e) {
          clone = new Blob([originFileObj], { type: originFileObj.type });
          clone.name = originFileObj.name;
          clone.lastModifiedDate = new Date();
          clone.lastModified = new Date().getTime();
        }
        clone.uid = obj.uid;
        trigger = clone;
      } else {
        obj.status = "uploading";
      }
      onInternalChange(trigger, newFileList);
    });
  };

  const post = ({ data: postData, origin, action: postAction, parsedFile }) => {
    if (!mounted.current) return;
    const p = latest.current;
    const request = p.customRequest || defaultRequest;
    const uid = origin.uid;
    const option = {
      action: postAction,
      filename: p.name ?? "file",
      data: postData,
      file: parsedFile,
      headers: p.headers ?? {},
      withCredentials: p.withCredentials ?? false,
      method: p.method || "post",
      onProgress: (e) => handleProgress(e, parsedFile),
      onSuccess: (ret, xhr) => {
        handleSuccess(ret, parsedFile, xhr);
        delete reqs.current[uid];
      },
      onError: (err, ret) => {
        handleError(err, ret, parsedFile);
        delete reqs.current[uid];
      },
    };
    p.onStart?.(origin);
    reqs.current[uid] = request(option, { defaultRequest });
  };

  const uploadFiles = (files) => {
    const originFiles = [...files];
    const postFiles = originFiles.map((file) => {
      file.uid = getUid();
      return processFile(file, originFiles);
    });
    Promise.all(postFiles).then((list) => {
      onBatchStart(list.map(({ origin, parsedFile }) => ({ file: origin, parsedFile })));
      list.filter((f) => f.parsedFile !== null).forEach(post);
    });
  };

  const handleInputChange = (e) => {
    uploadFiles([...e.target.files]);
    setInputKey(getUid());
  };

  const openChooser = (event) => {
    const el = inputRef.current;
    if (!el) return;
    const { target } = event;
    if (target && target.tagName === "BUTTON") {
      el.parentNode.focus();
      target.blur();
    }
    el.click();
    onClick?.(event);
  };

  const onFileDrop = (e) => {
    e.preventDefault();
    if (e.type !== "drop") return;
    const files = [...(e.dataTransfer?.files || [])];
    let acceptFiles = files.filter((file) => attrAccept(file, accept));
    if (multiple === false) acceptFiles = files.slice(0, 1);
    uploadFiles(acceptFiles);
  };

  React.useImperativeHandle(ref, () => ({
    fileList: merged,
    upload: { abort },
    nativeElement: wrapRef.current,
  }));

  const events = disabled
    ? {}
    : {
        onClick: openFileDialogOnClick ? openChooser : () => {},
        onKeyDown: openFileDialogOnClick
          ? (e) => {
              if (e.key === "Enter") openChooser(e);
            }
          : () => {},
        onMouseEnter,
        onMouseLeave,
        onDrop: onFileDrop,
        onDragOver: (e) => e.preventDefault(),
      };

  const input = (
    <input
      key={inputKey}
      ref={inputRef}
      id={!children || disabled ? undefined : id}
      name={name}
      type="file"
      disabled={disabled}
      accept={accept}
      multiple={multiple}
      style={{ display: "none" }}
      onClick={(e) => e.stopPropagation()}
      onChange={handleInputChange}
    />
  );

  const list = showUploadList ? (
    <div className="ps-upload-list">
      {merged.map((file) => (
        <ListItem key={file.uid ?? file.name} file={file} showRemove={!disabled} onRemove={handleRemove} />
      ))}
    </div>
  ) : null;

  const wrapperCls = cx("ps-upload-wrapper", className, rootClassName);

  if (type === "drag") {
    const onDragState = (e) => {
      setDragState(e.type);
      if (e.type === "drop") onDrop?.(e);
    };
    return (
      <span className={wrapperCls} ref={wrapRef}>
        <div
          className={cx(
            "ps-upload",
            "ps-upload-drag",
            merged.some((f) => f.status === "uploading") && "ps-upload-drag--uploading",
            dragState === "dragover" && "ps-upload-drag--hover",
            disabled && "ps-upload--disabled",
          )}
          style={style}
          onDrop={onDragState}
          onDragOver={onDragState}
          onDragLeave={onDragState}
        >
          <span className="ps-upload__trigger ps-upload-btn" {...events}>
            {input}
            <div className="ps-upload-drag-container">{children}</div>
          </span>
        </div>
        {list}
      </span>
    );
  }

  return (
    <span className={wrapperCls} ref={wrapRef}>
      <div className={cx("ps-upload", "ps-upload-select", disabled && "ps-upload--disabled", !children && "ps-upload--hidden")} style={style}>
        <span className="ps-upload__trigger" {...events}>
          {input}
          {children}
        </span>
      </div>
      {list}
    </span>
  );
});

const Dragger = React.forwardRef(function Dragger({ style, height, ...rest }, ref) {
  return <InternalUpload ref={ref} {...rest} type="drag" style={{ ...style, height }} />;
});

export const Upload = InternalUpload;
Upload.Dragger = Dragger;
Upload.LIST_IGNORE = LIST_IGNORE;

export default Upload;
