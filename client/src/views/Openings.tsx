import { useMemo, useState } from "react";
import type { Analysis } from "../App";
import type { FactsById, PlayerData } from "../api";
import { Board } from "../components/Board";
import { ScoreBar, ScoreText } from "../components/Bits";
import { ErrorBoard, ErrorMoves } from "../components/ErrorBoard";
import { ScanPrompt } from "../components/ScanPrompt";
import { judgeGames, keyToFen, type JudgedGame } from "../lib/facts";
import { evalLabel, moveLabel, moveText, plural } from "../lib/format";
import { openingOutcomes, typicalEval, weakLines, type OpeningOutcomes, type OutcomeKey, type WeakLine } from "../lib/openings";
import { href } from "../lib/route";
import { openingFamilies, scoreOf, scorePercent, type OpeningRow } from "../lib/stats";
import type { Game } from "../lib/types";

/** Fewer checked games than this say little about how you leave the opening. */
const MIN_CHECKED = 10;

const OUTCOME_LABEL: Record<OutcomeKey, string> = {
  worse: "Worse off",
  level: "About level",
  better: "Better off",
};

const pawns = (cp: number) => evalLabel({ cp: Math.round(cp), mate: null });

interface Props {
  data: PlayerData;
  facts: FactsById | null;
  query: URLSearchParams;
  analysis: Analysis;
}

export function Openings({ data, facts, query, analysis }: Props) {
  const color: Game["color"] = query.get("color") === "black" ? "black" : "white";
  const games = useMemo(() => data.games.filter((g) => g.color === color), [data.games, color]);
  const judged = useMemo(() => judgeGames(games, facts ?? new Map(), data.analyzed), [games, facts, data.analyzed]);
  const outcomes = useMemo(() => openingOutcomes(judged), [judged]);
  const lines = useMemo(() => weakLines(judged), [judged]);
  const enough = outcomes.checked >= MIN_CHECKED;

  return (
    <>
      <section className="band">
        <div className="heading">
          <h1>{enough ? outcomeTitle(outcomes) : "Do you come out of the opening worse?"}</h1>
          <div className="segmented" role="group" aria-label="Your color">
            {(["white", "black"] as const).map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={color === c}
                onClick={() => (window.location.hash = href("openings", { color: c }))}
              >
                As {c}
              </button>
            ))}
          </div>
        </div>
        {enough && <Outcomes outcomes={outcomes} />}
        {facts ? <ScanPrompt analysis={analysis} /> : <p className="quiet">Reading the moves of your games…</p>}
      </section>

      {facts && <WeakLines key={color} lines={lines} color={color} />}

      <section className="band">
        <h2>Every opening as {color}</h2>
        <p>
          Score counts a draw as half a win, with won–drawn–lost beside it. The evaluation is the typical one for you after
          ten moves. Open a row for its variations.
        </p>
        <OpeningTable games={games} judged={judged} />
      </section>
    </>
  );
}

function outcomeTitle({ checked, rows }: OpeningOutcomes): string {
  const share = (key: OutcomeKey) => Math.round((100 * rows.find((r) => r.key === key)!.score.games) / checked);
  return share("worse") > share("better")
    ? `You leave the opening worse off in ${share("worse")}% of games`
    : `You leave the opening level or better in ${100 - share("worse")}% of games`;
}

function Outcomes({ outcomes }: { outcomes: OpeningOutcomes }) {
  const losses = outcomes.rows.reduce((n, r) => n + r.score.losses, 0);
  const fromWorse = outcomes.rows.find((r) => r.key === "worse")!.score.losses;
  return (
    <>
      {losses > 0 && (
        <p>
          Of your {plural(losses, "loss", "losses")}, {fromWorse} {fromWorse === 1 ? "was" : "were"} already going wrong after
          ten moves. The other {losses - fromWorse} got away from you later.
        </p>
      )}
      <ul className="outcomes">
        {outcomes.rows.map(({ key, score }) => (
          <li key={key}>
            <b>{OUTCOME_LABEL[key]}</b>
            <span>{plural(score.games, "game")}</span>
            <ScoreBar score={score} />
            <span className="score">{score.games ? <ScoreText score={score} /> : "–"}</span>
          </li>
        ))}
      </ul>
      <p className="fineprint">
        After ten moves each, in {plural(outcomes.checked, "checked game")}. Worse or better means by at least 0.7 pawns.
      </p>
    </>
  );
}

