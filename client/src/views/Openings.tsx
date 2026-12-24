import { useState } from "react";
import { ScoreBar, ScoreText } from "../components/Bits";
import { plural } from "../lib/format";
import { openingFamilies } from "../lib/stats";
import type { Game } from "../lib/types";

export function Openings({ games }: { games: Game[] }) {
  const [color, setColor] = useState<Game["color"]>("white");
  const families = openingFamilies(games.filter((g) => g.color === color));
  return (
    <section className="band">
      <div className="heading">
        <h1>Openings</h1>
        <div className="segmented" role="group" aria-label="Your color">
          {(["white", "black"] as const).map((c) => (
            <button key={c} type="button" aria-pressed={color === c} onClick={() => setColor(c)}>
              As {c}
            </button>
          ))}
        </div>
      </div>
      <p>Score counts a draw as half a win, with won–drawn–lost beside it. Open a row for its variations.</p>
      <div className="openings">
        {families.map((f) => (
          <details key={f.name}>
            <summary>
              <b>{f.name}</b>
              <span>{plural(f.games, "game")}</span>
              <ScoreBar score={f} />
              <span className="score">
                <ScoreText score={f} />
              </span>
            </summary>
            <ul>
              {f.variations.map((v) => (
                <li key={v.name}>
                  <span>{v.name}</span>
                  <span>{plural(v.games, "game")}</span>
                  <ScoreBar score={v} />
                  <span className="score">
                    <ScoreText score={v} />
                  </span>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
    </section>
  );
}
