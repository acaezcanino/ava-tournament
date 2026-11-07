"use client";

import { useId, useState, type ReactNode } from "react";
import type { Player, RoundMatch } from "@/lib/tournament";
import { MoveRecorder } from "./MoveRecorder";
import { boardStatus } from "@/lib/live-board";
import { RESULT_NAME, byesForRound, nameLookup, roundNumbers } from "./shared";

const BADGE = {
  waiting: { tone: "pending", label: "Not started" },
  playing: { tone: "playing", label: "Playing" },
  finished: { tone: "done", label: "Finished" },
};

type Props = {
  players: Player[];
  matches: RoundMatch[];
  /** Optional extra controls rendered at the end of each match row (e.g. practice result picker). */
  renderActions?: (match: RoundMatch) => ReactNode;
  emptyMessage?: string;
};

/** Round-by-round pairings with a round filter, pending/completed badges, byes and move replay. */
export function RoundList({
  players,
  matches,
  renderActions,
  emptyMessage = "No pairings yet. The organizer must publish the schedule.",
}: Props) {
  const [roundFilter, setRoundFilter] = useState<number | "all">("all");
  const [openMoveId, setOpenMoveId] = useState<string | null>(null);
  const filterId = useId();

  const lookup = nameLookup(players);
  const rounds = roundNumbers(matches);
  const visibleRounds = roundFilter === "all" ? rounds : rounds.filter((r) => r === roundFilter);

  if (!rounds.length) return <p>{emptyMessage}</p>;

  return (
    <div>
      <div className="filterRow">
        <label htmlFor={filterId}>Show</label>
        <select
          id={filterId}
          value={roundFilter}
          onChange={(e) =>
            setRoundFilter(e.target.value === "all" ? "all" : Number(e.target.value))
          }
        >
          <option value="all">All rounds</option>
          {rounds.map((r) => (
            <option key={r} value={r}>
              Round {r}
            </option>
          ))}
        </select>
      </div>

      <div className="roundList">
        {visibleRounds.map((round) => {
          const roundMatches = matches.filter((m) => m.round === round);
          const finished = roundMatches.filter((m) => m.result).length;
          const byes = byesForRound(players, matches, round);
          return (
            <section key={round} className="roundGroup" aria-label={`Round ${round}`}>
              <div className="roundTitle">
                <strong>Round {round}</strong>
                <span>
                  {finished} / {roundMatches.length} finished
                </span>
              </div>

              {roundMatches.map((m) => {
                const open = openMoveId === m.id;
                return (
                  <div key={m.id} className={`matchRow ${m.result ? "isDone" : "isPending"}`}>
                    <span className="boardNumber">#{m.board}</span>
                    <div className="matchNames">
                      <span>
                        <b className="disc white" aria-hidden="true" />
                        <span className="srOnly">White:</span>
                        {lookup(m.whiteId)}
                      </span>
                      <span>
                        <b className="disc black" aria-hidden="true" />
                        <span className="srOnly">Black:</span>
                        {lookup(m.blackId)}
                      </span>
                    </div>
                    <div className="matchResult">{m.result ? RESULT_NAME[m.result] : ""}</div>
                    <span className={`badge ${BADGE[boardStatus(m)].tone}`}>
                      {BADGE[boardStatus(m)].label}
                    </span>
                    <button
                      type="button"
                      className="smallButton"
                      aria-expanded={open}
                      onClick={() => setOpenMoveId(open ? null : m.id)}
                    >
                      {open ? "Close" : "Moves"}
                    </button>
                    {renderActions?.(m)}
                    {open && (
                      <div className="movesWrap">
                        <MoveRecorder initialPgn={m.pgn || ""} readOnly />
                        {!m.pgn && (
                          <p className="tiny muted">No moves were recorded for this game.</p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {byes.length > 0 && (
                <p className="byeNote">
                  Bye (sits out, no point): <strong>{byes.map((p) => p.name).join(", ")}</strong>
                </p>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
