/**
 * Source of truth for round-robin and Swiss pairing, and for standings.
 *
 * Invariants (see CONTRIBUTING.md):
 * - Each tournament is either a round robin or a Swiss, chosen before pairings are published.
 * - Round robin: every unordered pair plays exactly once (circle/Berger method), and pairings
 *   never depend on scores.
 * - Swiss: each round is paired from the current scores after the previous round is finished,
 *   and no two players meet twice. A player gets at most one bye.
 * - Win = 1, draw = 0.5, loss = 0. A forfeit counts as a win/loss but is excluded from
 *   Sonneborn–Berger. Round-robin byes award no points; a Swiss bye awards one point.
 * - Ranking: points, then Sonneborn–Berger, then wins.
 * - A player who leaves keeps their score. Their unfinished games are dropped and nobody is
 *   re-paired, so those games are the one case where a scheduled pair does not play.
 */

export type Result = "1-0" | "0-1" | "1/2-1/2" | "forfeit-white" | "forfeit-black" | null;
export type Player = { id: string; name: string; rating: number | null; left?: boolean };
export type RoundMatch = {
  id: string;
  round: number;
  board: number;
  whiteId: string;
  blackId: string;
  result: Result;
  pgn: string | null;
};
export type StandingsRow = {
  player: Player;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  sb: number;
  place: number;
};

/** A Swiss bye recorded for a round. Round-robin byes are implied by the schedule instead. */
export type RoundBye = { round: number; playerId: string };
export type SwissRound = {
  pairings: { board: number; whiteId: string; blackId: string }[];
  byeId: string | null;
};

export type TournamentFormat = "round_robin" | "swiss";
export type TimeControlType = "blitz" | "rapid" | "classical";
export type EventSettings = {
  format: TournamentFormat;
  /** Swiss only: how many rounds will be played. */
  swissRounds: number | null;
  /** Shown to players only; games are timed on physical clocks. */
  timeType: TimeControlType | null;
  timeMinutes: number | null;
  timeIncrement: number;
};

/** Everything chosen on the setup page before a tournament is created. */
export type TournamentSetup = {
  name: string;
  venue: string;
  settings: EventSettings;
  names: string[];
};

export const DEFAULT_SETTINGS: EventSettings = {
  format: "round_robin",
  swissRounds: null,
  timeType: null,
  timeMinutes: null,
  timeIncrement: 0,
};

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 128;
export const SWISS_BYE_POINTS = 1;

/** Human-readable labels for every final result value. */
export const RESULT_LABELS: Record<Exclude<Result, null>, string> = {
  "1-0": "1–0",
  "0-1": "0–1",
  "1/2-1/2": "½–½",
  "forfeit-white": "1–0 (forfeit)",
  "forfeit-black": "0–1 (forfeit)",
};

/** Type guard for a final (non-null) result value, e.g. for validating request bodies. */
export function isValidResult(value: unknown): value is Exclude<Result, null> {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(RESULT_LABELS, value);
}

/** Number of rounds in a single round robin: n-1 for even n, n for odd n (one bye each). */
export function roundsCount(n: number): number {
  return n % 2 === 0 ? n - 1 : n;
}

/**
 * Circle/Berger method: each pair plays exactly once, with one bye per player when N is odd.
 * Colors are balanced where possible; for formally rated events, arbiters should review colors.
 * The output depends only on the order of `players`, never on any results.
 */
export function generateRoundRobin(players: Player[]): RoundMatch[] {
  const count = players.length;
  if (count < MIN_PLAYERS || count > MAX_PLAYERS) throw new Error("Requires 2–128 players");
  if (new Set(players.map((p) => p.id)).size !== count) throw new Error("Duplicate player IDs");

  const seat = new Map(players.map((p, i) => [p.id, i]));

  // Orient every pairing as a regular (odd N) or near-regular (even N) tournament graph so
  // White/Black counts are exactly equal (odd N) or differ by at most 1 (even N).
  const whiteFirst = (a: string, b: string): boolean => {
    const i = seat.get(a)!;
    const j = seat.get(b)!;
    if (count % 2 === 1) return (j - i + count) % count <= (count - 1) / 2;
    const last = count - 1; // the player who never rotates in the even case
    if (i === last || j === last) {
      const other = i === last ? j : i;
      // Alternate the last player's color by the opponent's seat parity.
      return i === last ? other % 2 === 1 : other % 2 === 0;
    }
    const base = count - 1;
    return (j - i + base) % base <= (base - 1) / 2;
  };

  // Odd N: add a phantom slot (null); whoever draws it sits out that round.
  const slots: (string | null)[] = players.map((p) => p.id);
  if (slots.length % 2 === 1) slots.push(null);
  const n = slots.length;

  const matches: RoundMatch[] = [];
  for (let round = 1; round < n; round++) {
    let board = 1;
    // Pair the first slot with the last, the second with the second-to-last, and so on.
    for (let i = 0; i < n / 2; i++) {
      const a = slots[i];
      const b = slots[n - 1 - i];
      if (a === null || b === null) continue; // bye
      const aIsWhite = whiteFirst(a, b);
      matches.push({
        id: `r${round}b${board}`,
        round,
        board: board++,
        whiteId: aIsWhite ? a : b,
        blackId: aIsWhite ? b : a,
        result: null,
        pgn: null,
      });
    }
    // Rotate every slot except the first one place clockwise.
    slots.splice(1, 0, slots.pop()!);
  }
  return matches;
}

