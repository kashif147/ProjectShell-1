// Test page for browser-tests/run.cjs (Phase 3e): the kit DatePicker (src/ui/date-picker.jsx) and
// MyDatePicker1 (its calendar is the kit DatePicker) inside a kit Drawer, and a kit DatePicker in a
// kit Modal; a kit RangePicker (Phase 3e-2) in the drawer; MyDatePicker1 in the modal too. Values land on window.__vals as "YYYY-MM-DD" strings. Not part of the app build.
// Phase 3e-3: a kit TimePicker and a time range in the drawer ("HH:mm"), and the grid date filter
// DateRang (a kit Dropdown with time pickers) in the drawer; its Apply lands on window.__vals.filter.
// Phase 3e-4b: a kit DatePicker with `showTime` ("YYYY-MM-DD HH:mm") in the drawer, on window.__vals.dt.
import React from "react";
import { createRoot } from "react-dom/client";
import { Drawer } from "APP/ui/drawer";
import { Modal } from "APP/ui/modal";
import { DatePicker } from "APP/ui/date-picker";
import MyDatePicker1 from "APP/component/common/MyDatePicker1";
import { TimePicker } from "APP/ui/time-picker";
import DateRang from "APP/component/common/DateRang";
import "TAILWIND_CSS";
import "APP/ui/styles/input.css";
import "APP/ui/styles/date-picker.css";
import "APP/ui/styles/time-picker.css";
import "APP/styles/FieldRefined.css";

window.__vals = {};
window.__closes = { drawer: 0, modal: 0 };
const iso = (d) => (d ? d.format("YYYY-MM-DD") : null);

function Page() {
  const [drawer, setDrawer] = React.useState(true);
  const [modal, setModal] = React.useState(false);
  const [mdp1, setMdp1] = React.useState(null);
  const [mdp1Modal, setMdp1Modal] = React.useState(null);
  const [time, setTime] = React.useState(null);
  return (
    <>
      <button type="button" data-testid="open-modal" onClick={() => setModal(true)}>
        Open modal
      </button>
      <Drawer
        open={drawer}
        title="Drawer with dates"
        width={720}
        onClose={() => {
          window.__closes.drawer += 1;
          setDrawer(false);
        }}
      >
        <div style={{ padding: 24, display: "grid", gap: 16, maxWidth: 360 }}>
          {/* another form value, to see that an Escape on the calendar leaves it as typed */}
          <input data-testid="drawer-note" placeholder="Drawer note" />
          <DatePicker placeholder="Kit date" format="DD/MM/YYYY" onChange={(d) => (window.__vals.kit = iso(d))} style={{ width: "100%" }} />
          <MyDatePicker1
            label="Wrapper date"
            name="wrapperDate"
            value={mdp1}
            onChange={(d) => {
              window.__vals.mdp1 = iso(d);
              setMdp1(d);
            }}
          />
          <TimePicker
            placeholder="Kit time"
            format="HH:mm"
            minuteStep={15}
            value={time}
            onChange={(t) => {
              window.__vals.time = t ? t.format("HH:mm") : null;
              setTime(t);
            }}
          />
          <TimePicker.RangePicker format="HH:mm" onChange={(v) => (window.__vals.trange = v ? v.map((t) => t.format("HH:mm")) : null)} />
          <DateRang label="Created At" selectedValues={[]} operator="between" onApply={(next) => (window.__vals.filter = next.selectedValues)} />
          {/* a range in a 240px slot, as the audit history's filter row */}
          <div style={{ width: 240 }}>
            <DatePicker.RangePicker
              placeholder={["From date", "To date"]}
              format="DD/MM/YYYY"
              allowClear
              style={{ width: "100%" }}
              onChange={(d) => (window.__vals.range = d ? d.map(iso) : null)}
            />
          </div>
          <DatePicker
            showTime
            placeholder="Schedule send"
            format="YYYY-MM-DD HH:mm"
            onChange={(d) => (window.__vals.dt = d ? d.format("YYYY-MM-DD HH:mm") : null)}
            style={{ width: "100%" }}
          />
        </div>
      </Drawer>
      <Modal
        open={modal}
        title="Modal with a date"
        onCancel={() => {
          window.__closes.modal += 1;
          setModal(false);
        }}
        footer={null}
      >
        <DatePicker placeholder="Modal date" format="DD/MM/YYYY" onChange={(d) => (window.__vals.modal = iso(d))} style={{ width: "100%" }} />
        <div data-testid="modal-mdp1">
          <MyDatePicker1
            label="Modal wrapper date"
            name="modalWrapperDate"
            value={mdp1Modal}
            onChange={(d) => {
              window.__vals.mdp1Modal = iso(d);
              setMdp1Modal(d);
            }}
          />
        </div>
      </Modal>
    </>
  );
}

createRoot(document.getElementById("root")).render(<Page />);
