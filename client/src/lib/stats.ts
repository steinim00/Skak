/** Aggregation helpers for the dashboard — ported from the old server's
 * stats.py, operating on Game records already loaded from IndexedDB. */
import type { Game, MoveEval } from "./types";
import { PIECE_LABEL, pieceFromSan, type PieceKind } from "./moves";

const MOVE_BUCKET_CAP = 40;

export interface RatingPoint {
  createdAt: number;
  rating: number;
  result: string;
}

export function ratingHistory(games: Game[]): RatingPoint[] {
  return games
    .filter((g) => g.rated && g.user_rating != null)
    .sort((a, b) => a.created_at - b.created_at)
    .map((g) => ({ createdAt: g.created_at, rating: g.user_rating as number, result: g.result }));
}

export interface OpeningStat {
  name: string;
  eco: string | null;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  winRate: number;
}

export function openingStats(games: Game[], limit = 15): OpeningStat[] {
  const agg = new Map<string, OpeningStat>();
  for (const g of games) {
    if (!g.opening_name) continue;
    const key = g.opening_name;
    let entry = agg.get(key);
    if (!entry) {
      entry = { name: key, eco: g.opening_eco, games: 0, wins: 0, draws: 0, losses: 0, winRate: 0 };
      agg.set(key, entry);
    }
    entry.games += 1;
    if (g.result === "win") entry.wins += 1;
    else if (g.result === "draw") entry.draws += 1;
    else if (g.result === "loss") entry.losses += 1;
  }
  const out = Array.from(agg.values());
  for (const e of out) e.winRate = e.games ? Math.round((1000 * e.wins) / e.games) / 10 : 0;
  out.sort((a, b) => b.games - a.games);
  return out.slice(0, limit);
}

function moveSpentSeconds(clocksCentis: number[], clockInitial: number, clockIncrement: number): number[] {
  const spent: number[] = [];
  for (let i = 0; i < clocksCentis.length; i++) {
    const prevC = i >= 2 ? clocksCentis[i - 2] : clockInitial * 100;
    const s = (prevC - clocksCentis[i]) / 100 + (clockIncrement || 0);
    spent.push(Math.max(0, s));
  }
  return spent;
}

export interface TimeUsage {
  curve: { moveNumber: number; avgSeconds: number }[];
  timePressureRate: number;
  flagLosses: number;
  gamesConsidered: number;
}

export function timeUsage(games: Game[]): TimeUsage {
  const withClocks = games.filter((g) => g.clocks != null);
  const bucketTotals = new Map<number, number>();
  const bucketCounts = new Map<number, number>();
  let lowTimeMoves = 0;
  let totalMoves = 0;
  let flagLosses = 0;

  for (const g of withClocks) {
    const clocks = g.clocks as number[];
    const clockInitial = g.clock_initial ?? 0;
    const clockIncrement = g.clock_increment ?? 0;
    const spent = moveSpentSeconds(clocks, clockInitial, clockIncrement);

    const myOffset = g.color === "white" ? 0 : 1;
    for (let ply = myOffset; ply < spent.length; ply += 2) {
      const moveNumber = Math.floor(ply / 2) + 1;
      const bucket = Math.min(moveNumber, MOVE_BUCKET_CAP);
      bucketTotals.set(bucket, (bucketTotals.get(bucket) ?? 0) + spent[ply]);
      bucketCounts.set(bucket, (bucketCounts.get(bucket) ?? 0) + 1);
      totalMoves += 1;
      const remainingS = clocks[ply] / 100;
      if (clockInitial && remainingS < 0.1 * clockInitial) lowTimeMoves += 1;
    }

    if (g.status === "outoftime" && g.result === "loss") flagLosses += 1;
  }

  const curve = Array.from(bucketTotals.keys())
    .sort((a, b) => a - b)
    .map((b) => ({
      moveNumber: b,
      avgSeconds: Math.round((100 * (bucketTotals.get(b) as number)) / (bucketCounts.get(b) as number)) / 100,
    }));

  return {
    curve,
    timePressureRate: totalMoves ? Math.round((1000 * lowTimeMoves) / totalMoves) / 10 : 0,
    flagLosses,
    gamesConsidered: withClocks.length,
  };
}