function WeakLines({ lines, color }: { lines: WeakLine[]; color: Game["color"] }) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const line = lines.find((l) => l.key === selectedKey) ?? lines[0];
  if (!line) {
    return (
      <section className="band">
        <h2>No line stands out as {color}</h2>
        <p>None of the positions you reach at least five times scores clearly below your average.</p>
      </section>
    );
  }
  return (
    <section className="field">
      <h2>Lines that cost you points as {color}</h2>
      <p>Grouped by the position on the board, so different move orders count together.</p>
      <div className="study">
        {line.leak ? (
          <ErrorBoard error={line.leak} />
        ) : (
          <Board fen={keyToFen(line.key)} flipped={color === "black"} label={`Position after ${moveText(line.moves)}`} />
        )}
        <div className="detail">
          <h2>{line.name}</h2>
          <p>{moveText(line.moves)}</p>
          <p>
            You score {scorePercent(line.score)}% here, from {plural(line.score.games, "game")}. {verdict(line)}
          </p>
          {line.leak && (
            <>
              <h3>
                {line.leak.times > 1
                  ? `The move to change is ${moveLabel(line.leak.ply, line.leak.san)}`
                  : `The costliest move was ${moveLabel(line.leak.ply, line.leak.san)}`}
              </h3>
              <p>
                {line.leak.times > 1
                  ? `You played it in ${line.leak.times} of the ${line.leak.reached} games here that reached the position on the board.`
                  : "You played it once, so it isn't a habit."}
              </p>
              <ErrorMoves error={line.leak} />
              <p className="actions">
                <a className="button" href={href(`game/${line.leak.game.id}`, { ply: String(line.leak.ply + 1) })}>
                  Open an example
                </a>
              </p>
            </>
          )}
        </div>
        <ol className="lines">
          {lines.map((l) => (
            <li key={l.key}>
              <button type="button" aria-current={l === line || undefined} onClick={() => setSelectedKey(l.key)}>
                <b>{l.name}</b>
                <span>{moveText(l.moves)}</span>
                <small>
                  {scorePercent(l.score)}% from {plural(l.score.games, "game")}
                </small>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function verdict({ after, score }: WeakLine): string {
  if (!after) return "Check your games above to see whether the opening is to blame.";
  const luck = score.games < 10 ? " With this few games, luck plays a part too." : "";
  const basis = `after ten moves you typically stand at ${pawns(after.cp)}`;
  if (after.cp <= -50) return `The opening is part of the problem: ${basis}.`;
  if (after.cp >= 50) return `The opening isn't the problem: ${basis}. The points go later.${luck}`;
  return `You come out about level: ${basis}. The points go later.${luck}`;
}

function OpeningTable({ games, judged }: { games: Game[]; judged: JudgedGame[] }) {
  const families = useMemo(() => openingFamilies(games), [games]);
  const byId = useMemo(() => new Map(judged.map((j) => [j.game.id, j])), [judged]);
  const cells = (row: OpeningRow) => {
    const typical = typicalEval(row.list.flatMap((g) => byId.get(g.id) ?? []));
    return (
      <>
        <span>
          {plural(row.games, "game")}
          {typical && <small> {pawns(typical.cp)}</small>}
        </span>
        <ScoreBar score={row} />
        <span className="score">
          <ScoreText score={row} />
        </span>
      </>
    );
  };
  if (scoreOf(games).games === 0) return <p>No games with this color.</p>;
  return (
    <div className="openings">
      {families.map((f) => (
        <details key={f.name}>
          <summary>
            <b>{f.name}</b>
            {cells(f)}
          </summary>
          <ul>
            {f.variations.map((v) => (
              <li key={v.name}>
                <span>{v.name}</span>
                {cells(v)}
              </li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  );
}
