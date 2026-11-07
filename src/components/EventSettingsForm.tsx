"use client";
import { useState } from "react";
import { eventSettingsSchema, schedulePreview, type EventSettings } from "@/lib/event-settings";
import type { Player } from "@/lib/tournament";

type Details = { name: string; venue: string; settings: EventSettings };
type Props = {
  initial: Details;
  players: Player[];
  busy?: boolean;
  onSave: (details: Details) => boolean | Promise<boolean>;
  onDirtyChange?: (dirty: boolean) => void;
};

/** Changes are explicitly saved; invalid settings never reach the schedule generator. */
export function EventSettingsForm({
  initial,
  players,
  busy = false,
  onSave,
  onDirtyChange,
}: Props) {
  const [name, setName] = useState(initial.name);
  const [venue, setVenue] = useState(initial.venue);
  const [settings, setSettings] = useState(initial.settings);
  const [error, setError] = useState("");
  const parsed = eventSettingsSchema.safeParse(settings);
  const preview = parsed.success ? schedulePreview(players, parsed.data) : null;
  const number = (key: "capacity" | "poolCount" | "minutes" | "increment", value: string) => {
    setSettings((old) => ({
      ...old,
      [key]: Number(value),
      ...(key === "poolCount" ? { playerPools: {} } : {}),
    }));
  };
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    if (players.length > parsed.data.capacity) {
      setError("Remove players first or increase capacity.");
      return;
    }
    if (name.trim().length < 3 || name.trim().length > 120) {
      setError("Use an event name of 3–120 characters.");
      return;
    }
    const accepted = await onSave({
      name: name.trim(),
      venue: venue.trim(),
      settings: parsed.data,
    });
    if (accepted) onDirtyChange?.(false);
    setError(accepted ? "" : "Settings could not be saved. Check the organizer message.");
  }
  return (
    <form className="card" onSubmit={submit} onChange={() => onDirtyChange?.(true)}>
      <h2>Event settings</h2>
      <p>Save before publishing. Each pool plays its own round robin with separate standings.</p>
      <div className="formGrid">
        <label>
          Event name
          <input
            required
            minLength={3}
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Venue
          <input maxLength={160} value={venue} onChange={(e) => setVenue(e.target.value)} />
        </label>
        <label>
          Maximum players
          <input
            required
            type="number"
            min={Math.max(2, players.length)}
            max={128}
            value={settings.capacity}
            onChange={(e) => number("capacity", e.target.value)}
          />
        </label>
        <label>
          Number of pools
          <input
            required
            type="number"
            min={1}
            max={Math.floor(settings.capacity / 2)}
            value={settings.poolCount}
            onChange={(e) => number("poolCount", e.target.value)}
          />
        </label>
        <label>
          Minutes per player
          <input
            required
            type="number"
            min={1}
            max={240}
            value={settings.minutes}
            onChange={(e) => number("minutes", e.target.value)}
          />
        </label>
        <label>
          Increment per move (seconds)
          <input
            required
            type="number"
            min={0}
            max={120}
            value={settings.increment}
            onChange={(e) => number("increment", e.target.value)}
          />
        </label>
        <label>
          Event notes / house rules
          <input
            maxLength={2000}
            value={settings.rules}
            onChange={(e) => setSettings((old) => ({ ...old, rules: e.target.value }))}
          />
        </label>
      </div>
      <p className="small">
        Scoring: win 1 · draw ½ · loss 0 · rest 0. Provisional tiebreak: Sonneborn–Berger, then
        wins. Publish your official tiebreak policy in the event notes. Time control is for physical
        clocks.
      </p>
      {parsed.success && settings.poolCount > 1 && (
        <div className="formGrid">
          {players.map((player, index) => (
            <label key={player.id}>
              {player.name} — pool
              <select
                value={settings.playerPools[player.id] ?? (index % settings.poolCount) + 1}
                onChange={(e) =>
                  setSettings((old) => ({
                    ...old,
                    playerPools: { ...old.playerPools, [player.id]: Number(e.target.value) },
                  }))
                }
              >
                {Array.from({ length: settings.poolCount }, (_, i) => (
                  <option key={i} value={i + 1}>
                    Pool {i + 1}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      )}
      {settings.poolCount > 1 && (
        <button
          type="button"
          className="button secondary"
          disabled={busy}
          onClick={() => {
            setSettings((old) => ({ ...old, playerPools: {} }));
            onDirtyChange?.(true);
          }}
        >
          Distribute players evenly
        </button>
      )}
      {preview && (
        <div className="notice" aria-live="polite">
          <strong>
            Estimated schedule: {preview.games} games · up to {preview.rounds} rounds
          </strong>
          {preview.pools.map((pool) => (
            <p key={pool.number}>
              {pool.name}: {pool.players.length} players · {pool.games} games · {pool.rounds} rounds
            </p>
          ))}
          {preview.error && <p>{preview.error}</p>}
          <p>Rounds are calculated from actual pool sizes; they are not an independent setting.</p>
        </div>
      )}
      {(error || !parsed.success) && (
        <p role="alert">{error || (!parsed.success && parsed.error.issues[0].message)}</p>
      )}
      <button className="button" type="submit" disabled={busy || !parsed.success}>
        Save event settings
      </button>
    </form>
  );
}
