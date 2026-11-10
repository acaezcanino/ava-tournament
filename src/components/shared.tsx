import {
  plannedRounds,
  type EventSettings,
  type Player,
  type RoundBye,
  type RoundMatch,
  type Result,
  type StandingsRow,
  type TimeControlType,
} from "@/lib/tournament";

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

/**
 * Players who sit out a round with no point: everyone not in that round's matches, apart from
 * players who left and players with a Swiss bye (see `swissByesForRound`).
 */
export function byesForRound(
  players: Player[],
  matches: RoundMatch[],
  round: number,
  swissByes: RoundBye[] = [],
): Player[] {
  const playing = new Set<string>(
    swissByes.filter((b) => b.round === round).map((b) => b.playerId),
  );
  for (const m of matches) {
    if (m.round === round) {
      playing.add(m.whiteId);
      playing.add(m.blackId);
    }
  }
  return players.filter((p) => !p.left && !playing.has(p.id));
}

/** Players with a one-point Swiss bye in a round. */
export function swissByesForRound(players: Player[], byes: RoundBye[], round: number): Player[] {
  const ids = new Set(byes.filter((b) => b.round === round).map((b) => b.playerId));
  return players.filter((p) => ids.has(p.id));
}

export const TIME_TYPE_LABEL: Record<TimeControlType, string> = {
  blitz: "Blitz",
  rapid: "Rapid",
  classical: "Classical",
};

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

/** For example "Rapid · 10 min each", or null if no time control is set. */
export function timeControlLabel(settings: EventSettings): string | null {
  if (!settings.timeType || !settings.timeMinutes) return null;
  const increment = settings.timeIncrement ? ` + ${settings.timeIncrement} sec per move` : "";
  return `${TIME_TYPE_LABEL[settings.timeType]} · ${settings.timeMinutes} min each${increment}`;
}

/** Format, number of rounds and how many games each player will play. */
export function formatSummary(settings: EventSettings, playerCount: number): string {
  const rounds = plannedRounds(settings, playerCount);
  if (settings.format === "swiss") {
    return `Swiss · ${count(rounds, "round")} · each player plays up to ${count(rounds, "game")}`;
  }
  if (playerCount < 2) return "Round robin · rounds depend on the number of players";
  return `Round robin · ${count(rounds, "round")} · each player plays ${count(playerCount - 1, "game")}`;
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
            <th scope="col">SB</th>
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
