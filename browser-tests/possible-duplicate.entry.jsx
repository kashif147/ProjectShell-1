// Test page for browser-tests/run.cjs (Option C, 2026-12-29): the real possible-duplicate
// confirmation (src/utils/possibleDuplicate.js, the kit dialog) opened from inside a kit Drawer, as
// Manual Payment Entry and Create Batch Payment (MyDrawer, also the kit Drawer) open it. Answers land
// on window.__answers; the drawer's onClose counts on window.__drawerCloses. Fictional data.
import React from "react";
import { createRoot } from "react-dom/client";
import { Drawer } from "APP/ui/drawer";
import { confirmPossibleDuplicate } from "APP/utils/possibleDuplicate";
import "TAILWIND_CSS";
import "APP/App.css";

window.__answers = [];
window.__drawerCloses = 0;

const PAYMENT = { kind: "manualPayment", count: 1, membershipNumber: "B00099", amountCents: 1515, addedByMe: true, addedAt: "2026-03-05T14:02:00.000Z" };
const BATCH = { kind: "batch", referenceNumber: "BR-EXAMPLE-1", type: "deduction", batchStatus: "pending", createdByMe: true };

function Page() {
  const ask = (d) => async () => window.__answers.push(await confirmPossibleDuplicate(d));
  return (
    <Drawer open title="Drawer with a confirmation" width={640} onClose={() => (window.__drawerCloses += 1)}>
      <div style={{ padding: 24 }}>
        <button type="button" data-testid="ask-payment" onClick={ask(PAYMENT)}>Submit payment</button>
        <button type="button" data-testid="ask-batch" onClick={ask(BATCH)} style={{ marginLeft: 16 }}>Create batch</button>
      </div>
    </Drawer>
  );
}

createRoot(document.getElementById("root")).render(<Page />);
