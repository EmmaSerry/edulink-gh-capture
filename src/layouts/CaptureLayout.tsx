import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import "@/styles/capture-viewport-fix.css";
import { useCaptureAuth } from "@contexts/CaptureAuthContext";
import { useThemeMode } from "@contexts/ThemeContext";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { useOutboxStatus } from "@/hooks/useOutboxStatus";
import { SyncEngine } from "@/services/SyncEngine";
import { TrainingModeBanner } from "@/components/TrainingModeBanner";
import { CaptureBackdrop } from "@/components/CaptureBackdrop";
import {
  IconHome,
  IconPersonPlus,
  IconClipboardCheck,
  IconNotebook,
  IconCash,
  IconSync,
  IconWifi,
  IconWifiOff,
  IconSun,
  IconMoon,
} from "@/components/CaptureIcons";

// Same role set as CaptureFees.tsx / the cloud app's RequireAdmin
// roles="fees" - kept as its own small copy here (not imported) since
// it's only ever this one boolean check in each place.
const FEE_MANAGER_ROLES = new Set(["bursar", "school_admin", "platform_admin"]);

const BASE_NAV_ITEMS = [
  { to: "/", end: true, label: "Home", icon: IconHome },
  { to: "/register", end: false, label: "Register", icon: IconPersonPlus },
  { to: "/assessment", end: false, label: "Assessment", icon: IconClipboardCheck },
  { to: "/remarks", end: false, label: "Remarks", icon: IconNotebook },
] as const;

const FEES_NAV_ITEM = { to: "/fees", end: false, label: "Fees", icon: IconCash } as const;

const SYNC_NAV_ITEM = { to: "/sync", end: false, label: "Sync", icon: IconSync } as const;

/**
 * Keeps the app exactly as tall as the phone's VISIBLE screen. Phones report the page height wrongly when the browser
 * address bar slides away or the keyboard opens, which pushed the bottom menu off-screen (and it stayed lost until the
 * user logged out). Reads the real visible size, pins the app to it, and tells the layout when the keyboard is open.
 */
function useStableViewport(): boolean {
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("capture-locked");
    let tallest = 0;
    const apply = () => {
      const vv = window.visualViewport;
      const h = vv ? vv.height : window.innerHeight;
      const top = vv ? vv.offsetTop : 0;
      if (window.scrollX !== 0 || window.scrollY !== 0) window.scrollTo(0, 0);
      root.style.setProperty("--cap-vh", `${Math.round(h)}px`);
      root.style.setProperty("--cap-top", `${Math.round(top)}px`);
      tallest = Math.max(tallest, h);
      setKeyboardOpen(h < tallest - 140);
    };
    const onOrientation = () => {
      tallest = 0;
      window.setTimeout(apply, 250);
    };
    apply();
    const vv = window.visualViewport;
    vv?.addEventListener("resize", apply);
    vv?.addEventListener("scroll", apply);
    window.addEventListener("resize", apply);
    window.addEventListener("scroll", apply);
    window.addEventListener("orientationchange", onOrientation);
    window.addEventListener("focusout", () => window.setTimeout(apply, 150));
    return () => {
      vv?.removeEventListener("resize", apply);
      vv?.removeEventListener("scroll", apply);
      window.removeEventListener("resize", apply);
      window.removeEventListener("scroll", apply);
      window.removeEventListener("orientationchange", onOrientation);
      root.classList.remove("capture-locked");
      root.style.removeProperty("--cap-vh");
      root.style.removeProperty("--cap-top");
    };
  }, []);
  return keyboardOpen;
}

/**
 * Phone-first app shell: a status strip up top (connection state +
 * pending sync count, tappable to force a sync attempt) and a bottom
 * tab bar for the three things a teacher actually does here - register
 * a student, enter assessment data, and check on sync. TrainingModeBanner
 * renders nothing at all for a real school - see that component.
 */
export function CaptureLayout() {
  const online = useOnlineStatus();
  const { pending, failed, syncing } = useOutboxStatus();
  const { profile, signOut } = useCaptureAuth();
  const { mode, toggle } = useThemeMode();
  const location = useLocation();
  const keyboardOpen = useStableViewport();
  const navItems = [
    ...BASE_NAV_ITEMS,
    ...(profile && FEE_MANAGER_ROLES.has(profile.role) ? [FEES_NAV_ITEM] : []),
    SYNC_NAV_ITEM,
  ];

  return (
    <div className={`capture-shell d-flex flex-column ${keyboardOpen ? "capture-keyboard-open" : ""}`}>
      <CaptureBackdrop />
      <TrainingModeBanner />
      <header
        className={`capture-hide-on-keyboard d-flex align-items-center justify-content-between px-3 py-2 text-white ${online ? "capture-status-online" : "capture-status-offline"}`}
        onClick={() => void SyncEngine.run()}
        role="button"
      >
        <span className="d-flex align-items-center gap-2 small fw-medium">
          {online ? <IconWifi size={16} /> : <IconWifiOff size={16} />}
          {online ? "Online" : "Offline"}
        </span>
        <span className="small">
          {syncing
            ? "Syncing…"
            : pending > 0
              ? `${pending} pending`
              : failed > 0
                ? `${failed} failed - tap to retry`
                : "All synced"}
        </span>
      </header>

      <main className="flex-grow-1 overflow-auto p-3">
        <div key={location.pathname} className="capture-page">
          <Outlet />
        </div>
      </main>

      <div className="capture-hide-on-keyboard d-flex align-items-center justify-content-center gap-3 py-1 border-top capture-surface">
        <button className="btn btn-link btn-sm text-muted text-decoration-none" onClick={signOut}>
          {profile?.full_name ?? "Signed in"} · Sign out
        </button>
        <button
          className="btn btn-sm btn-link text-muted p-0"
          onClick={toggle}
          title={mode === "light" ? "Switch to dark mode" : "Switch to light mode"}
        >
          {mode === "light" ? <IconMoon size={18} /> : <IconSun size={18} />}
        </button>
      </div>
      <nav className="d-flex capture-surface border-top capture-tabbar">
        {navItems.map(({ to, end, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => `flex-fill text-center py-2 text-decoration-none capture-tab ${isActive ? "capture-tab-active" : ""}`}
          >
            <Icon size={20} className="d-block mx-auto mb-1" />
            <span className="capture-tab-label">
              {label}
              {label === "Sync" && failed > 0 && <span className="badge bg-danger rounded-pill ms-1">{failed}</span>}
            </span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
