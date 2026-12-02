import { downloadBook, Sheet, colName, type St } from "./xlsxBook";
import type { ReadSheet, Val } from "./xlsxReader";

/**
 * Class score sheet (Excel) - one workbook per class and term.
 *   1. "How to use"     opens first: four easy steps
 *   2. "Enter Scores"   one row per learner, SBA + Exam columns for EVERY subject of the class's level
 *   3. "_setup"         hidden: the ids the upload needs (class, term, subjects, learners)
 * Marks already saved are pre-filled, so the sheet can be topped up and uploaded again.
 * Blank cells are never uploaded, so nothing already saved is erased.
 */
export const MAX_MARK = 50;
const MAGIC = "EDULINK-SCORES-V1";
const FIRST_ROW = 5;
const NAVY = "#0A1F44";
const LINE = "#CBD5E8";

export interface SheetSubject {
  id: string;
  name: string;
}
export interface SheetLearner {
  id: string;
  code: string;
  name: string;
}
export interface SheetInput {
  school: string;
  className: string;
  termName: string;
  classId: string;
  termId: string;
  subjects: SheetSubject[];
  learners: SheetLearner[];
  /** key `${learnerId}:${subjectId}` */
  existing: Map<string, { sba: number | null; exam: number | null }>;
}

export function downloadScoreSheet(o: SheetInput): void {
  const n = o.subjects.length;
  const lastCol = 3 + 2 * n; // last score column
  const checkCol = lastCol + 1;
  const lastRow = FIRST_ROW + Math.max(o.learners.length, 1) - 1;
  const date = new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
  const banner = (g: [string, string]): St => ({ grad: g, deg: 0, color: "#FFFFFF", b: true, sz: 20, v: "center", indent: 1 });
  const sub = (g: [string, string]): St => ({ grad: g, deg: 0, color: "#EAF2FE", sz: 11, v: "center", indent: 1 });
  const sect = (g: [string, string]): St => ({ grad: g, deg: 0, color: "#FFFFFF", b: true, sz: 13, v: "center", indent: 1 });

  // ---------------- How to use
  const gd = new Sheet("How to use");
  gd.tab = "F0A500";
  gd.widths = [2, 12, 100];
  const G1: [string, string] = ["#0A1F44", "#7A5CFA"];
  gd.merge(1, 2, 1, 3, { v: "CLASS SCORE SHEET: HOW TO USE", s: banner(G1) });
  gd.heights.set(1, 38);
  gd.merge(2, 2, 2, 3, { v: `${o.school}  |  ${o.className}  |  ${o.termName}  |  Made on ${date}`, s: sub(G1) });
  gd.heights.set(2, 24);
  gd.merge(4, 2, 4, 3, { v: "4 EASY STEPS", s: sect(["#0B5E6E", "#16A3B8"]) });
  gd.heights.set(4, 26);
  const steps: [string, string][] = [
    ["Step 1", 'Open the "Enter Scores" tab (at the bottom of the screen). Every learner of the class is already listed, and every subject has two columns: SBA and Exam.'],
    ["Step 2", `Type each mark in the white boxes. Each mark must be a number from 0 to ${MAX_MARK}. No mark yet? Leave the box empty. Names, IDs and headings are locked, so you cannot spoil them.`],
    ["Step 3", "Save the file (keep it as .xlsx). Do not rename the tabs."],
    ["Step 4", 'Go back to EduLink GH: Assessment entry > pick this class > "Excel template" > "Upload filled file". Check the summary, then press "Save scores". Done!'],
  ];
  steps.forEach(([a, t], i) => {
    const r = 5 + i;
    gd.set(r, 2, { v: a, s: { grad: ["#1C6FEB", "#7A5CFA"], deg: 0, color: "#FFFFFF", b: true, h: "center", v: "center", border: LINE } });
    gd.set(r, 3, { v: t, s: { fill: i % 2 ? "#F3F6FC" : "#FFFFFF", border: LINE, wrap: true, v: "center", indent: 1, sz: 12 } });
    gd.heights.set(r, 46);
  });
  gd.merge(10, 2, 10, 3, { v: "GOOD TO KNOW", s: sect(["#0A5C3F", "#2DBE8C"]) });
  gd.heights.set(10, 26);
  const tips = [
    "Marks that are already saved in the system appear in the sheet. Change a mark by typing over it.",
    "Empty boxes are skipped when you upload, so nothing already saved is ever erased by an empty box.",
    `Pasting from another file? Use Paste Special > Values (Ctrl+Alt+V, then V). Anything that is not a number from 0 to ${MAX_MARK} is rejected by the sheet or listed and skipped on upload.`,
    'The last column, "Row check", turns red if a row has a wrong entry, and shows OK when the row is fine.',
    "A learner who joined the class after this sheet was made is not in it. Download a fresh sheet to get them.",
    "This sheet only works for the class and term named at the top. Uploading it for a different class is refused.",
  ];
  tips.forEach((t, i) => {
    const r = 11 + i;
    gd.merge(r, 2, r, 3, { v: "•  " + t, s: { fill: i % 2 ? "#F3F6FC" : "#FFFFFF", border: LINE, wrap: true, v: "center", indent: 1, sz: 12 } });
    gd.heights.set(r, 32);
  });
  gd.merge(18, 2, 18, 3, { v: `SUBJECTS IN THIS SHEET (${n})`, s: sect(["#7A4B00", "#F0A500"]) });
  gd.heights.set(18, 26);
  gd.merge(19, 2, 19, 3, { v: o.subjects.map((s) => s.name).join("   |   ") || "(no subjects set up for this level)", s: { fill: "#FFF8E1", border: LINE, wrap: true, v: "center", indent: 1, b: true, sz: 12 } });
  gd.heights.set(19, Math.max(34, 20 * Math.ceil(o.subjects.map((s) => s.name).join("   |   ").length / 100)));

  // ---------------- Enter Scores
  const sh = new Sheet("Enter Scores");
  sh.tab = "1C6FEB";
  sh.widths = [6, 18, 32, ...o.subjects.flatMap(() => [11, 11]), 30];
  sh.merge(1, 1, 1, checkCol, { v: `${o.school}  |  ${o.className}  |  ${o.termName}`, s: { grad: G1, deg: 0, color: "#FFFFFF", b: true, sz: 15, v: "center", indent: 1 } });
  sh.heights.set(1, 30);
  sh.merge(2, 1, 2, checkCol, { v: `Type each mark (0 to ${MAX_MARK}) in the white boxes. Leave empty if there is no mark yet. Only the white boxes can be edited.`, s: { fill: "#FFF4C2", color: "#7A4B00", b: true, v: "center", indent: 1 } });
  sh.heights.set(2, 24);
  const head: St = { grad: [NAVY, "#1C6FEB"], deg: 0, color: "#FFFFFF", b: true, h: "center", v: "center", wrap: true, border: LINE };
  const head2: St = { grad: ["#4B5B7C", "#8A9BBF"], deg: 0, color: "#FFFFFF", b: true, h: "center", v: "center", wrap: true, border: LINE };
  sh.merge(3, 1, 4, 1, { v: "No.", s: head });
  sh.merge(3, 2, 4, 2, { v: "Student ID", s: head });
  sh.merge(3, 3, 4, 3, { v: "Learner name", s: head });
  o.subjects.forEach((s, k) => {
    sh.merge(3, 4 + 2 * k, 3, 5 + 2 * k, { v: s.name, s: head });
    sh.set(4, 4 + 2 * k, { v: `SBA /${MAX_MARK}`, s: head2 });
    sh.set(4, 5 + 2 * k, { v: `Exam /${MAX_MARK}`, s: head2 });
  });
  sh.merge(3, checkCol, 4, checkCol, { v: "Row check (automatic)", s: { grad: ["#0A5C3F", "#2DBE8C"], deg: 0, color: "#FFFFFF", b: true, h: "center", v: "center", wrap: true, border: LINE } });
  sh.heights.set(3, 34);
  sh.heights.set(4, 22);

  const lock: St = { fill: "#EEF2F9", border: LINE, v: "center", color: "#1B2A41" };
  const open: St = { unlocked: true, border: LINE, v: "center", h: "center", fill: "#FFFFFF", fmt: "0.##" };
  const rangeScores = `${colName(4)}${FIRST_ROW}:${colName(lastCol)}${lastRow}`;
  o.learners.forEach((l, i) => {
    const r = FIRST_ROW + i;
    sh.set(r, 1, { v: i + 1, s: { ...lock, h: "center" } });
    sh.set(r, 2, { v: l.code, s: lock });
    sh.set(r, 3, { v: l.name, s: { ...lock, b: true, indent: 1 } });
    o.subjects.forEach((s, k) => {
      const ex = o.existing.get(`${l.id}:${s.id}`);
      sh.set(r, 4 + 2 * k, { v: ex?.sba ?? null, s: open });
      sh.set(r, 5 + 2 * k, { v: ex?.exam ?? null, s: open });
    });
    const rg = `${colName(4)}${r}:${colName(lastCol)}${r}`;
    const f = n
      ? `IF(COUNTA(${rg})=0,"",IF(SUMPRODUCT((${rg}<>"")*(NOT(ISNUMBER(${rg}))))+COUNTIF(${rg},">${MAX_MARK}")+COUNTIF(${rg},"<0")>0,"Fix: marks must be 0 to ${MAX_MARK}","OK"))`
      : '""';
    sh.set(r, checkCol, { f, s: { border: LINE, v: "center", b: true, fill: "#FFFFFF", indent: 1 } });
  });
  sh.freeze = [4, 3];
  sh.protectPw = "EduLinkGH-scores";
  const chk = colName(checkCol);
  sh.cfs.push(`<conditionalFormatting sqref="A${FIRST_ROW}:${chk}${lastRow}"><cfRule type="expression" dxfId="3" priority="__P__"><formula>AND($${chk}${FIRST_ROW}&lt;&gt;"",$${chk}${FIRST_ROW}&lt;&gt;"OK")</formula></cfRule></conditionalFormatting>`);
  sh.cfs.push(`<conditionalFormatting sqref="${chk}${FIRST_ROW}:${chk}${lastRow}"><cfRule type="expression" dxfId="4" priority="__P__"><formula>$${chk}${FIRST_ROW}="OK"</formula></cfRule></conditionalFormatting>`);
  if (n && o.learners.length) {
    sh.validations.push(
      `<dataValidation type="decimal" operator="between" allowBlank="1" showInputMessage="1" showErrorMessage="1" errorStyle="stop" errorTitle="Mark" error="Type a number from 0 to ${MAX_MARK}, or leave empty." promptTitle="Mark" prompt="A number from 0 to ${MAX_MARK}. Leave empty if none yet." sqref="${rangeScores}"><formula1>0</formula1><formula2>${MAX_MARK}</formula2></dataValidation>`,
    );
  }

  // ---------------- _setup (hidden)
  const su = new Sheet("_setup");
  su.hidden = true;
  su.widths = [40, 30, 2, 40, 18, 30];
  su.set(1, 1, { v: MAGIC });
  su.set(2, 1, { v: o.classId });
  su.set(3, 1, { v: o.termId });
  su.set(4, 1, { v: n });
  o.subjects.forEach((s, k) => {
    su.set(6 + k, 1, { v: s.id });
    su.set(6 + k, 2, { v: s.name });
  });
  o.learners.forEach((l, i) => {
    su.set(6 + i, 4, { v: l.id });
    su.set(6 + i, 5, { v: l.code });
    su.set(6 + i, 6, { v: l.name });
  });

  const safe = `${o.className} - ${o.termName} - score sheet`.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  downloadBook(`${safe}.xlsx`, [gd, sh, su]);
}

