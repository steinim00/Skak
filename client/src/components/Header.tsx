import { useEffect, useRef, useState, type FormEvent } from "react";
import { applyTheme, getStoredTheme, type ThemeChoice } from "../lib/theme";
import type { Perf } from "../lib/types";

const VIEWS = [
  ["overview", "Overview"],
  ["mistakes", "Mistakes"],
  ["openings", "Openings"],
  ["queen", "Queen"],
  ["time", "Time"],
  ["games", "Games"],
];

export function Wordmark() {
  return (
    <a className="wordmark" href="#/">
      <svg viewBox="4 4 32 32" aria-hidden="true">
        <use href={`${import.meta.env.BASE_URL}pieces.svg#wn`} />
      </svg>
      Skak
    </a>
  );
}

interface Props {
  view: string;
  username: string;
  perf: Perf;
  onPerf: (p: Perf) => void;
  busy: boolean;
  syncing: number | null;
  onSync: (username: string, full?: boolean) => void;
}

export function Header({ view, username, perf, onPerf, busy, syncing, onSync }: Props) {
  const [theme, setTheme] = useState<ThemeChoice>(getStoredTheme);
  const [draft, setDraft] = useState(username);
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const close = (e: Event) => {
      const el = menu.current;
      if (!el?.open) return;
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !el.contains(e.target as Node)) el.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);

  function changePlayer(e: FormEvent) {
    e.preventDefault();
    if (menu.current) menu.current.open = false;
    onSync(draft.trim());
  }

  const disabled = busy || syncing !== null;
  const active = view === "game" ? "games" : view;

  return (
    <header className="topbar">
      <Wordmark />
      <nav aria-label="Views">
        {VIEWS.map(([id, label]) => (
          <a key={id} href={`#/${id}`} aria-current={active === id ? "page" : undefined}>
            {label}
          </a>
        ))}
      </nav>
      <div className="segmented" role="group" aria-label="Speed">
        {(["bullet", "blitz"] as const).map((p) => (
          <button key={p} type="button" aria-pressed={perf === p} disabled={busy} onClick={() => onPerf(p)}>
            {p === "bullet" ? "Bullet" : "Blitz"}
          </button>
        ))}
      </div>
      <button type="button" className="primary" disabled={disabled} onClick={() => onSync(username)}>
        {syncing === null ? "Sync" : `Syncing ${syncing}`}
      </button>
      <details className="account" ref={menu}>
        <summary>{username}</summary>
        <div className="menu">
          <form onSubmit={changePlayer}>
            <label htmlFor="player">Lichess player</label>
            <input id="player" value={draft} onChange={(e) => setDraft(e.target.value)} autoComplete="off" spellCheck={false} />
            <button type="submit" disabled={disabled || !draft.trim() || draft.trim() === username}>
              Switch player
            </button>
          </form>
          <button type="button" disabled={disabled} onClick={() => onSync(username, true)}>
            Fetch latest 300 of each speed again
          </button>
          <label htmlFor="theme">Theme</label>
          <select
            id="theme"
            value={theme}
            onChange={(e) => {
              const next = e.target.value as ThemeChoice;
              applyTheme(next);
              setTheme(next);
            }}
          >
            <option value="dark">Dark</option>
            <option value="light">Light</option>
            <option value="system">Match device</option>
          </select>
        </div>
      </details>
    </header>
  );
}
