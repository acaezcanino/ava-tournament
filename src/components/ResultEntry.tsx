"use client";

import { useState } from "react";
import type { Player, RoundMatch, Result } from "@/lib/tournament";
import { RESULT_NAME, nameLookup, roundNumbers, type FinalResult } from "./shared";

type Props = {
  players: Player[];
  /** Matches that still need an official result. */
  openMatches: RoundMatch[];
  busy?: boolean;
  onSubmit: (matchId: string, result: Exclude<Result, null>) => boolean | Promise<boolean>;
};

const POINTS: { result: FinalResult; label: string }[] = [
  { result: "1-0", label: "1 – 0" },
  { result: "1/2-1/2", label: "½ – ½" },
  { result: "0-1", label: "0 – 1" },
];

/** One row per board with points buttons. Shared by the demo and live dashboards. */
export function ResultEntry({ players, openMatches, busy = false, onSubmit }: Props) {
  const lookup = nameLookup(players);
  const rounds = roundNumbers(openMatches);
  const [chosenRound, setChosenRound] = useState<number | null>(null);
  // Fall back to the earliest open round once the chosen one is finished.
  const round = chosenRound !== null && rounds.includes(chosenRound) ? chosenRound : rounds[0];
  if (round === undefined) return null;
  const boards = openMatches.filter((m) => m.round === round);

  function submit(match: RoundMatch, result: FinalResult) {
    const summary = `${lookup(match.whiteId)} ${RESULT_NAME[result]} ${lookup(match.blackId)}`;
    if (window.confirm(`Confirm result? ${summary}`)) onSubmit(match.id, result);
  }

  return (
    <>
      {rounds.length > 1 && (
        <label className="scoreRound">
          Round
          <select value={round} onChange={(e) => setChosenRound(Number(e.target.value))}>
            {rounds.map((r) => (
              <option key={r} value={r}>
                Round {r}
              </option>
            ))}
          </select>
        </label>
      )}
      {rounds.length === 1 && <h3>Round {round}</h3>}

      <div className="scoreList">
        {boards.map((m) => (
          <div key={m.id} className="scoreRow">
            <span className="scoreBoard">Board {m.board}</span>
            <strong className="scoreWhite">{lookup(m.whiteId)}</strong>
            <div className="scoreButtons">
              {POINTS.map((option) => (
                <button
                  key={option.result}
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  aria-label={`${lookup(m.whiteId)} ${option.label} ${lookup(m.blackId)}`}
                  onClick={() => submit(m, option.result)}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <strong className="scoreBlack">{lookup(m.blackId)}</strong>
            <select
              className="resultSelect"
              aria-label={`Forfeit for board ${m.board}`}
              value=""
              disabled={busy}
              onChange={(e) => {
                if (e.target.value) submit(m, e.target.value as FinalResult);
              }}
            >
              <option value="">Forfeit</option>
              <option value="forfeit-white">White wins</option>
              <option value="forfeit-black">Black wins</option>
            </select>
          </div>
        ))}
      </div>
    </>
  );
}
