import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useCaptureAuth } from "@contexts/CaptureAuthContext";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { useOutboxStatus } from "@/hooks/useOutboxStatus";
import { LookupSyncService } from "@/services/LookupSyncService";
import { SyncEngine } from "@/services/SyncEngine";
import { MockCaptureService, onMockChange } from "@/services/MockCaptureService";
import { AttendanceCaptureService, onAttendanceChange } from "@/services/AttendanceCaptureService";
import { getLastLookupSyncAt, captureDb } from "@/lib/offlineDb";
import { UpdateAppButton } from "@/components/UpdateAppButton";
import { CaptureCountUp } from "@/components/CaptureCountUp";
import { IconPersonPlus, IconClipboardCheck, IconNotebook, IconCash, IconChart, IconSync } from "@/components/CaptureIcons";

// Same role set as CaptureLayout.tsx / CaptureFees.tsx. District
// administrators have no access to finances.
const FEE_MANAGER_ROLES = new Set(["bursar", "school_admin", "platform_admin"]);
// Mock exam marks entry: same people who can enter marks in the web app.
const MOCK_ROLES = new Set(["school_admin", "teacher", "platform_admin"]);
// Daily attendance register: class teachers and school administrators.
const ATTENDANCE_ROLES = new Set(["school_admin", "teacher", "platform_admin"]);
import type { TermRow } from "@/types/database";