export interface BlunderGame {
  gameId: string;
  createdAt: number;
  opening: string | null;
  result: string;
  blunders: number;
  mistakes: number;
  inaccuracies: number;
  movesAnalyzed: number;
}

export interface BlunderStats {
  perGame: BlunderGame[];
  totals: {
    blunders: number;
    mistakes: number;
    inaccuracies: number;
    movesAnalyzed: number;
    blunderRate: number;
  };
  worstOpenings: { opening: string; blunders: number }[];
  gamesAnalyzed: number;
}

export function blunderStats(games: Game[]): BlunderStats {
  const analyzed = games
    .filter((g) => g.lichess_analyzed || g.local_analyzed)
    .sort((a, b) => a.created_at - b.created_at);

  const perGame: BlunderGame[] = analyzed.map((g) => ({
    gameId: g.id,
    createdAt: g.created_at,
    opening: g.opening_name,
    result: g.result,
    blunders: g.blunders ?? 0,
    mistakes: g.mistakes ?? 0,
    inaccuracies: g.inaccuracies ?? 0,
    movesAnalyzed: g.movesAnalyzed ?? 0,
  }));

  const totalBlunders = perGame.reduce((s, g) => s + g.blunders, 0);
  const totalMistakes = perGame.reduce((s, g) => s + g.mistakes, 0);
  const totalInaccuracies = perGame.reduce((s, g) => s + g.inaccuracies, 0);
  const totalMoves = perGame.reduce((s, g) => s + g.movesAnalyzed, 0);

  const openingBlunders = new Map<string, number>();
  for (const g of perGame) {
    if (g.blunders) {
      const key = g.opening ?? "Unknown";
      openingBlunders.set(key, (openingBlunders.get(key) ?? 0) + g.blunders);
    }
  }
  const worstOpenings = Array.from(openingBlunders.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([opening, blunders]) => ({ opening, blunders }));

  return {
    perGame,
    totals: {
      blunders: totalBlunders,
      mistakes: totalMistakes,
      inaccuracies: totalInaccuracies,
      movesAnalyzed: totalMoves,
      blunderRate: totalMoves ? Math.round((10000 * totalBlunders) / totalMoves) / 100 : 0,
    },
    worstOpenings,
    gamesAnalyzed: perGame.length,
  };
}

/**
 * Instead of bucketing errors into a vague "opening/middlegame/endgame"
 * label, this surfaces the *actual positions* behind your biggest blunders
 * and your best swings — concrete diagrams instead of a phase name.
 *
 * "Swing" is the change in White-perspective eval this move caused, signed
 * from the mover's point of view: negative = this move made things worse
 * for you (a blunder candidate), positive = this move made things better
 * for you (you found a strong move in a tough or messy spot).
 *
 * Requires MoveEval.cp to be in a *consistent* perspective across plies
 * (White-perspective) — true for both the Lichess-analysis path and the
 * local-Stockfish path as of the analysis.ts perspective fix.
 */
export interface PositionHighlight {
  gameId: string;
  ply: number;
  san: string;
  swingCp: number;
  classification: string | null;
  opponent: string;
  createdAt: number;
  opening: string | null;
  result: Game["result"];
  moves: string;
}

export function positionHighlightsForGame(game: Game, evals: MoveEval[]): PositionHighlight[] {
  const byPly = new Map(evals.map((e) => [e.ply, e]));
  const highlights: PositionHighlight[] = [];
  for (const e of evals) {
    if (e.mover !== game.color) continue;
    if (e.cp === null) continue; // mate / unscored — skip rather than guess
    const prev = e.ply === 0 ? null : byPly.get(e.ply - 1);
    const before = e.ply === 0 ? 0 : (prev?.cp ?? null);
    if (before === null) continue;
    const swing = e.mover === "white" ? e.cp - before : before - e.cp;
    highlights.push({
      gameId: game.id,
      ply: e.ply,
      san: e.move_san,
      swingCp: Math.round(swing),
      classification: e.classification,
      opponent: game.opponent,
      createdAt: game.created_at,
      opening: game.opening_name,
      result: game.result,
      moves: game.moves,
    });
  }
  return highlights;
}

