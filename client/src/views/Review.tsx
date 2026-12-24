import { useEffect, useMemo, useRef, useState } from "react";
import type { Analysis } from "../App";
import { isAnalyzed, type PlayerData } from "../api";
import { Board } from "../components/Board";
import { Result } from "../components/Bits";
import { EvalGraph } from "../components/EvalGraph";
import { readMove, replay } from "../lib/board";
import { dateLabel, evalSentence, moveLabel, signed } from "../lib/format";
import { SEVERITIES, SEVERITY_LABEL, winChance, type PlayerEval } from "../lib/stats";
import type { MoveEval } from "../lib/types";

interface Props {
  data: PlayerData;
  id: string;
  startPly: number;
  analysis: Analysis;
}

export function Review({ data, id, startPly, analysis }: Props) {
  const game = data.games.find((g) => g.id === id);
  const evals = useMemo(() => data.analyzed.find((a) => a.game.id === id)?.evals ?? [], [data, id]);
  const positions = useMemo(() => replay(game?.moves ?? ""), [game?.moves]);
  const sans = useMemo(() => (game?.moves ?? "").split(" ").filter(Boolean), [game?.moves]);
  const last = positions.length - 1;
  const [ply, setPly] = useState(Math.min(startPly, last));
  const moves = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
      const next = { ArrowLeft: -1, ArrowRight: 1, Home: -Infinity, End: Infinity }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      setPly((p) => Math.max(0, Math.min(last, p + next)));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last]);

  useEffect(() => {
    const box = moves.current;
    const el = box?.querySelector<HTMLElement>("[aria-current]");
    if (box && el) box.scrollTop = el.offsetTop - box.clientHeight / 2;
  }, [ply]);

  if (!game) {
    return (
      <section className="band">
        <h1>That game isn't in this list</h1>
        <p>
          It may belong to your other speed. <a href="#/games">Back to games</a>
        </p>
      </section>
    );
  }

  const byPly = new Map<number, MoveEval>(evals.map((e) => [e.ply, e]));
  const current = byPly.get(ply - 1);
  const flagged = (e?: MoveEval) => SEVERITIES.find((s) => s === e?.classification);
  const sign = game.color === "white" ? 1 : -1;
  const mine = (e: MoveEval): PlayerEval => ({
    cp: e.cp == null ? null : e.cp * sign,
    mate: e.mate == null ? null : e.mate * sign,
  });
  const severity = flagged(current);
  const best = severity && current ? readMove(positions[ply - 1].fen, current.best_move) : null;
  const errorPlies = evals.filter((e) => e.mover === game.color && flagged(e)).map((e) => e.ply + 1);
  const nextError = errorPlies.find((p) => p > ply);
  const position = positions[ply];
  const whiteShare = current ? winChance(current) : 50;
  const whiteBottom = game.color === "white";

  return (
    <section className="band review">
      <div className="heading">
        <h1>
          {game.color === "white" ? "White" : "Black"} against {game.opponent}
        </h1>
        <Result result={game.result} />
      </div>
      <p>
        {game.opening_name ?? "Unknown opening"}, {dateLabel(game.created_at)}. Rating {game.user_rating}
        {game.user_rating_diff != null && ` (${signed(game.user_rating_diff)})`}.{" "}
        <a href={`https://lichess.org/${game.id}/${game.color}`}>View on Lichess</a>
      </p>
      <div className="study">
        <div className="with-bar">
          {evals.length > 0 && (
            <div className="evalbar" aria-hidden="true">
              <i style={{ height: `${whiteShare}%`, [whiteBottom ? "bottom" : "top"]: 0 }} />
            </div>
          )}
          <Board
            fen={position.fen}
            flipped={!whiteBottom}
            marked={position.last ? [position.last.from, position.last.to] : []}
            label={ply ? `Position after ${moveLabel(ply - 1, sans[ply - 1])}` : "Starting position"}
          />
        </div>
        <div className="detail">
          <div className="stepper">
            <button type="button" aria-label="First position" disabled={ply === 0} onClick={() => setPly(0)}>
              |‹
            </button>
            <button type="button" aria-label="Previous move" disabled={ply === 0} onClick={() => setPly(ply - 1)}>
              ‹
            </button>
            <button type="button" aria-label="Next move" disabled={ply === last} onClick={() => setPly(ply + 1)}>
              ›
            </button>
            <button type="button" aria-label="Last position" disabled={ply === last} onClick={() => setPly(last)}>
              ›|
            </button>
            {errorPlies.length > 0 && (
              <button type="button" className="primary" onClick={() => setPly(nextError ?? errorPlies[0])}>
                {nextError ? "Next error" : "First error"}
              </button>
            )}
          </div>
          <div className="verdict" aria-live="polite">
            <h2>
              {ply ? moveLabel(ply - 1, sans[ply - 1]) : "Starting position"}{" "}
              {severity && <span className={`tag ${severity}`}>{SEVERITY_LABEL[severity]}</span>}
            </h2>
            {current && (
              <p>
                {current.move_san.endsWith("#") ? "Checkmate." : evalSentence(mine(current))}
                {best && <> Better was {best.san}.</>}
              </p>
            )}
          </div>
          {evals.length > 0 ? (
            <EvalGraph evals={evals} ply={ply} onSelect={(p) => setPly(Math.min(p, last))} />
          ) : analysis.batch ? (
            <div className="analyze">
              <p>
                Stockfish is working
                {analysis.batch.moves > 0 && `, move ${Math.ceil(analysis.batch.move / 2)} of ${Math.ceil(analysis.batch.moves / 2)}`}.
              </p>
              <progress value={analysis.batch.moves ? analysis.batch.move / analysis.batch.moves : 0} max={1} aria-label="Analysis progress" />
            </div>
          ) : (
            !isAnalyzed(game) &&
            sans.length > 0 && (
              <button type="button" className="primary" onClick={() => analysis.start([game])}>
                Analyze this game
              </button>
            )
          )}
          <ol className="movelist" ref={moves}>
            {sans.slice(0, last).map((san, i) => {
              const s = flagged(byPly.get(i));
              return (
                <li key={i} data-n={i % 2 === 0 ? `${i / 2 + 1}` : undefined}>
                  <button type="button" aria-current={ply === i + 1 || undefined} onClick={() => setPly(i + 1)}>
                    {san}
                    {s && <i className={`dot ${s}`} title={SEVERITY_LABEL[s]} />}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
