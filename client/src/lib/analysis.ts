/** In-browser Stockfish analysis — the client-side replacement for the
 * old server's analysis.py. Runs a full game through the WASM engine and
 * classifies each of the user's moves by centipawn loss. */
import { Chess } from "chess.js";
import { StockfishEngine } from "./engine";
import type { MoveEval } from "./types";

const MATE_SCORE = 100000;

export function classifyLoss(lossCp: number): string {
  if (lossCp >= 300) return "blunder";
  if (lossCp >= 120) return "mistake";
  if (lossCp >= 40) return "inaccuracy";
  if (lossCp <= 5) return "best";
  return "good";
}

function toRelativeCp(ev: { cp: number | null; mate: number | null }): number {
  if (ev.mate !== null) return ev.mate > 0 ? MATE_SCORE - ev.mate : -MATE_SCORE - ev.mate;
  return ev.cp ?? 0;
}

function uciToSan(fen: string, uci: string | null): string | null {
  if (!uci) return null;
  try {
    const chess = new Chess(fen);
    const move = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci.slice(4, 5) : undefined,
    });
    return move?.san ?? uci;
  } catch {
    return uci;
  }
}

export async function analyzeMovesSan(
  movesSan: string[],
  clocksCentis: number[] | null,
  depth: number,
  onProgress?: (done: number, total: number) => void,
): Promise<Omit<MoveEval, "game_id">[]> {
  const engine = new StockfishEngine();
  const chess = new Chess();

  const relativeCp: number[] = [];
  const bestMovesSan: (string | null)[] = [];

  try {
    for (let i = 0; i < movesSan.length; i++) {
      const fen = chess.fen();
      const ev = await engine.analyzePosition(fen, depth);
      relativeCp.push(toRelativeCp(ev));
      bestMovesSan.push(uciToSan(fen, ev.bestMoveUci));
      chess.move(movesSan[i]);
      onProgress?.(i + 1, movesSan.length);
    }
    // A checkmate/stalemate position has no legal moves, so the engine
    // returns no "info" line to score it — special-case it like
    // python-chess's analyse() does, instead of silently treating it as 0.
    if (chess.isCheckmate()) {
      relativeCp.push(-MATE_SCORE);
    } else if (chess.isGameOver()) {
      relativeCp.push(0);
    } else {
      const finalEv = await engine.analyzePosition(chess.fen(), depth);
      relativeCp.push(toRelativeCp(finalEv));
    }
  } finally {
    engine.terminate();
  }

  const evals: Omit<MoveEval, "game_id">[] = [];
  for (let ply = 0; ply < movesSan.length; ply++) {
    const mover: "white" | "black" = ply % 2 === 0 ? "white" : "black";
    const valueBefore = relativeCp[ply];
    const valueAfter = -relativeCp[ply + 1];
    const loss = Math.max(0, valueBefore - valueAfter);
    evals.push({
      ply,
      mover,
      move_san: movesSan[ply],
      cp: Math.abs(valueAfter) < MATE_SCORE - 1000 ? valueAfter : null,
      mate: null,
      best_move: bestMovesSan[ply],
      classification: classifyLoss(loss),
      clock_seconds: clocksCentis && ply < clocksCentis.length ? clocksCentis[ply] / 100 : null,
    });
  }
  return evals;
}
