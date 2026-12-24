import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ErrorBreakdownRow, ErrorPatterns as ErrorPatternsT } from "../api";

function BreakdownTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  const row: ErrorBreakdownRow = payload[0]?.payload;
  if (!row) return null;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-title">{row.label}</div>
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
          width={120}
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

export function ErrorPatterns({ data }: { data: ErrorPatternsT }) {
  if (data.byPiece.length === 0) return null;
  return (
    <>
      <h4 className="section-subtitle">Which pieces your errors happen on</h4>
      <BreakdownChart rows={data.byPiece} />

      <h4 className="section-subtitle">Which phase of the game</h4>
      <BreakdownChart rows={data.byPhase} />
    </>
  );
}