function formatWhen(iso: string | null): string {
  if (!iso) return "Never";
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hr ago`;
  return new Date(iso).toLocaleString();
}

export function CaptureHome() {
  const { profile } = useCaptureAuth();
  const online = useOnlineStatus();
  const { pending, failed, syncing } = useOutboxStatus();
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [term, setTerm] = useState<TermRow | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [studentCount, setStudentCount] = useState<number | null>(null);
  const [mockPending, setMockPending] = useState(0);
  const [attPending, setAttPending] = useState(0);

  useEffect(() => {
    void getLastLookupSyncAt().then(setLastSync);
    void captureDb.terms.filter((t) => t.is_active).first().then((t) => setTerm(t ?? null));
    void captureDb.students.count().then(setStudentCount);
    const loadMock = () => void MockCaptureService.pendingCount().then(setMockPending);
    loadMock();
    const loadAtt = () => void AttendanceCaptureService.pendingCount().then(setAttPending);
    loadAtt();
    const offMock = onMockChange(loadMock);
    const offAtt = onAttendanceChange(loadAtt);
    return () => {
      offMock();
      offAtt();
    };
  }, []);

  async function handleRefresh() {
    setRefreshing(true);
    setRefreshError(null);
    try {
      await LookupSyncService.syncAll();
      setLastSync(await getLastLookupSyncAt());
      setStudentCount(await captureDb.students.count());
      setTerm((await captureDb.terms.filter((t) => t.is_active).first()) ?? null);
    } catch (err) {
      setRefreshError(err instanceof Error ? err.message : "Could not refresh reference data.");
    } finally {
      setRefreshing(false);
    }
  }

  const initial = (profile?.full_name ?? "?").trim().charAt(0).toUpperCase();

  return (
    <div>
      <div className="d-flex align-items-center gap-3 mb-4">
        <div className="capture-avatar">{initial}</div>
        <div>
          <h1 className="h4 mb-0 capture-hello">Hi, {profile?.full_name?.split(" ")[0] ?? "there"}</h1>
          <p className="text-muted small mb-0">{term ? term.term_name : "No active term cached yet"}</p>
        </div>
      </div>

      <div className="actrs-card p-3 mb-3">
        <div className="d-flex justify-content-between small mb-1">
          <span className="text-muted">Reference data last refreshed</span>
          <span className="fw-medium">{formatWhen(lastSync)}</span>
        </div>
        <div className="d-flex justify-content-between small mb-3">
          <span className="text-muted">Students cached for offline use</span>
          <span className="fw-medium">
            {studentCount === null ? "…" : <CaptureCountUp value={studentCount} />}
          </span>
        </div>
        {refreshError && <div className="alert alert-danger small py-2 mb-2">{refreshError}</div>}
        <button className="btn btn-outline-primary btn-sm w-100" onClick={handleRefresh} disabled={!online || refreshing}>
          {refreshing ? "Refreshing…" : "Refresh reference data"}
        </button>
        {!online && <p className="text-muted small mt-2 mb-0">Connect to the internet to refresh reference data.</p>}
        <div className="mt-2">
          <UpdateAppButton />
        </div>
        <p className="text-muted small mt-1 mb-0">Tip: drag the page down from the top to update too.</p>
      </div>

      <div className="actrs-card p-3 mb-3">
        <div className="d-flex justify-content-between align-items-center mb-2">
          <span className="small text-muted d-flex align-items-center gap-2">
            <IconSync size={16} className={`capture-accent-icon ${syncing ? "capture-spin" : ""}`} />
            Pending items to sync
          </span>
          <span className="fw-semibold">
            <CaptureCountUp value={pending} />
          </span>
        </div>
        {failed > 0 && (
          <div className="d-flex justify-content-between align-items-center mb-2 text-danger">
            <span className="small">Failed - needs attention</span>
            <span className="fw-semibold">{failed}</span>
          </div>
        )}
        <button
          className="btn btn-primary btn-sm w-100"
          onClick={() => {
            void SyncEngine.run();
            void AttendanceCaptureService.send();
          }}
          disabled={!online || syncing}
        >
          {syncing ? "Syncing…" : "Sync now"}
        </button>
        <Link to="/sync" className="d-block text-center small mt-2 text-decoration-none">
          View sync details
        </Link>
      </div>

      <Link to="/dashboard" className="capture-tile text-decoration-none d-block mb-2" style={{ padding: "1.2rem" }}>
        <IconChart size={28} className="mb-2" />
        <span className="fw-semibold">Open dashboard</span>
        <span className="d-block small text-muted">Learners, class statistics and what needs attention</span>
      </Link>

      <Link to="/rankings" className="capture-tile text-decoration-none d-block mb-2">
        <IconChart size={26} className="mb-2" />
        <span className="fw-semibold">Class rankings</span>
        <span className="d-block small text-muted">Overall positions of your learners, term after term</span>
      </Link>

      <div className="row g-2">
        {profile && ATTENDANCE_ROLES.has(profile.role) && (
          <div className="col-12">
            <Link to="/attendance" className="capture-tile text-decoration-none d-block">
              <IconNotebook size={26} className="mb-2" />
              <span className="fw-semibold">Daily attendance</span>
              <span className="d-block small text-muted">Take today's class register, even offline</span>
              {attPending > 0 && <span className="d-block small text-warning">{attPending} register(s) unsent</span>}
            </Link>
          </div>
        )}
        <div className="col-6">
          <Link to="/register" className="capture-tile text-decoration-none d-block">
            <IconPersonPlus size={26} className="mb-2" />
            <span>Register student</span>
          </Link>
        </div>
        <div className="col-6">
          <Link to="/assessment" className="capture-tile text-decoration-none d-block">
            <IconClipboardCheck size={26} className="mb-2" />
            <span>Enter assessment</span>
          </Link>
        </div>
        <div className="col-6">
          <Link to="/remarks" className="capture-tile text-decoration-none d-block">
            <IconNotebook size={26} className="mb-2" />
            <span>Remarks &amp; attendance</span>
          </Link>
        </div>
        {profile && MOCK_ROLES.has(profile.role) && (
          <div className="col-6">
            <Link to="/mock" className="capture-tile text-decoration-none d-block">
              <IconClipboardCheck size={26} className="mb-2" />
              <span>Mock exam marks</span>
              {mockPending > 0 && <span className="d-block small text-warning">{mockPending} unsent</span>}
            </Link>
          </div>
        )}
        {profile && FEE_MANAGER_ROLES.has(profile.role) && (
          <div className="col-6">
            <Link to="/fees" className="capture-tile text-decoration-none d-block">
              <IconCash size={26} className="mb-2" />
              <span>Record fee payment</span>
            </Link>
          </div>
        )}
        <div className="col-6">
          <Link to="/learners" className="capture-tile text-decoration-none d-block">
            <IconPersonPlus size={26} className="mb-2" />
            <span>Edit learners</span>
          </Link>
        </div>
        <div className="col-6">
          <Link to="/progress" className="capture-tile text-decoration-none d-block">
            <IconChart size={26} className="mb-2" />
            <span>Class progress</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
