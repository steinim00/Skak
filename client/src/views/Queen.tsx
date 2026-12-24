import { useMemo, useState } from "react";
import type { Analysis } from "../App";
import type { FactsById, PlayerData } from "../api";
import { ScoreBar, ScoreText } from "../components/Bits";
import { ErrorBoard, ErrorMoves } from "../components/ErrorBoard";
import { ScanPrompt } from "../components/ScanPrompt";
import { chanceOf, judgeGames } from "../lib/facts";
import { dateLabel, moveLabel, plural } from "../lib/format";
import { PIECE_LABEL, pieceFromSan } from "../lib/moves";
import { earlyTradeScores, groupOf, isGivenAway, QUEEN_GROUPS, queenMoments, type QueenMoment, type Verdict } from "../lib/queen";
import { href } from "../lib/route";

const VERDICT: Record<Verdict, { label: string; tone: string }> = {
  costly: { label: "Costly", tone: "blunder" },
  sound: { label: "Justified", tone: "result-win" },
  lucky: { label: "Still winning", tone: "inaccuracy" },
  losing: { label: "Already losing", tone: "" },
  unchecked: { label: "Not checked", tone: "" },
};

interface Props {
  data: PlayerData;
  facts: FactsById | null;
  query: URLSearchParams;
  analysis: Analysis;
}

export function Queen({ data, facts, query, analysis }: Props) {
  const judged = useMemo(() => judgeGames(data.games, facts ?? new Map(), data.analyzed), [data, facts]);
  const moments = useMemo(() => queenMoments(judged), [judged]);
  const scores = useMemo(() => earlyTradeScores(judged), [judged]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (!facts) return <p className="band quiet">Reading the moves of your games…</p>;

  const group = QUEEN_GROUPS.find((g) => g.key === query.get("show"))?.key ?? null;
  const givenAway = moments.filter((m) => isGivenAway(groupOf(m)));
  const shown = group ? moments.filter((m) => groupOf(m) === group) : givenAway;
  const index = Math.max(0, shown.findIndex((m) => m.game.id === selectedId));
  const selected = shown[index];
  const unchecked = givenAway.filter((m) => m.verdict === "unchecked").length;
  const losing = moments.filter((m) => m.exit.kind === "lost" && m.verdict === "losing").length;
  const trades = moments.filter((m) => m.exit.kind === "trade");
  const checkedTrades = trades.filter((m) => m.verdict !== "unchecked");
  const badTrades = trades.filter((m) => m.verdict === "costly");
  const started = trades.filter((m) => m.exit.youTookFirst).length;

  return (
    <>
      <section className="band">
        <h1>
          {givenAway.length
            ? `You gave up your queen for too little in ${givenAway.length} of ${plural(judged.length, "game")}`
            : `You haven't given your queen away in ${plural(judged.length, "game")}`}
        </h1>
        <p>
          {unchecked > 0 &&
            `${unchecked} of these ${unchecked === 1 ? "is" : "are"} counted from material alone, so some may turn out to be justified. `}
          {losing > 0 && `${plural(losing, "queen")} lost from already lost positions ${losing === 1 ? "isn't" : "aren't"} counted.`}
        </p>
        <ScanPrompt analysis={analysis} />
        <nav className="chips" aria-label="How the queen went">
          <a href={href("queen")} aria-current={!group || undefined}>
            All given away {givenAway.length}
          </a>
          {QUEEN_GROUPS.map(({ key, label }) => (
            <a key={key} href={href("queen", { show: key })} aria-current={group === key || undefined}>
              {label} {moments.filter((m) => groupOf(m) === key).length}
            </a>
          ))}
        </nav>
        {selected ? (
          <div className="study">
            <ErrorBoard error={selected} marked={selected.exit.how === "left" ? [selected.exit.square] : []} />
            <div className="detail">
              <h2>
                {moveLabel(selected.ply, selected.san)}{" "}
                <span className={`tag ${VERDICT[selected.verdict].tone}`}>{VERDICT[selected.verdict].label}</span>
              </h2>
              <p>{describe(selected)}</p>
              {selected.before && selected.after && (
                <p>
                  Your winning chances went from {Math.round(chanceOf(selected.before))}% to{" "}
                  {Math.round(chanceOf(selected.after))}%.
                </p>
              )}
              <ErrorMoves error={selected} />
              <p className="actions">
                <button type="button" disabled={index === 0} onClick={() => setSelectedId(shown[index - 1].game.id)}>
                  Previous
                </button>
                <button
                  type="button"
                  className="primary"
                  disabled={index === shown.length - 1}
                  onClick={() => setSelectedId(shown[index + 1].game.id)}
                >
                  Next
                </button>
                <a className="button" href={href(`game/${selected.game.id}`, { ply: String(selected.ply + 1) })}>
                  Open the game
                </a>
              </p>
            </div>
            <ol className="errorlist">
              {shown.map((m) => (
                <li key={m.game.id}>
                  <button type="button" aria-current={m === selected || undefined} onClick={() => setSelectedId(m.game.id)}>
                    <b>{moveLabel(m.ply, m.san)}</b>
                    <span>{m.game.opponent}</span>
                    {m.loss != null && m.verdict === "costly" && <small>−{Math.round(m.loss)}%</small>}
                  </button>
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <p className="fineprint">
            {analysis.unscanned > 0 && (group === "trade" || group === "lucky" || group === "sound")
              ? "Nothing here yet. This list fills in as your games are checked."
              : "Nothing here."}
          </p>
        )}
      </section>

      {trades.length > 0 && (
        <section className="field">
          <h2>
            {checkedTrades.length
              ? `${badTrades.length} of ${plural(checkedTrades.length, "checked queen trade")} cost you real winning chances`
              : `You traded queens in ${plural(trades.length, "game")}`}
          </h2>
          <p>
            You took first in {started} of {trades.length}. This is how you score when queens come off by move 20, against games
            where both are still on.
          </p>
          <ul className="outcomes">
            {(
              [
                ["Traded by move 20", scores.off],
                ["Still on after move 20", scores.on],
              ] as const
            ).map(([label, score]) => (
              <li key={label}>
                <b>{label}</b>
                <span>{plural(score.games, "game")}</span>
                <ScoreBar score={score} />
                <span className="score">{score.games ? <ScoreText score={score} /> : "–"}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

const PIECES: Record<string, string> = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen" };

function describe({ exit, ply, san, game }: QueenMoment): string {
  const taken = moveLabel(exit.takenAt, exit.takenBy);
  const taker = PIECE_LABEL[pieceFromSan(exit.takenBy)].toLowerCase();
  const how = {
    left: `Your queen was on ${exit.square} when you played ${moveLabel(ply, san)}, and a ${taker} took it with ${taken}.`,
    moved: `You moved your queen to ${exit.square}, where a ${taker} took it with ${taken}.`,
    took: `Your queen took a ${PIECES[exit.took ?? ""]} on ${exit.square}, and a ${taker} took it with ${taken}.`,
  }[exit.how];
  const net = exit.kind === "lost" ? ` That left you ${-exit.net} points of material down.` : "";
  return `${how}${net} Against ${game.opponent}, ${dateLabel(game.created_at)}.`;
}
