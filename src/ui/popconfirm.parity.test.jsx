/**
 * Parity tests for pop-confirms: written against Ant Design's <Popconfirm> first, then run
 * unchanged against the kit adapter (src/ui/popconfirm.jsx).
 *
 *   POPCONFIRM_IMPL=antd CI=true npx react-scripts test --watchAll=false src/ui/popconfirm.parity
 *   CI=true npx react-scripts test --watchAll=false src/ui/popconfirm.parity      (kit, default)
 *
 * Triggers are the shapes used in the app: antd Button (plain, danger icon, loading, disabled),
 * Tooltip-wrapped span, <a>, an icon, and a Radio inside a Radio.Group.
 */
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Button, Dropdown, Radio, Tooltip } from "antd";
import { CloseOutlined, DeleteOutlined } from "@ant-design/icons";

const IMPL = process.env.POPCONFIRM_IMPL === "antd" ? "antd" : "kit";
const PopConfirm = IMPL === "antd" ? require("antd").Popconfirm : require("./popconfirm").PopConfirm;

const flush = async (ms = 300) => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
};

// Ant Design keeps a closed popup in the DOM with a hidden class; the kit unmounts it.
const panelOpen = (text) => screen.queryAllByText(text).some((el) => !el.closest(".ant-popover-hidden"));
// antd prefixes a busy button's name with its "loading" icon label.
const btn = (name) => screen.getByRole("button", { name: new RegExp(`^(loading )?${name}$`) });
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

async function click(el) {
  await act(async () => {
    fireEvent.mouseDown(el);
    // Browsers focus a button on mouse down; jsdom does not.
    if (typeof el.focus === "function") el.focus();
    fireEvent.mouseUp(el);
    fireEvent.click(el);
  });
  await flush();
}

function DeleteBatch(props) {
  return (
    <PopConfirm
      title="Delete draft batch?"
      description="This permanently removes the batch and cannot be undone."
      okText="Delete"
      cancelText="Cancel"
      okButtonProps={{ danger: true }}
      {...props}
    >
      <Button type="text" size="small" danger icon={<DeleteOutlined />} aria-label="Delete draft batch" />
    </PopConfirm>
  );
}

let rejectSpy;
// Both implementations re-raise a rejected onConfirm as an unhandled rejection (which fails
// Jest). Record and neutralise only that re-raise; other Promise.reject calls behave normally.
let reRaised;
beforeEach(() => {
  reRaised = [];
  const real = Promise.reject.bind(Promise);
  rejectSpy = jest.spyOn(Promise, "reject").mockImplementation((e) => {
    if (/ActionButton|popconfirm\.jsx/.test(new Error().stack)) {
      reRaised.push(e);
      return Promise.resolve();
    }
    return real(e);
  });
});
afterEach(() => {
  if (rejectSpy) rejectSpy.mockRestore();
  rejectSpy = null;
});

