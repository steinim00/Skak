import { useState } from "react";
import { isAnalyzed } from "../api";
import { GameTable } from "../components/GameTable";
import { plural } from "../lib/format";
import type { Game } from "../lib/types";

const PAGE = 50;

export function GamesView({ games }: { games: Game[] }) {
  const [text, setText] = useState("");
  const [result, setResult] = useState("");
  const [analyzedOnly, setAnalyzedOnly] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const needle = text.trim().toLowerCase();
  const found = games.filter(
    (g) =>
      (!result || g.result === result) &&
      (!analyzedOnly || isAnalyzed(g)) &&
      (!needle || g.opponent.toLowerCase().includes(needle) || (g.opening_name ?? "").toLowerCase().includes(needle)),
  );
  return (
    <section className="band">
      <h1>{plural(found.length, "game")}</h1>
      <div className="filters">
        <label htmlFor="search">
          Opponent or opening
          <input id="search" type="search" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <label htmlFor="result">
          Result
          <select id="result" value={result} onChange={(e) => setResult(e.target.value)}>
            <option value="">Any</option>
            <option value="win">Won</option>
            <option value="draw">Drawn</option>
            <option value="loss">Lost</option>
          </select>
        </label>
        <label htmlFor="analyzed" className="check">
          <input id="analyzed" type="checkbox" checked={analyzedOnly} onChange={(e) => setAnalyzedOnly(e.target.checked)} />
          Analyzed only
        </label>
      </div>
      {found.length ? <GameTable games={found.slice(0, shown)} /> : <p>No games match.</p>}
      {shown < found.length && (
        <button type="button" onClick={() => setShown(shown + PAGE)}>
          Show {Math.min(PAGE, found.length - shown)} more
        </button>
      )}
    </section>
  );
}
