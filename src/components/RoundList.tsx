"use client";

import { useState, type ReactNode } from "react";
import type { Player, RoundBye, RoundMatch } from "@/lib/tournament";
import { RESULT_NAME, byesForRound, nameLookup, roundNumbers, swissByesForRound } from "./shared";

type Props = {
  players: Player[];
  matches: RoundMatch[];
  swissByes?: RoundBye[];
  /** Optional extra controls rendered at the end of each match row (e.g. practice result picker). */
  renderActions?: (match: RoundMatch) => ReactNode;
  emptyMessage?: string;
};

/** Round-by-round pairings with a round filter, pending/completed badges and byes. */
export function RoundList({
  players,
  matches,
  swissByes = [],
  renderActions,
  emptyMessage = "No pairings yet",
}: Props) {
  const [roundFilter, setRoundFilter] = useState<number | "all">("all");

  const lookup = nameLookup(players);
  const rounds = roundNumbers(matches);
  const visibleRounds = roundFilter === "all" ? rounds : rounds.filter((r) => r === roundFilter);

  if (!rounds.length) return <p>{emptyMessage}</p>;

  return (
    <div>
      <div className="filterRow">
        <label htmlFor="round-filter">Show</label>
        <select
          id="round-filter"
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
          const byes = byesForRound(players, matches, round, swissByes);
          const pointByes = swissByesForRound(players, swissByes, round);
          return (
            <section key={round} className="roundGroup" aria-label={`Round ${round}`}>
              <div className="roundTitle">
                <strong>Round {round}</strong>
                <span>
                  {finished} / {roundMatches.length} finished
                </span>
              </div>

              {roundMatches.map((m) => (
                <div key={m.id} className={`matchRow ${m.result ? "isDone" : "isPending"}`}>
                  <span className="boardNumber">#{m.board}</span>
                  <div className="matchNames">
                    <span>
                      <b className="pieceBadge white" aria-hidden="true">
                        ♔
                      </b>
                      <span className="srOnly">White:</span>
                      {lookup(m.whiteId)}
                    </span>
                    <span>
                      <b className="pieceBadge black" aria-hidden="true">
                        ♚
                      </b>
                      <span className="srOnly">Black:</span>
                      {lookup(m.blackId)}
                    </span>
                  </div>
                  <div className="matchResult">{m.result ? RESULT_NAME[m.result] : ""}</div>
                  <span className={`badge ${m.result ? "done" : "pending"}`}>
                    {m.result ? "Completed" : "Pending"}
                  </span>
                  {renderActions?.(m)}
                </div>
              ))}

              {pointByes.length > 0 && (
                <p className="byeNote">
                  Bye (1 point): <strong>{pointByes.map((p) => p.name).join(", ")}</strong>
                </p>
              )}

              {byes.length > 0 && (
                <p className="byeNote">
                  Bye: <strong>{byes.map((p) => p.name).join(", ")}</strong>
                </p>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
