import { z } from "zod";
import { validatePracticeEvent, type PracticeEvent } from "./practice-event";

const key = "chess-round-practice-history-v1";
type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;
export type ArchivedPractice = { id: string; at: string; event: PracticeEvent };
export function readPracticeArchive(storage: Storage): ArchivedPractice[] {
  const raw = storage.getItem(key);
  if (!raw) return [];
  const rows = z
    .array(z.object({ id: z.string(), at: z.iso.datetime(), event: z.unknown() }).strict())
    .max(100)
    .parse(JSON.parse(raw));
  return rows.map((row) => ({ ...row, event: validatePracticeEvent(row.event) }));
}
/** Persist the previous event before the caller clears/replaces the active practice. */
export function archivePracticeEvent(storage: Storage, event: PracticeEvent): ArchivedPractice[] {
  const rows = readPracticeArchive(storage);
  if (rows.length >= 100)
    throw new Error(
      "Local history is full. Export a backup before starting another practice event.",
    );
  const next = [
    { id: crypto.randomUUID(), at: new Date().toISOString(), event: validatePracticeEvent(event) },
    ...rows,
  ];
  storage.setItem(key, JSON.stringify(next));
  return next;
}
