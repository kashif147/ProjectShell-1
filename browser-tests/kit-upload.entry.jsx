// Test page for browser-tests/run.cjs (Phase 3g): the kit Upload and Upload.Dragger inside a kit
// Drawer (whose root has pointer-events: none). Nothing is sent: beforeUpload returns false.
// Files handed to beforeUpload land on window.__up; onChange's file list on window.__lists.
import React from "react";
import { createRoot } from "react-dom/client";
import { Drawer } from "APP/ui/drawer";
import { Upload } from "APP/ui/upload";
import "TAILWIND_CSS";
import "APP/ui/styles/upload.css";
import "APP/App.css";

window.__up = [];
window.__lists = {};

function Page() {
  const [disabled, setDisabled] = React.useState(false);
  const before = (key) => (file, batch) => {
    window.__up.push([key, file.name, batch.length]);
    return file.name.endsWith(".exe") ? Upload.LIST_IGNORE : false;
  };
  const changed = (key) => ({ fileList }) => {
    window.__lists[key] = fileList.map((f) => f.name);
  };
  return (
    <Drawer open title="Drawer with uploads" width={640} onClose={() => {}}>
      <div style={{ padding: 24 }}>
        <button type="button" data-testid="toggle-disabled" onClick={() => setDisabled((d) => !d)}>
          Toggle disabled
        </button>
        <div data-testid="dragger" style={{ marginTop: 16 }}>
          <Upload.Dragger multiple accept=".pdf,image/png" disabled={disabled} beforeUpload={before("drag")} onChange={changed("drag")}>
            <p data-testid="drag-hint">Drop files here or click to choose</p>
          </Upload.Dragger>
        </div>
        <div data-testid="button-upload" style={{ marginTop: 16 }}>
          <Upload maxCount={1} disabled={disabled} beforeUpload={before("button")} onChange={changed("button")}>
            <button type="button" data-testid="choose">Choose file</button>
          </Upload>
        </div>
      </div>
    </Drawer>
  );
}

createRoot(document.getElementById("root")).render(<Page />);
