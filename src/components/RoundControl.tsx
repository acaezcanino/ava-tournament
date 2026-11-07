"use client";

import { useState } from "react";
import Link from "next/link";
import type { Player, Result, RoundMatch } from "@/lib/tournament";
import type { EventSettings } from "@/lib/event-settings";
import { boardStatus, liveSnapshot, type LiveBoard } from "@/lib/live-board";
import { ResultEntry } from "./ResultEntry";

type QuickResult = "1-0" | "1/2-1/2" | "0-1";

const QUICK: { result: QuickResult; label: string }[] = [
  { result: "1-0", label: "White won" },
  { result: "1/2-1/2", label: "Draw" },
  { result: "0-1", label: "Black won" },
];

const RESULT_TEXT: Record<string, string> = {
  "1-0": "White won",
  "0-1": "Black won",
  "1/2-1/2": "Draw",
  "forfeit-white": "White won by forfeit",
  "forfeit-black": "Black won by forfeit",
};

const STATUS_TEXT = { waiting: "Waiting to start", playing: "Playing", finished: "Finished" };

export type RoundControlProps = {
  players: Player[];
  matches: RoundMatch[];
  settings?: EventSettings;
  busy?: boolean;
  onStartRound: (round: number) => void | Promise<unknown>;
  onUndoRound?: (round: number) => void | Promise<unknown>;
  onRecord: (
    matchId: string,
    result: Exclude<Result, null>,
    pgn: string,
  ) => boolean | Promise<boolean>;
  displayHref: string;
  publicHref?: string;
  draftScope: string;
  confirmMessage?: string;
  submitLabel?: string;
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The organizer's loop once pairings are published: start a round, record each board, repeat. */
export function RoundControl({
  players,
  matches,
  busy = false,
  onStartRound,
  onUndoRound,
  onRecord,
  displayHref,
  publicHref,
  draftScope,
  confirmMessage = "Record this result?",
  submitLabel,
}: RoundControlProps) {
  const [pending, setPending] = useState<{ id: string; result: QuickResult } | null>(null);
  const [more, setMore] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [confirmingUndo, setConfirmingUndo] = useState(false);
  const snap = liveSnapshot(players, matches);
  const disabled = busy || working;
  const totalRounds = Math.max(0, ...snap.rounds.map((r) => r.round));
  const complete = snap.phase === "complete";
  const round = snap.currentRound;
  const progress = snap.rounds.find((r) => r.round === round);
  const rows: LiveBoard[] = snap.playing.length ? snap.playing : snap.upNext;
  const byes = snap.playing.length ? snap.currentByes : snap.upNextByes;
  const next = snap.nextRound;
  const stragglers = next === null ? [] : snap.playing.filter((b) => b.match.round < next);
  // Only the latest round in play can be undone, so rounds always unwind in order.
  const undoRound = snap.phase === "playing" ? snap.currentRound : null;
  const multiplePools = new Set(matches.map((m) => m.pool ?? 1)).size > 1;
  const multipleRounds = new Set(snap.playing.map((b) => b.match.round)).size > 1;

  async function guarded(task: () => unknown) {
    setWorking(true);
    try {
      await task();
    } finally {
      setWorking(false);
    }
  }

  const start = () => {
    if (next !== null) void guarded(() => onStartRound(next));
  };
  const undo = () => {
    if (undoRound === null || !onUndoRound) return;
    void guarded(async () => {
      await onUndoRound(undoRound);
      setConfirmingUndo(false);
    });
  };
  const savePending = () => {
    if (!pending) return;
    void guarded(async () => {
      if (await onRecord(pending.id, pending.result, "")) setPending(null);
    });
  };

  const status = !progress
    ? ""
    : progress.state === "next" || progress.state === "later"
      ? `Not started. ${plural(progress.total, "board")} ready.`
      : `${progress.finished} of ${plural(progress.total, "board")} finished${
          progress.playing ? `, ${progress.playing} still playing` : ""
        }.`;

  return (
    <div className="roundControl">
      <p className="roundLinks">
        <Link className="button secondary" href={displayHref} target="_blank" rel="noopener">
          Open venue display
        </Link>
        {publicHref && (
          <Link className="button secondary" href={publicHref}>
            Open public page
          </Link>
        )}
      </p>
      {complete ? (
        <div className="roundHead">
          <h3>All games complete</h3>
          <p>
            Every game has a result. Review the standings, correct anything that is wrong, then
            export a backup.
          </p>
          <a className="button" href="#organizer-review">
            Finish and export
          </a>
        </div>
      ) : (
        <div className="roundHead">
          <h3>{`Round ${round} of ${totalRounds}`}</h3>
          <p role="status">{status}</p>
          {snap.phase === "between" && next !== null && next > 1 && (
            <p>{`Round ${next - 1} is finished. Start round ${next} when players are seated.`}</p>
          )}
          {next !== null && (
            <div className="roundStart">
              <button
                type="button"
                className={snap.playing.length ? "button secondary" : "button"}
                disabled={disabled}
                onClick={start}
              >
                {`Start round ${next}`}
              </button>
              {stragglers.length > 0 && (
                <p className="roundNote">
                  {`${plural(stragglers.length, "board")} from round ${stragglers[0].match.round} ${
                    stragglers.length === 1 ? "is" : "are"
                  } still playing. You can start round ${next} anyway.`}
                </p>
              )}
            </div>
          )}
          {onUndoRound &&
            undoRound !== null &&
            (confirmingUndo ? (
              <div className="quickConfirm" role="alert">
                <p>{`Undo the start of round ${undoRound}? Unfinished boards go back to waiting. Saved results stay.`}</p>
                <button type="button" className="button" disabled={disabled} onClick={undo}>
                  Undo start
                </button>
                <button
                  type="button"
                  className="button secondary"
                  disabled={disabled}
                  onClick={() => setConfirmingUndo(false)}
                >
                  Keep playing
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="smallButton"
                disabled={disabled}
                onClick={() => setConfirmingUndo(true)}
              >
                {`Undo start of round ${undoRound}`}
              </button>
            ))}
        </div>
      )}

      {rows.length > 0 && (
        <ul className="boardList" aria-label="Boards">
          {rows.map((b) => (
            <BoardRow
              key={b.match.id}
              board={b}
              showRound={multipleRounds}
              showPool={multiplePools}
              players={players}
              pending={pending?.id === b.match.id ? pending.result : null}
              moreOpen={more === b.match.id}
              disabled={disabled}
              confirmMessage={confirmMessage}
              submitLabel={submitLabel}
              draftScope={draftScope}
              onPick={(result) => {
                setMore(null);
                setPending({ id: b.match.id, result });
              }}
              onSave={savePending}
              onCancel={() => setPending(null)}
              onMore={() => {
                setPending(null);
                setMore(more === b.match.id ? null : b.match.id);
              }}
              onRecord={onRecord}
            />
          ))}
        </ul>
      )}
      {byes.length > 0 && (
        <p className="roundNote">{`Sitting out this round: ${byes.map((p) => p.name).join(", ")}.`}</p>
      )}

      {snap.finished.length > 0 && (
        <details className="boardsDone">
          <summary>{`Finished boards (${snap.finished.length})`}</summary>
          <ul>
            {snap.finished.map((b) => (
              <li key={b.match.id}>
                {`Board ${b.match.board}: ${b.white?.name ?? "Unknown"} vs ${
                  b.black?.name ?? "Unknown"
                }, ${RESULT_TEXT[b.match.result ?? ""] ?? b.match.result}`}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function BoardRow({
  board,
  showRound,
  showPool,
  players,
  pending,
  moreOpen,
  disabled,
  confirmMessage,
  submitLabel,
  draftScope,
  onPick,
  onSave,
  onCancel,
  onMore,
  onRecord,
}: {
  board: LiveBoard;
  showRound: boolean;
  showPool: boolean;
  players: Player[];
  pending: QuickResult | null;
  moreOpen: boolean;
  disabled: boolean;
  confirmMessage: string;
  submitLabel?: string;
  draftScope: string;
  onPick: (result: QuickResult) => void;
  onSave: () => void;
  onCancel: () => void;
  onMore: () => void;
  onRecord: RoundControlProps["onRecord"];
}) {
  const { match } = board;
  const status = boardStatus(match);
  const playing = status === "playing";
  const label = `board ${match.board}`;
  const where = [showRound ? `round ${match.round}` : "", showPool ? `pool ${match.pool ?? 1}` : ""]
    .filter(Boolean)
    .join(", ");
  return (
    <li className="boardRow" data-status={status}>
      <div className="boardNumber">
        <span>Board</span>
        <strong>{match.board}</strong>
      </div>
      <div className="boardPlayers">
        <p>
          <span className="side">White</span> {board.white?.name ?? "Unknown player"}
        </p>
        <p>
          <span className="side">Black</span> {board.black?.name ?? "Unknown player"}
        </p>
        <p className="boardState">
          {where ? `${STATUS_TEXT[status]}, ${where}` : STATUS_TEXT[status]}
        </p>
      </div>
      {playing && (
        <div className="boardActions">
          {pending ? (
            <div className="quickConfirm" role="alert">
              <p>{`Save ${RESULT_TEXT[pending]}?`}</p>
              <button
                type="button"
                className="button"
                disabled={disabled}
                onClick={onSave}
                aria-label={`Save ${RESULT_TEXT[pending]}, ${label}`}
              >
                Save
              </button>
              <button
                type="button"
                className="button secondary"
                disabled={disabled}
                onClick={onCancel}
                aria-label={`Cancel, ${label}`}
              >
                Cancel
              </button>
            </div>
          ) : (
            <div className="quickResults" role="group" aria-label={`Record ${label}`}>
              {QUICK.map((q) => (
                <button
                  key={q.result}
                  type="button"
                  className="button secondary"
                  disabled={disabled}
                  aria-label={`${q.label}, ${label}`}
                  onClick={() => onPick(q.result)}
                >
                  {q.label}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            className="smallButton"
            aria-expanded={moreOpen}
            disabled={disabled}
            aria-label={`More options, ${label}`}
            onClick={onMore}
          >
            More options
          </button>
        </div>
      )}
      {playing && moreOpen && (
        <div className="boardMore">
          <p className="muted">Use this for a forfeit, or to add the moves to the result.</p>
          <ResultEntry
            players={players}
            openMatches={[match]}
            busy={disabled}
            confirmMessage={confirmMessage}
            submitLabel={submitLabel}
            draftScope={draftScope}
            onSubmit={onRecord}
          />
        </div>
      )}
    </li>
  );
}
