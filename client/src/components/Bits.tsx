import type { ReactNode } from "react";
import { scorePercent, SEVERITY_LABEL, type ErrorRate, type Score, type Severity } from "../lib/stats";

export function SeverityTag({ severity }: { severity: Severity }) {
  return <span className={`tag ${severity}`}>{SEVERITY_LABEL[severity]}</span>;
}

export function Result({ result }: { result: string }) {
  return <span className={`tag result-${result}`}>{result === "other" ? "No result" : result}</span>;
}

export function ScoreBar({ score }: { score: Score }) {
  const parts = [
    ["win", score.wins, "won"],
    ["draw", score.draws, "drawn"],
    ["loss", score.losses, "lost"],
  ] as const;
  return (
    <div className="scorebar" role="img" aria-label={parts.map(([, n, word]) => `${n} ${word}`).join(", ")}>
      {parts.map(([key, n]) => (n ? <i key={key} className={`fill-${key}`} style={{ flexGrow: n }} /> : null))}
    </div>
  );
}

export function ScoreText({ score }: { score: Score }) {
  return (
    <>
      {scorePercent(score)}%{" "}
      <small>
        {score.wins}–{score.draws}–{score.losses}
      </small>
    </>
  );
}

export function RateRows({ rows, linkFor }: { rows: ErrorRate[]; linkFor?: (row: ErrorRate) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.rate));
  return (
    <ul className="rates">
      {rows.map((r) => {
        const body: ReactNode = (
          <>
            <span>{r.label}</span>
            <span className="track">
              <i style={{ width: `${(100 * r.rate) / max}%` }} />
            </span>
            <b>{r.rate}%</b>
            <small>
              {r.errors} of {r.moves} moves
            </small>
          </>
        );
        return <li key={r.key}>{linkFor ? <a href={linkFor(r)}>{body}</a> : <div>{body}</div>}</li>;
      })}
    </ul>
  );
}
