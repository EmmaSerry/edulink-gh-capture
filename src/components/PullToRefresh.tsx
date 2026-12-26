import { useEffect, useRef, useState, type ReactNode } from "react";
import { updateApp } from "@/lib/updateApp";
import { SyncEngine } from "@/services/SyncEngine";

const TRIGGER = 80; // px of pull needed

/**
 * Wraps the scrolling page area. Drag down from the very top to send any
 * waiting items, fetch the newest version of the app and restart it.
 */
export function PullToRefresh({ children }: { children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null);
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const start = useRef<number | null>(null);
  const pullRef = useRef(0);
  const busyRef = useRef(false);

  useEffect(() => {
    const el = host.current;
    if (!el) return;

    const onStart = (e: TouchEvent) => {
      if (busyRef.current || el.scrollTop > 0 || e.touches.length !== 1) { start.current = null; return; }
      start.current = e.touches[0].clientY;
    };
    const onMove = (e: TouchEvent) => {
      if (start.current === null) return;
      const dy = e.touches[0].clientY - start.current;
      if (dy <= 0 || el.scrollTop > 0) { pullRef.current = 0; setPull(0); return; }
      pullRef.current = Math.min(dy * 0.5, 120); // resistance
      setPull(pullRef.current);
    };
    const onEnd = async () => {
      const done = pullRef.current >= TRIGGER;
      start.current = null;
      pullRef.current = 0;
      if (!done) { setPull(0); return; }
      busyRef.current = true;
      setBusy(true);
      setPull(TRIGGER);
      // send anything waiting (best effort, never longer than 8 seconds), then update
      if (navigator.onLine) {
        await Promise.race([Promise.resolve(SyncEngine.run()).catch(() => undefined), new Promise((r) => window.setTimeout(r, 8000))]);
      }
      const r = await updateApp();
      if (r === "offline") {
        setNote("You are offline - connect to update.");
        busyRef.current = false;
        setBusy(false);
        setPull(0);
        window.setTimeout(() => setNote(null), 3500);
      }
    };

    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: true });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", onEnd);
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
    };
  }, []);

  const ready = pull >= TRIGGER;
  return (
    <main ref={host} className="flex-grow-1 overflow-auto p-3 capture-ptr-host">
      <div className="capture-ptr" style={{ height: pull, opacity: Math.min(1, pull / 40) }} aria-hidden={pull === 0}>
        <span className={`capture-ptr-badge ${busy ? "busy" : ""}`}>
          <span className={busy ? "capture-spin d-inline-block" : "d-inline-block"} style={{ transform: busy ? undefined : `rotate(${ready ? 180 : 0}deg)`, transition: "transform .2s" }} aria-hidden="true">{busy ? "↻" : "↓"}</span>
          {busy ? "Updating…" : ready ? "Release to update" : "Pull down to update"}
        </span>
      </div>
      {note && <div className="alert alert-warning small py-2">{note}</div>}
      {children}
    </main>
  );
}
