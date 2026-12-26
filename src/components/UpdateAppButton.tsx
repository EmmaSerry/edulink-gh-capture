import { useState } from "react";
import { updateApp } from "@/lib/updateApp";

/** "Update app" button: checks for the newest version and restarts the app. */
export function UpdateAppButton({ className = "btn btn-outline-primary btn-sm w-100", compact = false }: { className?: string; compact?: boolean }) {
  const [state, setState] = useState<"idle" | "busy" | "offline">("idle");

  async function run() {
    setState("busy");
    const r = await updateApp();
    if (r === "offline") setState("offline");
  }

  return (
    <>
      <button type="button" className={className} onClick={run} disabled={state === "busy"}>
        <span className={`d-inline-block me-1 ${state === "busy" ? "capture-spin" : ""}`} aria-hidden="true">↻</span>
        {state === "busy" ? "Updating…" : compact ? "Update app" : "Update app to the latest version"}
      </button>
      {state === "offline" && <p className="small text-danger mt-1 mb-0">Connect to the internet to update.</p>}
    </>
  );
}
