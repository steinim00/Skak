import * as db from "./lib/db";
import { analyzeMovesSan } from "./lib/analysis";
import { isCurrent, readFacts, scanGames, type GameFacts } from "./lib/facts";
import { analysisToMoveEvals, fetchGames } from "./lib/lichess";
import type { GameWithEvals } from "./lib/stats";
import type { Game, MoveEval, Perf } from "./lib/types";

const STOCKFISH_DEPTH = 14;
const GAMES_PER_SPEED = 300;
const PERFS: Perf[] = ["bullet", "blitz"];

export function isAnalyzed(game: Game): boolean {
  return Boolean(game.lichess_analyzed || game.local_analyzed);
}

export interface PlayerData {
  games: Game[];
  analyzed: GameWithEvals[];
}

export async function loadPlayer(username: string, perf: Perf): Promise<PlayerData> {
  const games = await db.getGamesForUserPerf(username, perf);
  const analyzed = await Promise.all(
    games.filter(isAnalyzed).map(async (game) => ({ game, evals: await db.getMoveEvals(game.id) })),
  );
  return { games, analyzed };
}

/** Each speed is fetched on its own, so a player who mostly plays one of them
 * still gets a full history of the other. Requests run one at a time, as
 * Lichess asks. */
export async function syncPlayer(
  username: string,
  full: boolean,
  onProgress: (fetched: number) => void,
): Promise<number> {
  let fetched = 0;
  for (const perf of PERFS) {
    const stateKey = `${username}:${perf}`;
    const since = full ? undefined : (await db.getSyncState(stateKey))?.newestGameCreatedAt;
    let newest = since ?? 0;
    for await (const { rawAnalysis, ...game } of fetchGames(username, [perf], {
      sinceMs: since ? since + 1 : undefined,
      maxGames: GAMES_PER_SPEED,
    })) {
      const known = await db.getGame(game.id);
      if (known && isAnalyzed(known) && !rawAnalysis) {
        const { local_analyzed, lichess_analyzed, blunders, mistakes, inaccuracies, movesAnalyzed } = known;
        Object.assign(game, { local_analyzed, lichess_analyzed, blunders, mistakes, inaccuracies, movesAnalyzed });
      }
      await db.putGame(game);
      if (rawAnalysis) {
        const evals = analysisToMoveEvals(game.id, game.moves.split(" "), rawAnalysis, game.clocks) as MoveEval[];
        await db.saveMoveEvals(game.id, evals, "lichess_analyzed");
      }
      newest = Math.max(newest, game.created_at);
      onProgress(++fetched);
    }
    if (newest) await db.setSyncState(stateKey, newest);
  }
  return fetched;
}

export async function analyzeGame(game: Game, onProgress?: (done: number, total: number) => void): Promise<void> {
  const evals = await analyzeMovesSan(game.moves.split(" "), game.clocks, STOCKFISH_DEPTH, onProgress);
  await db.saveMoveEvals(
    game.id,
    evals.map((e) => ({ ...e, game_id: game.id })),
    "local_analyzed",
  );
}

export type FactsById = Map<string, GameFacts>;

/** Facts for every game, reading the moves of any that are new. Pauses often, so the page stays responsive. */
export async function loadFacts(games: Game[]): Promise<FactsById> {
  const stored = new Map((await db.getFacts()).map((f) => [f.game_id, f]));
  const out: FactsById = new Map();
  const added: GameFacts[] = [];
  let pausedAt = performance.now();
  for (const game of games) {
    const known = stored.get(game.id);
    if (isCurrent(known)) {
      out.set(game.id, known);
      continue;
    }
    const facts = readFacts(game);
    out.set(game.id, facts);
    added.push(facts);
    if (performance.now() - pausedAt > 30) {
      await new Promise((resolve) => setTimeout(resolve));
      pausedAt = performance.now();
    }
  }
  if (added.length) await db.putFacts(added);
  return out;
}

/** Games whose opening no engine has looked at yet, newest first. */
export function unscanned(games: Game[], facts: FactsById): Game[] {
  return games.filter((g) => !isAnalyzed(g) && facts.has(g.id) && !facts.get(g.id)!.scan);
}

export function scanOpenings(
  games: Game[],
  facts: FactsById,
  onProgress: (done: number) => void | Promise<void>,
  stopped: () => boolean,
): Promise<void> {
  const items = games.map((game) => ({ game, facts: facts.get(game.id)! }));
  return scanGames(items, (f) => db.putFacts([f]), onProgress, stopped);
}
