import * as db from "./lib/db";
import { analyzeMovesSan } from "./lib/analysis";
import { replay } from "./lib/board";
import { StockfishEngine } from "./lib/engine";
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

/** Half the cores, so the computer stays usable. Each engine needs its own memory, hence the cap. */
const ENGINES = Math.min(4, Math.max(1, Math.floor((navigator.hardwareConcurrency || 2) / 2)));

export interface AnalysisProgress {
  games: number;
  moves: number;
  totalMoves: number;
}

/** Full analysis, several games side by side. Each game is saved as soon as it's
 * done, so stopping or closing the tab loses only the ones in progress.
 * Returns how many games couldn't be read. */
export async function analyzeGames(
  games: Game[],
  onProgress: (p: AnalysisProgress) => void,
  onSaved: (done: number) => Promise<void>,
  stopped: () => boolean,
): Promise<number> {
  const queue = games.map((game) => ({ game, moves: game.moves.split(" ").filter(Boolean) }));
  const progress: AnalysisProgress = { games: 0, moves: 0, totalMoves: queue.reduce((n, q) => n + q.moves.length, 0) };
  let unreadable = 0;
  let failed = false;
  const work = async () => {
    const engine = new StockfishEngine();
    try {
      for (let next = queue.shift(); next && !stopped() && !failed; next = queue.shift()) {
        const { game, moves } = next;
        if (!isReadable(moves)) {
          unreadable++;
          progress.moves += moves.length;
          continue;
        }
        const onMove = () => {
          progress.moves++;
          onProgress({ ...progress });
        };
        const evals = await analyzeMovesSan(engine, moves, game.clocks, STOCKFISH_DEPTH, onMove, () => stopped() || failed);
        if (!evals) return;
        await db.saveMoveEvals(
          game.id,
          evals.map((e) => ({ ...e, game_id: game.id })),
          "local_analyzed",
        );
        progress.games++;
        onProgress({ ...progress });
        await onSaved(progress.games);
      }
    } catch (e) {
      failed = true;
      throw e;
    } finally {
      engine.terminate();
    }
  };
  await Promise.all(Array.from({ length: Math.min(ENGINES, queue.length) }, work));
  return unreadable;
}

function isReadable(moves: string[]): boolean {
  return moves.length > 0 && replay(moves.join(" ")).length === moves.length + 1;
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
