import { useEffect, useMemo, useRef, useState } from "react";
import type { Analysis } from "../App";
import type { PlayerData } from "../api";
import { AnalyzeMore } from "../components/AnalyzeMore";
import { RateRows, SeverityTag } from "../components/Bits";
import { ErrorBoard, ErrorMoves } from "../components/ErrorBoard";
import { dateLabel, moveLabel, plural } from "../lib/format";
import { PIECE_LABEL, type PieceKind } from "../lib/moves";
import { href } from "../lib/route";
import { playerErrors, ratesByPiece, ratesByStage, repeatedErrors, SEVERITIES, SEVERITY_LABEL, STAGES, type PlayerError } from "../lib/stats";

const PAGE = 60;
const FILTERS = ["severity", "piece", "stage", "repeat"] as const;

function matches(e: PlayerError, query: URLSearchParams): boolean {
  const repeat = query.get("repeat");
  return (
    (!query.has("severity") || e.severity === query.get("severity")) &&
    (!query.has("piece") || e.piece === query.get("piece")) &&
    (!query.has("stage") || e.stage === query.get("stage")) &&
    (!repeat || e.repeatKey === repeat)
  );
}

function describe(query: URLSearchParams, errors: PlayerError[]): string[] {
  const out: string[] = [];
  const piece = query.get("piece");
  const stage = STAGES.find((s) => s.key === query.get("stage"));
  if (piece) out.push(`${PIECE_LABEL[piece as PieceKind] ?? piece} moves`);
  if (stage) out.push(stage.label);
  if (query.has("repeat") && errors[0]) out.push(`${moveLabel(errors[0].ply, errors[0].san)} in ${errors[0].game.opening_name}`);
  return out;
}

export function Mistakes({ data, query, analysis }: { data: PlayerData; query: URLSearchParams; analysis: Analysis }) {
  const all = useMemo(() => playerErrors(data.analyzed), [data.analyzed]);
  const errors = useMemo(() => all.filter((e) => matches(e, query)), [all, query]);
  const repeats = useMemo(() => repeatedErrors(all), [all]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);
  const top = useRef<HTMLElement>(null);
  const list = useRef<HTMLOListElement>(null);

  const index = Math.max(0, errors.findIndex((e) => e.id === selectedId));
  const selected = errors[index];
  const active = FILTERS.filter((f) => query.has(f));

  useEffect(() => {
    setShown(PAGE);
    setSelectedId(null);
    if (query.size) top.current?.scrollIntoView({ block: "start" });
  }, [query]);

  function select(i: number) {
    if (!errors[i]) return;
    setSelectedId(errors[i].id);
    if (i >= shown) setShown(i + PAGE);
    requestAnimationFrame(() => {
      const box = list.current;
      const row = box?.children[i] as HTMLElement | undefined;
      if (box && row) box.scrollTop = row.offsetTop - box.clientHeight / 2;
    });
  }

  function withSeverity(severity: string | null): string {
    const next: Record<string, string> = {};
    for (const f of FILTERS) if (query.has(f)) next[f] = query.get(f)!;
    delete next.severity;
    if (severity) next.severity = severity;
    return href("mistakes", next);
  }

  if (all.length === 0) {
    return (
      <section className="band">
        <h1>No mistakes to show yet</h1>
        <p>Your games need computer analysis first. Lichess analysis is picked up when you sync, or run Stockfish here.</p>
        <AnalyzeMore games={data.games} analysis={analysis} />
      </section>
    );
  }

  const beforeSeverity = all.filter((e) => {
    const rest = new URLSearchParams(query);
    rest.delete("severity");
    return matches(e, rest);
  });

  return (
    <>
      <section className="band workspace" ref={top}>
        <div className="heading">
          <h1>{active.length ? plural(errors.length, "matching error") : plural(all.length, "error")}</h1>
          <nav className="chips" aria-label="Severity">
            <a href={withSeverity(null)} aria-current={!query.has("severity") || undefined}>
              All
            </a>
            {SEVERITIES.map((s) => (
              <a key={s} href={withSeverity(s)} aria-current={query.get("severity") === s || undefined}>
                <SeverityTag severity={s} /> {beforeSeverity.filter((e) => e.severity === s).length}
              </a>
            ))}
          </nav>
        </div>
        {describe(query, errors).length > 0 && (
          <p className="filtered">
            Only {describe(query, errors).join(", ")}. <a href="#/mistakes">Show everything</a>
          </p>
        )}
        {selected ? (
          <div className="study">
            <ErrorBoard error={selected} />
            <div className="detail">
              <h2>
                {moveLabel(selected.ply, selected.san)} <SeverityTag severity={selected.severity} />
              </h2>
              <p>
                Against {selected.game.opponent}, {dateLabel(selected.game.created_at)}
                {selected.game.opening_name && <>. {selected.game.opening_name}</>}
                {selected.repeats > 1 && <>. Played {selected.repeats} times</>}
              </p>
              <ErrorMoves error={selected} />
              <p className="actions">
                <button type="button" disabled={index === 0} onClick={() => select(index - 1)}>
                  Previous
                </button>
                <button type="button" className="primary" disabled={index === errors.length - 1} onClick={() => select(index + 1)}>
                  Next
                </button>
                <a className="button" href={href(`game/${selected.game.id}`, { ply: String(selected.ply + 1) })}>
                  Open the game
                </a>
              </p>
            </div>
            <ol className="errorlist" ref={list}>
              {errors.slice(0, shown).map((e, i) => (
                <li key={e.id}>
                  <button type="button" aria-current={i === index || undefined} onClick={() => setSelectedId(e.id)}>
                    <i className={`dot ${e.severity}`} title={SEVERITY_LABEL[e.severity]} />
                    <b>{moveLabel(e.ply, e.san)}</b>
                    <span>{e.game.opponent}</span>
                    {e.repeats > 1 && <small>{e.repeats}×</small>}
                  </button>
                </li>
              ))}
              {shown < errors.length && (
                <li>
                  <button type="button" onClick={() => setShown(shown + PAGE)}>
                    Show more
                  </button>
                </li>
              )}
            </ol>
          </div>
        ) : (
          <p>Nothing matches these filters.</p>
        )}
      </section>

      <section className="field repeats">
        <h2>{repeats.length ? "Mistakes you repeat" : "No repeated mistakes found"}</h2>
        <p>
          {repeats.length
            ? "The same flagged move at the same point of the same opening, in more than one game."
            : "The same error hasn't shown up twice at the same point of an opening. Analyzing more games will test that further."}
        </p>
        {repeats.length > 0 && (
          <ul>
            {repeats.slice(0, 8).map((e) => (
              <li key={e.repeatKey}>
                <a href={href("mistakes", { repeat: e.repeatKey! })}>
                  <strong>{e.repeats}×</strong>
                  <b>{moveLabel(e.ply, e.san)}</b>
                  <span>{e.game.opening_name}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="band split">
        <div>
          <h2>By piece</h2>
          <p>How often a move with each piece was an error of any size.</p>
          <RateRows rows={ratesByPiece(data.analyzed)} linkFor={(r) => href("mistakes", { piece: r.key })} />
        </div>
        <div>
          <h2>By point in the game</h2>
          <p>How often a move was an error as the game went on.</p>
          <RateRows rows={ratesByStage(data.analyzed)} linkFor={(r) => href("mistakes", { stage: r.key })} />
          <AnalyzeMore games={data.games} analysis={analysis} />
        </div>
      </section>
    </>
  );
}