/** Players who sit out each round (odd player counts only). Rounds with no byes are omitted. */
export function byesByRound(players: Player[], matches: RoundMatch[]): Map<number, string[]> {
  const rounds = new Set(matches.map((m) => m.round));
  const byes = new Map<number, string[]>();
  for (const round of [...rounds].sort((a, b) => a - b)) {
    const playing = new Set<string>();
    for (const m of matches) {
      if (m.round === round) {
        playing.add(m.whiteId);
        playing.add(m.blackId);
      }
    }
    const resting = players.filter((p) => !p.left && !playing.has(p.id)).map((p) => p.id);
    if (resting.length > 0) byes.set(round, resting);
  }
  return byes;
}

const isWhiteWin = (r: Result) => r === "1-0" || r === "forfeit-white";
const isBlackWin = (r: Result) => r === "0-1" || r === "forfeit-black";

/**
 * Standings ranked by points, then Sonneborn–Berger, then wins; remaining ties are listed
 * alphabetically but share a place. Unfinished matches and matches that reference unknown
 * players are ignored. Players with no games appear with zeros.
 */
export function standings(
  players: Player[],
  matches: RoundMatch[],
  byes: RoundBye[] = [],
): StandingsRow[] {
  const rows = new Map<string, StandingsRow>(
    players.map((player) => [
      player.id,
      { player, played: 0, wins: 0, draws: 0, losses: 0, points: 0, sb: 0, place: 0 },
    ]),
  );

  // Only finished games between known players count.
  const finished = matches.filter((m) => m.result && rows.has(m.whiteId) && rows.has(m.blackId));

  // Pass 1: points and win/draw/loss counts.
  for (const m of finished) {
    const w = rows.get(m.whiteId)!;
    const b = rows.get(m.blackId)!;
    w.played++;
    b.played++;
    if (isWhiteWin(m.result)) {
      w.wins++;
      b.losses++;
      w.points += 1;
    } else if (isBlackWin(m.result)) {
      b.wins++;
      w.losses++;
      b.points += 1;
    } else {
      w.draws++;
      b.draws++;
      w.points += 0.5;
      b.points += 0.5;
    }
  }

  for (const bye of byes) {
    const row = rows.get(bye.playerId);
    if (row) row.points += SWISS_BYE_POINTS;
  }

  // Pass 2: Sonneborn–Berger uses final points and skips forfeits.
  // Win: add opponent's points; draw: half of them; loss: nothing.
  for (const m of finished) {
    if (m.result === "forfeit-white" || m.result === "forfeit-black") continue;
    const w = rows.get(m.whiteId)!;
    const b = rows.get(m.blackId)!;
    if (m.result === "1-0") w.sb += b.points;
    else if (m.result === "0-1") b.sb += w.points;
    else {
      w.sb += b.points / 2;
      b.sb += w.points / 2;
    }
  }

  const sorted = [...rows.values()].sort(
    (a, b) =>
      b.points - a.points ||
      b.sb - a.sb ||
      b.wins - a.wins ||
      a.player.name.localeCompare(b.player.name),
  );
  sorted.forEach((row, index) => {
    const prior = sorted[index - 1];
    const tied =
      prior && prior.points === row.points && prior.sb === row.sb && prior.wins === row.wins;
    row.place = tied ? prior.place : index + 1;
  });
  return sorted;
}

/**
 * The schedule without unfinished games involving a player who left. Finished games stay, so
 * everyone keeps the points they earned. Opponents simply sit out the dropped games.
 */
export function withoutAbandonedGames(players: Player[], matches: RoundMatch[]): RoundMatch[] {
  const left = new Set(players.filter((p) => p.left).map((p) => p.id));
  return matches.filter((m) => m.result || !(left.has(m.whiteId) || left.has(m.blackId)));
}

/** The earliest round that still has an unfinished match, or null if there is none. */
export function currentRound(matches: RoundMatch[]): number | null {
  return matches.reduce<number | null>(
    (earliest, m) => (!m.result && (earliest === null || m.round < earliest) ? m.round : earliest),
    null,
  );
}

