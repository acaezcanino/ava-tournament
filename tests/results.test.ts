import { expect, it } from "vitest";
import { validateResultPgn } from "@/lib/results";

it("allows manual results without moves or a checkmate position", () => {
  expect(() => validateResultPgn("1-0", "")).not.toThrow();
  expect(() => validateResultPgn("1/2-1/2", "1. e4 e5")).not.toThrow();
});
it("rejects illegal moves and contradictory PGN outcomes", () => {
  expect(() => validateResultPgn("1-0", "1. e5")).toThrow();
  expect(() => validateResultPgn("1-0", '[Result "0-1"]\n\n1. e4 e5 0-1')).toThrow();
});
it("normalizes forfeits to the corresponding chess result", () => {
  expect(() => validateResultPgn("forfeit-white", '[Result "1-0"]\n\n1. e4 1-0')).not.toThrow();
});
