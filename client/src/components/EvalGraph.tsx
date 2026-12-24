import { moveLabel } from "../lib/format";
import { SEVERITIES, winChance } from "../lib/stats";
import type { MoveEval } from "../lib/types";

export function EvalGraph({ evals, ply, onSelect }: { evals: MoveEval[]; ply: number; onSelect: (ply: number) => void }) {
  const n = Math.max(1, evals.length);
  const line = [50, ...evals.map(winChance)].map((w, i) => `${i === 0 ? "M" : "L"}${i} ${100 - w}`).join("");
  return (
    <div className="evalgraph">
      <svg
        viewBox={`0 0 ${n} 100`}
        preserveAspectRatio="none"
        role="img"
        aria-label="Evaluation over the game, white's advantage upwards"
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          onSelect(Math.round(((e.clientX - box.left) / box.width) * n));
        }}
      >
        <path className="area" d={`${line}L${n} 100L0 100Z`} />
        <line className="mid" x1="0" x2={n} y1="50" y2="50" />
        <line className="now" x1={ply} x2={ply} y1="0" y2="100" />
      </svg>
      {evals.map((e) => {
        const s = SEVERITIES.find((x) => x === e.classification);
        return s === "blunder" || s === "mistake" ? (
          <button
            key={e.ply}
            type="button"
            className={`dot ${s}`}
            style={{ left: `${(100 * (e.ply + 1)) / n}%`, top: `${100 - winChance(e)}%` }}
            aria-label={`${s} at ${moveLabel(e.ply, e.move_san)}`}
            onClick={() => onSelect(e.ply + 1)}
          />
        ) : null;
      })}
    </div>
  );
}
