import { useState } from "react";
import { useThemeMode } from "@contexts/ThemeContext";

/** Day / night switch whose knob squashes and stretches as it travels
 *  ("toggle squash"). On = night (the default black glass look). */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const { mode, toggle } = useThemeMode();
  const [squash, setSquash] = useState(false);
  const dark = mode === "dark";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      className={`fx-toggle fx-plain ${dark ? "is-dark" : "is-light"} ${squash ? "squash" : ""} ${className}`}
      onClick={() => {
        setSquash(true);
        toggle();
      }}
      onAnimationEnd={() => setSquash(false)}
    >
      <i className="bi bi-sun-fill fx-toggle-sun" aria-hidden="true" />
      <i className="bi bi-moon-stars-fill fx-toggle-moon" aria-hidden="true" />
      <span className="fx-toggle-knob" />
    </button>
  );
}
