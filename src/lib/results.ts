import { Chess } from "chess.js";
import type { Result } from "./tournament";

/** Physical games may finish by agreement or resignation at any legal position. */
export function validateResultPgn(result: Exclude<Result, null>, pgn: string): void {
  if (!pgn.trim()) return;
  const game = new Chess();
  game.loadPgn(pgn);
  const declared = game.getHeaders().Result;
  const expected = result === "forfeit-white" ? "1-0" : result === "forfeit-black" ? "0-1" : result;
  if (declared && declared !== "*" && declared !== expected) {
    throw new Error("PGN result does not match the selected result.");
  }
}
