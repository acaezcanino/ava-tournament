export type Result = "1-0" | "0-1" | "1/2-1/2" | "forfeit-white" | "forfeit-black" | null;
export type Player = { id: string; name: string; rating: number | null };
export type RoundMatch = {
  id: string;
  round: number;
  board: number;
  whiteId: string;
  blackId: string;
  result: Result;
  pgn: string | null;
};
export type StandingsRow = { player: Player; played: number; wins: number; draws: number; losses: number; points: number; sb: number; place: number };

/** Circle/Berger method: each pair plays exactly once, with one bye per player when N is odd.
 * Colors alternate where possible; for formally rated events, allow arbiters to review colors.
 */
export function generateRoundRobin(players: Player[]): RoundMatch[] {
  if (players.length < 2 || players.length > 128) throw new Error("Requires 2–128 players");
  const ids: (string | null)[] = players.map(p => p.id);
  if (new Set(ids).size !== ids.length) throw new Error("Duplicate player IDs");
  const rank = new Map(players.map((p, i) => [p.id, i]));
  // Orient the complete pairing graph as a regular/near-regular tournament.
  // This makes White/Black counts exactly balanced (odd N) or within 1 (even N).
  const whiteFirst = (a: string, b: string): boolean => {
    const i = rank.get(a)!; const j = rank.get(b)!;
    const count = players.length;
    if (count % 2 === 1) return ((j - i + count) % count) <= (count - 1) / 2;
    const fixed = count - 1;
    if (i === fixed || j === fixed) {
      const other = i === fixed ? j : i;
      return i === fixed ? other % 2 === 1 : other % 2 === 0;
    }
    const base = count - 1;
    return ((j - i + base) % base) <= (base - 1) / 2;
  };
  if (ids.length % 2) ids.push(null);
  const n = ids.length;
  const rotating = ids.slice();
  const matches: RoundMatch[] = [];
  for (let round = 1; round < n; round++) {
    let board = 1;
    for (let i = 0; i < n / 2; i++) {
      const a = rotating[i], b = rotating[n - 1 - i];
      if (!a || !b) continue;
      const whiteA = whiteFirst(a,b);
      matches.push({
        id: `r${round}b${board}`, round, board: board++,
        whiteId: whiteA ? a : b, blackId: whiteA ? b : a,
        result: null, pgn: null
      });
    }
    rotating.splice(1, 0, rotating.pop()!);
  }
  return matches;
}

export function standings(players: Player[], matches: RoundMatch[]): StandingsRow[] {
  const rows = new Map(players.map(player => [player.id, { player, played: 0, wins: 0, draws: 0, losses: 0, points: 0, sb: 0, place: 0 }]));
  for (const match of matches) {
    if (!match.result) continue;
    const w = rows.get(match.whiteId), b = rows.get(match.blackId);
    if (!w || !b) continue;
    w.played++; b.played++;
    if (match.result === "1-0" || match.result === "forfeit-white") { w.wins++; b.losses++; w.points++; }
    else if (match.result === "0-1" || match.result === "forfeit-black") { b.wins++; w.losses++; b.points++; }
    else { w.draws++; b.draws++; w.points += .5; b.points += .5; }
  }
  for (const match of matches) {
    if (!match.result || match.result.startsWith("forfeit")) continue;
    const w = rows.get(match.whiteId), b = rows.get(match.blackId);
    if (!w || !b) continue;
    if (match.result === "1-0") w.sb += b.points;
    else if (match.result === "0-1") b.sb += w.points;
    else { w.sb += b.points / 2; b.sb += w.points / 2; }
  }
  const sorted = [...rows.values()].sort((a,b) => b.points-a.points || b.sb-a.sb || b.wins-a.wins || a.player.name.localeCompare(b.player.name));
  sorted.forEach((row,index) => {
    const prior = sorted[index-1];
    row.place = prior && prior.points===row.points && prior.sb===row.sb && prior.wins===row.wins ? prior.place : index+1;
  });
  return sorted;
}

export function nextOpponent(playerId: string, matches: RoundMatch[], players: Player[]): {match: RoundMatch, opponent: Player} | null {
  const m = [...matches].sort((a,b) => a.round-b.round || a.board-b.board)
    .find(m => !m.result && (m.whiteId===playerId || m.blackId===playerId));
  if (!m) return null;
  const otherId = m.whiteId===playerId ? m.blackId : m.whiteId;
  const opponent = players.find(p => p.id===otherId);
  return opponent ? { match:m, opponent } : null;
}
