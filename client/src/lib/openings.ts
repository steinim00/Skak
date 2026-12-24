/** Which concrete lines cost you points, and whether the opening is to blame. */
import { chanceLost, momentAt, OPENING_PLIES, type JudgedGame, type Moment } from "./facts";
import { scoreOf, type PlayerEval, type Score } from "./stats";

/** Lead or deficit, in centipawns, that counts as leaving the opening better or worse. */
const CLEAR_EDGE = 70;
const LINE_MIN_GAMES = 5;
const LINE_MIN_PLIES = 6;
const LINE_MAX_PLIES = 16;
/** Standard errors below your average; lower would mostly list chance. */
const LINE_MIN_GAP = 0.8;
const MAX_LINES = 6;
/** A move has to give away this much winning chance on average to be blamed. */
const LEAK_MIN_LOSS = 4;

const centipawns = (e: PlayerEval) => (e.mate != null ? Math.sign(e.mate) * 1500 : (e.cp ?? 0));

export type OutcomeKey = "worse" | "level" | "better";

export interface OpeningOutcomes {
  checked: number;
  rows: { key: OutcomeKey; score: Score }[];
}

/** How you stood after ten moves, and how you scored from there. */
export function openingOutcomes(games: JudgedGame[]): OpeningOutcomes {
  const groups: Record<OutcomeKey, JudgedGame[]> = { worse: [], level: [], better: [] };
  for (const g of games) {
    const e = g.evalAt(OPENING_PLIES);
    if (!e) continue;
    const cp = centipawns(e);
    groups[cp <= -CLEAR_EDGE ? "worse" : cp >= CLEAR_EDGE ? "better" : "level"].push(g);
  }
  const rows = (["worse", "level", "better"] as const).map((key) => ({
    key,
    score: scoreOf(groups[key].map((g) => g.game)),
  }));
  return { checked: rows.reduce((n, r) => n + r.score.games, 0), rows };
}

/** The typical evaluation after ten moves: the median, so one blunder doesn't set it. */
export function typicalEval(games: JudgedGame[]): { cp: number; checked: number } | null {
  const values = games
    .map((g) => g.evalAt(OPENING_PLIES))
    .filter((e) => e != null)
    .map(centipawns)
    .sort((a, b) => a - b);
  if (!values.length) return null;
  const mid = values.length >> 1;
  return { cp: values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2, checked: values.length };
}

export interface Leak extends Moment {
  /** Games in which you played this move here, out of those that reached the position. */
  times: number;
  reached: number;
}

export interface WeakLine {
  key: string;
  name: string;
  moves: string[];
  score: Score;
  after: { cp: number; checked: number } | null;
  leak: Leak | null;
}

function mostCommon(values: string[]): string {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return Array.from(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
}

const points = (s: Score) => {
  const decided = s.wins + s.draws + s.losses;
  return decided ? (s.wins + s.draws / 2) / decided : 0;
};

/** Positions you reach often and score badly from, as separate as possible.
 * Games are grouped by position, so different move orders count together. */
export function weakLines(games: JudgedGame[]): WeakLine[] {
  const average = points(scoreOf(games.map((g) => g.game)));
  const reached = new Map<string, { n: number; games: Set<JudgedGame> }>();
  for (const g of games) {
    if (g.game.result === "other") continue;
    for (let n = LINE_MIN_PLIES; n <= Math.min(LINE_MAX_PLIES, g.facts.keys.length - 1); n++) {
      const node = reached.get(g.facts.keys[n]) ?? { n, games: new Set() };
      reached.set(g.facts.keys[n], node);
      node.games.add(g);
    }
  }

  const candidates = Array.from(reached, ([key, node]) => {
    const score = scoreOf(Array.from(node.games, (g) => g.game));
    // How far below your average, in standard errors: many games or a big gap both count.
    return { key, ...node, score, gap: Math.sqrt(score.games) * 2 * (average - points(score)) };
  })
    .filter((c) => c.score.games >= LINE_MIN_GAMES && c.gap >= LINE_MIN_GAP)
    .sort((a, b) => b.gap - a.gap || b.n - a.n);

  const chosen: typeof candidates = [];
  for (const c of candidates) {
    const overlaps = chosen.some((o) => {
      const shared = Array.from(c.games).filter((g) => o.games.has(g)).length;
      return shared > 0.4 * Math.min(c.games.size, o.games.size);
    });
    if (!overlaps) chosen.push(c);
    if (chosen.length === MAX_LINES) break;
  }

  return chosen.map((c) => {
    const list = Array.from(c.games);
    const at = (g: JudgedGame) => g.facts.keys.indexOf(c.key);
    return {
      key: c.key,
      name: mostCommon(list.map((g) => g.game.opening_name ?? "")) || "Unnamed opening",
      moves: mostCommon(list.map((g) => g.game.moves.split(" ").slice(0, at(g)).join(" "))).split(" "),
      score: c.score,
      after: typicalEval(list),
      leak: findLeak(list),
    };
  });
}

/** The opening move that costs you most across these games, preferring one you repeat. */
function findLeak(games: JudgedGame[]): Leak | null {
  const reached = new Map<string, number>();
  const played = new Map<string, { moment: Moment; loss: number }[]>();
  for (const g of games) {
    for (let ply = g.game.color === "white" ? 0 : 1; ply < g.facts.keys.length - 1; ply += 2) {
      const moment = momentAt(g, ply);
      const loss = chanceLost(moment);
      if (loss == null) continue;
      const position = g.facts.keys[ply];
      reached.set(position, (reached.get(position) ?? 0) + 1);
      const key = `${position}|${moment.san}`;
      played.set(key, [...(played.get(key) ?? []), { moment, loss }]);
    }
  }
  const total = (list: { loss: number }[]) => list.reduce((sum, p) => sum + p.loss, 0);
  const [worst] = Array.from(played)
    .filter(([, list]) => total(list) / list.length >= LEAK_MIN_LOSS)
    .sort(([, a], [, b]) => Number(b.length > 1) - Number(a.length > 1) || total(b) - total(a));
  if (!worst) return null;
  const [key, list] = worst;
  const example = list.find((p) => p.moment.best) ?? list[0];
  return { ...example.moment, times: list.length, reached: reached.get(key.split("|")[0])! };
}
