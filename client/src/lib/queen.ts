/** How your queen leaves the board, and whether it should have. */
import { chanceLost, chanceOf, momentAt, type JudgedGame, type Moment, type QueenExit } from "./facts";
import { scoreOf, type Score } from "./stats";

/** Winning chances, in percentage points, that make it a real mistake. */
const COSTLY = 10;
/** Centipawns a move may give away and still count as the right idea. */
const SOUND_CP = 50;
/** Queens off by the end of move 20. */
const EARLY_PLIES = 40;

/** Lucky: a real slip, but you were far enough ahead that it cost little. */
export type Verdict = "costly" | "sound" | "lucky" | "losing" | "unchecked";

function judge(m: Moment, loss: number | null): Verdict {
  if (loss == null || !m.before || !m.after) return "unchecked";
  if (loss >= COSTLY) return "costly";
  if (chanceOf(m.after) < 45) return "losing";
  if (m.after.mate != null) return "sound";
  return m.before.mate == null && m.before.cp! - m.after.cp! <= SOUND_CP ? "sound" : "lucky";
}

export interface QueenMoment extends Moment {
  exit: QueenExit;
  loss: number | null;
  verdict: Verdict;
}

export type QueenGroup = "left" | "moved" | "took" | "trade" | "lucky" | "sound";
export const QUEEN_GROUPS: { key: QueenGroup; label: string }[] = [
  { key: "left", label: "Left hanging" },
  { key: "moved", label: "Moved into danger" },
  { key: "took", label: "Took and got taken" },
  { key: "trade", label: "Bad trades" },
  { key: "lucky", label: "Got away with it" },
  { key: "sound", label: "Justified" },
];

export function queenMoments(games: JudgedGame[]): QueenMoment[] {
  return games
    .flatMap((g) => {
      const exit = g.facts.queen;
      if (!exit) return [];
      const moment = momentAt(g, exit.ply);
      const loss = chanceLost(moment);
      return [{ ...moment, exit, loss, verdict: judge(moment, loss) }];
    })
    .sort((a, b) => (b.loss ?? -1) - (a.loss ?? -1) || b.game.created_at - a.game.created_at);
}

/** Which list a moment belongs in. Queens lost from an already lost position belong in none. */
export function groupOf(m: QueenMoment): QueenGroup | null {
  if (m.exit.kind === "trade") return m.verdict === "costly" ? "trade" : null;
  if (m.exit.kind === "pieces" || m.verdict === "losing") return null;
  return m.verdict === "sound" || m.verdict === "lucky" ? m.verdict : m.exit.how;
}

export const isGivenAway = (group: QueenGroup | null) => group === "left" || group === "moved" || group === "took";

/** How you score once queens are traded early, against games where both stay on past move 20. */
export function earlyTradeScores(games: JudgedGame[]): { off: Score; on: Score } {
  const early = (g: JudgedGame) => g.facts.queen && g.facts.queen.takenAt < EARLY_PLIES;
  return {
    off: scoreOf(games.filter((g) => early(g) && g.facts.queen!.kind === "trade").map((g) => g.game)),
    on: scoreOf(games.filter((g) => !early(g) && g.game.moves.split(" ").length > EARLY_PLIES).map((g) => g.game)),
  };
}
