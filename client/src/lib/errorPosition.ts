import { useMemo } from "react";
import { readMove, replay, type Arrow } from "./board";
import type { PlayerError } from "./stats";

/** The position you faced, with the move you played and the move that was better. */
export function useErrorPosition(error: PlayerError) {
  return useMemo(() => {
    const positions = replay(error.game.moves);
    const { fen } = positions[Math.min(error.ply, positions.length - 1)];
    const played = readMove(fen, error.san);
    const best = readMove(fen, error.best);
    const arrows: Arrow[] = [];
    if (best) arrows.push({ from: best.from, to: best.to, tone: "best" });
    if (played) arrows.push({ from: played.from, to: played.to, tone: "played" });
    return { fen, arrows, bestSan: best?.san ?? null };
  }, [error]);
}
