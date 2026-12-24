import type { GameSummary } from "../api";
import { IconCheck } from "./Icons";

export function GameList({ games, onSelect }: { games: GameSummary[]; onSelect: (id: string) => void }) {
  if (games.length === 0) {
    return <div className="empty-state">No games synced yet.</div>;
  }
  return (
    <div className="game-table-scroll">
      <table className="game-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Color</th>
            <th>Result</th>
            <th>Rating</th>
            <th>Opponent</th>
            <th>Opening</th>
            <th>Analyzed</th>
          </tr>
        </thead>
        <tbody>
          {games.map((g) => (
            <tr key={g.id} onClick={() => onSelect(g.id)} className="game-row">
              <td className="muted">{new Date(g.created_at).toLocaleDateString()}</td>
              <td className="muted">
                <span className={`color-dot color-${g.color}`} />
                {g.color}
              </td>
              <td>
                <span className={`result-pill result-${g.result}`}>{g.result}</span>
              </td>
              <td style={{ fontVariantNumeric: "tabular-nums" }}>
                {g.user_rating}
                {g.user_rating_diff != null && (
                  <span style={{ color: g.user_rating_diff >= 0 ? "var(--status-good)" : "var(--status-critical)" }}>
                    {" "}
                    {g.user_rating_diff >= 0 ? `+${g.user_rating_diff}` : g.user_rating_diff}
                  </span>
                )}
              </td>
              <td>
                <div className="opponent-cell">
                  <span className="opponent-avatar">{g.opponent.charAt(0)}</span>
                  {g.opponent}
                </div>
              </td>
              <td className="muted">{g.opening_name || "—"}</td>
              <td>{g.lichess_analyzed || g.local_analyzed ? <IconCheck className="analyzed-check" width={15} height={15} /> : null}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
