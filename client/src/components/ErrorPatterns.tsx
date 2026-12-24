import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ErrorBreakdownRow, ErrorPatterns as ErrorPatternsT } from "../api";

function BreakdownTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  const row: ErrorBreakdownRow = payload[0]?.payload;
  if (!row) return null;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-title">{row.label}</div>
      <div>{row.total} errors in {row.moves} moves</div>
      <div style={{ color: "var(--status-critical)" }}>{row.blunders} blunders</div>
      <div style={{ color: "var(--status-serious)" }}>{row.mistakes} mistakes</div>
      <div style={{ color: "var(--status-warning)" }}>{row.inaccuracies} inaccuracies</div>
    </div>
  );
}

function BreakdownChart({ rows }: { rows: ErrorBreakdownRow[] }) {
  if (rows.length === 0) return null;
  return (
    <ResponsiveContainer width="100%" height={Math.max(110, rows.length * 36)}>
      <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 24, bottom: 4, left: 4 }}>
        <CartesianGrid stroke="var(--gridline)" horizontal={false} />
        <XAxis type="number" allowDecimals={false} stroke="var(--baseline)" tick={{ fill: "var(--text-muted)", fontSize: 12 }} />
        <YAxis
          type="category"
          dataKey="label"
          width={130}
          stroke="var(--baseline)"
          tick={{ fill: "var(--text-secondary)", fontSize: 12 }}
          interval={0}
        />
        <Tooltip content={<BreakdownTooltip />} cursor={{ fill: "var(--gridline)", opacity: 0.4 }} />
        <Bar dataKey="blunders" stackId="e" fill="var(--status-critical)" isAnimationActive={false} />
        <Bar dataKey="mistakes" stackId="e" fill="var(--status-serious)" isAnimationActive={false} />
        <Bar dataKey="inaccuracies" stackId="e" fill="var(--status-warning)" radius={[0, 4, 4, 0]} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

const CLASS_COLOR: Record<string, string> = {
  blunder: "var(--status-critical)",
  mistake: "var(--status-serious)",
  inaccuracy: "var(--status-warning)",
};

export function ErrorPatterns({ data, onSelectGame }: { data: ErrorPatternsT; onSelectGame: (id: string) => void }) {
  if (data.byPiece.length === 0) return null;
  return (
    <>
      <h4 className="section-subtitle">Mistakes you repeat</h4>
      {data.recurring.length === 0 ? (
        <p className="muted pattern-note">
          No repeats found yet. The more games you analyze, the more this can find.
        </p>
      ) : (
        <>
          <p className="muted pattern-note">The same flagged move, at the same point of the same opening, in several games.</p>
          <div className="recurring-list">
            {data.recurring.map((r) => (
              <button
                key={`${r.opening}-${r.color}-${r.moveNumber}-${r.san}`}
                type="button"
                className="recurring-row"
                onClick={() => onSelectGame(r.exampleGameId)}
              >
                <span className="recurring-count">&times;{r.count}</span>
                <span className="recurring-move">
                  {r.moveNumber}
                  {r.color === "white" ? "." : "..."} {r.san}
                </span>
                <span className="muted">{r.opening}</span>
                <span style={{ color: CLASS_COLOR[r.classification], textTransform: "capitalize" }}>{r.classification}</span>
              </button>
            ))}
          </div>
        </>
      )}

      <h4 className="section-subtitle">Errors by piece</h4>
      <p className="muted pattern-note">Percentages are the share of your moves with that piece that were errors of any kind.</p>
      <BreakdownChart rows={data.byPiece} />

      <h4 className="section-subtitle">Errors by stage of the game</h4>
      <BreakdownChart rows={data.byPhase} />

      {data.timePressure && (
        <>
          <h4 className="section-subtitle">Errors when low on time</h4>
          <div className="stat-row">
            <div className="stat-small">
              <div className="stat-small-value">{data.timePressure.normalRate}%</div>
              <div className="stat-small-label">of {data.timePressure.normalMoves} moves with time left</div>
            </div>
            <div className="stat-small">
              <div className="stat-small-value">{data.timePressure.pressureRate}%</div>
              <div className="stat-small-label">of {data.timePressure.pressureMoves} moves under 10% clock</div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
