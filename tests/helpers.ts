import type { Player, Result, RoundMatch } from "@/lib/tournament";

export const makePlayers = (n: number): Player[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Player ${i}`, rating: null }));

export const named = (...names: string[]): Player[] =>
  names.map((name) => ({ id: name, name, rating: null }));

let counter = 0;
/** Build a one-off match between two player ids. */
export const game = (
  whiteId: string,
  blackId: string,
  result: Result,
  round = 1,
  board = 1,
): RoundMatch => ({
  id: `m${counter++}`,
  round,
  board,
  whiteId,
  blackId,
  result,
  pgn: null,
});
