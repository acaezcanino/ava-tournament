/**
 * Source of truth for round-robin scheduling and standings.
 *
 * Invariants (see CLAUDE.md):
 * - Round robin only: every unordered pair plays exactly once (circle/Berger method).
 * - Pairings never depend on scores.
 * - Win = 1, draw = 0.5, loss = 0. A forfeit counts as a win/loss but is excluded from
 *   Sonneborn–Berger. Byes (odd player counts) award no points.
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

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 128;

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
export function standings(players: Player[], matches: RoundMatch[]): StandingsRow[] {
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
