import { isAnalyzed } from "../api";
import { dateLabel, signed } from "../lib/format";
import { href } from "../lib/route";
import type { Game } from "../lib/types";
import { Result } from "./Bits";

export function GameTable({ games }: { games: Game[] }) {
  return (
    <ul className="games">
      {games.map((g) => (
        <li key={g.id}>
          <a href={href(`game/${g.id}`)}>
            <Result result={g.result} />
            <span className="who">
              <i className={`side ${g.color}`} title={`You played ${g.color}`} />
              <b>{g.opponent}</b> <small>{g.opponent_rating}</small>
            </span>
            <span className="opening">{g.opening_name ?? "Unknown opening"}</span>
            <span className="errors">
              {isAnalyzed(g) ? (
                (["blunder", "mistake", "inaccuracy"] as const).map((s) => {
                  const n = { blunder: g.blunders, mistake: g.mistakes, inaccuracy: g.inaccuracies }[s] ?? 0;
                  return (
                    <span key={s} title={`${n} ${s === "inaccuracy" ? "inaccuracies" : `${s}s`}`}>
                      <i className={`dot ${s}`} />
                      {n}
                    </span>
                  );
                })
              ) : (
                <small>Not analyzed</small>
              )}
            </span>
            <span className="rating">
              {g.user_rating} {g.user_rating_diff != null && <small>{signed(g.user_rating_diff)}</small>}
            </span>
            <time dateTime={new Date(g.created_at).toISOString()}>{dateLabel(g.created_at)}</time>
          </a>
        </li>
      ))}
    </ul>
  );
}
