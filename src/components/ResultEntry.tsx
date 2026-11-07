"use client";
import { useState } from "react";
import type { Player, RoundMatch, Result } from "@/lib/tournament";
import { validateResultPgn } from "@/lib/results";
import { useResultDraft, parseResultDraft } from "@/lib/result-draft";
import { MoveRecorder } from "./MoveRecorder";
import { RESULT_OPTIONS, nameLookup, type FinalResult } from "./shared";

type Props = {
  players: Player[];
  openMatches: RoundMatch[];
  busy?: boolean;
  confirmMessage: string;
  submitLabel?: string;
  draftScope?: string;
  onSubmit: (
    matchId: string,
    result: Exclude<Result, null>,
    pgn: string,
  ) => boolean | Promise<boolean>;
};

export function ResultEntry(props: Props) {
  const [id, setId] = useState("");
  const [poolFilter, setPoolFilter] = useState("all");
  const [roundFilter, setRoundFilter] = useState("all");
  const pools = [...new Set(props.openMatches.map((m) => m.pool ?? 1))].sort((a, b) => a - b);
  const poolMatches = props.openMatches.filter(
    (m) => poolFilter === "all" || String(m.pool ?? 1) === poolFilter,
  );
  const rounds = [...new Set(poolMatches.map((m) => m.round))].sort((a, b) => a - b);
  const visible = poolMatches.filter(
    (m) => roundFilter === "all" || String(m.round) === roundFilter,
  );
  const selected = visible.find((m) => m.id === id) ?? visible[0];
  const lookup = nameLookup(props.players);
  if (!props.openMatches.length) return null;
  return (
    <div className="noPrint">
      <div className="formGrid resultFilters">
        <label>
          Result pool
          <select
            value={poolFilter}
            disabled={props.busy}
            onChange={(e) => {
              setPoolFilter(e.target.value);
              setRoundFilter("all");
              setId("");
            }}
          >
            <option value="all">All pools</option>
            {pools.map((pool) => (
              <option key={pool} value={pool}>
                Pool {pool}
              </option>
            ))}
          </select>
        </label>
        <label>
          Result round
          <select
            value={roundFilter}
            disabled={props.busy}
            onChange={(e) => {
              setRoundFilter(e.target.value);
              setId("");
            }}
          >
            <option value="all">All rounds</option>
            {rounds.map((round) => (
              <option key={round} value={round}>
                Round {round}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!selected && (
        <p role="status">No unfinished matches in this selection. Choose another pool or round.</p>
      )}
      {selected && (
        <>
          <label>
            Match
            <select
              value={selected.id}
              disabled={props.busy}
              onChange={(e) => setId(e.target.value)}
            >
              {visible.map((m) => (
                <option key={m.id} value={m.id}>
                  Pool {m.pool ?? 1}, round {m.round}, board {m.board}: {lookup(m.whiteId)} (White)
                  vs {lookup(m.blackId)} (Black)
                </option>
              ))}
            </select>
          </label>
          <ResultForm key={selected.id} {...props} match={selected} />
        </>
      )}
    </div>
  );
}
function ResultForm({
  match,
  players,
  busy = false,
  confirmMessage,
  submitLabel = "Confirm official result",
  draftScope = "practice",
  onSubmit,
}: Props & { match: RoundMatch }) {
  const draft = useResultDraft(`ava:result-draft:${draftScope}:${match.id}`);
  const [review, setReview] = useState(false),
    [warning, setWarning] = useState(false),
    [error, setError] = useState("");
  if (draft.raw === undefined) return <p>Loading saved match draft…</p>;
  const parsed = parseResultDraft(draft.raw);
  const value = parsed ?? { result: "1-0" as FinalResult, pgn: "" };
  const lookup = nameLookup(players);
  const save = (next: typeof value) => {
    setWarning(!draft.save(next));
    setReview(false);
  };
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        try {
          validateResultPgn(value.result, value.pgn);
          if (!review) {
            setReview(true);
            return;
          }
          if (await onSubmit(match.id, value.result, value.pgn)) {
            setWarning(!draft.clear());
            setReview(false);
          }
        } catch (error) {
          setError(error instanceof Error ? error.message : "Result could not be saved.");
        }
      }}
    >
      <div className="resultInfo">
        <strong>White: {lookup(match.whiteId)}</strong>
        <strong>Black: {lookup(match.blackId)}</strong>
      </div>
      <label>
        Official game outcome
        <select
          disabled={busy || review}
          value={value.result}
          onChange={(e) => save({ ...value, result: e.target.value as FinalResult })}
        >
          {RESULT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <p className="small" role="status">
        {warning
          ? "Draft is in memory only; browser storage is unavailable."
          : draft.raw
            ? "Draft saved in this browser. It is not an official result."
            : "Drafts save in this browser as you enter moves or change the result."}
      </p>
      {!parsed && (
        <p role="alert">A stored draft could not be read. Entering a new draft replaces it.</p>
      )}
      {value.pgn && (
        <p className="small">
          This draft includes move notation. Open optional moves to review it.
        </p>
      )}
      <details className="moveNotation">
        <summary>Record chess moves (optional)</summary>
        <MoveRecorder
          pgn={value.pgn}
          readOnly={busy || review}
          onChange={(pgn) => save({ ...value, pgn })}
        />
      </details>
      {review && (
        <div className="notice" role="alert">
          <p>
            {confirmMessage} {lookup(match.whiteId)} vs {lookup(match.blackId)}: {value.result}.
          </p>
          <p>Confirm only after checking the physical game sheet.</p>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="button" disabled={busy}>
        {review ? submitLabel : "Review result"}
      </button>{" "}
      {review && (
        <button
          type="button"
          className="button secondary"
          disabled={busy}
          onClick={() => setReview(false)}
        >
          Cancel result
        </button>
      )}
    </form>
  );
}