/** Each player's points per round: win 1, draw 0.5, loss 0. Unfinished games have no entry. */
export function pointsByRound(
  matches: RoundMatch[],
  byes: RoundBye[] = [],
): Map<string, Map<number, number>> {
  const table = new Map<string, Map<number, number>>();
  const add = (playerId: string, round: number, points: number) => {
    if (!table.has(playerId)) table.set(playerId, new Map());
    table.get(playerId)!.set(round, points);
  };
  for (const m of matches) {
    if (!m.result) continue;
    const white = isWhiteWin(m.result) ? 1 : isBlackWin(m.result) ? 0 : 0.5;
    add(m.whiteId, m.round, white);
    add(m.blackId, m.round, 1 - white);
  }
  for (const bye of byes) add(bye.playerId, bye.round, SWISS_BYE_POINTS);
  return table;
}

/** Reads typed game points: 1, 0, 0.5, .5, 0,5 or ½. Anything else is null. */
export function parsePoints(text: string): number | null {
  const value = text.trim().replace(",", ".");
  if (value === "½") return 0.5;
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(value)) return null;
  const points = Number(value);
  return points === 0 || points === 0.5 || points === 1 ? points : null;
}

/** The result for a pair of typed points, or null unless they add up to one game. */
export function resultFromPoints(white: number, black: number): Exclude<Result, null> | null {
  if (white === 1 && black === 0) return "1-0";
  if (white === 0 && black === 1) return "0-1";
  if (white === 0.5 && black === 0.5) return "1/2-1/2";
  return null;
}

/** One name per line, trimmed, with blank lines ignored. */
export function parsePlayerNames(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/\s+/g, " "))
    .filter(Boolean);
}

/** The first name that appears twice, ignoring capitals, or null if all are different. */
export function firstDuplicateName(names: string[]): string | null {
  const seen = new Set<string>();
  for (const name of names) {
    const key = name.toLocaleLowerCase();
    if (seen.has(key)) return name;
    seen.add(key);
  }
  return null;
}

/** The most Swiss rounds a field can play without running out of new opponents. */
export function maxSwissRounds(playerCount: number): number {
  return Math.max(1, playerCount - 1);
}

/** A common starting point for a Swiss: log2(players) rounded up, plus one, within the limit. */
export function suggestedSwissRounds(playerCount: number): number {
  if (playerCount < 2) return 1;
  return Math.min(maxSwissRounds(playerCount), Math.ceil(Math.log2(playerCount)) + 1);
}

/** How many games a tournament will have in total. */
export function plannedGames(settings: EventSettings, playerCount: number): number {
  if (settings.format === "swiss") {
    return Math.floor(playerCount / 2) * (settings.swissRounds ?? 0);
  }
  return (playerCount * (playerCount - 1)) / 2;
}

/** Total rounds a tournament will have, given its format and number of players. */
export function plannedRounds(settings: EventSettings, playerCount: number): number {
  if (settings.format === "swiss") return settings.swissRounds ?? 0;
  return playerCount < MIN_PLAYERS ? 0 : roundsCount(playerCount);
}

/** The next Swiss round that can be paired, or null if a game is open or all rounds are out. */
export function nextSwissRound(
  roundsPublished: number,
  matches: RoundMatch[],
  swissRounds: number | null,
): number | null {
  if (matches.some((m) => !m.result) || roundsPublished >= (swissRounds ?? 0)) return null;
  return roundsPublished + 1;
}

const MAX_PAIRING_STEPS = 100_000;
const MAX_FALLBACK_STEPS = 5_000;

/**
 * Pair the next Swiss round from the finished games. `matches` must not include games dropped
 * because a player left. Players are ranked by points, then rating, then name, and paired
 * within their score group, top half against bottom half, without repeating an opponent.
 * When the field is odd, the lowest-ranked player who has not had a bye sits out.
 *
 * This is a simplified Swiss, not a certified FIDE Dutch pairing engine, so arbiters should
 * review each round. Throws if no pairing without a repeat exists.
 */