// ---------------------------------------------------------------- reading

export interface ParsedMark {
  studentId: string;
  subjectId: string;
  learner: string;
  subject: string;
  sba: number | null;
  exam: number | null;
}
export interface ParseResult {
  fatal: string | null;
  marks: ParsedMark[];
  problems: string[];
  learners: number;
  subjects: number;
  cells: number;
}

const str = (v: Val | undefined) => (v === null || v === undefined ? "" : String(v).trim());

export function parseScoreSheet(sheets: ReadSheet[], expect: { classId: string; termId: string }): ParseResult {
  const empty = (fatal: string): ParseResult => ({ fatal, marks: [], problems: [], learners: 0, subjects: 0, cells: 0 });
  const su = sheets.find((s) => s.name === "_setup");
  const sc = sheets.find((s) => s.name === "Enter Scores");
  if (!su || !sc || str(su.rows[0]?.[0]) !== MAGIC) return empty("This is not an EduLink GH score sheet. Please download the template from this page and fill that file.");
  if (str(su.rows[1]?.[0]) !== expect.classId) return empty("This sheet was made for a different class. Download the template for the class you selected.");
  if (str(su.rows[2]?.[0]) !== expect.termId) return empty("This sheet was made for a different term. Download a fresh template for this term.");

  const subjects: { id: string; name: string }[] = [];
  const learners: { id: string; code: string; name: string }[] = [];
  for (let r = 5; r < su.rows.length; r++) {
    const row = su.rows[r] ?? [];
    if (str(row[0])) subjects.push({ id: str(row[0]), name: str(row[1]) });
    if (str(row[3])) learners.push({ id: str(row[3]), code: str(row[4]), name: str(row[5]) });
  }

  const marks: ParsedMark[] = [];
  const problems: string[] = [];
  let cells = 0;
  const readMark = (v: Val | undefined, addr: string, who: string): number | null | "bad" => {
    if (v === null || v === undefined) return null;
    const t = String(v).trim().replace(",", ".");
    if (t === "") return null;
    const x = Number(t);
    if (!Number.isFinite(x) || x < 0 || x > MAX_MARK) {
      problems.push(`${addr} (${who}): "${String(v).trim()}" is not a number from 0 to ${MAX_MARK}. Skipped.`);
      return "bad";
    }
    return Math.round(x * 100) / 100;
  };

  learners.forEach((l, i) => {
    const row = sc.rows[FIRST_ROW - 1 + i] ?? [];
    if (str(row[1]) && l.code && str(row[1]) !== l.code) {
      problems.push(`Row ${FIRST_ROW + i}: the Student ID no longer matches ${l.name}. Row skipped. Do not move or sort rows.`);
      return;
    }
    subjects.forEach((s, k) => {
      const a = `${colName(4 + 2 * k)}${FIRST_ROW + i}`;
      const b = `${colName(5 + 2 * k)}${FIRST_ROW + i}`;
      const sba = readMark(row[3 + 2 * k], a, `${l.name}, ${s.name} SBA`);
      const exam = readMark(row[4 + 2 * k], b, `${l.name}, ${s.name} Exam`);
      const gotSba = typeof sba === "number" ? sba : null;
      const gotExam = typeof exam === "number" ? exam : null;
      if (gotSba !== null || gotExam !== null) {
        marks.push({ studentId: l.id, subjectId: s.id, learner: l.name, subject: s.name, sba: gotSba, exam: gotExam });
        cells += (gotSba !== null ? 1 : 0) + (gotExam !== null ? 1 : 0);
      }
    });
  });
  return { fatal: null, marks, problems, learners: learners.length, subjects: subjects.length, cells };
}
