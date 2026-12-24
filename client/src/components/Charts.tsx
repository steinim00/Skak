import { Area, AreaChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { dateLabel } from "../lib/format";
import type { RatingPoint, TimeUsage } from "../lib/stats";

const tick = { fill: "var(--quiet)", fontSize: 13 };
const tip = {
  contentStyle: { background: "var(--raised)", border: 0, borderRadius: 6, color: "var(--ink)" },
  itemStyle: { color: "var(--ink)" },
  cursor: { stroke: "var(--quiet)" },
};

export function RatingChart({ data }: { data: RatingPoint[] }) {
  if (data.length < 2) return <p className="quiet">Your rating line appears after a second rated game.</p>;
  const points = data.map((p, i) => ({ ...p, i }));
  return (
    <div className="chart">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--line)" vertical={false} />
          <XAxis
            dataKey="i"
            tick={tick}
            tickLine={false}
            axisLine={false}
            minTickGap={56}
            tickFormatter={(i: number) =>
              new Date(points[i].createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })
            }
          />
          <YAxis domain={["dataMin - 15", "dataMax + 15"]} tick={tick} tickLine={false} axisLine={false} width={44} tickCount={4} />
          <Tooltip {...tip} labelFormatter={(i) => dateLabel(points[Number(i)].createdAt)} />
          <Line
            dataKey="rating"
            name="Rating"
            type="linear"
            stroke="var(--data)"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 5, fill: "var(--data)" }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TimeChart({ data }: { data: TimeUsage["curve"] }) {
  return (
    <div className="chart tall">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--line)" vertical={false} />
          <XAxis
            dataKey="moveNumber"
            tick={tick}
            tickLine={false}
            axisLine={false}
            minTickGap={28}
            tickFormatter={(n: number) => (n === 40 ? "40+" : String(n))}
          />
          <YAxis tick={tick} tickLine={false} axisLine={false} width={44} tickCount={5} tickFormatter={(s: number) => `${s} s`} />
          <Tooltip {...tip} labelFormatter={(n) => `Move ${n}`} formatter={(s) => [`${s} seconds`, "Average"]} />
          <Area
            dataKey="avgSeconds"
            type="linear"
            stroke="var(--data)"
            strokeWidth={2}
            fill="var(--data)"
            fillOpacity={0.16}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
