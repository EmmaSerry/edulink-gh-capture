/**
 * Interaction effects for the black liquid-glass look. Plain DOM, no
 * dependencies, started once from ThemeContext:
 *   - Magnetic buttons  : buttons lean toward the pointer when it is near
 *   - Velocity tilt     : small cards tilt with how fast the pointer moves over them
 *   - Origin-aware menu : dropdowns grow out of the button that opened them
 * (Toggle squash and search expand live in ThemeToggle / NavSearch + CSS.)
 * Everything switches itself off for "reduce motion" and for touch screens.
 */
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

const MAG_SEL =
  ".btn:not(.btn-link):not(.btn-close):not(.fx-plain):not(:disabled):not(.disabled), .fx-magnetic";

export function initFx(): () => void {
  if (typeof window === "undefined") return () => {};
  const off: Array<() => void> = [];
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)");

  /* ------------------------------------------------ origin-aware menus */
  const onShown = (e: Event) => {
    const toggle = e.target as HTMLElement | null;
    const menu = toggle?.parentElement?.querySelector<HTMLElement>(".dropdown-menu");
    if (!toggle || !menu || reduce.matches) return;
    const t = toggle.getBoundingClientRect();
    const m = menu.getBoundingClientRect();
    menu.style.setProperty("--ox", `${t.left + t.width / 2 - m.left}px`);
    menu.style.setProperty("--oy", `${t.top + t.height / 2 - m.top}px`);
    menu.classList.remove("fx-pop");
    void menu.offsetWidth; // restart the animation
    menu.classList.add("fx-pop");
  };
  const onHidden = (e: Event) => {
    const toggle = e.target as HTMLElement | null;
    toggle?.parentElement?.querySelector(".dropdown-menu")?.classList.remove("fx-pop");
  };
  document.addEventListener("shown.bs.dropdown", onShown);
  document.addEventListener("hidden.bs.dropdown", onHidden);
  off.push(() => {
    document.removeEventListener("shown.bs.dropdown", onShown);
    document.removeEventListener("hidden.bs.dropdown", onHidden);
  });

  if (!fine.matches) return () => off.forEach((f) => f());

  /* ------------------------------------------------ magnetic buttons */
  let px = 0, py = 0, magRaf = 0;
  const leaning = new Set<HTMLElement>();
  const magFrame = () => {
    magRaf = 0;
    if (reduce.matches) return;
    const els = Array.from(document.querySelectorAll<HTMLElement>(MAG_SEL)).slice(0, 220);
    const reads: Array<[HTMLElement, DOMRect]> = [];
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.bottom > -40 && r.top < window.innerHeight + 40) reads.push([el, r]);
    }
    const now = new Set<HTMLElement>();
    for (const [el, r] of reads) {
      const reach = 26;
      if (px < r.left - reach || px > r.right + reach || py < r.top - reach || py > r.bottom + reach) continue;
      const cap = el.classList.contains("btn-sm") ? 3 : 7;
      const dx = px - (r.left + r.width / 2), dy = py - (r.top + r.height / 2);
      el.style.setProperty("--mx", `${clamp(dx * 0.2, -cap, cap).toFixed(1)}px`);
      el.style.setProperty("--my", `${clamp(dy * 0.28, -cap, cap).toFixed(1)}px`);
      now.add(el);
    }
    leaning.forEach((el) => {
      if (!now.has(el)) { el.style.removeProperty("--mx"); el.style.removeProperty("--my"); }
    });
    leaning.clear();
    now.forEach((el) => leaning.add(el));
  };

  /* ------------------------------------------------ velocity tilt */
  interface Tilt { el: HTMLElement; x: number; y: number; tx: number; ty: number; lx: number; ly: number; lt: number; on: boolean }
  const tilts = new WeakMap<HTMLElement, Tilt>();
  const active = new Set<Tilt>();
  let tiltRaf = 0;
  const eligible = (el: HTMLElement) => {
    if (el.classList.contains("fx-tilt")) return true;
    if (el.classList.contains("fx-no-tilt")) return false;
    const r = el.getBoundingClientRect();
    return r.width <= 620 && r.height <= 420 && !el.querySelector("table, input, select, textarea, .actrs-grid-scroll");
  };
  const tiltFrame = () => {
    tiltRaf = 0;
    active.forEach((t) => {
      t.x += (t.tx - t.x) * 0.16;
      t.y += (t.ty - t.y) * 0.16;
      t.tx *= 0.9;
      t.ty *= 0.9;
      if (Math.abs(t.x) < 0.03 && Math.abs(t.y) < 0.03 && Math.abs(t.tx) < 0.03 && Math.abs(t.ty) < 0.03) {
        t.el.style.removeProperty("--tx");
        t.el.style.removeProperty("--ty");
        t.el.classList.remove("fx-tilt-on");
        active.delete(t);
        return;
      }
      t.el.style.setProperty("--tx", `${t.x.toFixed(2)}deg`);
      t.el.style.setProperty("--ty", `${t.y.toFixed(2)}deg`);
    });
    if (active.size) tiltRaf = requestAnimationFrame(tiltFrame);
  };

  const onMove = (e: PointerEvent) => {
    if (reduce.matches || e.pointerType === "touch") return;
    px = e.clientX; py = e.clientY;
    if (!magRaf) magRaf = requestAnimationFrame(magFrame);

    const card = (e.target as HTMLElement | null)?.closest<HTMLElement>(".actrs-card");
    if (!card) return;
    let t = tilts.get(card);
    if (!t) {
      t = { el: card, x: 0, y: 0, tx: 0, ty: 0, lx: e.clientX, ly: e.clientY, lt: e.timeStamp, on: eligible(card) };
      tilts.set(card, t);
    }
    if (!t.on) return;
    const dt = e.timeStamp - t.lt;
    if (dt > 0 && dt < 120) {
      const vx = (e.clientX - t.lx) / dt, vy = (e.clientY - t.ly) / dt; // px per ms
      t.ty = clamp(vx * 4.5, -7, 7);   // moving right -> right edge dips away
      t.tx = clamp(-vy * 4.5, -7, 7);
    }
    t.lx = e.clientX; t.ly = e.clientY; t.lt = e.timeStamp;
    card.classList.add("fx-tilt-on");
    active.add(t);
    if (!tiltRaf) tiltRaf = requestAnimationFrame(tiltFrame);
  };
  const onOut = (e: PointerEvent) => {
    const card = (e.target as HTMLElement | null)?.closest<HTMLElement>(".actrs-card");
    if (card && !card.contains(e.relatedTarget as Node | null)) {
      const t = tilts.get(card);
      if (t) { t.tx = 0; t.ty = 0; }
    }
  };
  const onLeaveWindow = () => {
    leaning.forEach((el) => { el.style.removeProperty("--mx"); el.style.removeProperty("--my"); });
    leaning.clear();
  };

  document.addEventListener("pointermove", onMove, { passive: true });
  document.addEventListener("pointerout", onOut, { passive: true });
  document.documentElement.addEventListener("pointerleave", onLeaveWindow);
  off.push(() => {
    document.removeEventListener("pointermove", onMove);
    document.removeEventListener("pointerout", onOut);
    document.documentElement.removeEventListener("pointerleave", onLeaveWindow);
    if (magRaf) cancelAnimationFrame(magRaf);
    if (tiltRaf) cancelAnimationFrame(tiltRaf);
  });
  return () => off.forEach((f) => f());
}
