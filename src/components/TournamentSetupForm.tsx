"use client";

import { useState, type ClipboardEvent } from "react";
import {
  DEFAULT_SETTINGS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  firstDuplicateName,
  maxSwissRounds,
  parsePlayerNames,
  plannedGames,
  plannedRounds,
  type TournamentFormat,
  type TournamentSetup,
} from "@/lib/tournament";
import { useSettingsFields } from "./EventSettingsForm";

type Props = {
  busy?: boolean;
  /** When set, the system is already chosen and the picker is hidden. */
  format?: TournamentFormat;
  onCreate: (setup: TournamentSetup) => void | Promise<unknown>;
};

const SYSTEMS: { value: TournamentFormat; label: string }[] = [
  { value: "round_robin", label: "Round robin" },
  { value: "swiss", label: "Swiss system" },
];

const DEFAULT_PLAYER_COUNT = 8;

function shuffled<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Everything about a new tournament on one screen: system, details, time and player names. */
export function TournamentSetupForm({ busy = false, format: fixedFormat, onCreate }: Props) {
  const [name, setName] = useState("");
  const [venue, setVenue] = useState("");
  const [playerCount, setPlayerCount] = useState(DEFAULT_PLAYER_COUNT);
  const [slots, setSlots] = useState<string[]>([]);
  const [randomize, setRandomize] = useState(false);

  const { draft, valid, fields, warning, format, setFormat } = useSettingsFields(
    { ...DEFAULT_SETTINGS, format: fixedFormat ?? DEFAULT_SETTINGS.format },
    playerCount,
    { showSystem: false },
  );

  const names = Array.from({ length: playerCount }, (_, i) =>
    (slots[i] ?? "").trim().replace(/\s+/g, " "),
  );
  const filled = names.filter(Boolean);
  const duplicate = firstDuplicateName(filled);
  const roundsFit =
    draft.format !== "swiss" || (draft.swissRounds ?? 0) <= maxSwissRounds(playerCount);
  const ready =
    valid &&
    name.trim().length >= 3 &&
    names.every((n) => n.length >= 2) &&
    !duplicate &&
    roundsFit;

  function updateSlot(index: number, value: string) {
    setSlots((current) => {
      const next = [...current];
      next[index] = value;
      return next;
    });
  }

  /** Pasting a list fills the boxes from here down, adding more if needed. */
  function pasteList(index: number, event: ClipboardEvent<HTMLInputElement>) {
    const pasted = parsePlayerNames(event.clipboardData.getData("text"));
    if (pasted.length < 2) return;
    event.preventDefault();
    setSlots((current) => {
      const next = [...current];
      pasted.forEach((value, offset) => {
        if (index + offset < MAX_PLAYERS) next[index + offset] = value;
      });
      return next;
    });
    setPlayerCount((count) => Math.min(MAX_PLAYERS, Math.max(count, index + pasted.length)));
  }

  function changeCount(value: number) {
    if (Number.isNaN(value)) return;
    setPlayerCount(Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, Math.round(value))));
  }

  return (
    <form
      className="card setupForm"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) {
          onCreate({
            name: name.trim(),
            venue: venue.trim(),
            settings: draft,
            names: randomize ? shuffled(names) : names,
          });
        }
      }}
    >
      {!fixedFormat && (
        <>
          <h2>New tournament</h2>
          <div className="systemPicker" role="group" aria-label="System">
            {SYSTEMS.map((system) => (
              <button
                key={system.value}
                type="button"
                className="systemCard"
                aria-pressed={format === system.value}
                onClick={() => setFormat(system.value)}
              >
                {system.label}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="formGrid setupSection">
        <label>
          Tournament name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />
        </label>
        <label>
          Venue
          <input value={venue} onChange={(e) => setVenue(e.target.value)} maxLength={160} />
        </label>
      </div>

      <div className="setupSection">
        <div className="countHead">
          <label htmlFor="player-count">Number of players</label>
          <strong>
            {plannedGames(draft, playerCount)} matches · {plannedRounds(draft, playerCount)} rounds
          </strong>
        </div>
        <div className="countControls">
          <input
            aria-label="Number of players slider"
            type="range"
            min={MIN_PLAYERS}
            max={MAX_PLAYERS}
            value={playerCount}
            onChange={(e) => changeCount(Number(e.target.value))}
          />
          <input
            id="player-count"
            type="number"
            min={MIN_PLAYERS}
            max={MAX_PLAYERS}
            inputMode="numeric"
            value={playerCount}
            onChange={(e) => changeCount(Number(e.target.value))}
          />
        </div>
      </div>

      <div className="setupSection">{fields}</div>

      <div className="setupSection">
        <div className="countHead">
          <h3>Players</h3>
          <label className="randomizeToggle">
            <input
              type="checkbox"
              checked={randomize}
              onChange={(e) => setRandomize(e.target.checked)}
            />
            Randomize
          </label>
        </div>
        <div className="nameSlots">
          {names.map((_, index) => (
            <input
              key={index}
              aria-label={`Player ${index + 1}`}
              placeholder={`Player ${index + 1}`}
              maxLength={100}
              value={slots[index] ?? ""}
              onChange={(e) => updateSlot(index, e.target.value)}
              onPaste={(e) => pasteList(index, e)}
            />
          ))}
        </div>
      </div>

      {duplicate && (
        <p className="small setupMessage" role="status">
          {duplicate} is listed twice.
        </p>
      )}
      {warning}

      <div className="setupSubmit">
        <button type="submit" className="button" disabled={busy || !ready}>
          Create bracket
        </button>
      </div>
    </form>
  );
}
