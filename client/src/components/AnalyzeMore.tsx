import type { Analysis, Batch } from "../App";
import { isAnalyzed } from "../api";
import { plural, timeLeft } from "../lib/format";
import type { Game } from "../lib/types";

const FEW = 10;

export function AnalysisProgress({ batch, stop }: { batch: Batch; stop: () => void }) {
  return (
    <div className="analyze">
      <p>
        {batch.total === 1 ? "Stockfish is on this game" : `${batch.done} of ${batch.total} games analyzed`}
        {batch.secondsLeft != null && `, ${timeLeft(batch.secondsLeft)}`}. Look around meanwhile, but keep this tab open.
      </p>
      <progress value={batch.progress} max={1} aria-label="Analysis progress" />
      <button type="button" onClick={stop}>
        Stop
      </button>
    </div>
  );
}

export function AnalyzeMore({ games, analysis }: { games: Game[]; analysis: Analysis }) {
  const { batch, remaining, start, stop, busy } = analysis;
  if (batch) return <AnalysisProgress batch={batch} stop={stop} />;
  if (remaining === 0) return null;
  const todo = games.filter((g) => !isAnalyzed(g));
  return (
    <div className="analyze">
      <p>
        {games.length - remaining} of {plural(games.length, "game")} analyzed. Doing the rest can take a while, but each
        finished game is saved, so you can stop and carry on later.
      </p>
      <div className="actions">
        <button type="button" className="primary" disabled={busy} onClick={() => start(todo)}>
          {remaining === 1 ? "Analyze the last game" : `Analyze all ${remaining}`}
        </button>
        {remaining > FEW && (
          <button type="button" disabled={busy} onClick={() => start(todo.slice(0, FEW))}>
            Only the latest {FEW}
          </button>
        )}
      </div>
    </div>
  );
}
