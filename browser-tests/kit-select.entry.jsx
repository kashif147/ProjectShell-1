// Test page for browser-tests/run.cjs: the kit Select (src/ui/select.jsx, Phase 3d) inside every
// overlay it can open from: kit Drawer (and a nested one), kit Modal, a kit Dropdown custom panel,
// a kit Popover, and the legacy antd Modal and Drawer. Values land on window.__vals and overlay
// closes on window.__closes so the runner can check what a real mouse click or key did.
// Not part of the app build (outside src/). Bundled only when the app tree has src/ui/select.jsx.
import React from "react";
import { createRoot } from "react-dom/client";
import { Drawer as AntDrawer, Modal as AntModal, Select as AntSelect } from "antd";
import { Drawer } from "APP/ui/drawer";
import { Modal } from "APP/ui/modal";
import { Dropdown } from "APP/ui/dropdown";
import { Popover, PopoverContent, PopoverTrigger } from "APP/ui/components/popover";
import { Select } from "APP/ui/select";
import MySelect from "APP/component/common/MySelect";
import "TAILWIND_CSS";
import "APP/ui/styles/input.css";
import "APP/ui/styles/select.css";

window.__vals = {};
window.__closes = {};
const set = (key) => (value) => {
  window.__vals[key] = value;
};
const closed = (key) => {
  window.__closes[key] = (window.__closes[key] || 0) + 1;
};

const OPTIONS = [
  { value: "alpha", label: "Alpha" },
  { value: "beta", label: "Beta" },
  { value: "gamma", label: "Gamma" },
];

// a long list (windowed rendering) as large lookups are
const MANY = Array.from({ length: 2000 }, (_, i) => ({ value: `m${i}`, label: `Member ${String(i).padStart(4, "0")}` }));

const field = (testId, extra = {}) => (
  <Select data-testid={testId} placeholder={testId} options={OPTIONS} onChange={set(testId)} style={{ width: 240 }} {...extra} />
);

// Clearing while the list is open (antd closes it only when the resulting value is empty): the
// same controlled hosts around antd's Select and the kit's.
function ClearHost({ impl, id, mapClear, multiple }) {
  const [v, setV] = React.useState(multiple ? ["alpha"] : "alpha");
  const S = impl === "antd" ? AntSelect : Select;
  return (
    <S
      data-testid={`${impl}-${id}`}
      style={{ width: 200 }}
      allowClear
      mode={multiple ? "multiple" : undefined}
      options={OPTIONS}
      value={v}
      onChange={(x) => setV(mapClear(x))}
    />
  );
}
const CLEAR_CASES = {
  toUndefined: (x) => x,
  toEmptyString: (x) => (x === undefined ? "" : x),
  ignored: () => "alpha",
};
function ClearCases() {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 220px)", gap: "12px 24px", marginTop: 220 }}>
      {Object.entries(CLEAR_CASES).flatMap(([id, mapClear]) =>
        ["antd", "kit"].map((impl) => <ClearHost key={`${impl}-${id}`} impl={impl} id={id} mapClear={mapClear} />),
      )}
      {["antd", "kit"].map((impl) => (
        <ClearHost key={`${impl}-multiple`} impl={impl} id="multiple" mapClear={(x) => x} multiple />
      ))}
    </div>
  );
}

// MySelect's root onClick stops clicks; with antd its list is a React child of the root, so option
// clicks stop there too. The real MySelect (kit) against antd's Select given MySelect's props.
window.__hostClicks = { antd: 0, kit: 0 };
const MY_OPTIONS = [{ value: "v1", label: "Weekly" }, { value: "v2", label: "Daily" }, { value: "v3", label: "Monthly" }];
function AntMySelect(props) {
  return (
    <AntSelect showSearch optionFilterProp="children" style={props.isSimple ? { width: "100%" } : undefined} onClick={(e) => e.stopPropagation()} onChange={props.onChange} placeholder={props.placeholder}>
      {(props.options || []).map((o) => <AntSelect.Option key={o.value} value={o.label}>{o.label}</AntSelect.Option>)}
    </AntSelect>
  );
}
function MySelectHosts() {
  const [modal, setModal] = React.useState(null);
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 240px)", gap: "12px 24px", marginTop: 24 }}>
      {["antd", "kit"].map((impl) => {
        const S = impl === "antd" ? AntMySelect : MySelect;
        return (
          // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
          <div key={impl} data-testid={`myhost-${impl}`} onClick={() => { window.__hostClicks[impl] += 1; }}>
            <S options={MY_OPTIONS} placeholder={`my-${impl}`} onChange={() => {}} />
          </div>
        );
      })}
      {["antd", "kit"].map((impl) => (
        <button key={impl} type="button" data-testid={`open-mymodal-${impl}`} onClick={() => setModal(impl)}>modal {impl}</button>
      ))}
      <AntModal open={!!modal} title="Add Member" onCancel={() => setModal(null)} onOk={() => setModal(null)}>
        <div data-testid="mymodal">{modal === "antd" ? <AntMySelect isSimple /> : modal === "kit" ? <MySelect isSimple={true} /> : null}</div>
      </AntModal>
    </div>
  );
}

