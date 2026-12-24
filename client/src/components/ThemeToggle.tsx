import { useState, type ReactNode } from "react";
import { applyTheme, getStoredTheme, type ThemeChoice } from "../lib/theme";
import { IconMonitor, IconMoon, IconSun } from "./Icons";

const NEXT: Record<ThemeChoice, ThemeChoice> = { dark: "light", light: "system", system: "dark" };
const LABEL: Record<ThemeChoice, string> = { system: "System theme", light: "Light theme", dark: "Dark theme" };
const ICON: Record<ThemeChoice, ReactNode> = {
  system: <IconMonitor width={15} height={15} />,
  light: <IconSun width={15} height={15} />,
  dark: <IconMoon width={15} height={15} />,
};

export function ThemeToggle() {
  const [choice, setChoice] = useState<ThemeChoice>(() => getStoredTheme());

  function cycle() {
    const next = NEXT[choice];
    applyTheme(next);
    setChoice(next);
  }

  return (
    <button className="btn theme-toggle" type="button" onClick={cycle} title={LABEL[choice]} aria-label={LABEL[choice]}>
      {ICON[choice]}
      <span className="theme-toggle-label">{LABEL[choice]}</span>
    </button>
  );
}
