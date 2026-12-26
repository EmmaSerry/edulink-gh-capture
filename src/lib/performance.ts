/**
 * Performance analysis maths, shared (same file) by the web app and the Capture app.
 * Pure functions, no imports. Mirrors the report cards exactly:
 *   subject total = SBA + Exam (each out of 50, capped at 100); a blank SBA or Exam means "not scored";
 *   overall average = mean of the subjects that ARE scored; positions are competition ranks (95, 95, 91 -> 1, 1, 3);
 *   a grade band covers min up to (but not including) the next whole number above its max.
 */

export interface PTerm { id: string; name: string; number: number; year: string; is_active: boolean }
export interface PStudent { id: string; full_name: string; gender: string | null; admission_number: string | null; status?: string }
export interface PSubject { id: string; name: string; short_name: string | null; sort_order: number; in_level: boolean }
export interface PScore { student_id: string; term_id: string; subject_id: string; sba: number | null; exam: number | null }
export interface PBand { level_id: string | null; code: string; label: string; min_score: number; max_score: number }
export interface PBundle {
  class: { id: string; name: string; level_id: string } | null;
  terms: PTerm[];
  students: PStudent[];
  enrollments: { student_id: string; term_id: string; class_id: string }[];
  subjects: PSubject[];
  scores: PScore[];
  bands: PBand[];
}

export interface Grade { code: string; label: string }
export interface LearnerRow {
  studentId: string;
  name: string;
  gender: string | null;
  totals: Record<string, number | null>;
  sba: Record<string, number | null>;
  exam: Record<string, number | null>;
  subjectPos: Record<string, number | null>;
  total: number;
  count: number;
  average: number | null;
  grade: Grade | null;
  position: number | null;
}
export interface SubjectStat {
  subjectId: string; name: string; count: number; average: number | null;
  highest: number | null; lowest: number | null; passRate: number | null; // % scoring 50 or more
}
export interface TermResult {
  term: PTerm;
  rows: LearnerRow[];                 // ranked by position (learners with no scores last)
  subjects: PSubject[];               // subjects of the class's level that have at least one score this term
  subjectStats: SubjectStat[];
  classAverage: number | null;
  scoredLearners: number;
  rosterSize: number;
}
export interface Analysis {
  terms: TermResult[];                // oldest -> newest, only terms in which this class had learners
  allTerms: PTerm[];
}

export function ordinal(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  switch (n % 10) { case 1: return `${n}st`; case 2: return `${n}nd`; case 3: return `${n}rd`; default: return `${n}th`; }
}
export const termLabel = (t: PTerm) => `${t.year} · ${t.name}`;
export const round1 = (n: number | null | undefined) => (n === null || n === undefined ? null : Math.round(n * 10) / 10);
export const fmt = (n: number | null | undefined, d = 1) => (n === null || n === undefined ? "-" : n.toFixed(d));

export function subjectTotal(sba: number | null, exam: number | null): number | null {
  if (sba === null || sba === undefined || exam === null || exam === undefined) return null;
  return Math.min(100, sba + exam);
}

export function bandFor(score: number | null, bands: PBand[], levelId: string | null): Grade | null {
  if (score === null) return null;
  const specific = bands.filter((b) => levelId && b.level_id === levelId);
  const set = specific.length > 0 ? specific : bands.filter((b) => !b.level_id);
  const hit = [...set].sort((a, b) => b.min_score - a.min_score).find((b) => score >= b.min_score && score < b.max_score + 1);
  return hit ? { code: hit.code, label: hit.label } : null;
}

/** Competition ranking: equal values share a rank, the next rank skips. */
export function competitionRank<T>(items: T[], value: (x: T) => number | null): Map<T, number> {
  const scored = items.map((i) => ({ i, v: value(i) })).filter((x): x is { i: T; v: number } => x.v !== null);
  scored.sort((a, b) => b.v - a.v);
  const out = new Map<T, number>();
  let rank = 0, seen = 0, last: number | null = null;
  for (const s of scored) {
    seen++;
    if (s.v !== last) { rank = seen; last = s.v; }
    out.set(s.i, rank);
  }
  return out;
}

export function sortTerms(terms: PTerm[]): PTerm[] {
  return [...terms].sort((a, b) => a.year.localeCompare(b.year) || a.number - b.number);
}

