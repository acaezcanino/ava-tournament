import { z } from "zod";
import { defaultEventSettings, eventSettingsSchema } from "./event-settings";
import { generateEventSchedule } from "./event-schedule";
import { validateResultPgn } from "./results";
import type { Result } from "./tournament";

export const finalResultSchema = z.enum([
  "1-0",
  "0-1",
  "1/2-1/2",
  "forfeit-white",
  "forfeit-black",
]);
const playerSchema = z
  .object({
    id: z.string().min(1).max(150),
    name: z.string().trim().min(2).max(100),
    rating: z.number().int().min(0).max(4000).nullable(),
  })
  .strict();
const matchSchema = z
  .object({
    id: z.string().min(1).max(150),
    round: z.number().int().min(1).max(127),
    board: z.number().int().min(1).max(64),
    whiteId: z.string(),
    blackId: z.string(),
    result: finalResultSchema.nullable(),
    pgn: z.string().max(40000).nullable(),
    pool: z.number().int().min(1).max(64).optional(),
    revision: z.number().int().min(0).default(0),
  })
  .strict();
export const auditSchema = z
  .object({
    id: z.string(),
    matchId: z.string(),
    at: z.iso.datetime(),
    oldResult: finalResultSchema.nullable(),
    result: finalResultSchema,
    oldPgn: z.string().nullable(),
    pgn: z.string().nullable(),
    reason: z.string().min(5).max(500),
    revision: z.number().int().positive(),
  })
  .strict();
const eventSchema = z
  .object({
    id: z.string().min(1).max(150).default("legacy-practice"),
    name: z.string().trim().min(3).max(120),
    venue: z.string().max(160),
    players: z.array(playerSchema).max(128),
    matches: z.array(matchSchema).max(8128),
    published: z.boolean(),
    settings: eventSettingsSchema,
    audit: z.array(auditSchema).max(50000).default([]),
  })
  .strict();
export type PracticeEvent = z.infer<typeof eventSchema>;

/** Strict validation is shared by local recovery and file imports; imports never call live APIs. */
export function validatePracticeEvent(input: unknown): PracticeEvent {
  const event = eventSchema.parse(input);
  if (new Set(event.players.map((p) => p.id)).size !== event.players.length)
    throw new Error("Duplicate player IDs in backup.");
  if (event.players.length > event.settings.capacity)
    throw new Error("Roster exceeds event capacity.");
  if (new Set(event.matches.map((m) => m.id)).size !== event.matches.length)
    throw new Error("Duplicate match IDs in backup.");
  if (!event.published && event.matches.length)
    throw new Error("An unpublished event cannot contain matches.");
  if (event.published) {
    const key = (m: (typeof event.matches)[number]) =>
      [m.pool ?? 1, m.round, m.board, m.whiteId, m.blackId].join(":");
    const expected = generateEventSchedule(event.players, event.settings)
      .map((m) => key({ ...m, revision: 0 }))
      .sort();
    const actual = event.matches.map(key).sort();
    if (JSON.stringify(expected) !== JSON.stringify(actual))
      throw new Error("Backup schedule does not match its locked roster and pools.");
  }
  for (const match of event.matches) {
    if (match.result) validateResultPgn(match.result, match.pgn ?? "");
    if (!match.result && match.pgn?.trim())
      throw new Error("Unfinished moves must remain in a draft, not an official result.");
  }
  const ids = new Set(event.matches.map((m) => m.id));
  if (event.audit.some((a) => !ids.has(a.matchId)))
    throw new Error("Audit entry refers to an unknown match.");
  return event;
}

/** Upgrade only known historical local fields, preserving the old event and schedule. */
export function recoverPracticeEvent(raw: string): PracticeEvent {
  const value = JSON.parse(raw);
  return validatePracticeEvent({
    ...value,
    settings: value.settings ?? {
      ...defaultEventSettings(),
      capacity: Math.max(16, value.players?.length ?? 0),
    },
    matches: value.matches?.map((m: Record<string, unknown>) => ({
      ...m,
      revision: m.revision ?? (m.result ? 1 : 0),
    })),
  });
}

export function recordPracticeResult(
  event: PracticeEvent,
  matchId: string,
  result: Exclude<Result, null>,
  pgn: string,
  reason = "Initial result",
): PracticeEvent {
  if (!event.published) throw new Error("Publish the schedule first.");
  const match = event.matches.find((m) => m.id === matchId);
  if (!match) throw new Error("Match not found.");
  const trimmed = reason.trim();
  if (trimmed.length < 5 || trimmed.length > 500)
    throw new Error("Explain the result change in 5–500 characters.");
  validateResultPgn(result, pgn);
  const revision = (match.revision ?? 0) + 1;
  const savedPgn = pgn.trim() || null;
  return {
    ...event,
    matches: event.matches.map((m) =>
      m.id === matchId ? { ...m, result, pgn: savedPgn, revision } : m,
    ),
    audit: [
      ...event.audit,
      {
        id: crypto.randomUUID(),
        matchId,
        at: new Date().toISOString(),
        oldResult: match.result,
        result,
        oldPgn: match.pgn,
        pgn: savedPgn,
        reason: trimmed,
        revision,
      },
    ],
  };
}
