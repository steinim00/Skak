import type { PlayerEval } from "./stats";

export function moveLabel(ply: number, san: string): string {
  return `${Math.floor(ply / 2) + 1}${ply % 2 === 0 ? "." : "…"} ${san}`;
}

export function evalLabel(e: PlayerEval): string {
  if (e.mate != null) return e.mate > 0 ? `mate in ${e.mate}` : `mated in ${Math.abs(e.mate)}`;
  if (e.cp == null) return "forced mate";
  const pawns = e.cp / 100;
  return `${pawns > 0 ? "+" : pawns < 0 ? "−" : ""}${Math.abs(pawns).toFixed(1)}`;
}

/** The evaluation as a sentence, for reading on its own. */
export function evalSentence(e: PlayerEval): string {
  if (e.mate != null) return e.mate > 0 ? `You can force mate in ${e.mate}.` : `You can be mated in ${Math.abs(e.mate)}.`;
  if (e.cp == null) return "There is a forced mate.";
  return `${evalLabel(e)} for you.`;
}

export function signed(n: number): string {
  return n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0";
}

export function dateLabel(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}

export function timeLeft(seconds: number): string {
  return seconds < 60 ? "less than a minute left" : `about ${plural(Math.round(seconds / 60), "minute")} left`;
}

/** ["d4", "d5", "Bf4"] as "1. d4 d5 2. Bf4". */
export function moveText(moves: string[]): string {
  return moves.map((san, ply) => (ply % 2 === 0 ? `${ply / 2 + 1}. ${san}` : san)).join(" ");
}
