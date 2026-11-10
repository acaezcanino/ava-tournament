import { describe, expect, it } from "vitest";
import { firstDuplicateName, parsePlayerNames, pointsByRound } from "@/lib/tournament";
import { game } from "./helpers";

describe("pointsByRound", () => {
  it("gives 1 for a win, 0 for a loss and 0.5 for a draw", () => {
    const table = pointsByRound([game("a", "b", "1-0", 1), game("a", "c", "1/2-1/2", 2)]);
    expect(table.get("a")?.get(1)).toBe(1);
    expect(table.get("b")?.get(1)).toBe(0);
    expect(table.get("a")?.get(2)).toBe(0.5);
    expect(table.get("c")?.get(2)).toBe(0.5);
  });

  it("scores Black wins and forfeits", () => {
    const table = pointsByRound([game("a", "b", "0-1", 1), game("c", "d", "forfeit-white", 1)]);
    expect(table.get("b")?.get(1)).toBe(1);
    expect(table.get("a")?.get(1)).toBe(0);
    expect(table.get("c")?.get(1)).toBe(1);
    expect(table.get("d")?.get(1)).toBe(0);
  });

  it("leaves unfinished games empty", () => {
    expect(pointsByRound([game("a", "b", null, 1)]).size).toBe(0);
  });

  it("counts a Swiss bye as one point in its round", () => {
    expect(
      pointsByRound([], [{ round: 3, playerId: "a" }])
        .get("a")
        ?.get(3),
    ).toBe(1);
  });
});

describe("parsePlayerNames", () => {
  it("reads one name per line and tidies spaces", () => {
    expect(parsePlayerNames("  Ana  Ruiz \r\n\n Luis Vega\n   \n")).toEqual([
      "Ana Ruiz",
      "Luis Vega",
    ]);
  });

  it("finds duplicates regardless of capitals", () => {
    expect(firstDuplicateName(["Ana", "Luis", "ANA"])).toBe("ANA");
    expect(firstDuplicateName(["Ana", "Luis"])).toBeNull();
  });
});