export function pairSwissRound(
  players: Player[],
  matches: RoundMatch[],
  byes: RoundBye[],
): SwissRound {
  const active = players.filter((p) => !p.left);
  if (active.length < MIN_PLAYERS) throw new Error("At least 2 active players are required.");
  if (matches.some((m) => !m.result)) {
    throw new Error("Finish every game in the current round before pairing the next one.");
  }

  const points = new Map(standings(players, matches, byes).map((r) => [r.player.id, r.points]));
  const scoreOf = (p: Player) => points.get(p.id) ?? 0;

  const met = new Map<string, Set<string>>(active.map((p) => [p.id, new Set<string>()]));
  const balance = new Map<string, number>();
  const lastColor = new Map<string, "white" | "black">();
  const byRound = [...matches].sort((a, b) => a.round - b.round);
  for (const m of byRound) {
    met.get(m.whiteId)?.add(m.blackId);
    met.get(m.blackId)?.add(m.whiteId);
    balance.set(m.whiteId, (balance.get(m.whiteId) ?? 0) + 1);
    balance.set(m.blackId, (balance.get(m.blackId) ?? 0) - 1);
    lastColor.set(m.whiteId, "white");
    lastColor.set(m.blackId, "black");
  }

  const ranked = [...active].sort(
    (a, b) =>
      scoreOf(b) - scoreOf(a) ||
      (b.rating ?? -1) - (a.rating ?? -1) ||
      a.name.localeCompare(b.name) ||
      a.id.localeCompare(b.id),
  );

  let steps = 0;
  const solve = (pool: Player[]): [Player, Player][] | null => {
    if (pool.length === 0) return [];
    if (++steps > MAX_PAIRING_STEPS) return null;
    const [first, ...rest] = pool;
    const groupSize = pool.filter((p) => scoreOf(p) === scoreOf(first)).length;
    const naturalOpponent = Math.floor(groupSize / 2);
    const candidates = rest
      .map((player, i) => ({ player, index: i + 1 }))
      .filter(({ player }) => !met.get(first.id)?.has(player.id))
      .sort(
        (a, b) =>
          Math.abs(scoreOf(first) - scoreOf(a.player)) -
            Math.abs(scoreOf(first) - scoreOf(b.player)) ||
          Math.abs(a.index - naturalOpponent) - Math.abs(b.index - naturalOpponent) ||
          a.index - b.index,
      );
    for (const { player } of candidates) {
      const tail = solve(rest.filter((p) => p !== player));
      if (tail) return [[first, player], ...tail];
    }
    return null;
  };

  // When few new opponents remain, pair whoever has the fewest options first. This gives up
  // some score grouping, but finds a legal round where the search above runs out of steps.
  let fallbackSteps = 0;
  const solveTight = (pool: Player[]): [Player, Player][] | null => {
    if (pool.length === 0) return [];
    if (++fallbackSteps > MAX_FALLBACK_STEPS) return null;
    const options = pool.map((player) => ({
      player,
      opponents: pool.filter((q) => q !== player && !met.get(player.id)?.has(q.id)),
    }));
    if (options.some((o) => o.opponents.length === 0)) return null;
    const tightest = options.reduce((a, b) => (b.opponents.length < a.opponents.length ? b : a));
    const byCloseScore = [...tightest.opponents].sort(
      (a, b) =>
        Math.abs(scoreOf(tightest.player) - scoreOf(a)) -
        Math.abs(scoreOf(tightest.player) - scoreOf(b)),
    );
    for (const opponent of byCloseScore) {
      const tail = solveTight(pool.filter((p) => p !== tightest.player && p !== opponent));
      if (tail) {
        const pair = (
          ranked.indexOf(tightest.player) < ranked.indexOf(opponent)
            ? [tightest.player, opponent]
            : [opponent, tightest.player]
        ) as [Player, Player];
        return [pair, ...tail];
      }
    }
    return null;
  };

  const hadBye = new Set(byes.map((b) => b.playerId));
  const byeCandidates: (Player | null)[] =
    ranked.length % 2 === 0 ? [null] : [...ranked].reverse().filter((p) => !hadBye.has(p.id));

  for (const bye of byeCandidates) {
    const pool = ranked.filter((p) => p !== bye);
    const pairs = solve(pool) ?? solveTight(pool);
    if (!pairs) continue;
    return {
      byeId: bye?.id ?? null,
      pairings: pairs.map(([higher, lower], index) => {
        const higherBalance = balance.get(higher.id) ?? 0;
        const lowerBalance = balance.get(lower.id) ?? 0;
        let higherIsWhite = higherBalance < lowerBalance;
        if (higherBalance === lowerBalance) {
          const higherLast = lastColor.get(higher.id);
          higherIsWhite =
            higherLast === lastColor.get(lower.id) ? index % 2 === 0 : higherLast !== "white";
        }
        return {
          board: index + 1,
          whiteId: higherIsWhite ? higher.id : lower.id,
          blackId: higherIsWhite ? lower.id : higher.id,
        };
      }),
    };
  }
  throw new Error("No pairing without a repeat is possible for this round.");
}

/** The player's earliest unfinished match and their opponent, or null if none remain. */
export function nextOpponent(
  playerId: string,
  matches: RoundMatch[],
  players: Player[],
): { match: RoundMatch; opponent: Player } | null {
  const match = [...matches]
    .sort((a, b) => a.round - b.round || a.board - b.board)
    .find((m) => !m.result && (m.whiteId === playerId || m.blackId === playerId));
  if (!match) return null;
  const otherId = match.whiteId === playerId ? match.blackId : match.whiteId;
  const opponent = players.find((p) => p.id === otherId);
  return opponent ? { match, opponent } : null;
}
