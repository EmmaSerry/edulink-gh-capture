import { useRef, useState } from "react";
import { CaptureService } from "@/services/CaptureService";
import { downloadScoreSheet, parseScoreSheet, type ParseResult, type SheetInput } from "@/lib/scoresheet/scoreSheet";
import { readXlsx } from "@/lib/scoresheet/xlsxReader";

export interface SavedMark {
  studentId: string;
  subjectId: string;
  sba: number | null;
  exam: number | null;
}

/**
 * "Excel score sheet": 1) download the class sheet, 2) fill it in Excel, 3) upload it here,
 * look at the summary, press Save. Works for one class and the current term.
 */
export function ScoreSheetDialog({
  sheet,
  onClose,
  onSaved,
}: {
  sheet: SheetInput;
  onClose: () => void;
  onSaved: (marks: SavedMark[]) => void;
}) {
  const [parsed, setParsed] = useState<ParseResult | null>(null);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const input = useRef<HTMLInputElement | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    setParsed(null);
    setDone(null);
    setFileName(file.name);
    try {
      const sheets = await readXlsx(await file.arrayBuffer());
      const res = parseScoreSheet(sheets, { classId: sheet.classId, termId: sheet.termId });
      if (res.fatal) setError(res.fatal);
      else setParsed(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read this file.");
    }
  }

  async function save() {
    if (!parsed) return;
    setBusy(true);
    setError(null);
    try {
      // Each mark goes into the phone's send-queue, so this works with no internet too.
      for (const m of parsed.marks) {
        if (m.sba !== null)
          await CaptureService.upsertScore({ studentId: m.studentId, termId: sheet.termId, subjectId: m.subjectId, classId: sheet.classId, field: "sbaScore", value: m.sba });
        if (m.exam !== null)
          await CaptureService.upsertScore({ studentId: m.studentId, termId: sheet.termId, subjectId: m.subjectId, classId: sheet.classId, field: "examScore", value: m.exam });
      }
      onSaved(parsed.marks.map((m) => ({ studentId: m.studentId, subjectId: m.subjectId, sba: m.sba, exam: m.exam })));
      setDone(parsed.cells);
      setParsed(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the scores.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.6)", zIndex: 2000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div className="actrs-card p-4" style={{ maxWidth: 640, width: "100%", maxHeight: "92vh", overflowY: "auto", background: "var(--bs-body-bg, #fff)" }}>
        <div className="d-flex justify-content-between align-items-start mb-2">
          <div>
            <h2 className="h5 mb-0">Excel score sheet</h2>
            <div className="text-muted small">
              {sheet.className} &middot; {sheet.termName}
            </div>
          </div>
          <button type="button" className="btn-close" aria-label="Close" onClick={onClose} />
        </div>

        <div className="mb-3 p-3 rounded" style={{ background: "rgba(28,111,235,.08)" }}>
          <div className="fw-semibold mb-1">Step 1. Download the sheet</div>
          <div className="small text-muted mb-2">It already lists every learner and every subject. Fill in the marks in Excel and save.</div>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => downloadScoreSheet(sheet)} disabled={sheet.learners.length === 0 || sheet.subjects.length === 0}>
            <i className="bi bi-file-earmark-excel me-1" />
            Download Excel sheet
          </button>
          {(sheet.learners.length === 0 || sheet.subjects.length === 0) && (
            <div className="small text-danger mt-1">This class has no learners or no subjects yet.</div>
          )}
        </div>

        <div className="mb-3 p-3 rounded" style={{ background: "rgba(25,135,84,.08)" }}>
          <div className="fw-semibold mb-1">Step 2. Upload the filled sheet</div>
          <input ref={input} type="file" accept=".xlsx" className="d-none" onChange={(e) => void pick(e.target.files?.[0])} />
          <button type="button" className="btn btn-success btn-sm" onClick={() => input.current?.click()}>
            <i className="bi bi-upload me-1" />
            Choose filled file
          </button>
          {fileName && <span className="small text-muted ms-2">{fileName}</span>}
        </div>

        {error && <div className="alert alert-danger py-2 small">{error}</div>}

        {parsed && (
          <div className="mb-3">
            <div className="fw-semibold mb-1">Step 3. Check and save</div>
            <div className="alert alert-info py-2 small mb-2">
              <strong>{parsed.cells}</strong> marks found for <strong>{new Set(parsed.marks.map((m) => m.studentId)).size}</strong> of {parsed.learners} learners across{" "}
              <strong>{parsed.subjects}</strong> subjects. Empty boxes are ignored.
            </div>
            {parsed.problems.length > 0 && (
              <div className="alert alert-warning py-2 small mb-2">
                <div className="fw-semibold">{parsed.problems.length} entr{parsed.problems.length === 1 ? "y was" : "ies were"} skipped:</div>
                <ul className="mb-0 ps-3">
                  {parsed.problems.slice(0, 12).map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
                {parsed.problems.length > 12 && <div>…and {parsed.problems.length - 12} more.</div>}
              </div>
            )}
            <button type="button" className="btn btn-primary" disabled={busy || parsed.cells === 0} onClick={() => void save()}>
              {busy ? "Saving…" : `Save ${parsed.cells} marks`}
            </button>
            {parsed.cells === 0 && <span className="small text-muted ms-2">Nothing to save: the sheet has no marks yet.</span>}
          </div>
        )}

        {done !== null && (
          <div className="alert alert-success py-2 mb-0">
            Saved {done} marks on this phone. They are sent to the server when there is internet.
          </div>
        )}
      </div>
    </div>
  );
}
