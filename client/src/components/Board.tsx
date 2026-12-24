import type { Arrow } from "../lib/board";

const FILES = "abcdefgh";
const PIECES = `${import.meta.env.BASE_URL}pieces.svg`;
const S = 40;

function parse(fen: string) {
  return fen
    .split(" ")[0]
    .split("/")
    .flatMap((row, r) => {
      let f = 0;
      return Array.from(row).flatMap((ch) => {
        if (/\d/.test(ch)) {
          f += Number(ch);
          return [];
        }
        const color = ch === ch.toUpperCase() ? "w" : "b";
        return [{ square: `${FILES[f++]}${8 - r}`, id: `${color}${ch.toLowerCase()}` }];
      });
    });
}

interface Props {
  fen: string;
  flipped?: boolean;
  marked?: string[];
  arrows?: Arrow[];
  label: string;
}

export function Board({ fen, flipped = false, marked = [], arrows = [], label }: Props) {
  const at = (square: string) => {
    const f = FILES.indexOf(square[0]);
    const r = 8 - Number(square[1]);
    return { x: (flipped ? 7 - f : f) * S, y: (flipped ? 7 - r : r) * S };
  };
  return (
    <svg className="board" viewBox="0 0 320 320" role="img" aria-label={label}>
      <defs>
        {(["played", "best"] as const).map((tone) => (
          <marker key={tone} id={`head-${tone}`} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.4" markerHeight="3.4" orient="auto">
            <path d="M0 0 10 5 0 10Z" className={`arrow-${tone}-fill`} />
          </marker>
        ))}
      </defs>
      {Array.from({ length: 64 }, (_, i) => {
        const square = `${FILES[i % 8]}${8 - Math.floor(i / 8)}`;
        const { x, y } = at(square);
        const dark = (i + Math.floor(i / 8)) % 2 === 1;
        return (
          <g key={square}>
            <rect x={x} y={y} width={S} height={S} className={dark ? "sq-dark" : "sq-light"} />
            {marked.includes(square) && <rect x={x} y={y} width={S} height={S} className="sq-marked" />}
            {y === 280 && (
              <text x={x + 37} y={y + 38} textAnchor="end" className={dark ? "on-dark" : "on-light"}>
                {square[0]}
              </text>
            )}
            {x === 0 && (
              <text x={x + 2.5} y={y + 8.5} className={dark ? "on-dark" : "on-light"}>
                {square[1]}
              </text>
            )}
          </g>
        );
      })}
      {parse(fen).map(({ square, id }) => {
        const { x, y } = at(square);
        return <use key={square} href={`${PIECES}#${id}`} x={x} y={y} />;
      })}
      {arrows.map(({ from, to, tone }) => {
        const a = at(from);
        const b = at(to);
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        const trim = 9 / len;
        return (
          <line
            key={tone}
            x1={a.x + 20}
            y1={a.y + 20}
            x2={b.x + 20 - (b.x - a.x) * trim}
            y2={b.y + 20 - (b.y - a.y) * trim}
            className={`arrow-${tone}`}
            markerEnd={`url(#head-${tone})`}
          />
        );
      })}
    </svg>
  );
}
