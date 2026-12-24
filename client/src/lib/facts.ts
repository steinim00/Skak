/** What each game says about its opening and its queen. Reading the moves is
 * instant; the engine then only has to look at the positions that matter, so
 * hundreds of games take minutes instead of hours. */
import { Chess, type Move } from "chess.js";
import { StockfishEngine } from "./engine";
import { winChance, type GameWithEvals, type PlayerEval } from "./stats";
import type { Game } from "./types";

/** Ten moves by each side. */
export const OPENING_PLIES = 20;
const SCAN_DEPTH = 12;
const FACTS_VERSION = 1;
const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
/** Three points down or more, such as a queen for a rook and a pawn. */
const LOST_FOR_LESS = -3;

export interface QueenExit {
  /** Given up for clearly less than it's worth, swapped for the other queen, or swapped for enough other pieces. */
  kind: "lost" | "trade" | "pieces";
  /** The move of yours that let it happen. */
  ply: number;
  /** What that move did with the queen. */
  how: "left" | "moved" | "took";
  took: string | null;
  square: string;
  takenAt: number;
  takenBy: string;
  youTookFirst: boolean;
  /** Material you gained or lost over the exchange, in pawns. */
  net: number;
}

/** An engine evaluation from White's side, after `n` half-moves. */
interface ScannedPosition {
  n: number;
  cp: number | null;
  mate: number | null;
  best: string | null;
}

export interface GameFacts {
  game_id: string;
  version: number;
  /** The position after 0, 1, 2, … half-moves of the opening. */
  keys: string[];
  queen: QueenExit | null;
  scan: ScannedPosition[] | null;
}

export function isCurrent(facts: GameFacts | undefined): facts is GameFacts {
  return facts?.version === FACTS_VERSION;
}

/** Same pieces, side to move, castling and en passant: the same position, whatever the move order. */
function positionKey(fen: string): string {
  return fen.split(" ").slice(0, 4).join(" ");
}

export function keyToFen(key: string): string {
  return `${key} 0 1`;
}

export function readFacts(game: Game): GameFacts {
  const chess = new Chess();
  const keys = [positionKey(chess.fen())];
  const moves: Move[] = [];
  for (const san of game.moves.split(" ").filter(Boolean)) {
    try {
      moves.push(chess.move(san));
    } catch {
      break;
    }
    if (keys.length <= OPENING_PLIES) keys.push(positionKey(moves.at(-1)!.after));
  }
  return { game_id: game.id, version: FACTS_VERSION, keys, queen: findQueenExit(moves, game.color), scan: null };
}

function findQueenExit(moves: Move[], color: Game["color"]): QueenExit | null {
  const me = color[0];
  const takenAt = moves.findIndex((m) => m.color !== me && m.captured === "q");
  if (takenAt < 1) return null;
  // A queen you took one move earlier belongs to the same exchange.
  const earlier = moves[takenAt - 3]?.captured === "q";
  const ply = earlier ? takenAt - 3 : takenAt - 1;

  // Follow the exchange until someone stops taking back.
  let end = takenAt;
  if (moves[end + 1]?.captured) {
    end++;
    while (moves[end + 1]?.captured && moves[end + 1].to === moves[end].to) end++;
  }
  let net = 0;
  let theirQueen = false;
  for (const m of moves.slice(ply, end + 1)) {
    const gain = (m.captured ? VALUE[m.captured] : 0) + (m.promotion ? VALUE[m.promotion] - 1 : 0);
    net += m.color === me ? gain : -gain;
    if (m.color === me && m.captured === "q") theirQueen = true;
  }

  const mine = moves[ply];
  const taken = moves[takenAt];
  const movedQueen = (mine.piece === "q" || mine.promotion === "q") && mine.to === taken.to;
  return {
    kind: net <= LOST_FOR_LESS ? "lost" : theirQueen ? "trade" : "pieces",
    ply,
    how: !movedQueen ? "left" : mine.captured ? "took" : "moved",
    took: movedQueen ? (mine.captured ?? null) : null,
    square: taken.to,
    takenAt,
    takenBy: taken.san,
    youTookFirst: mine.captured === "q",
    net,
  };
}