// Escape with search text, inside a kit drawer: antd vs kit, single, multiple and tags. onSearch calls
// land on window.__search, drawer closes on window.__closes.escDrawer.
window.__search = {};
const ESC_OPTIONS = [{ value: "alpha", label: "Alpha" }, { value: "gamma", label: "Gamma" }, { value: "delta", label: "Delta" }];
function EscapeHost() {
  const [open, setOpen] = React.useState(false);
  const [values, setValues] = React.useState({ "antd-single": "alpha", "kit-single": "alpha", "antd-multiple": ["alpha"], "kit-multiple": ["alpha"], "antd-tags": ["alpha"], "kit-tags": ["alpha"] });
  const props = (impl, mode) => {
    const key = `${impl}-${mode}`;
    return {
      "data-testid": `esc-${key}`,
      showSearch: true,
      optionFilterProp: "label",
      options: ESC_OPTIONS,
      mode: mode === "single" ? undefined : mode,
      value: values[key],
      onChange: (v) => setValues((old) => ({ ...old, [key]: v })),
      onSearch: (t) => {
        (window.__search[key] = window.__search[key] || []).push(t);
      },
      style: { width: 240 },
    };
  };
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>esc drawer</button>
      <Drawer
        open={open}
        title="Escape drawer"
        width={640}
        onClose={() => {
          closed("escDrawer");
          setOpen(false);
        }}
      >
        <div style={{ padding: 24, display: "grid", gap: 16 }}>
          {["single", "multiple", "tags"].map((mode) => (
            <React.Fragment key={mode}>
              <div data-testid={`esc-wrap-antd-${mode}`}><AntSelect {...props("antd", mode)} /></div>
              <Select {...props("kit", mode)} />
            </React.Fragment>
          ))}
        </div>
      </Drawer>
    </>
  );
}

function Page() {
  const [which, setWhich] = React.useState(null);
  const [nested, setNested] = React.useState(false);
  const [popover, setPopover] = React.useState(false);
  const open = (w) => () => setWhich(w);
  const close = (w) => () => {
    closed(w);
    setWhich(null);
  };
  return (
    <div style={{ padding: 24, display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
      <button type="button" onClick={open("kitDrawer")}>kit drawer</button>
      <button type="button" onClick={open("kitModal")}>kit modal</button>
      <button type="button" onClick={open("antModal")}>antd modal</button>
      <button type="button" onClick={open("antDrawer")}>antd drawer</button>
      <Dropdown
        trigger={["click"]}
        onOpenChange={(o) => {
          if (!o) closed("panel");
        }}
        popupRender={() => (
          <div data-testid="panel" style={{ padding: 12, background: "#fff" }}>
            {field("inPanel")}
          </div>
        )}
      >
        <button type="button">panel</button>
      </Dropdown>
      <Popover
        open={popover}
        onOpenChange={(o) => {
          if (!o) closed("popover");
          setPopover(o);
        }}
      >
        <PopoverTrigger asChild>
          <button type="button">popover</button>
        </PopoverTrigger>
        <PopoverContent>
          <div data-testid="popover">{field("inPopover")}</div>
        </PopoverContent>
      </Popover>
      {field("onPage", { showSearch: true, optionFilterProp: "label" })}
      <ClearCases />
      <MySelectHosts />
      <EscapeHost />

      <Drawer open={which === "kitDrawer"} title="Kit drawer" width={640} onClose={close("kitDrawer")}>
        <div style={{ padding: 24, display: "grid", gap: 16 }}>
          {field("inDrawer")}
          {field("inDrawerSearch", { showSearch: true, optionFilterProp: "label" })}
          {field("inDrawerMulti", { mode: "multiple" })}
          {field("inDrawerMany", { options: MANY, showSearch: true, optionFilterProp: "label" })}
          <button type="button" onClick={() => setNested(true)}>
            Open nested
          </button>
        </div>
        <Drawer
          open={nested}
          title="Nested"
          width={420}
          onClose={() => {
            closed("nested");
            setNested(false);
          }}
        >
          <div style={{ padding: 24 }}>{field("inNested")}</div>
        </Drawer>
      </Drawer>
      <Modal open={which === "kitModal"} title="Kit modal" onCancel={close("kitModal")} footer={null}>
        {field("inKitModal", { showSearch: true, optionFilterProp: "label" })}
      </Modal>
      <AntModal open={which === "antModal"} title="antd modal" onCancel={close("antModal")} footer={null}>
        {field("inAntModal", { showSearch: true, optionFilterProp: "label" })}
      </AntModal>
      <AntDrawer open={which === "antDrawer"} title="antd drawer" onClose={close("antDrawer")}>
        {field("inAntDrawer")}
      </AntDrawer>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<Page />);
