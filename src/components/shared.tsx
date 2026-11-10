import type { Player, RoundMatch, Result, StandingsRow } from "@/lib/tournament";

export type FinalResult = Exclude<Result, null>;

/** Compact label shown next to a finished match. */
export const RESULT_NAME: Record<FinalResult, string> = {
  "1-0": "1–0",
  "0-1": "0–1",
  "1/2-1/2": "½–½",
  "forfeit-white": "White by forfeit",
  "forfeit-black": "Black by forfeit",
};

/** Options for the admin outcome selector. */
export const RESULT_OPTIONS: { value: FinalResult; label: string }[] = [
  { value: "1-0", label: "1–0 · White wins" },
  { value: "0-1", label: "0–1 · Black wins" },
  { value: "1/2-1/2", label: "½–½ · Draw" },
  { value: "forfeit-white", label: "White wins by forfeit" },
  { value: "forfeit-black", label: "Black wins by forfeit" },
];

export function nameLookup(players: Player[]): (id: string) => string {
  const names = new Map(players.map((p) => [p.id, p.name]));
  return (id) => names.get(id) ?? "Unknown";
}

/** Round numbers present in a schedule, ascending. */
export function roundNumbers(matches: RoundMatch[]): number[] {
  return [...new Set(matches.map((m) => m.round))].sort((a, b) => a - b);
}

/** Players who sit out a round (bye): everyone not appearing in that round's matches. */
export function byesForRound(players: Player[], matches: RoundMatch[], round: number): Player[] {
  const playing = new Set<string>();
  for (const m of matches) {
    if (m.round === round) {
      playing.add(m.whiteId);
      playing.add(m.blackId);
    }
  }
  return players.filter((p) => !p.left && !playing.has(p.id));
}

/** Shown beside a player who left the tournament after pairings were published. */
export function LeftBadge() {
  return <em className="leftBadge">Left</em>;
}

/** Confirmation text used before marking a player as left. */
export const leaveConfirmMessage = (name: string) =>
  `Mark ${name} as left? Enter the result of any game they finished first. They keep their score and get no more games, and their opponents sit out those rounds. This cannot be undone.`;

export function StandingsTable({ rows }: { rows: StandingsRow[] }) {
  return (
    <div className="tableScroll">
      <table>
        <caption className="srOnly">Standings</caption>
        <thead>
          <tr>
            <th scope="col">Place</th>
            <th scope="col">Player</th>
            <th scope="col">Pts</th>
            <th scope="col">W</th>
            <th scope="col">D</th>
            <th scope="col">L</th>
            <th scope="col">SB*</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.player.id}>
              <td>#{r.place}</td>
              <td>
                <strong>{r.player.name}</strong>
                {r.player.left && <LeftBadge />}
              </td>
              <td>
                <strong>{r.points}</strong>
              </td>
              <td>{r.wins}</td>
              <td>{r.draws}</td>
              <td>{r.losses}</td>
              <td>{r.sb.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="tiny muted">
        * Sonneborn–Berger tiebreak: scores of defeated opponents plus half the scores of drawn
        opponents. For official events, publish the tiebreak order before play. Byes award no
        points.
      </p>
    </div>
  );
}

export function PlayerChips({
  players,
  onRemove,
  onLeave,
}: {
  players: Player[];
  onRemove?: (id: string) => void;
  onLeave?: (player: Player) => void;
}) {
  if (!players.length) return <p className="muted">No players registered yet.</p>;
  return (
    <div className="playerChips">
      {players.map((p, i) => (
        <span key={p.id}>
          {i + 1}. {p.name}
          {p.rating != null ? ` (${p.rating})` : ""}
          {p.left && <LeftBadge />}
          {onLeave && !p.left && (
            <button
              type="button"
              className="chipLeave"
              aria-label={`Mark ${p.name} as left`}
              onClick={() => onLeave(p)}
            >
              Mark as left
            </button>
          )}
          {onRemove && (
            <button
              type="button"
              className="chipRemove"
              aria-label={`Remove ${p.name}`}
              onClick={() => onRemove(p.id)}
            >
              ×
            </button>
          )}
        </span>
      ))}
    </div>
  );
}
