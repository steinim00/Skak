import { useErrorPosition } from "../lib/errorPosition";
import { evalLabel, moveLabel } from "../lib/format";
import type { PlayerError } from "../lib/stats";
import { Board } from "./Board";

export function ErrorBoard({ error }: { error: PlayerError }) {
  const { fen, arrows } = useErrorPosition(error);
  return (
    <Board
      fen={fen}
      flipped={error.game.color === "black"}
      arrows={arrows}
      label={`Position before ${moveLabel(error.ply, error.san)} against ${error.game.opponent}`}
    />
  );
}

export function ErrorMoves({ error }: { error: PlayerError }) {
  const { bestSan } = useErrorPosition(error);
  return (
    <dl className="moves-compared">
      <div>
        <dt className="key-played">You played</dt>
        <dd>{moveLabel(error.ply, error.san)}</dd>
      </div>
      {bestSan && (
        <div>
          <dt className="key-best">Better was</dt>
          <dd>{moveLabel(error.ply, bestSan)}</dd>
        </div>
      )}
      <div>
        <dt>Evaluation for you</dt>
        <dd>
          {evalLabel(error.before)} → {evalLabel(error.after)}
        </dd>
      </div>
    </dl>
  );
}