export interface GroupedPositionHighlights {
  blunders: PositionHighlight[];
  mistakes: PositionHighlight[];
  inaccuracies: PositionHighlight[];
  bestMoves: PositionHighlight[];
}

/** Groups error examples by their actual recorded classification (same
 * thresholds used everywhere else in the app) rather than re-deriving a
 * severity from the eval swing — "blunder" here means the same thing it
 * means in the per-game error counts. */
export function groupedPositionHighlights(
  gamesWithEvals: { game: Game; evals: MoveEval[] }[],
  limit = 6,
): GroupedPositionHighlights {
  const all = gamesWithEvals.flatMap(({ game, evals }) => positionHighlightsForGame(game, evals));
  const byClassification = (cls: string) =>
    all
      .filter((h) => h.classification === cls)
      .sort((a, b) => a.swingCp - b.swingCp)
      .slice(0, limit);
  const bestMoves = all
    .filter((h) => h.swingCp > 0)
    .sort((a, b) => b.swingCp - a.swingCp)
    .slice(0, limit);
  return {
    blunders: byClassification("blunder"),
    mistakes: byClassification("mistake"),
    inaccuracies: byClassification("inaccuracy"),
    bestMoves,
  };
}

type GameWithEvals = { game: Game; evals: MoveEval[] };

export interface ErrorBreakdownRow {
  key: string;
  label: string;
  blunders: number;
  mistakes: number;
  inaccuracies: number;
  total: number;
  moves: number;
  errorRate: number;
}

function isError(e: MoveEval): boolean {
  return e.classification === "blunder" || e.classification === "mistake" || e.classification === "inaccuracy";
}

/** Counts from the evals directly rather than from position highlights:
 * those need a centipawn swing, so they omit errors that allow a forced mate. */
function tallyBy(
  gamesWithEvals: GameWithEvals[],
  keyOf: (e: MoveEval) => string,
  labelOf: (key: string) => string,
): ErrorBreakdownRow[] {
  const rows = new Map<string, ErrorBreakdownRow>();
  for (const { game, evals } of gamesWithEvals) {
    for (const e of evals) {
      if (e.mover !== game.color) continue;
      const key = keyOf(e);
      let row = rows.get(key);
      if (!row) {
        row = { key, label: "", blunders: 0, mistakes: 0, inaccuracies: 0, total: 0, moves: 0, errorRate: 0 };
        rows.set(key, row);
      }
      row.moves++;
      if (!isError(e)) continue;
      row.total++;
      if (e.classification === "blunder") row.blunders++;
      else if (e.classification === "mistake") row.mistakes++;
      else row.inaccuracies++;
    }
  }
  const out = Array.from(rows.values());
  for (const row of out) {
    row.errorRate = Math.round((100 * row.total) / row.moves);
    row.label = `${labelOf(row.key)} \u00b7 ${row.errorRate}%`;
  }
  return out;
}

const PHASES: { key: string; label: string; maxMoveNumber: number }[] = [
  { key: "opening", label: "Moves 1\u201310", maxMoveNumber: 10 },
  { key: "middlegame", label: "Moves 11\u201325", maxMoveNumber: 25 },
  { key: "endgame", label: "Moves 26+", maxMoveNumber: Infinity },
];

function moveNumberOf(ply: number): number {
  return Math.floor(ply / 2) + 1;
}

export interface ErrorPatterns {
  byPiece: ErrorBreakdownRow[];
  byPhase: ErrorBreakdownRow[];
  timePressure: TimePressureErrorRate | null;
  recurring: RecurringMistake[];
}

