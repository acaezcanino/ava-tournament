"use client";

import { useSyncExternalStore } from "react";
import type { LiveBoard, RoundProgress } from "@/lib/live-board";
import { RESULT_NAME } from "./shared";

const TICK_MS = 15000;

function subscribeToClock(listener: () => void) {
  const timer = setInterval(listener, TICK_MS);
  return () => clearInterval(timer);
}

/** The current time, updated a few times a minute. Null during server rendering. */
export function useClock(): number | null {
  return useSyncExternalStore(
    subscribeToClock,
    () => Math.floor(Date.now() / TICK_MS) * TICK_MS,
    () => null,
  );
}

export function elapsedLabel(startedAt: string | null | undefined, now: number | null): string {
  if (!startedAt || now === null) return "";
  const minutes = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 60000));
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`;
}

export function RoundRail({ rounds }: { rounds: RoundProgress[] }) {
  if (!rounds.length) return null;
  const stateName = {
    done: "finished",
    live: "in progress",
    next: "up next",
    later: "not started",
  };
  return (
    <ol className="roundRail" aria-label="Rounds" data-dense={rounds.length > 14}>
      {rounds.map((r) => (
        <li
          key={r.round}
          className="railSeg"
          data-state={r.state}
          aria-current={r.state === "live" ? "step" : undefined}
        >
          <span className="railLabel" aria-hidden="true">
            <span className="railWord">{rounds.length > 14 ? "" : "Round "}</span>
            {r.round}
          </span>
          <span className="railBar" aria-hidden="true">
            <span className="railFill" style={{ width: `${(r.finished / r.total) * 100}%` }} />
          </span>
          <span className="srOnly">
            Round {r.round}, {stateName[r.state]}, {r.finished} of {r.total} games finished
          </span>
        </li>
      ))}
    </ol>
  );
}

export function BoardTile({
  board,
  now,
  mine = false,
  poolName,
}: {
  board: LiveBoard;
  now: number | null;
  mine?: boolean;
  poolName?: string;
}) {
  const { match, status } = board;
  const elapsed = elapsedLabel(match.startedAt, now);
  return (
    <article
      className="boardTile"
      data-status={status}
      data-mine={mine}
      aria-label={`Board ${match.board}, ${board.white?.name ?? "Unknown"} with White against ${board.black?.name ?? "Unknown"}`}
    >
      <div className="tileNumber">
        <span>Board</span>
        <strong>{match.board}</strong>
      </div>
      <div className="tileBody">
        <p className="tileSide">
          <span className="disc white" aria-hidden="true" />
          <span>{board.white?.name ?? "Unknown"}</span>
        </p>
        <p className="tileSide">
          <span className="disc black" aria-hidden="true" />
          <span>{board.black?.name ?? "Unknown"}</span>
        </p>
        <div className="tileMeta">
          <span className="tileState">
            {status === "playing" && (
              <>
                <span className="liveDot" aria-hidden="true" />
                Playing
              </>
            )}
            {status === "finished" && match.result && RESULT_NAME[match.result]}
            {status === "waiting" && `Round ${match.round}`}
          </span>
          <span>{[poolName, status === "playing" ? elapsed : ""].filter(Boolean).join(", ")}</span>
        </div>
      </div>
    </article>
  );
}

export function UpNextList({
  boards,
  mineId,
  limit,
}: {
  boards: LiveBoard[];
  mineId?: string;
  limit?: number;
}) {
  const shown = limit ? boards.slice(0, limit) : boards;
  return (
    <ol className="upNextList">
      {shown.map(({ match, white, black }) => (
        <li
          key={match.id}
          className="upNextRow"
          data-mine={mineId === match.whiteId || mineId === match.blackId}
        >
          <span className="upNextBoard">
            <span className="srOnly">Board </span>
            {match.board}
          </span>
          <span className="upNextNames">
            <span>{white?.name ?? "Unknown"}</span>
            <span>
              <span className="srOnly">against </span>
              {black?.name ?? "Unknown"}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}
