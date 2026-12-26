import { useEffect, useMemo, useState } from "react";
import { useCaptureAuth } from "@contexts/CaptureAuthContext";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { rest } from "@/lib/supabaseClient";
import { captureDb } from "@/lib/offlineDb";
import type { ClassRow } from "@/types/database";
import { analyse, fmt, ordinal, termLabel, type PBundle } from "@/lib/performance";

const CACHE = (id: string) => `edulink.rankings.${id}`;

export function CaptureRankings() {
  const { profile } = useCaptureAuth();
  const online = useOnlineStatus();
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [classId, setClassId] = useState("");
  const [bundle, setBundle] = useState<PBundle | null>(null);
  const [updated, setUpdated] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [subject, setSubject] = useState("overall");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const all = await captureDb.classes.toArray();
      const mine = profile?.role === "teacher" ? all.filter((c) => c.class_teacher_id === profile.id) : all;
      mine.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      setClasses(mine);
      if (mine.length > 0) setClassId((c) => c || mine[0].id);
    })();
  }, [profile?.id, profile?.role]);

  useEffect(() => {
    if (!classId) return;
    let cancelled = false;
    setError(null); setSubject("overall");
    // show what was last downloaded straight away, then refresh when online
    try {
      const raw = localStorage.getItem(CACHE(classId));
      if (raw) {
        const c = JSON.parse(raw) as { at: string; bundle: PBundle };
        setBundle(c.bundle); setUpdated(c.at);
      } else { setBundle(null); setUpdated(null); }
    } catch { setBundle(null); setUpdated(null); }
    if (!online) return;
    setLoading(true);
    rest.rpc<PBundle>("performance_bundle", { p_class_id: classId })
      .then((b) => {
        if (cancelled) return;
        const at = new Date().toISOString();
        setBundle(b); setUpdated(at);
        try { localStorage.setItem(CACHE(classId), JSON.stringify({ at, bundle: b })); } catch { /* storage full */ }
      })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : "Could not load rankings."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [classId, online]);

  const analysis = useMemo(() => (bundle ? analyse(bundle) : null), [bundle]);
  const subjectList = analysis && analysis.terms.length ? analysis.terms[analysis.terms.length - 1].subjects : [];
  const terms = analysis ? [...analysis.terms].reverse() : [];
  useEffect(() => { if (terms.length && (!open || !terms.some((t) => t.term.id === open))) setOpen(terms[0].term.id); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [analysis]);

  return (
    <div>
      <h1 className="h4 mb-1">Class rankings</h1>
      <p className="text-muted small">Overall position of each learner in the class, term after term.</p>

      <div className="actrs-card p-3 mb-3">
        <label className="form-label small mb-1">Class</label>
        <select className="form-select mb-2" value={classId} onChange={(e) => setClassId(e.target.value)}>
          {classes.length === 0 && <option value="">No class on this phone</option>}
          {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        {subjectList.length > 0 && (
          <>
            <label className="form-label small mb-1">Rank by</label>
            <select className="form-select" value={subject} onChange={(e) => setSubject(e.target.value)}>
              <option value="overall">All subjects (overall)</option>
              {subjectList.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </>
        )}
        <p className="small text-muted mt-2 mb-0">
          {loading ? "Updating…" : updated ? `Last updated ${new Date(updated).toLocaleString()}` : online ? "" : "Connect to the internet once to download the rankings."}
          {!online && updated ? " (offline copy)" : ""}
        </p>
      </div>

      {error && <div className="alert alert-danger small">{error}</div>}
      {analysis && analysis.terms.length === 0 && <div className="actrs-card p-3 text-muted small">No scores have been entered for this class yet.</div>}

      {terms.map((t, idx) => {
        const prev = terms[idx + 1];
        const prevPos = new Map(prev?.rows.map((r) => [r.studentId, r.position]) ?? []);
        const isOpen = open === t.term.id;
        const rows = subject === "overall"
          ? t.rows.map((r) => ({ id: r.studentId, name: r.name, pos: r.position, main: fmt(r.average), grade: r.grade?.code ?? "-", prev: prevPos.get(r.studentId) ?? null }))
          : [...t.rows].filter((r) => r.totals[subject] !== null && r.totals[subject] !== undefined)
              .sort((a, b) => (a.subjectPos[subject] ?? 9999) - (b.subjectPos[subject] ?? 9999))
              .map((r) => ({ id: r.studentId, name: r.name, pos: r.subjectPos[subject] ?? null, main: String(r.totals[subject]), grade: "", prev: null as number | null }));
        return (
          <div className="actrs-card mb-2" key={t.term.id}>
            <button className="btn w-100 text-start d-flex justify-content-between align-items-center p-3" onClick={() => setOpen(isOpen ? null : t.term.id)}>
              <span>
                <span className="fw-semibold d-block">{termLabel(t.term)}</span>
                <span className="small text-muted">{t.scoredLearners} learners · class average {fmt(t.classAverage)}</span>
              </span>
              <span>{isOpen ? "▲" : "▼"}</span>
            </button>
            {isOpen && (
              <div className="px-3 pb-3">
                <table className="table table-sm align-middle mb-0">
                  <thead><tr><th>Pos.</th><th>Learner</th><th className="text-end">{subject === "overall" ? "Avg" : "Total"}</th>{subject === "overall" && <th className="text-center">Gr.</th>}{subject === "overall" && prev && <th className="text-center">vs last</th>}</tr></thead>
                  <tbody>
                    {rows.map((r) => {
                      const move = r.pos !== null && r.prev !== null ? r.prev - r.pos : null;
                      return (
                        <tr key={r.id}>
                          <td className="fw-semibold">{r.pos ? ordinal(r.pos) : "-"}</td>
                          <td>{r.name}</td>
                          <td className="text-end">{r.main}</td>
                          {subject === "overall" && <td className="text-center">{r.grade}</td>}
                          {subject === "overall" && prev && (
                            <td className="text-center small">
                              {move === null ? "-" : move === 0 ? "=" : move > 0 ? <span className="text-success">▲ {move}</span> : <span className="text-danger">▼ {-move}</span>}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