describe(`pop-confirms (${IMPL})`, () => {
  test("clicking the trigger shows title, description and both buttons", async () => {
    render(<DeleteBatch />);
    expect(panelOpen("Delete draft batch?")).toBe(false);
    await click(btn("Delete draft batch"));
    expect(panelOpen("Delete draft batch?")).toBe(true);
    expect(panelOpen("This permanently removes the batch and cannot be undone.")).toBe(true);
    expect(btn("Delete")).toBeInTheDocument();
    expect(btn("Cancel")).toBeInTheDocument();
  });

  test("default button text is OK / Cancel", async () => {
    render(
      <PopConfirm title="Sure to delete?" onConfirm={() => {}}>
        <a href="#x" onClick={(e) => e.preventDefault()}>Remove</a>
      </PopConfirm>
    );
    await click(screen.getByText("Remove"));
    expect(panelOpen("Sure to delete?")).toBe(true);
    expect(btn("OK")).toBeInTheDocument();
    expect(btn("Cancel")).toBeInTheDocument();
  });

  test("Cancel closes and calls onCancel, never onConfirm", async () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    render(<DeleteBatch onConfirm={onConfirm} onCancel={onCancel} />);
    await click(btn("Delete draft batch"));
    await click(btn("Cancel"));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(panelOpen("Delete draft batch?")).toBe(false);
  });

  test("OK with a sync handler calls onConfirm once with the click event and closes", async () => {
    const onConfirm = jest.fn();
    render(<DeleteBatch onConfirm={onConfirm} />);
    await click(btn("Delete draft batch"));
    await click(btn("Delete"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm.mock.calls[0][0]).toHaveProperty("type", "click");
    expect(panelOpen("Delete draft batch?")).toBe(false);
  });

  test("OK with a promise stays open until it resolves, then closes", async () => {
    const d = deferred();
    const onConfirm = jest.fn(() => d.promise);
    render(<DeleteBatch onConfirm={onConfirm} />);
    await click(btn("Delete draft batch"));
    await click(btn("Delete"));
    expect(panelOpen("Delete draft batch?")).toBe(true);
    await click(btn("Delete")); // repeat click while busy
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await act(async () => d.resolve());
    await flush();
    expect(panelOpen("Delete draft batch?")).toBe(false);
  });

  test("OK with a rejected promise keeps the panel open, re-raises the error, OK usable again", async () => {
    // Not Promise.reject(): the spy above would swallow it.
    const failure = new Error("no");
    const onConfirm = jest.fn(() => new Promise((_, reject) => reject(failure)));
    render(<DeleteBatch onConfirm={onConfirm} />);
    await click(btn("Delete draft batch"));
    await click(btn("Delete"));
    await flush();
    expect(panelOpen("Delete draft batch?")).toBe(true);
    expect(reRaised).toEqual([failure]);
    await click(btn("Delete"));
    expect(onConfirm).toHaveBeenCalledTimes(2);
  });

  test("OK without onConfirm just closes", async () => {
    render(
      <PopConfirm title="Exclude members?">
        <Button>Exclude Members</Button>
      </PopConfirm>
    );
    await click(btn("Exclude Members"));
    await click(btn("OK"));
    expect(panelOpen("Exclude members?")).toBe(false);
  });

  test("Escape closes without calling onCancel or onConfirm", async () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    render(<DeleteBatch onConfirm={onConfirm} onCancel={onCancel} />);
    await click(btn("Delete draft batch"));
    await act(async () => {
      fireEvent.keyDown(document.activeElement || document.body, { key: "Escape", keyCode: 27 });
    });
    await flush();
    expect(panelOpen("Delete draft batch?")).toBe(false);
    expect(onCancel).not.toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  test("a click outside closes without calling onCancel", async () => {
    const onCancel = jest.fn();
    render(
      <div>
        <DeleteBatch onCancel={onCancel} />
        <p>elsewhere</p>
      </div>
    );
    await click(btn("Delete draft batch"));
    await act(async () => {
      fireEvent.pointerDown(screen.getByText("elsewhere"));
    });
    await click(screen.getByText("elsewhere"));
    expect(panelOpen("Delete draft batch?")).toBe(false);
    expect(onCancel).not.toHaveBeenCalled();
  });

  test("clicking the trigger again closes the panel", async () => {
    render(<DeleteBatch />);
    await click(btn("Delete draft batch"));
    expect(panelOpen("Delete draft batch?")).toBe(true);
    await act(async () => {
      fireEvent.pointerDown(btn("Delete draft batch"));
    });
    await click(btn("Delete draft batch"));
    expect(panelOpen("Delete draft batch?")).toBe(false);
  });

  test("a loading or disabled trigger button does not open the panel", async () => {
    render(
      <>
        <DeleteBatch />
        <PopConfirm title="Loading trigger?">
          <Button loading>Busy</Button>
        </PopConfirm>
        <PopConfirm title="Disabled trigger?">
          <Button disabled>Off</Button>
        </PopConfirm>
      </>
    );
    await click(screen.getByText("Busy").closest("button"));
    await click(btn("Off"));
    expect(panelOpen("Loading trigger?")).toBe(false);
    expect(panelOpen("Disabled trigger?")).toBe(false);
  });

  test("disabled prop stops the panel opening", async () => {
    render(<DeleteBatch disabled />);
    await click(btn("Delete draft batch"));
    expect(panelOpen("Delete draft batch?")).toBe(false);
  });

  test("a Tooltip-wrapped span trigger opens it and confirm runs", async () => {
    const onConfirm = jest.fn();
    render(
      <PopConfirm title="Delete this comment?" okText="Delete" okButtonProps={{ danger: true }} onConfirm={onConfirm}>
        <Tooltip title="Delete comment">
          <span className="attachment-action-btn" role="button" tabIndex={0}>
            <DeleteOutlined />
          </span>
        </Tooltip>
      </PopConfirm>
    );
    await click(screen.getByRole("button", { name: /delete/i }));
    expect(panelOpen("Delete this comment?")).toBe(true);
    await click(btn("Delete"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  test("an icon trigger (SaveViewMenu delete) opens it with Yes / No", async () => {
    const onConfirm = jest.fn();
    render(
      <PopConfirm title="Delete this view?" onConfirm={onConfirm} okText="Yes" cancelText="No">
        <CloseOutlined data-testid="close-icon" />
      </PopConfirm>
    );
    await click(screen.getByTestId("close-icon"));
    expect(panelOpen("Delete this view?")).toBe(true);
    await click(btn("Yes"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  test("a Radio trigger still changes the group value and opens the panel (MyDrawer reject)", async () => {
    const onGroupChange = jest.fn();
    const onConfirm = jest.fn();
    function Group() {
      const [value, setValue] = React.useState("approved");
      return (
        <Radio.Group
          value={value}
          onChange={(e) => {
            onGroupChange(e.target.value);
            setValue(e.target.value);
          }}
        >
          <Radio value="approved">Approve</Radio>
          <PopConfirm title="Are you sure you want to reject?" onConfirm={onConfirm}>
            <Radio value="rejected">Reject</Radio>
          </PopConfirm>
        </Radio.Group>
      );
    }
    render(<Group />);
    await click(screen.getByLabelText("Reject"));
    expect(onGroupChange).toHaveBeenCalledWith("rejected");
    expect(screen.getByLabelText("Reject")).toBeChecked();
    await waitFor(() => expect(panelOpen("Are you sure you want to reject?")).toBe(true));
    await click(btn("OK"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  test("clicks in the panel reach React ancestors as they did with antd (table rows)", async () => {
    const onRow = jest.fn();
    const onConfirm = jest.fn();
    render(
      <div onClick={onRow}>
        <DeleteBatch onConfirm={onConfirm} />
      </div>
    );
    await click(btn("Delete draft batch"));
    const afterTrigger = onRow.mock.calls.length;
    await click(btn("Cancel"));
    const afterCancel = onRow.mock.calls.length;
    await click(btn("Delete draft batch"));
    await click(btn("Delete"));
    expect({ afterTrigger, afterCancel, total: onRow.mock.calls.length }).toEqual({
      afterTrigger: 1,
      afterCancel: 2,
      total: 4,
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
  test("inside an antd Dropdown (SaveViewMenu): Yes runs and the menu's open state is kept", async () => {
    const onConfirm = jest.fn();
    const onMenuOpenChange = jest.fn();
    function Menu() {
      const [open, setOpen] = React.useState(false);
      return (
        <Dropdown
          trigger={["click"]}
          open={open}
          onOpenChange={(v) => {
            onMenuOpenChange(v);
            setOpen(v);
          }}
          popupRender={() => (
            <div className="views">
              <span>My view</span>
              <div onClick={(e) => e.stopPropagation()}>
                <PopConfirm title="Delete this view?" onConfirm={onConfirm} okText="Yes" cancelText="No">
                  <CloseOutlined data-testid="delete-view" />
                </PopConfirm>
              </div>
            </div>
          )}
        >
          <Button>Views</Button>
        </Dropdown>
      );
    }
    render(<Menu />);
    await click(btn("Views"));
    expect(panelOpen("My view")).toBe(true);
    await click(screen.getByTestId("delete-view"));
    expect(panelOpen("Delete this view?")).toBe(true);
    await act(async () => {
      fireEvent.pointerDown(btn("Yes"));
    });
    await click(btn("Yes"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(panelOpen("Delete this view?")).toBe(false);
    expect({ menuOpen: panelOpen("My view"), changes: onMenuOpenChange.mock.calls.map((c) => c[0]) }).toEqual({
      menuOpen: true,
      changes: [true],
    });
  });
});
