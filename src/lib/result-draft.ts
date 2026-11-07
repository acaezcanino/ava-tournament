"use client";
import { useCallback, useSyncExternalStore } from "react";
import { z } from "zod";
import { finalResultSchema } from "./practice-event";

const memory = new Map<string, string | null>();
const listeners = new Map<string, Set<() => void>>();
const notify = (key: string) => listeners.get(key)?.forEach((fn) => fn());
function read(key: string): string | null {
  if (memory.has(key)) return memory.get(key) ?? null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null): boolean {
  memory.set(key, value);
  let persisted = true;
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    persisted = false;
  }
  notify(key);
  return persisted;
}
export function useResultDraft(key: string) {
  const subscribe = useCallback(
    (fn: () => void) => {
      const set = listeners.get(key) ?? new Set();
      set.add(fn);
      listeners.set(key, set);
      const changed = (event: StorageEvent) => {
        if (event.key === key) {
          memory.delete(key);
          notify(key);
        }
      };
      window.addEventListener("storage", changed);
      return () => {
        set.delete(fn);
        window.removeEventListener("storage", changed);
      };
    },
    [key],
  );
  const raw = useSyncExternalStore(
    subscribe,
    useCallback(() => read(key), [key]),
    () => undefined,
  );
  return {
    raw,
    save: (value: { result: string; pgn: string }) => write(key, JSON.stringify(value)),
    clear: () => write(key, null),
  };
}
const draftSchema = z.object({ result: finalResultSchema, pgn: z.string().max(40000) });
export function parseResultDraft(raw: string | null) {
  try {
    return draftSchema.parse(raw ? JSON.parse(raw) : { result: "1-0", pgn: "" });
  } catch {
    return null;
  }
}
