import type { Analysis } from "../App";
import { isAnalyzed } from "../api";
import { plural } from "../lib/format";
import type { Game } from "../lib/types";

const BATCH_SIZE = 10;

export function AnalyzeMore({ games, analysis }: { games: Game[]; analysis: Analysis }) {
  const { batch, remaining, start, stop, busy } = analysis;
  if (batch) {
    const progress = (batch.done + (batch.moves ? batch.move / batch.moves : 0)) / batch.total;
    return (
      <div className="analyze">
        <p>
          Stockfish is on game {batch.done + 1} of {batch.total}
          {batch.moves > 0 && `, move ${Math.ceil(batch.move / 2)} of ${Math.ceil(batch.moves / 2)}`}. Keep this tab open.
        </p>
        <progress value={progress} max={1} aria-label="Analysis progress" />
        <button type="button" onClick={stop}>
          Stop after this game
        </button>
      </div>
    );
  }
  if (remaining === 0) return null;
  const next = games.filter((g) => !isAnalyzed(g)).slice(0, BATCH_SIZE);
  return (
    <div className="analyze">
      <p>
        {plural(games.length - remaining, "game")} of {games.length} analyzed. More games give steadier patterns.
      </p>
      <button type="button" disabled={busy} onClick={() => start(next)}>
        Analyze {next.length === 1 ? "1 more game" : `${next.length} more games`}
      </button>
    </div>
  );
}
