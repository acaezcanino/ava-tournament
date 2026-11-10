"use client";

import { useState, type ReactNode } from "react";
import {
  maxSwissRounds,
  suggestedSwissRounds,
  type EventSettings,
  type TimeControlType,
  type TournamentFormat,
} from "@/lib/tournament";
import { TIME_TYPE_LABEL, formatSummary } from "./shared";

/** Form state and fields for format, rounds and time control. */
export function useSettingsFields(
  initial: EventSettings,
  playerCount: number,
  { showSystem = true }: { showSystem?: boolean } = {},
): {
  draft: EventSettings;
  valid: boolean;
  fields: ReactNode;
  summary: ReactNode;
  warning: ReactNode;
  format: TournamentFormat;
  setFormat: (format: TournamentFormat) => void;
} {
  const [format, setFormat] = useState<TournamentFormat>(initial.format);
  // Null means the organizer has not typed a value, so the suggestion tracks the player count.
  const [typedRounds, setRounds] = useState<string | null>(
    initial.swissRounds === null ? null : String(initial.swissRounds),
  );
  const rounds = typedRounds ?? String(suggestedSwissRounds(playerCount));
  const [timeType, setTimeType] = useState<TimeControlType | "">(initial.timeType ?? "");
  const [minutes, setMinutes] = useState(initial.timeMinutes ? String(initial.timeMinutes) : "");
  const [increment, setIncrement] = useState(String(initial.timeIncrement));

  const swiss = format === "swiss";
  const parsedRounds = Number(rounds);
  const parsedMinutes = Number(minutes);
  const parsedIncrement = Number(increment);

  const roundsValid = !swiss || (Number.isInteger(parsedRounds) && parsedRounds >= 1);
  const timeValid =
    timeType === "" ||
    (Number.isInteger(parsedMinutes) && parsedMinutes >= 1 && parsedMinutes <= 600);
  const incrementValid =
    Number.isInteger(parsedIncrement) && parsedIncrement >= 0 && parsedIncrement <= 300;

  const draft: EventSettings = {
    format,
    swissRounds: swiss && roundsValid ? parsedRounds : null,
    timeType: timeType || null,
    timeMinutes: timeType ? parsedMinutes : null,
    timeIncrement: timeType && incrementValid ? parsedIncrement : 0,
  };
  const tooManyRounds = swiss && playerCount >= 2 && parsedRounds > maxSwissRounds(playerCount);

  const fields = (
    <div className="formGrid">
      {showSystem && (
        <label>
          System
          <select value={format} onChange={(e) => setFormat(e.target.value as TournamentFormat)}>
            <option value="round_robin">Round robin</option>
            <option value="swiss">Swiss system</option>
          </select>
        </label>
      )}
      {swiss && (
        <label>
          Number of rounds
          <input
            type="number"
            min="1"
            max="127"
            inputMode="numeric"
            value={rounds}
            onChange={(e) => setRounds(e.target.value)}
          />
        </label>
      )}
      <label>
        Time control
        <select
          value={timeType}
          onChange={(e) => setTimeType(e.target.value as TimeControlType | "")}
        >
          <option value="">Not set</option>
          {(Object.keys(TIME_TYPE_LABEL) as TimeControlType[]).map((type) => (
            <option key={type} value={type}>
              {TIME_TYPE_LABEL[type]}
            </option>
          ))}
        </select>
      </label>
      {timeType && (
        <>
          <label>
            Minutes for each player
            <input
              type="number"
              min="1"
              max="600"
              inputMode="numeric"
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
            />
          </label>
          <label>
            Seconds added per move
            <input
              type="number"
              min="0"
              max="300"
              inputMode="numeric"
              value={increment}
              onChange={(e) => setIncrement(e.target.value)}
            />
          </label>
        </>
      )}
    </div>
  );

  const summary = roundsValid && (
    <p className="muted setupSummary">{formatSummary(draft, playerCount)}</p>
  );
  const warning = tooManyRounds && (
    <p className="small" role="status">
      Maximum {maxSwissRounds(playerCount)} rounds for {playerCount} players.
    </p>
  );

  return {
    draft,
    valid: roundsValid && timeValid && incrementValid,
    fields,
    summary,
    warning,
    format,
    setFormat,
  };
}

type Props = {
  initial: EventSettings;
  playerCount: number;
  busy?: boolean;
  onSave: (settings: EventSettings) => void;
};

/** Edit format, rounds and time control while registration is open. */
export function EventSettingsForm({ initial, playerCount, busy = false, onSave }: Props) {
  const { draft, valid, fields, summary, warning } = useSettingsFields(initial, playerCount);
  return (
    <div className="card">
      <h2>Tournament settings</h2>
      {fields}
      {summary}
      {warning}
      <button
        type="button"
        className="button secondary"
        disabled={busy || !valid}
        onClick={() => onSave(draft)}
      >
        Save settings
      </button>
    </div>
  );
}
