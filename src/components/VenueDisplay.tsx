"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import type { Player, RoundMatch } from "@/lib/tournament";
import { standings } from "@/lib/tournament";
import { eventPools, type EventSettings } from "@/lib/event-settings";
import { liveSnapshot, type LiveBoard, type LiveSnapshot } from "@/lib/live-board";
import { BoardTile, RoundRail, UpNextList, useClock } from "./LiveBoard";

export type VenueEvent = {
  name: string;
  status: string;
  players: Player[];
  matches: RoundMatch[];
  settings: EventSettings;
};

const PAGE_SECONDS = 12;
const PAGE_SIZE = 12;
const STANDINGS_ROWS = 10;

function subscribeOnline(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

/** Plain-language headline for the room, shared with the public page. */
export function liveHeadline(snapshot: LiveSnapshot): { title: string; detail: string } {
  const round = snapshot.currentRound;
  const inRound = snapshot.rounds.find((r) => r.round === round);
  switch (snapshot.phase) {
    case "playing": {
      const n = snapshot.playing.length;
      return {
        title: `Round ${round} in progress`,
        detail: `${n} ${n === 1 ? "board" : "boards"} playing, ${inRound?.finished ?? 0} finished`,
      };
    }
    case "ready":
      return {
        title: `Round ${round} is about to start`,
        detail: "Find your board and take your seat",
      };
    case "between":
      return {
        title: `Round ${snapshot.nextRound} is next`,
        detail: "Find your board and take your seat",
      };
    case "complete":
      return { title: "All rounds finished", detail: `${snapshot.totalGames} games played` };
    default:
      return { title: "Pairings are not published yet", detail: "Check back soon" };
  }
}

/**
 * The boards to show large. Between rounds that is the next pairings, so people can find their
 * seats. Boards stay in number order so each one keeps its place as results come in.
 */
export function wallBoards(snapshot: LiveSnapshot): LiveBoard[] {
  if (snapshot.phase !== "playing") return snapshot.upNext;
  return [...snapshot.playing, ...snapshot.finished].sort(
    (a, b) => a.match.round - b.match.round || a.match.board - b.match.board,
  );
}

/** Fewer, wider columns keep full names readable from across the room. */
function columnsFor(count: number) {
  return count <= 6 ? 2 : 3;
}

/** Large-screen view of the room: what is playing, who is next, who is leading. */
export function VenueBoard({
  event,
  preview,
  refresh = false,
  exitHref,
}: {
  event: VenueEvent;
  preview: boolean;
  refresh?: boolean;
  exitHref: string;
}) {
  const router = useRouter();
  const now = useClock();
  const online = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
  const [page, setPage] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setPage((value) => value + 1), PAGE_SECONDS * 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!refresh) return;
    const timer = setInterval(() => {
      if (navigator.onLine) router.refresh();
    }, 15000);
    return () => clearInterval(timer);
  }, [refresh, router]);

  const snapshot = liveSnapshot(event.players, event.matches);
  const pools = eventPools(event.players, event.settings);
  const poolName = (board: LiveBoard) =>
    pools.length > 1 ? pools.find((p) => p.number === (board.match.pool ?? 1))?.name : undefined;

  const cancelled = event.status === "cancelled";
  const playing = snapshot.phase === "playing";
  const wall = wallBoards(snapshot);
  const pageCount = Math.max(1, Math.ceil(wall.length / PAGE_SIZE));
  const wallPage = page % pageCount;
  const tiles = wall.slice(wallPage * PAGE_SIZE, (wallPage + 1) * PAGE_SIZE);
  const headline = liveHeadline(snapshot);

  const pool = pools[page % pools.length];
  const rows = standings(
    pool.players,
    event.matches.filter((m) => (m.pool ?? 1) === pool.number),
  ).slice(0, STANDINGS_ROWS);

  const complete = snapshot.phase === "complete" && !cancelled;
  const totalRounds = snapshot.rounds.length;
  const clock =
    now === null
      ? ""
      : new Date(now).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

  return (
    <div className="venue">
      <header className="venueBar">
        <h1>{event.name}</h1>
        {preview && <span className="venuePreview">Practice preview, not a live event</span>}
        {snapshot.currentRound !== null && !cancelled && (
          <span className="venueRound">
            Round {snapshot.currentRound} of {totalRounds}
          </span>
        )}
        <span className="venueClock">{clock}</span>
      </header>

      <div className="venueMain" data-final={complete}>
        {complete && (
          <section className="venueFinal" aria-label="Final standings">
            <div className="venueWallHead">
              <h2>{pools.length > 1 ? `Final standings: ${pool.name}` : "Final standings"}</h2>
              <p>{headline.detail}</p>
            </div>
            <ol className="finalTable">
              {rows.map((row) => (
                <li key={row.player.id} className="finalRow" data-first={row.place === 1}>
                  <span className="finalPlace">{row.place}</span>
                  <span className="finalName">{row.player.name}</span>
                  <span className="finalRecord">
                    {row.wins} won, {row.draws} drawn, {row.losses} lost
                  </span>
                  <strong className="finalPoints">{row.points}</strong>
                </li>
              ))}
            </ol>
            <p className="venueFootNote">
              Tiebreaks are provisional until the organizer confirms them.
            </p>
          </section>
        )}
        {!complete && (
          <section className="venueWall" aria-label="Boards">
            {cancelled ? (
              <div className="venueMessage">
                <h2>This event has been cancelled</h2>
                <p>Please check with the organizer.</p>
              </div>
            ) : !wall.length ? (
              <div className="venueMessage">
                <h2>{headline.title}</h2>
                <p>{headline.detail}</p>
              </div>
            ) : (
              <>
                <div className="venueWallHead">
                  <h2>{headline.title}</h2>
                  <p>
                    {headline.detail}
                    {pageCount > 1 ? `. Page ${wallPage + 1} of ${pageCount}` : ""}
                  </p>
                </div>
                <div
                  className="venueTiles"
                  style={
                    {
                      "--cols": columnsFor(tiles.length),
                      fontSize: tiles.length <= 4 ? "1.5em" : tiles.length <= 6 ? "1.2em" : "1em",
                    } as React.CSSProperties
                  }
                >
                  {tiles.map((board) => (
                    <BoardTile
                      key={board.match.id}
                      board={board}
                      now={now}
                      poolName={poolName(board)}
                    />
                  ))}
                </div>
              </>
            )}
          </section>
        )}

        {!complete && (
          <aside className="venueAside">
            {playing && snapshot.upNext.length > 0 ? (
              <section>
                <h2>Up next: round {snapshot.nextRound}</h2>
                <UpNextList boards={snapshot.upNext} limit={5} />
                {snapshot.upNext.length > 5 && (
                  <p className="venueFootNote">and {snapshot.upNext.length - 5} more boards</p>
                )}
              </section>
            ) : (
              <section aria-hidden="true" />
            )}
            <section>
              <h2>{pools.length > 1 ? `Standings: ${pool.name}` : "Standings"}</h2>
              <ol className="venueStandings">
                {rows.map((row) => (
                  <li key={row.player.id}>
                    <span>{row.place}</span>
                    <span>{row.player.name}</span>
                    <strong>{row.points}</strong>
                  </li>
                ))}
              </ol>
            </section>
          </aside>
        )}
      </div>

      <footer className="venueFoot">
        <RoundRail rounds={snapshot.rounds} />
        {!online && <span className="venueFootNote">Offline. Showing the last update.</span>}
        <a className="venueTool" href={exitHref}>
          Exit display
        </a>
        <button
          type="button"
          className="venueTool"
          onClick={() => {
            if (document.fullscreenElement) document.exitFullscreen();
            else document.documentElement.requestFullscreen?.();
          }}
        >
          Full screen
        </button>
      </footer>
    </div>
  );
}
