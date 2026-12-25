import { useMemo } from "react";
import type { Analysis } from "../App";
import type { FactsById, PlayerData } from "../api";
import { AnalyzeMore } from "../components/AnalyzeMore";
import { ScoreBar } from "../components/Bits";
import { ErrorBoard, ErrorMoves } from "../components/ErrorBoard";
import { GameTable } from "../components/GameTable";
import { RatingChart } from "../components/Charts";
import { judgeGames } from "../lib/facts";
import { moveLabel, moveText, plural, signed } from "../lib/format";
import { weakLines } from "../lib/openings";
import { groupOf, isGivenAway, queenMoments } from "../lib/queen";
import { href } from "../lib/route";
import {
  overallRate,
  playerErrors,
  ratesByClock,
  ratesByPiece,
  ratesByStage,
  ratingHistory,
  repeatedErrors,
  scoreOf,
  scorePercent,
} from "../lib/stats";
import type { Perf } from "../lib/types";

const MIN_MOVES = 30;

interface Finding {
  text: string;
  detail: string;
  link: string;
}

function findings(data: PlayerData, facts: FactsById | null): Finding[] {
  const out: Finding[] = [];
  const overall = overallRate(data.analyzed);

  const piece = ratesByPiece(data.analyzed).find((r) => r.moves >= MIN_MOVES);
  if (piece && piece.rate > overall) {
    out.push({
      text: `${piece.label} moves go wrong most often`,
      detail: `${piece.rate}% of them are errors, against ${overall}% of all your moves.`,
      link: href("mistakes", { piece: piece.key }),
    });
  }
  const stage = ratesByStage(data.analyzed)
    .filter((r) => r.moves >= MIN_MOVES)
    .sort((a, b) => b.rate - a.rate)[0];
  if (stage && stage.rate > overall) {
    out.push({
      text: `${stage.label} are your weakest stretch`,
      detail: `${stage.rate}% of your moves there are errors.`,
      link: href("mistakes", { stage: stage.key }),
    });
  }
  const clock = ratesByClock(data.analyzed);
  if (clock && clock.low.rate > clock.normal.rate) {
    out.push({
      text: "A low clock costs you accuracy",
      detail: `${clock.low.rate}% errors with under a tenth of the clock left, ${clock.normal.rate}% otherwise.`,
      link: href("time"),
    });
  }
  const judged = facts ? judgeGames(data.games, facts, data.analyzed) : [];
  for (const color of ["white", "black"] as const) {
    const [line] = weakLines(judged.filter((g) => g.game.color === color));
    if (!line) continue;
    out.push({
      text: `${line.name} as ${color}`,
      detail: `${scorePercent(line.score)}% from ${plural(line.score.games, "game")} after ${moveText(line.moves)}.`,
      link: href("openings", { color }),
    });
  }
  const queens = queenMoments(judged).filter((m) => isGivenAway(groupOf(m))).length;
  if (queens) {
    out.push({
      text: `You gave up your queen in ${plural(queens, "game")}`,
      detail: "For clearly less than it was worth. See whether you left it hanging or moved it into danger.",
      link: href("queen"),
    });
  }
  return out;
}

interface Props {
  data: PlayerData;
  facts: FactsById | null;
  perf: Perf;
  analysis: Analysis;
}

export function Overview({ data, facts, perf, analysis }: Props) {
  const errors = playerErrors(data.analyzed);
  const repeat = repeatedErrors(errors)[0];
  const lead = repeat ?? errors[0];
  const rating = ratingHistory(data.games);
  const current = rating.at(-1)?.rating;
  const change = rating.length > 1 ? rating.at(-1)!.rating - rating[0].rating : 0;
  const score = scoreOf(data.games);
  const list = useMemo(() => findings(data, facts), [data, facts]);

  return (
    <>
      <section className="field hero">
        <div>
          {lead ? (
            <>
              <h1>
                {repeat
                  ? `You keep playing ${moveLabel(lead.ply, lead.san)}`
                  : `Your costliest move was ${moveLabel(lead.ply, lead.san)}`}
              </h1>
              <p>
                {repeat
                  ? `${plural(lead.repeats, "time")} in the ${lead.game.opening_name}, flagged as an error each time.`
                  : `Against ${lead.game.opponent}${lead.game.opening_name ? ` in the ${lead.game.opening_name}` : ""}.`}
              </p>
              <ErrorMoves error={lead} />
              <p className="actions">
                <a className="button primary" href={href("mistakes", lead.repeats > 1 ? { repeat: lead.repeatKey! } : undefined)}>
                  {repeat ? "See every time" : "See all mistakes"}
                </a>
                <a className="button" href={href(`game/${lead.game.id}`, { ply: String(lead.ply + 1) })}>
                  Open the game
                </a>
              </p>
            </>
          ) : (
            <>
              <h1>{plural(data.games.length, "game")} ready to analyze</h1>
              <p>None of these have computer analysis yet. Run Stockfish here in the browser to see where they turned.</p>
              <AnalyzeMore games={data.games} analysis={analysis} />
            </>
          )}
        </div>
        {lead && <ErrorBoard error={lead} />}
      </section>

      {lead && analysis.remaining > 0 && (
        <section className="band">
          <h2>Analyze the rest of your games</h2>
          <AnalyzeMore games={data.games} analysis={analysis} />
        </section>
      )}

      <section className="band split wide-right">
        <div className="readout">
          <h2>{perf === "blitz" ? "Blitz" : "Bullet"} rating</h2>
          <strong>{current ?? "–"}</strong>
          <p>
            {signed(change)} over your last {plural(rating.length, "rated game")}
          </p>
          <ScoreBar score={score} />
          <p>
            {score.wins} won, {score.draws} drawn, {score.losses} lost
          </p>
        </div>
        <RatingChart data={rating} />
      </section>

      {list.length > 0 && (
        <section className="band">
          <h2>What to work on</h2>
          <ul className="findings">
            {list.map((f) => (
              <li key={f.text}>
                <a href={f.link}>
                  <b>{f.text}</b>
                  <span>{f.detail}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="band">
        <div className="heading">
          <h2>Latest games</h2>
          <a href="#/games">All {data.games.length}</a>
        </div>
        <GameTable games={data.games.slice(0, 6)} />
      </section>
    </>
  );
}
