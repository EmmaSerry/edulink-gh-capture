import { useEffect } from "react";
import { Routes, Route } from "react-router-dom";
import { CaptureAuthProvider } from "@contexts/CaptureAuthContext";
import { ThemeProvider } from "@contexts/ThemeContext";
import { RequireCaptureAuth } from "@components/RequireCaptureAuth";
import { CaptureLayout } from "@layouts/CaptureLayout";
import { CaptureLogin } from "@pages/CaptureLogin";
import { CaptureHome } from "@pages/CaptureHome";
import { CaptureRegister } from "@pages/CaptureRegister";
import { CaptureAssessment } from "@pages/CaptureAssessment";
import { CaptureRemarksAttendance } from "@pages/CaptureRemarksAttendance";
import { CaptureAttendance } from "@pages/CaptureAttendance";
import { CaptureFees } from "@pages/CaptureFees";
import { CaptureProgress } from "@pages/CaptureProgress";
import { CaptureRankings } from "@pages/CaptureRankings";
import { CaptureDashboard } from "@pages/CaptureDashboard";
import { CaptureLearners } from "@pages/CaptureLearners";
import { CaptureLearnerEdit } from "@pages/CaptureLearnerEdit";
import { CaptureMock } from "@pages/CaptureMock";
import { startLearnerEditSync } from "@/services/LearnerEditService";
import { startLearnerRemoveSync } from "@/services/LearnerRemoveService";
import { startMockSync } from "@/services/MockCaptureService";
import { startAttendanceSync } from "@/services/AttendanceCaptureService";
import { CaptureSyncStatus } from "@pages/CaptureSyncStatus";
import { InstallAppButton } from "@/components/InstallAppButton";
import { RemovalNotice } from "@/components/RemovalNotice";
import { runOutboxMaintenance } from "@/services/OutboxMaintenance";

export default function App() {
  // Tidy the on-phone sync history each time the app opens (needs the
  // "clear sync history" update - see edulink-gh-capture-clear-history).
  useEffect(() => {
    void runOutboxMaintenance();
    startLearnerEditSync();
    startLearnerRemoveSync();
    startMockSync();
    startAttendanceSync();
  }, []);

  return (
    <ThemeProvider>
      <CaptureAuthProvider>
        <RemovalNotice />
        <Routes>
          <Route path="/login" element={<CaptureLogin />} />
          <Route
            element={
              <RequireCaptureAuth>
                <CaptureLayout />
              </RequireCaptureAuth>
            }
          >
            <Route path="/" element={<CaptureHome />} />
            <Route path="/register" element={<CaptureRegister />} />
            <Route path="/assessment" element={<CaptureAssessment />} />
            <Route path="/remarks" element={<CaptureRemarksAttendance />} />
            <Route path="/attendance" element={<CaptureAttendance />} />
            <Route path="/mock" element={<CaptureMock />} />
            <Route path="/fees" element={<CaptureFees />} />
            <Route path="/progress" element={<CaptureProgress />} />
            <Route path="/rankings" element={<CaptureRankings />} />
            <Route path="/dashboard" element={<CaptureDashboard />} />
            <Route path="/learners" element={<CaptureLearners />} />
            <Route path="/learners/:id" element={<CaptureLearnerEdit />} />
            <Route path="/sync" element={<CaptureSyncStatus />} />
          </Route>
        </Routes>
        <InstallAppButton />
      </CaptureAuthProvider>
    </ThemeProvider>
  );
}