export function errorPatterns(gamesWithEvals: GameWithEvals[]): ErrorPatterns {
  const byPiece = tallyBy(
    gamesWithEvals,
    (e) => pieceFromSan(e.move_san),
    (key) => PIECE_LABEL[key as PieceKind],
  ).sort((a, b) => b.errorRate - a.errorRate);
  const phaseIndex = (key: string) => PHASES.findIndex((p) => p.key === key);
  const byPhase = tallyBy(
    gamesWithEvals,
    (e) => PHASES.find((p) => moveNumberOf(e.ply) <= p.maxMoveNumber)!.key,
    (key) => PHASES[phaseIndex(key)].label,
  ).sort((a, b) => phaseIndex(a.key) - phaseIndex(b.key));
  return {
    byPiece,
    byPhase,
    timePressure: timePressureErrorRate(gamesWithEvals),
    recurring: recurringMistakes(gamesWithEvals),
  };
}

const TIME_PRESSURE_FRACTION = 0.1; // same "low time" definition timeUsage() uses
const MIN_PRESSURE_MOVES = 20;

export interface TimePressureErrorRate {
  normalRate: number;
  pressureRate: number;
  normalMoves: number;
  pressureMoves: number;
}

/** Share of moves that were errors, with a low clock versus otherwise. Reads
 * the clocks stored on the game, since evals saved by older syncs lack them. */
export function timePressureErrorRate(gamesWithEvals: GameWithEvals[]): TimePressureErrorRate | null {
  const normal = { moves: 0, errors: 0 };
  const pressure = { moves: 0, errors: 0 };
  for (const { game, evals } of gamesWithEvals) {
    if (!game.clocks || !game.clock_initial) continue;
    for (const e of evals) {
      if (e.mover !== game.color || e.ply >= game.clocks.length) continue;
      const low = game.clocks[e.ply] / 100 < TIME_PRESSURE_FRACTION * game.clock_initial;
      const bucket = low ? pressure : normal;
      bucket.moves++;
      if (isError(e)) bucket.errors++;
    }
  }
  if (pressure.moves < MIN_PRESSURE_MOVES || normal.moves === 0) return null;
  const rate = (b: { moves: number; errors: number }) => Math.round((1000 * b.errors) / b.moves) / 10;
  return {
    normalRate: rate(normal),
    pressureRate: rate(pressure),
    normalMoves: normal.moves,
    pressureMoves: pressure.moves,
  };
}

export interface RecurringMistake {
  opening: string;
  moveNumber: number;
  color: "white" | "black";
  san: string;
  classification: string;
  count: number;
  exampleGameId: string;
}

const SEVERITY = ["inaccuracy", "mistake", "blunder"];

/** The same flagged move at the same point of the same opening, in more than one game. */
export function recurringMistakes(gamesWithEvals: GameWithEvals[], minCount = 2, limit = 10): RecurringMistake[] {
  const groups = new Map<string, RecurringMistake>();
  for (const { game, evals } of gamesWithEvals) {
    if (!game.opening_name) continue;
    for (const e of evals) {
      if (e.mover !== game.color || !isError(e)) continue;
      const key = [game.opening_name, e.ply, e.move_san].join("|");
      const row = groups.get(key);
      if (!row) {
        groups.set(key, {
          opening: game.opening_name,
          moveNumber: moveNumberOf(e.ply),
          color: game.color,
          san: e.move_san,
          classification: e.classification!,
          count: 1,
          exampleGameId: game.id,
        });
        continue;
      }
      row.count++;
      if (SEVERITY.indexOf(e.classification!) > SEVERITY.indexOf(row.classification)) {
        row.classification = e.classification!;
        row.exampleGameId = game.id;
      }
    }
  }
  return Array.from(groups.values())
    .filter((r) => r.count >= minCount)
    .sort((a, b) => b.count - a.count || SEVERITY.indexOf(b.classification) - SEVERITY.indexOf(a.classification))
    .slice(0, limit);
}
