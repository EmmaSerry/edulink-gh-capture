/**
 * The only way any screen writes data in this app - every capture
 * action becomes one outbox row and returns immediately, whether or not
 * a connection exists right now. SyncEngine (fired-and-forgotten right
 * after enqueueing, so it sends immediately when there IS a connection)
 * is solely responsible for actually reaching the server.
 */
import {
  captureDb,
  type RegisterStudentPayload,
  type UpsertScorePayload,
  type UpsertSkillRatingPayload,
  type UpsertReportFieldsPayload,
  type RecordPaymentPayload,
} from "@/lib/offlineDb";
import { SyncEngine } from "@/services/SyncEngine";
import { rest } from "@/lib/supabaseClient";

/** Thrown when the learner looks like one already registered. The screen must show the
 *  lines and let the person abort or confirm; then call registerStudent again with
 *  { confirmedDuplicate: true }. */
export class DuplicateFoundError extends Error {
  lines: string[];
  constructor(lines: string[]) {
    super("This learner may already be registered.");
    this.name = "DuplicateFoundError";
    this.lines = lines;
  }
}

interface ServerDup {
  full_name: string;
  date_of_birth: string;
  status: string;
  class_name: string | null;
  scope: string;
  match_kind: string;
}

/** Asks the server when online (finds learners not on this phone). Never blocks for long and
 *  never fails the registration if the check itself cannot run. */
async function findServerDuplicates(p: RegisterStudentPayload): Promise<string[]> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return [];
  try {
    const call = rest.rpc<ServerDup[]>("find_duplicate_learners", {
      p_school_id: p.schoolId,
      p_first_name: p.firstName,
      p_last_name: p.lastName,
      p_date_of_birth: p.dateOfBirth,
      p_middle_name: null,
      p_class_id: p.classId,
      p_exclude_student_id: null,
    });
    const rows = await Promise.race<ServerDup[] | null>([call, new Promise<null>((r) => setTimeout(() => r(null), 7000))]);
    return (rows ?? [])
      .filter((d) => d.scope === "class" || d.scope === "school")
      .map((d) => {
        const st = d.status && d.status !== "ACTIVE" ? ` (${d.status.toLowerCase().replace("_", " ")})` : "";
        const kind = d.match_kind === "exact" ? "Same name and date of birth" : d.match_kind === "similar" ? "Very similar name" : "Same name, different date of birth";
        return `${d.full_name}${st}, born ${d.date_of_birth}${d.class_name ? ", " + d.class_name : ""} - ${kind}`;
      });
  } catch {
    return [];
  }
}


function newClientId(): string {
  return crypto.randomUUID();
}

function norm(v: string | null | undefined): string {
  return (v ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** Works offline: looks for the same learner among the learners already on this
 *  phone (this school) and registrations waiting to be sent, and asks the
 *  teacher to confirm if one looks the same. */
async function findLocalDuplicates(p: RegisterStudentPayload): Promise<string[]> {
  const first = norm(p.firstName);
  const last = norm(p.lastName);
  const lines: string[] = [];
  const same = (f: string, l: string) => (f === first && l === last) || (f === last && l === first);

  const students = await captureDb.students.toArray();
  const enrolls = await captureDb.enrollments.filter((e) => !!e.is_current).toArray();
  const classOf = new Map(enrolls.map((e) => [e.student_id, e.class_id]));
  for (const s of students) {
    if (s.school_id !== p.schoolId) continue;
    const sameDob = s.date_of_birth === p.dateOfBirth;
    const nameMatch = same(norm(s.first_name), norm(s.last_name));
    const partMatch =
      [norm(s.first_name), norm(s.last_name)].some((x) => x === first || x === last);
    let kind: string | null = null;
    if (nameMatch && sameDob) kind = "Same name and date of birth";
    else if (sameDob && partMatch) kind = "Same date of birth and a similar name";
    else if (nameMatch) kind = "Same name, different date of birth";
    if (!kind) continue;
    const inClass = classOf.get(s.id) === p.classId;
    const status = s.status !== "ACTIVE" ? ` (${s.status.toLowerCase().replace("_", " ")})` : "";
    lines.push(`${s.first_name} ${s.last_name}${status} - ${kind}${inClass ? " in this class" : " in this school"}`);
    if (lines.length >= 6) break;
  }

  const pending = await captureDb.outbox.where("type").equals("REGISTER_STUDENT").toArray();
  for (const o of pending) {
    if (o.status === "SYNCED" || o.status === "FAILED") continue;
    const q = o.payload as RegisterStudentPayload;
    if (same(norm(q.firstName), norm(q.lastName))) {
      lines.push(`${q.firstName} ${q.lastName}, born ${q.dateOfBirth} - already registered on this phone and waiting to be sent`);
    }
  }
  return lines;
}

export const CaptureService = {
  async registerStudent(payload: RegisterStudentPayload, opts?: { confirmedDuplicate?: boolean }): Promise<string> {
    if (!opts?.confirmedDuplicate) {
      const local = await findLocalDuplicates(payload);
      const server = await findServerDuplicates(payload);
      const seen = new Set(local.map((l) => l.toLowerCase().split(" - ")[0].replace(/[^a-z]/g, "")));
      const extra = server.filter((l) => !seen.has(l.toLowerCase().split(",")[0].replace(/[^a-z]/g, "")));
      const all = [...local, ...extra];
      if (all.length > 0) throw new DuplicateFoundError(all);
    }
    const clientId = newClientId();
    await captureDb.outbox.add({
      clientId,
      type: "REGISTER_STUDENT",
      payload,
      status: "PENDING",
      error: null,
      createdAt: new Date().toISOString(),
      syncedAt: null,
      resultLabel: null,
    });
    void SyncEngine.run();
    return clientId;
  },

  async upsertScore(payload: UpsertScorePayload): Promise<string> {
    const clientId = newClientId();
    await captureDb.outbox.add({
      clientId,
      type: "UPSERT_SCORE",
      payload,
      status: "PENDING",
      error: null,
      createdAt: new Date().toISOString(),
      syncedAt: null,
      resultLabel: null,
    });
    void SyncEngine.run();
    return clientId;
  },

  async upsertSkillRating(payload: UpsertSkillRatingPayload): Promise<string> {
    const clientId = newClientId();
    await captureDb.outbox.add({
      clientId,
      type: "UPSERT_SKILL_RATING",
      payload,
      status: "PENDING",
      error: null,
      createdAt: new Date().toISOString(),
      syncedAt: null,
      resultLabel: null,
    });
    void SyncEngine.run();
    return clientId;
  },

  async upsertReportFields(payload: UpsertReportFieldsPayload): Promise<string> {
    const clientId = newClientId();
    await captureDb.outbox.add({
      clientId,
      type: "UPSERT_REPORT_FIELDS",
      payload,
      status: "PENDING",
      error: null,
      createdAt: new Date().toISOString(),
      syncedAt: null,
      resultLabel: null,
    });
    void SyncEngine.run();
    return clientId;
  },

  async recordPayment(payload: RecordPaymentPayload): Promise<string> {
    const clientId = newClientId();
    await captureDb.outbox.add({
      clientId,
      type: "RECORD_PAYMENT",
      payload,
      status: "PENDING",
      error: null,
      createdAt: new Date().toISOString(),
      syncedAt: null,
      resultLabel: null,
    });
    void SyncEngine.run();
    return clientId;
  },
};
