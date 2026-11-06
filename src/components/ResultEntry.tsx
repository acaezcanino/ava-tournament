"use client";

import { useState } from "react";
import type { Player, RoundMatch, Result } from "@/lib/tournament";
import { MoveRecorder } from "./MoveRecorder";
import { RESULT_OPTIONS, nameLookup, type FinalResult } from "./shared";

type Props = {
  players: Player[];
  /** Matches that still need an official result. */
  openMatches: RoundMatch[];
  busy?: boolean;
  confirmMessage: string;
  submitLabel?: string;
  /** Resolve true when the result was accepted so the form can reset. */
  onSubmit: (
    matchId: string,
    result: Exclude<Result, null>,
    pgn: string,
  ) => boolean | Promise<boolean>;
};

/** Match picker + outcome + optional move capture. Shared by the demo and live dashboards. */
export function ResultEntry({
  players,
  openMatches,
  busy = false,
  confirmMessage,
  submitLabel = "Confirm official result",
  onSubmit,
}: Props) {
  const [matchId, setMatchId] = useState("");
  const [result, setResult] = useState<FinalResult>("1-0");
  const [pgn, setPgn] = useState("");

  const lookup = nameLookup(players);
  // Fall back to the first open match when the chosen one was just finalized.
  const selected = openMatches.find((m) => m.id === matchId) ?? openMatches[0];
  if (!selected) return null;

  async function submit() {
    if (!selected || !window.confirm(confirmMessage)) return;
    const ok = await onSubmit(selected.id, result, pgn);
    if (ok) setPgn("");
  }

  return (
    <>
      <label>
        Match
        <select
          value={selected.id}
          onChange={(e) => {
            setMatchId(e.target.value);
            setPgn("");
          }}
        >
          {openMatches.map((m) => (
            <option key={m.id} value={m.id}>
              Round {m.round} · Board {m.board}: {lookup(m.whiteId)} (White) vs {lookup(m.blackId)}{" "}
              (Black)
            </option>
          ))}
        </select>
      </label>

      <div className="resultInfo">
        <strong>White: {lookup(selected.whiteId)}</strong>
        <strong>Black: {lookup(selected.blackId)}</strong>
      </div>

      <label>
        Official game outcome
        <select value={result} onChange={(e) => setResult(e.target.value as FinalResult)}>
          {RESULT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>

      <h3>Record chess moves</h3>
      <MoveRecorder key={selected.id} initialPgn={pgn} onChange={setPgn} />

      <button type="button" className="button" disabled={busy} onClick={submit}>
        {submitLabel}
      </button>
    </>
  );
}
