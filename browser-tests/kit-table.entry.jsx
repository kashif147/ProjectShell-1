// Test page for browser-tests/run.cjs (Phase 4b-1): the kit Table (src/ui/table.jsx) on the page
// inside `.common-table` (App.css's legacy table rules apply there) and inside a kit Drawer (whose
// root has pointer-events: none), with sorting, a searchable column filter, row selection, fixed
// columns and a scrolling body. App.css is loaded before the kit stylesheets, as in the production
// build. onChange calls land on window.__changes, selections on window.__sel, row clicks on
// window.__rows, drawer closes on window.__closes. Fictional data only.
// Not part of the app build (outside src/). Bundled only when the app tree has src/ui/table.jsx.
import React from "react";
import { createRoot } from "react-dom/client";
import "TAILWIND_CSS";
import "APP/App.css";
import { Drawer } from "APP/ui/drawer";
import { Table, TableSelectionBar } from "APP/ui/table";

window.__changes = [];
window.__sel = {};
window.__rows = [];
window.__closes = 0;

const TEAMS = ["North", "South", "East", "West"];
const DATA = Array.from({ length: 40 }, (_, i) => ({
  key: `r${i}`,
  name: `Member ${String(i + 1).padStart(2, "0")}`,
  team: TEAMS[i % 4],
  amount: (i * 37) % 101,
  notes: `Example note ${i + 1} with enough words to need room in its column`,
}));

const columns = (fixed) => [
  { title: "Name", dataIndex: "name", key: "name", width: 160, fixed: fixed ? "left" : undefined, sorter: (a, b) => a.name.localeCompare(b.name) },
  {
    title: "Team",
    dataIndex: "team",
    key: "team",
    width: 140,
    filters: TEAMS.map((t) => ({ text: t, value: t })),
    filterSearch: true,
    onFilter: (value, record) => record.team === value,
  },
  { title: "Amount", dataIndex: "amount", key: "amount", width: 120, align: "right", sorter: { compare: (a, b) => a.amount - b.amount } },
  { title: "Notes", dataIndex: "notes", key: "notes", width: 420, ellipsis: true },
  { title: "Action", key: "action", width: 100, fixed: fixed ? "right" : undefined, render: () => <span data-testid="act">Open</span> },
];

function Selectable({ id, fixed, scroll, pagination }) {
  const [keys, setKeys] = React.useState([]);
  return (
    <div data-testid={id}>
      <TableSelectionBar count={keys.length} onClear={() => setKeys([])}>
        <button type="button">Export</button>
      </TableSelectionBar>
      <div className="common-table">
        <Table
          columns={columns(fixed)}
          dataSource={DATA}
          rowSelection={{
            selectedRowKeys: keys,
            onChange: (k) => {
              window.__sel[id] = k;
              setKeys(k);
            },
          }}
          onChange={(p, f, s, extra) => window.__changes.push([id, extra.action, f.team ?? null, s.order ?? null])}
          onRow={(record) => ({ onClick: () => window.__rows.push([id, record.key]) })}
          rowClassName={(r, i) => (i % 2 === 0 ? "even-row" : "odd-row")}
          pagination={pagination}
          scroll={scroll}
          locale={{ emptyText: "No Data" }}
          bordered
          sticky
        />
      </div>
    </div>
  );
}

function Page() {
  const [open, setOpen] = React.useState(false);
  return (
    <div style={{ padding: 24, width: 900 }}>
      <Selectable id="page" fixed scroll={{ x: 1200, y: 240 }} pagination={false} />
      <button type="button" data-testid="open-drawer" onClick={() => setOpen(true)} style={{ marginTop: 16 }}>
        Open drawer
      </button>
      <Drawer
        open={open}
        title="Drawer with a table"
        width={880}
        onClose={() => {
          window.__closes += 1;
          setOpen(false);
        }}
      >
        <div style={{ padding: 16 }}>
          <Selectable id="drawer" scroll={{ x: "max-content" }} pagination={{ pageSize: 10 }} />
        </div>
      </Drawer>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<Page />);
