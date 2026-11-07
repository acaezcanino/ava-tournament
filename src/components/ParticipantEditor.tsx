"use client";
import { useState } from "react";
import type { Player } from "@/lib/tournament";
import { participantDetailsSchema } from "@/lib/participants";

export function ParticipantEditor({
  players,
  busy = false,
  onSave,
}: {
  players: Player[];
  busy?: boolean;
  onSave: (id: string, name: string, rating: number | null) => boolean | Promise<boolean>;
}) {
  const [id, setId] = useState("");
  const player = players.find((p) => p.id === id) ?? players[0];
  if (!player) return null;
  return (
    <section className="card noPrint">
      <h2>Edit a registered player</h2>
      <p>
        Correct the name or imported seed rating before publishing. This does not calculate an
        official rating.
      </p>
      <label>
        Player to edit
        <select value={player.id} disabled={busy} onChange={(e) => setId(e.target.value)}>
          {players.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <PlayerForm
        key={`${player.id}:${player.name}:${player.rating}`}
        player={player}
        busy={busy}
        onSave={onSave}
      />
    </section>
  );
}
function PlayerForm({
  player,
  busy,
  onSave,
}: {
  player: Player;
  busy: boolean;
  onSave: (id: string, name: string, rating: number | null) => boolean | Promise<boolean>;
}) {
  const [name, setName] = useState(player.name),
    [rating, setRating] = useState(player.rating?.toString() ?? ""),
    [error, setError] = useState("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        const value = participantDetailsSchema.safeParse({
          name,
          rating: rating.trim() === "" ? null : Number(rating),
        });
        if (!value.success) {
          setError(value.error.issues[0].message);
          return;
        }
        try {
          if (!(await onSave(player.id, value.data.name, value.data.rating)))
            setError("Player changes were not saved. Check the organizer message.");
        } catch (error) {
          setError(error instanceof Error ? error.message : "Unable to save player.");
        }
      }}
    >
      <label>
        Corrected player name
        <input
          required
          minLength={2}
          maxLength={100}
          disabled={busy}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label>
        Corrected seed rating
        <input
          type="number"
          min={0}
          max={4000}
          step={1}
          disabled={busy}
          value={rating}
          onChange={(e) => setRating(e.target.value)}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="button" disabled={busy}>
        Save player changes
      </button>
    </form>
  );
}
