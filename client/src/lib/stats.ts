/** Everything the views show, computed from the games and evals in IndexedDB. */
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

export interface Score {
  games: number;
  wins: number;
  draws: number;
  losses: number;
}

export function scoreOf(games: Game[]): Score {
  const count = (r: Game["result"]) => games.filter((g) => g.result === r).length;
  return { games: games.length, wins: count("win"), draws: count("draw"), losses: count("loss") };
}

/** Points per game as a percentage: a draw is worth half. */
export function scorePercent(s: Score): number {
  const decided = s.wins + s.draws + s.losses;
  return decided ? Math.round((100 * (s.wins + s.draws / 2)) / decided) : 0;
}

export interface OpeningRow extends Score {
  name: string;
  list: Game[];
}

export interface OpeningFamily extends OpeningRow {
  variations: OpeningRow[];
}

export function openingFamilies(games: Game[]): OpeningFamily[] {
  const families = new Map<string, Map<string, Game[]>>();
  for (const g of games) {
    if (!g.opening_name) continue;
    const [family, ...rest] = g.opening_name.split(":");
    const variation = rest.join(":").trim() || "Main line";
    const variations = families.get(family) ?? new Map<string, Game[]>();
    families.set(family, variations);
    variations.set(variation, [...(variations.get(variation) ?? []), g]);
  }
  const row = (name: string, list: Game[]): OpeningRow => ({ name, list, ...scoreOf(list) });
  return Array.from(families, ([name, variations]) => ({
    ...row(name, Array.from(variations.values()).flat()),
    variations: Array.from(variations, ([v, list]) => row(v, list)).sort((a, b) => b.games - a.games),
  })).sort((a, b) => b.games - a.games);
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

export type GameWithEvals = { game: Game; evals: MoveEval[] };

export type Severity = "blunder" | "mistake" | "inaccuracy";
export const SEVERITIES: Severity[] = ["blunder", "mistake", "inaccuracy"];

export const SEVERITY_LABEL: Record<Severity, string> = {
  blunder: "Blunder",
  mistake: "Mistake",
  inaccuracy: "Inaccuracy",
};

export type StageKey = "early" | "middle" | "late";
export const STAGES: { key: StageKey; label: string; maxMoveNumber: number }[] = [
  { key: "early", label: "Moves 1\u201310", maxMoveNumber: 10 },
  { key: "middle", label: "Moves 11\u201325", maxMoveNumber: 25 },
  { key: "late", label: "Moves 26 on", maxMoveNumber: Infinity },
];

function severityOf(e: MoveEval): Severity | null {
  return SEVERITIES.find((s) => s === e.classification) ?? null;
}

function stageOf(ply: number): StageKey {
  const moveNumber = Math.floor(ply / 2) + 1;
  return STAGES.find((s) => moveNumber <= s.maxMoveNumber)!.key;
}

/** An evaluation from your side of the board. Null means unknown. */
export interface PlayerEval {
  cp: number | null;
  mate: number | null;
}

export interface PlayerError {
  id: string;
  game: Game;
  ply: number;
  san: string;
  best: string | null;
  severity: Severity;
  piece: PieceKind;
  stage: StageKey;
  before: PlayerEval;
  after: PlayerEval;
  repeatKey: string | null;
  repeats: number;
}

function playerEval(e: MoveEval | undefined, color: Game["color"]): PlayerEval {
  const sign = color === "white" ? 1 : -1;
  return {
    cp: e?.cp == null ? null : e.cp * sign,
    mate: e?.mate == null ? null : e.mate * sign,
  };
}

/** A single number for sorting; an unscored position after an error is a forced mate. */
function evalValue(e: PlayerEval, fallback: number): number {
  if (e.mate != null) return e.mate > 0 ? 1500 : -1500;
  return Math.max(-1500, Math.min(1500, e.cp ?? fallback));
}

export function errorCost(e: PlayerError): number {
  return evalValue(e.before, 0) - evalValue(e.after, -1500);
}

/** Every flagged move you played, worst first. A repeat is the same move at
 * the same point of the same opening in more than one game. */
export function playerErrors(analyzed: GameWithEvals[]): PlayerError[] {
  const errors: PlayerError[] = [];
  const repeats = new Map<string, number>();
  for (const { game, evals } of analyzed) {
    const byPly = new Map(evals.map((e) => [e.ply, e]));
    for (const e of evals) {
      const severity = severityOf(e);
      if (e.mover !== game.color || !severity) continue;
      const repeatKey = game.opening_name ? `${game.opening_name}|${e.ply}|${e.move_san}` : null;
      if (repeatKey) repeats.set(repeatKey, (repeats.get(repeatKey) ?? 0) + 1);
      errors.push({
        id: `${game.id}-${e.ply}`,
        game,
        ply: e.ply,
        san: e.move_san,
        best: e.best_move,
        severity,
        piece: pieceFromSan(e.move_san),
        stage: stageOf(e.ply),
        before: e.ply === 0 ? { cp: 0, mate: null } : playerEval(byPly.get(e.ply - 1), game.color),
        after: playerEval(e, game.color),
        repeatKey,
        repeats: 1,
      });
    }
  }
  for (const e of errors) if (e.repeatKey) e.repeats = repeats.get(e.repeatKey)!;
  return errors.sort(
    (a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity) || errorCost(b) - errorCost(a),
  );
}

/** One example per repeated error, most repeated first. */
export function repeatedErrors(errors: PlayerError[]): PlayerError[] {
  const seen = new Map<string, PlayerError>();
  for (const e of errors) if (e.repeatKey && e.repeats > 1 && !seen.has(e.repeatKey)) seen.set(e.repeatKey, e);
  return Array.from(seen.values()).sort((a, b) => b.repeats - a.repeats);
}

export interface ErrorRate<K extends string = string> {
  key: K;
  label: string;
  moves: number;
  errors: number;
  rate: number;
}

function errorRates<K extends string>(
  analyzed: GameWithEvals[],
  keyOf: (e: MoveEval, game: Game) => K | null,
  labelOf: (key: K) => string,
): ErrorRate<K>[] {
  const rows = new Map<K, ErrorRate<K>>();
  for (const { game, evals } of analyzed) {
    for (const e of evals) {
      if (e.mover !== game.color) continue;
      const key = keyOf(e, game);
      if (key == null) continue;
      const row = rows.get(key) ?? { key, label: labelOf(key), moves: 0, errors: 0, rate: 0 };
      rows.set(key, row);
      row.moves++;
      if (severityOf(e)) row.errors++;
    }
  }
  for (const row of rows.values()) row.rate = Math.round((100 * row.errors) / row.moves);
  return Array.from(rows.values());
}

export function ratesByPiece(analyzed: GameWithEvals[]): ErrorRate<PieceKind>[] {
  return errorRates(analyzed, (e) => pieceFromSan(e.move_san), (k) => PIECE_LABEL[k]).sort((a, b) => b.rate - a.rate);
}

export function ratesByStage(analyzed: GameWithEvals[]): ErrorRate<StageKey>[] {
  const order = STAGES.map((s) => s.key);
  return errorRates(analyzed, (e) => stageOf(e.ply), (k) => STAGES.find((s) => s.key === k)!.label).sort(
    (a, b) => order.indexOf(a.key) - order.indexOf(b.key),
  );
}

export function overallRate(analyzed: GameWithEvals[]): number {
  return errorRates(analyzed, () => "all", (k) => k)[0]?.rate ?? 0;
}

const MIN_LOW_CLOCK_MOVES = 20;

/** Error rate with under a tenth of the clock left versus more. Reads the
 * clocks stored on the game, since evals saved by older syncs lack them. */
export function ratesByClock(analyzed: GameWithEvals[]): { low: ErrorRate; normal: ErrorRate } | null {
  const rows = errorRates<string>(
    analyzed,
    (e, game) => {
      if (!game.clocks || !game.clock_initial || e.ply >= game.clocks.length) return null;
      return game.clocks[e.ply] / 100 < 0.1 * game.clock_initial ? "low" : "normal";
    },
    (k) => (k === "low" ? "Under 10% of the clock" : "More time left"),
  );
  const low = rows.find((r) => r.key === "low");
  const normal = rows.find((r) => r.key === "normal");
  return low && normal && low.moves >= MIN_LOW_CLOCK_MOVES ? { low, normal } : null;
}

/** White's winning chances in percent, using Lichess's published curve. */
export function winChance(e: MoveEval): number {
  if (e.mate != null) return e.mate > 0 ? 100 : 0;
  // Local analyses saved before mates were recorded: a blunder allowed the mate, any other move is delivering it.
  if (e.cp == null) return (e.mover === "white") === (e.classification !== "blunder") ? 100 : 0;
  return 100 / (1 + Math.exp(-0.00368208 * e.cp));
}