/** Evaluates the opening and the queen's last moment in each game, one game at a time. */
export async function scanGames(
  items: { game: Game; facts: GameFacts }[],
  save: (facts: GameFacts) => Promise<void>,
  onProgress: (done: number) => void | Promise<void>,
  stopped: () => boolean,
): Promise<void> {
  const engine = new StockfishEngine();
  const seen = new Map<string, Omit<ScannedPosition, "n">>();
  try {
    for (const [i, { game, facts }] of items.entries()) {
      if (stopped()) return;
      const wanted = new Set(facts.keys.keys());
      if (facts.queen) wanted.add(facts.queen.ply).add(facts.queen.ply + 1);
      const chess = new Chess();
      const moves = game.moves.split(" ").filter(Boolean);
      const last = Math.max(...wanted);
      const scan: ScannedPosition[] = [];
      for (let n = 0; n <= last; n++) {
        if (n > 0) chess.move(moves[n - 1]);
        if (!wanted.has(n)) continue;
        const key = positionKey(chess.fen());
        const known = seen.get(key) ?? (await evaluate(engine, chess));
        seen.set(key, known);
        scan.push({ n, ...known });
      }
      await save({ ...facts, scan });
      await onProgress(i + 1);
    }
  } finally {
    engine.terminate();
  }
}

async function evaluate(engine: StockfishEngine, chess: Chess): Promise<Omit<ScannedPosition, "n">> {
  const side = chess.turn() === "w" ? 1 : -1;
  if (chess.isCheckmate()) return { cp: null, mate: -side, best: null };
  if (chess.isGameOver()) return { cp: 0, mate: null, best: null };
  const e = await engine.analyzePosition(chess.fen(), SCAN_DEPTH);
  return {
    cp: e.cp == null ? null : e.cp * side,
    mate: e.mate == null ? null : e.mate * side,
    best: e.bestMoveUci,
  };
}

/** A game with everything known about it, seen from your side. */
export interface JudgedGame {
  game: Game;
  facts: GameFacts;
  /** Your evaluation after `n` half-moves, or null if no engine has looked. */
  evalAt: (n: number) => PlayerEval | null;
  bestAt: (n: number) => string | null;
}

/** Full game analysis wins over the quicker opening scan. */
export function judgeGames(games: Game[], facts: Map<string, GameFacts>, analyzed: GameWithEvals[]): JudgedGame[] {
  const full = new Map(analyzed.map((a) => [a.game.id, a.evals]));
  return games.flatMap((game) => {
    const f = facts.get(game.id);
    if (!f) return [];
    const sign = game.color === "white" ? 1 : -1;
    const evals = new Map<number, PlayerEval>();
    const best = new Map<number, string | null>();
    for (const p of f.scan ?? []) {
      evals.set(p.n, { cp: p.cp == null ? null : p.cp * sign, mate: p.mate == null ? null : p.mate * sign });
      best.set(p.n, p.best);
    }
    for (const e of full.get(game.id) ?? []) {
      // Older local analyses stored forced mates without a number.
      const mate = e.mate ?? (e.cp == null ? (winChance(e) > 50 ? 1 : -1) : null);
      evals.set(e.ply + 1, { cp: e.cp == null ? null : e.cp * sign, mate: mate == null ? null : mate * sign });
      if (e.best_move) best.set(e.ply, e.best_move);
    }
    return [{ game, facts: f, evalAt: (n) => evals.get(n) ?? null, bestAt: (n) => best.get(n) ?? null }];
  });
}

/** A move worth showing on the board. Evaluations are null until an engine has looked. */
export interface Moment {
  game: Game;
  ply: number;
  san: string;
  best: string | null;
  before: PlayerEval | null;
  after: PlayerEval | null;
}

export function momentAt({ game, evalAt, bestAt }: JudgedGame, ply: number): Moment {
  return {
    game,
    ply,
    san: game.moves.split(" ")[ply],
    best: bestAt(ply),
    before: evalAt(ply) ?? (ply === 0 ? { cp: 0, mate: null } : null),
    after: evalAt(ply + 1),
  };
}

/** Your winning chances in percent, on Lichess's curve. */
export function chanceOf(e: PlayerEval): number {
  if (e.mate != null) return e.mate > 0 ? 100 : 0;
  return 100 / (1 + Math.exp(-0.00368208 * (e.cp ?? 0)));
}

/** Winning chances the move gave away. Null until both positions are evaluated. */
export function chanceLost(m: Moment): number | null {
  return m.before && m.after ? chanceOf(m.before) - chanceOf(m.after) : null;
}
