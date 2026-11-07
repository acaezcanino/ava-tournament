import { Chess } from "chess.js";
import { z } from "zod";
import { eventPools } from "./event-settings";
import { standings } from "./tournament";
import type { RoundMatch } from "./tournament";
import { validatePracticeEvent, type PracticeEvent } from "./practice-event";

export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
export type EventExportData = Pick<PracticeEvent, "name" | "venue" | "players" | "settings"> & {
  matches: RoundMatch[];
};
export function exportBackup(event: PracticeEvent): string {
  const text = JSON.stringify(
    { format: "ava-tournament-practice", version: 1, exportedAt: new Date().toISOString(), event },
    null,
    2,
  );
  if (new TextEncoder().encode(text).length > MAX_BACKUP_BYTES)
    throw new Error(
      "This event exceeds the 5 MB backup limit. Export PGN and CSV files to preserve its games and standings.",
    );
  return text;
}
export function importBackup(text: string): PracticeEvent {
  if (new TextEncoder().encode(text).length > MAX_BACKUP_BYTES)
    throw new Error("Backup exceeds the 5 MB import limit.");
  const envelope = z
    .object({
      format: z.literal("ava-tournament-practice"),
      version: z.literal(1),
      exportedAt: z.iso.datetime(),
      event: z.unknown(),
    })
    .strict()
    .parse(JSON.parse(text));
  return validatePracticeEvent(envelope.event);
}
const cell = (value: unknown) => {
  let text = String(value ?? "");
  // CSV spreadsheet apps must not interpret participant-supplied strings as formulas.
  if (/^\s*[=+\-@]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
};
const csv = (rows: unknown[][]) => rows.map((row) => row.map(cell).join(",")).join("\r\n");
export function exportStandingsCsv(event: EventExportData): string {
  return csv([
    ["Pool", "Place", "Player", "Played", "Points", "Wins", "Draws", "Losses", "Sonneborn-Berger"],
    ...eventPools(event.players, event.settings).flatMap((pool) =>
      standings(
        pool.players,
        event.matches.filter((m) => (m.pool ?? 1) === pool.number),
      ).map((r) => [
        pool.name,
        r.place,
        r.player.name,
        r.played,
        r.points,
        r.wins,
        r.draws,
        r.losses,
        r.sb,
      ]),
    ),
  ]);
}
export function exportScheduleCsv(event: EventExportData): string {
  const names = new Map(event.players.map((p) => [p.id, p.name]));
  return csv([
    ["Pool", "Round", "Board", "White", "Black", "Result"],
    ...event.matches.map((m) => [
      m.pool ?? 1,
      m.round,
      m.board,
      names.get(m.whiteId),
      names.get(m.blackId),
      m.result ?? "Pending",
    ]),
  ]);
}
export function exportPgn(event: EventExportData): string {
  const names = new Map(event.players.map((p) => [p.id, p.name]));
  return event.matches
    .filter((m) => m.result)
    .map((m) => {
      const game = new Chess();
      if (m.pgn) game.loadPgn(m.pgn);
      for (const [key, value] of Object.entries({
        Event: event.name,
        Site: event.venue || "?",
        Round: `${m.pool ?? 1}.${m.round}`,
        White: names.get(m.whiteId) ?? "?",
        Black: names.get(m.blackId) ?? "?",
        Result:
          m.result === "forfeit-white" ? "1-0" : m.result === "forfeit-black" ? "0-1" : m.result!,
      })) {
        game.setHeader(key, value.replace(/[\r\n"]/g, " "));
      }
      return game.pgn();
    })
    .join("\n\n");
}
