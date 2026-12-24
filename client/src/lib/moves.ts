/** Classifies a SAN move string by the piece that moved — used to find
 * patterns like "most of your blunders are knight moves". */
export type PieceKind = "pawn" | "knight" | "bishop" | "rook" | "queen" | "king";

const LETTER_TO_PIECE: Record<string, PieceKind> = {
  N: "knight",
  B: "bishop",
  R: "rook",
  Q: "queen",
  K: "king",
};

export function pieceFromSan(san: string): PieceKind {
  const clean = san.replace(/[+#!?]+$/, "");
  if (clean.startsWith("O-O")) return "king"; // castling
  const first = clean.charAt(0);
  return LETTER_TO_PIECE[first] ?? "pawn";
}

export const PIECE_LABEL: Record<PieceKind, string> = {
  pawn: "Pawn",
  knight: "Knight",
  bishop: "Bishop",
  rook: "Rook",
  queen: "Queen",
  king: "King",
};