export function analyse(b: PBundle): Analysis {
  const levelId = b.class?.level_id ?? null;
  const allTerms = sortTerms(b.terms);
  const nameOf = new Map(b.students.map((s) => [s.id, s]));
  const levelSubjects = b.subjects.filter((s) => s.in_level).sort((a, c) => a.sort_order - c.sort_order);

  const scoreKey = (sid: string, tid: string, sub: string) => `${sid}|${tid}|${sub}`;
  const scoreMap = new Map<string, PScore>();
  for (const sc of b.scores) scoreMap.set(scoreKey(sc.student_id, sc.term_id, sc.subject_id), sc);

  const results: TermResult[] = [];
  for (const term of allTerms) {
    const roster = b.enrollments.filter((e) => e.term_id === term.id && e.class_id === b.class?.id).map((e) => e.student_id);
    const unique = [...new Set(roster)];
    if (unique.length === 0) continue;

    const rows: LearnerRow[] = unique.map((sid) => {
      const st = nameOf.get(sid);
      const totals: Record<string, number | null> = {};
      const sba: Record<string, number | null> = {};
      const exam: Record<string, number | null> = {};
      let sum = 0, count = 0;
      for (const sub of levelSubjects) {
        const sc = scoreMap.get(scoreKey(sid, term.id, sub.id));
        const t = sc ? subjectTotal(sc.sba, sc.exam) : null;
        totals[sub.id] = t; sba[sub.id] = sc?.sba ?? null; exam[sub.id] = sc?.exam ?? null;
        if (t !== null) { sum += t; count++; }
      }
      const average = count > 0 ? sum / count : null;
      return {
        studentId: sid, name: st?.full_name ?? "Learner", gender: st?.gender ?? null,
        totals, sba, exam, subjectPos: {}, total: sum, count, average,
        grade: bandFor(average, b.bands, levelId), position: null,
      };
    });

    const overallRank = competitionRank(rows, (r) => r.average);
    for (const r of rows) r.position = overallRank.get(r) ?? null;
    for (const sub of levelSubjects) {
      const rk = competitionRank(rows, (r) => r.totals[sub.id]);
      for (const r of rows) r.subjectPos[sub.id] = rk.get(r) ?? null;
    }
    rows.sort((a, c) => (a.position ?? 9999) - (c.position ?? 9999) || a.name.localeCompare(c.name));

    const subjects = levelSubjects.filter((s) => rows.some((r) => r.totals[s.id] !== null));
    const subjectStats: SubjectStat[] = subjects.map((s) => {
      const vals = rows.map((r) => r.totals[s.id]).filter((v): v is number => v !== null);
      const avg = vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : null;
      return {
        subjectId: s.id, name: s.name, count: vals.length, average: avg,
        highest: vals.length ? Math.max(...vals) : null, lowest: vals.length ? Math.min(...vals) : null,
        passRate: vals.length ? (vals.filter((v) => v >= 50).length / vals.length) * 100 : null,
      };
    });
    const avgs = rows.map((r) => r.average).filter((v): v is number => v !== null);
    results.push({
      term, rows, subjects, subjectStats,
      classAverage: avgs.length ? avgs.reduce((x, y) => x + y, 0) / avgs.length : null,
      scoredLearners: avgs.length, rosterSize: unique.length,
    });
  }
  return { terms: results, allTerms };
}

/* ---------------------------------------------------------------- learner trend */
export interface TrendPoint { term: PTerm; average: number | null; position: number | null; classSize: number; subjects: Record<string, number | null> }

/** One learner across EVERY term they have scores in (even terms spent in another class). */
export function learnerTrend(b: PBundle, a: Analysis, studentId: string): TrendPoint[] {
  const out: TrendPoint[] = [];
  for (const term of a.allTerms) {
    const subs: Record<string, number | null> = {};
    let sum = 0, n = 0;
    for (const sc of b.scores) {
      if (sc.student_id !== studentId || sc.term_id !== term.id) continue;
      const t = subjectTotal(sc.sba, sc.exam);
      subs[sc.subject_id] = t;
      if (t !== null) { sum += t; n++; }
    }
    if (n === 0) continue;
    const inClass = a.terms.find((r) => r.term.id === term.id)?.rows.find((r) => r.studentId === studentId);
    const tr = a.terms.find((r) => r.term.id === term.id);
    out.push({
      term, average: sum / n, subjects: subs,
      position: inClass?.position ?? null, classSize: tr?.scoredLearners ?? 0,
    });
  }
  return out;
}

/* ---------------------------------------------------------------- subject analysis */
export type SubjectStatus = "commendable" | "satisfactory" | "attention";
export interface SubjectTrend {
  subjectId: string; name: string;
  series: { term: PTerm; average: number | null; passRate: number | null }[];
  latest: number | null; previous: number | null; change: number | null;
  status: SubjectStatus; reason: string;
}
export interface Thresholds { commendable: number; attention: number; drop: number }
export const DEFAULT_THRESHOLDS: Thresholds = { commendable: 65, attention: 50, drop: 5 };

