"use client";
import { useState } from "react";
import type { Player, Result, RoundMatch } from "@/lib/tournament";
import { validateResultPgn } from "@/lib/results";
import { RESULT_OPTIONS, nameLookup } from "./shared";

type Props = {
  players: Player[];
  matches: RoundMatch[];
  busy?: boolean;
  onCorrect: (
    match: RoundMatch,
    result: Exclude<Result, null>,
    pgn: string,
    reason: string,
  ) => boolean | Promise<boolean>;
};
export function ResultCorrection(props: Props) {
  const [id, setId] = useState("");
  const finished = props.matches.filter((m) => m.result),
    match = finished.find((m) => m.id === id) ?? finished[0];
  const name = nameLookup(props.players);
  if (!match) return null;
  return (
    <section className="card noPrint">
      <h2>Correct a saved result</h2>
      <p>A correction keeps the schedule fixed and records the previous result and your reason.</p>
      <label>
        Saved match
        <select value={match.id} onChange={(e) => setId(e.target.value)} disabled={props.busy}>
          {finished.map((m) => (
            <option key={m.id} value={m.id}>
              Pool {m.pool ?? 1} · Round {m.round} · Board {m.board}: {name(m.whiteId)} vs{" "}
              {name(m.blackId)}
            </option>
          ))}
        </select>
      </label>
      <CorrectionForm key={`${match.id}:${match.revision ?? 1}`} {...props} match={match} />
    </section>
  );
}
function CorrectionForm({ match, busy, onCorrect }: Props & { match: RoundMatch }) {
  const [result, setResult] = useState(match.result as Exclude<Result, null>),
    [pgn, setPgn] = useState(match.pgn ?? ""),
    [reason, setReason] = useState(""),
    [review, setReview] = useState(false),
    [error, setError] = useState("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        try {
          validateResultPgn(result, pgn);
          if (reason.trim().length < 5)
            throw new Error("Explain the correction in at least 5 characters.");
          if (!review) {
            setReview(true);
            return;
          }
          if (await onCorrect(match, result, pgn, reason.trim())) setReview(false);
        } catch (error) {
          setError(error instanceof Error ? error.message : "Correction failed.");
        }
      }}
    >
      <label>
        Corrected outcome
        <select
          value={result}
          disabled={busy || review}
          onChange={(e) => setResult(e.target.value as Exclude<Result, null>)}
        >
          {RESULT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Corrected PGN (optional)
        <textarea
          value={pgn}
          maxLength={40000}
          disabled={busy || review}
          onChange={(e) => setPgn(e.target.value)}
          rows={3}
        />
      </label>
      <label>
        Reason for correction
        <input
          required
          minLength={5}
          maxLength={500}
          disabled={busy || review}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      {review && (
        <p role="alert">
          Change {match.result} to {result}? Reason: {reason}. This change will be added to the
          audit history.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="button" disabled={busy}>
        {review ? "Confirm correction" : "Review correction"}
      </button>{" "}
      {review && (
        <button
          className="button secondary"
          type="button"
          disabled={busy}
          onClick={() => setReview(false)}
        >
          Cancel correction
        </button>
      )}
    </form>
  );
}

export type AuditRow = {
  id: string;
  matchId: string;
  at: string;
  oldResult: Result;
  result: Exclude<Result, null>;
  reason: string;
  revision: number;
  editor?: string;
};
export function AuditHistory({ rows, matches }: { rows: AuditRow[]; matches: RoundMatch[] }) {
  if (!rows.length) return null;
  return (
    <section className="card">
      <h2>Result history</h2>
      <ol>
        {[...rows]
          .sort((a, b) => b.at.localeCompare(a.at))
          .slice(0, 50)
          .map((row) => {
            const match = matches.find((m) => m.id === row.matchId);
            return (
              <li key={row.id}>
                Round {match?.round ?? "?"} · Board {match?.board ?? "?"}:{" "}
                {row.oldResult ?? "Pending"} → {row.result}. {row.reason}{" "}
                <span className="small">
                  Revision {row.revision} · {new Date(row.at).toLocaleString()}
                  {row.editor ? ` · ${row.editor}` : ""}
                </span>
              </li>
            );
          })}
      </ol>
      <p className="small">Showing the latest 50 changes.</p>
    </section>
  );
}
