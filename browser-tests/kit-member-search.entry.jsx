// Test page for browser-tests/run.cjs (Phase 3f): the real MemberSearch (kit AutoComplete + Input)
// in a kit Drawer, a kit Modal and the top bar's layout. Its data modules are stubbed
// (stubs/member-search-stubs.js). Picks land on window.__picked; closes on window.__closes;
// Add Member hands on window.__added. Not part of the app build.
import React from "react";
import { createRoot } from "react-dom/client";
import { Drawer } from "APP/ui/drawer";
import { Modal } from "APP/ui/modal";
import MemberSearch from "APP/component/profile/MemberSearch";
import "TAILWIND_CSS";
import "APP/ui/styles/input.css";
import "APP/ui/styles/select.css";
import "APP/App.css";

window.__picked = [];
window.__added = [];
window.__closes = { drawer: 0, modal: 0 };

function Page() {
  const [drawer, setDrawer] = React.useState(true);
  const [modal, setModal] = React.useState(false);
  return (
    <>
      <div className="app-top-nav__search" data-testid="topbar" style={{ width: 420, padding: 8 }}>
        <MemberSearch headerStyle showStatus={false} />
      </div>
      <button type="button" data-testid="open-modal" onClick={() => setModal(true)}>
        Open modal
      </button>
      <button type="button" data-testid="open-drawer" onClick={() => setDrawer(true)}>
        Open drawer
      </button>
      <Drawer
        open={drawer}
        title="Drawer with member search"
        width={640}
        onClose={() => {
          window.__closes.drawer += 1;
          setDrawer(false);
        }}
      >
        <div style={{ padding: 24 }} data-testid="drawer-body">
          <MemberSearch
            fullWidth
            showStatus={false}
            onSelectBehavior="callback"
            onSelectCallback={(m) => window.__picked.push(["drawer", m._id])}
            onAddMember={(text) => window.__added.push(text)}
            addMemberLabel="Add as new attendee"
          />
        </div>
      </Drawer>
      <Modal
        open={modal}
        title="Modal with member search"
        onCancel={() => {
          window.__closes.modal += 1;
          setModal(false);
        }}
        footer={null}
      >
        <MemberSearch fullWidth compact onSelectBehavior="callback" onSelectCallback={(m) => window.__picked.push(["modal", m._id])} />
      </Modal>
    </>
  );
}

createRoot(document.getElementById("root")).render(<Page />);
