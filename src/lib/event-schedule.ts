import { generateRoundRobin, type Player, type RoundMatch } from "./tournament";
import { eventSettingsSchema, schedulePreview, type EventSettings } from "./event-settings";

/** A complete round robin inside each pool; board numbers stay unique per event round. */
export function generateEventSchedule(
  players: Player[],
  input: EventSettings,
  generate: (players: Player[]) => RoundMatch[] = generateRoundRobin,
): RoundMatch[] {
  if (players.some((p) => !p.id.trim())) throw new Error("Player IDs must not be empty");
  const settings = eventSettingsSchema.parse(input);
  const preview = schedulePreview(players, settings);
  if (preview.error) throw new Error(preview.error);
  if (new Set(players.map((p) => p.id)).size !== players.length)
    throw new Error("Duplicate player IDs");
  let offset = 0;
  const matches: RoundMatch[] = [];
  for (const pool of preview.pools) {
    const schedule = generate(pool.players);
    matches.push(
      ...schedule.map((match) => ({
        ...match,
        pool: pool.number,
        id: `p${pool.number}-${match.id}`,
        board: match.board + offset,
      })),
    );
    offset += Math.floor(pool.players.length / 2);
  }
  return matches.sort((a, b) => a.round - b.round || a.board - b.board);
}
