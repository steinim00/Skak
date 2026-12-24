import type { Analysis } from "../App";
import { plural } from "../lib/format";

function timeLeft(seconds: number): string {
  return seconds < 60 ? "less than a minute left" : `about ${plural(Math.round(seconds / 60), "minute")} left`;
}

/** Offers the quick engine check: ten opening moves and the queen's exit in every game. */
export function ScanPrompt({ analysis }: { analysis: Analysis }) {
  const { scan, unscanned, startScan, stopScan, busy } = analysis;
  if (scan) {
    return (
      <div className="analyze">
        <p>
          Checking game {Math.min(scan.done + 1, scan.total)} of {scan.total}
          {scan.secondsLeft != null && `, ${timeLeft(scan.secondsLeft)}`}. Look around meanwhile, but keep this tab open.
        </p>
        <progress value={scan.done} max={scan.total} aria-label="Opening check progress" />
        <button type="button" onClick={stopScan}>
          Stop
        </button>
      </div>
    );
  }
  if (!unscanned) return null;
  return (
    <div className="analyze">
      <p>
        {plural(unscanned, "game")} not checked yet. Stockfish looks at the first ten moves and at how your queen left the
        board, which takes a few minutes. You can stop and carry on later.
      </p>
      <button type="button" className="primary" disabled={busy} onClick={startScan}>
        Check {plural(unscanned, "game")}
      </button>
    </div>
  );
}