export function subjectTrends(a: Analysis, t: Thresholds = DEFAULT_THRESHOLDS): SubjectTrend[] {
  const ids = new Map<string, string>();
  for (const r of a.terms) for (const s of r.subjectStats) ids.set(s.subjectId, s.name);
  const out: SubjectTrend[] = [];
  for (const [subjectId, name] of ids) {
    const series = a.terms.map((r) => {
      const st = r.subjectStats.find((s) => s.subjectId === subjectId);
      return { term: r.term, average: st?.average ?? null, passRate: st?.passRate ?? null };
    });
    const have = series.filter((s) => s.average !== null);
    if (have.length === 0) continue;
    const latest = have[have.length - 1].average;
    const previous = have.length > 1 ? have[have.length - 2].average : null;
    const change = latest !== null && previous !== null ? latest - previous : null;
    let status: SubjectStatus = "satisfactory";
    let reason = "Between the commendable and attention levels.";
    if (latest !== null && latest < t.attention) { status = "attention"; reason = `Average ${fmt(latest)} is below ${t.attention}.`; }
    else if (change !== null && change <= -t.drop) { status = "attention"; reason = `Dropped ${fmt(Math.abs(change))} points since the last term.`; }
    else if (latest !== null && latest >= t.commendable) { status = "commendable"; reason = `Average ${fmt(latest)} is ${t.commendable} or more.`; }
    out.push({ subjectId, name, series, latest, previous, change, status, reason });
  }
  return out.sort((x, y) => (y.latest ?? 0) - (x.latest ?? 0));
}

/* ---------------------------------------------------------------- insights */
export interface Mover { studentId: string; name: string; from: number; to: number; change: number }
export function movers(a: Analysis): { improvers: Mover[]; decliners: Mover[]; from?: PTerm; to?: PTerm } {
  if (a.terms.length < 2) return { improvers: [], decliners: [] };
  const prev = a.terms[a.terms.length - 2], last = a.terms[a.terms.length - 1];
  const prevBy = new Map(prev.rows.map((r) => [r.studentId, r]));
  const all: Mover[] = [];
  for (const r of last.rows) {
    const p = prevBy.get(r.studentId);
    if (r.average !== null && p && p.average !== null) all.push({ studentId: r.studentId, name: r.name, from: p.average, to: r.average, change: r.average - p.average });
  }
  return {
    improvers: [...all].filter((m) => m.change > 0).sort((x, y) => y.change - x.change).slice(0, 10),
    decliners: [...all].filter((m) => m.change < 0).sort((x, y) => x.change - y.change).slice(0, 10),
    from: prev.term, to: last.term,
  };
}

export interface AtRisk { studentId: string; name: string; average: number | null; reasons: string[] }
export function atRisk(a: Analysis, t: Thresholds = DEFAULT_THRESHOLDS): AtRisk[] {
  const last = a.terms[a.terms.length - 1];
  if (!last) return [];
  const prev = a.terms.length > 1 ? a.terms[a.terms.length - 2] : null;
  const prevBy = new Map((prev?.rows ?? []).map((r) => [r.studentId, r]));
  const out: AtRisk[] = [];
  const expected = last.subjects.length;
  for (const r of last.rows) {
    const reasons: string[] = [];
    if (r.average === null) reasons.push("No scores recorded this term");
    else {
      if (r.average < t.attention) reasons.push(`Average ${fmt(r.average)} is below ${t.attention}`);
      const p = prevBy.get(r.studentId);
      if (p?.average !== null && p?.average !== undefined && r.average - p.average <= -10) reasons.push(`Dropped ${fmt(p.average - r.average)} points since last term`);
      if (expected > 0 && r.count < expected) reasons.push(`Only ${r.count} of ${expected} subjects scored`);
      const weak = last.subjects.filter((s) => (r.totals[s.id] ?? 100) < 40).map((s) => s.name);
      if (weak.length >= 3) reasons.push(`Below 40 in ${weak.length} subjects`);
    }
    if (reasons.length) out.push({ studentId: r.studentId, name: r.name, average: r.average, reasons });
  }
  return out.sort((x, y) => (x.average ?? -1) - (y.average ?? -1));
}

export function gradeDistribution(rows: LearnerRow[]): { code: string; label: string; count: number }[] {
  const map = new Map<string, { code: string; label: string; count: number }>();
  for (const r of rows) {
    if (!r.grade) continue;
    const e = map.get(r.grade.code) ?? { code: r.grade.code, label: r.grade.label, count: 0 };
    e.count++; map.set(r.grade.code, e);
  }
  return [...map.values()];
}

export function genderComparison(t: TermResult): { gender: string; learners: number; average: number | null }[] {
  const out: { gender: string; learners: number; average: number | null }[] = [];
  for (const g of ["F", "M"]) {
    const rs = t.rows.filter((r) => r.gender === g && r.average !== null);
    out.push({ gender: g === "F" ? "Girls" : "Boys", learners: rs.length, average: rs.length ? rs.reduce((x, y) => x + (y.average as number), 0) / rs.length : null });
  }
  return out;
}

/* ---------------------------------------------------------------- CSV */
export function toCsv(rows: (string | number | null)[][]): string {
  return rows.map((r) => r.map((c) => {
    const s = c === null || c === undefined ? "" : String(c);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(",")).join("\r\n");
}
export function downloadCsv(name: string, rows: (string | number | null)[][]) {
  const blob = new Blob(["\ufeff" + toCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
