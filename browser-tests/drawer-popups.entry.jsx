// Test page for browser-tests/run.cjs: the kit Drawer (src/ui/drawer.jsx) with the antd popups
// migrated drawers contain (Select, searchable Select, multi-select, DatePicker, TimePicker,
// table column filter) and a nested drawer. Values land on window.__vals so the runner can check
// what a real mouse click picked. Not part of the app build (outside src/).
import React from "react";
import { createRoot } from "react-dom/client";
import { DatePicker, Select, Table, TimePicker } from "antd";
import { Drawer } from "APP/ui/drawer";
import "TAILWIND_CSS";

window.__vals = {};
window.__closes = { outer: 0, inner: 0 };
const set = (key) => (value, extra) => {
  window.__vals[key] = typeof extra === "string" ? extra : value;
};

const OPTIONS = [
  { value: "alpha", label: "Alpha" },
  { value: "beta", label: "Beta" },
  { value: "gamma", label: "Gamma" },
];
const ROWS = [
  { key: 1, code: "R1" },
  { key: 2, code: "R2" },
  { key: 3, code: "R3" },
];

function Page() {
  const [outer, setOuter] = React.useState(true);
  const [inner, setInner] = React.useState(false);
  return (
    <>
      <button type="button" data-testid="reopen" onClick={() => setOuter(true)}>
        Reopen
      </button>
      <Drawer
        open={outer}
        title="Outer drawer"
        width={720}
        onClose={() => {
          window.__closes.outer += 1;
          setOuter(false);
        }}
      >
        <div style={{ padding: 24, display: "grid", gap: 16, maxWidth: 360 }}>
          <Select data-testid="single" placeholder="Single" options={OPTIONS} onChange={set("single")} />
          <Select
            data-testid="search"
            placeholder="Searchable"
            showSearch
            optionFilterProp="label"
            options={OPTIONS}
            onChange={set("search")}
          />
          <Select
            data-testid="multi"
            placeholder="Multiple"
            mode="multiple"
            options={OPTIONS}
            onChange={set("multi")}
          />
          <DatePicker placeholder="Pick date" format="YYYY-MM-DD" onChange={set("date")} />
          <TimePicker placeholder="Pick time" format="HH:mm" onChange={set("time")} />
          <button type="button" onClick={() => setInner(true)}>
            Open nested
          </button>
        </div>
        <div style={{ padding: "0 24px 24px" }}>
          <Table
            rowKey="key"
            pagination={false}
            dataSource={ROWS}
            columns={[
              {
                title: "Code",
                dataIndex: "code",
                filters: ROWS.map((r) => ({ text: r.code, value: r.code })),
                filterSearch: true,
                onFilter: (value, row) => row.code === value,
              },
            ]}
          />
        </div>
        <Drawer
          open={inner}
          title="Nested drawer"
          width={480}
          onClose={() => {
            window.__closes.inner += 1;
            setInner(false);
          }}
        >
          <div style={{ padding: 24 }}>
            <Select
              data-testid="nested"
              placeholder="Nested select"
              options={OPTIONS}
              onChange={set("nested")}
            />
          </div>
        </Drawer>
      </Drawer>
    </>
  );
}

createRoot(document.getElementById("root")).render(<Page />);
