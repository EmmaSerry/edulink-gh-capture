import { useState, type ReactNode } from "react";

/**
 * In-page confirmation box. Replaces window.confirm / window.prompt, which many
 * phones block or hide when the app is installed on the home screen.
 */
export function ActionDialog({
  title,
  children,
  confirmLabel,
  cancelLabel = "Cancel",
  danger,
  requireText,
  busy,
  error,
  onConfirm,
  onCancel,
}: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  /** When set, the person must type exactly this (e.g. DELETE) before Confirm works. */
  requireText?: string;
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const [typed, setTyped] = useState("");
  const ok = !requireText || typed.trim() === requireText;
  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,.55)",
        zIndex: 2000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div className="actrs-card p-3" style={{ maxWidth: 420, width: "100%", maxHeight: "90vh", overflowY: "auto", background: "var(--bs-body-bg, #fff)" }}>
        <h2 className={`h6 fw-bold mb-2 ${danger ? "text-danger" : ""}`}>{title}</h2>
        <div className="small mb-3">{children}</div>
        {requireText && (
          <div className="mb-3">
            <label className="form-label small mb-1">
              Type <strong>{requireText}</strong> to confirm
            </label>
            <input
              className="form-control"
              value={typed}
              autoCapitalize="characters"
              autoComplete="off"
              onChange={(e) => setTyped(e.target.value)}
            />
          </div>
        )}
        {error && <div className="alert alert-danger py-2 small">{error}</div>}
        <div className="d-flex gap-2">
          <button type="button" className="btn btn-outline-secondary flex-fill" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn flex-fill ${danger ? "btn-danger" : "btn-primary"}`}
            onClick={onConfirm}
            disabled={!ok || busy}
          >
            {busy ? "Please wait..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
