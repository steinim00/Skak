import { Chess, type Move } from "chess.js";

export interface Arrow {
  from: string;
  to: string;
  tone: "played" | "best";
}

export interface Position {
  fen: string;
  last: { from: string; to: string } | null;
}

/** Positions after 0, 1, 2, … moves. Stops early if a move can't be read. */
export function replay(moves: string): Position[] {
  const chess = new Chess();
  const out: Position[] = [{ fen: chess.fen(), last: null }];
  for (const san of moves.split(" ").filter(Boolean)) {
    try {
      const { from, to } = chess.move(san);
      out.push({ fen: chess.fen(), last: { from, to } });
    } catch {
      break;
    }
  }
  return out;
}

/** Lichess gives best moves as UCI ("g1f3"), the local engine as SAN ("Nf3"). */
export function readMove(fen: string, text: string | null): Move | null {
  if (!text) return null;
  const uci = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(text);
  try {
    return new Chess(fen).move(uci ? { from: uci[1], to: uci[2], promotion: uci[3] } : text);
  } catch {
    return null;
  }
}
