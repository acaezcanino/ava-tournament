"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { SignInButton, useAuth } from "@clerk/nextjs";
import type { TournamentData } from "@/lib/db";
import { standings, nextOpponent, type Result } from "@/lib/tournament";
import { RoundList } from "./RoundList";
import { StandingsTable, byesForRound, roundNumbers } from "./shared";
import { eventPools } from "@/lib/event-settings";
import { liveSnapshot, playerBoard } from "@/lib/live-board";
import { BoardTile, RoundRail, UpNextList, useClock } from "./LiveBoard";
import { liveHeadline, wallBoards } from "./VenueDisplay";

type Tab = "pairings" | "standings" | "players";

const TABS: { id: Tab; label: string }[] = [
  { id: "pairings", label: "Pairings" },
  { id: "standings", label: "Standings" },
  { id: "players", label: "Players" },
];

const STATUS_LABELS: Record<string, string> = {
  registration: "Registration open",
  active: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
  demo: "Illustrative event",
};

/* ---------- Registration (Clerk hooks only run when auth is configured) ---------- */

function Registration({ tournamentId, enabled }: { tournamentId: string; enabled: boolean }) {
  return enabled ? (
    <RegisteredJoin id={tournamentId} />
  ) : (
    <span className="muted">Online registration is unavailable. Ask the organizer to add you.</span>
  );
}

function RegisteredJoin({ id }: { id: string }) {
  const { isSignedIn } = useAuth();
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  if (!isSignedIn) {
    return (
      <SignInButton mode="modal">
        <button className="button">Sign in to join</button>
      </SignInButton>
    );
  }

  async function join() {
    setBusy(true);
    try {
      const response = await fetch(`/api/tournaments/${id}/register`, { method: "POST" });
      const body = await response.json();
      setMessage(body.error || "Registration submitted.");
      router.refresh();
    } catch {
      setMessage("Request failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button className="button" disabled={busy} onClick={join}>
        Join tournament
      </button>
      {message && (
        <p className="small" role="status">
          {message}
        </p>
      )}
    </>
  );
}

/* ---------- Main view ---------- */

type Props = {
  initial: TournamentData;
  registrationEnabled?: boolean;
  practiceResults?: boolean;
  displayHref?: string;
};

export function TournamentView({
  initial,
  registrationEnabled = false,
  practiceResults = true,
  displayHref,
}: Props) {
  const router = useRouter();
  const viewId = useId();
  useEffect(() => {
    if (initial.demo) return;
    const refresh = () => {
      if (document.visibilityState === "visible" && navigator.onLine) router.refresh();
    };
    const timer = setInterval(refresh, 15000);
    return () => clearInterval(timer);
  }, [initial.demo, router]);
  const [poolNumber, setPoolNumber] = useState(1);
  const pools = eventPools(initial.players, initial.settings);
  const pool = pools.find((p) => p.number === poolNumber) ?? pools[0];
  const players = pool.players;
  const [tab, setTab] = useState<Tab>("pairings");
  const [selectedPlayer, setSelectedPlayer] = useState("");
  // Practice results for the illustrative demo only; never applied to live data.
  const [practice, setPractice] = useState<Record<string, Result>>({});
  const cancelled = initial.status === "cancelled";
  const now = useClock();

  const allMatches =
    initial.demo && practiceResults && !cancelled
      ? initial.matches.map((m) => (m.id in practice ? { ...m, result: practice[m.id] } : m))
      : initial.matches;
  const matches = allMatches.filter((m) => (m.pool ?? 1) === pool.number);

  const snapshot = liveSnapshot(initial.players, allMatches);
  const headline = liveHeadline(snapshot);
  const wall = wallBoards(snapshot);
  const poolLabel = (poolId: number | undefined) =>
    pools.length > 1 ? pools.find((p) => p.number === (poolId ?? 1))?.name : undefined;

  const rows = standings(players, matches);
  const rounds = roundNumbers(matches);
  const completed = matches.filter((m) => m.result).length;
  const allComplete = matches.length > 0 && completed === matches.length;

  const current = players.find((p) => p.id === selectedPlayer);
  const currentId = current?.id ?? "";
  const next = current && !cancelled ? nextOpponent(current.id, matches, players) : null;
  const seat = current && !cancelled ? playerBoard(current.id, snapshot) : null;
  const byeRounds = current
    ? rounds.filter((r) => byesForRound(players, matches, r).some((p) => p.id === current.id))
    : [];
  const Heading = practiceResults ? "h1" : "h2";

  return (
    <section className="event" id="event">
      {cancelled && (
        <div className="notice" role="alert">
          <strong>This event has been cancelled.</strong> Previously recorded results remain
          visible. Do not attend an upcoming pairing without confirmation from the organizer.
        </div>
      )}
      <header className="eventHeading publicEventHeader">
        <div>
          <div className="eventStatus">
            {initial.demo ? "Practice preview: " : ""}
            {STATUS_LABELS[initial.status] ?? initial.status}
          </div>
          <Heading>{initial.name}</Heading>
          <p className="eventFacts">
            {[
              initial.venue,
              initial.startsAt ? new Date(initial.startsAt).toLocaleDateString() : "",
              `${initial.settings.minutes}+${initial.settings.increment} on physical clocks`,
              `${initial.players.length} players`,
              `${snapshot.finishedGames} of ${snapshot.totalGames} results in`,
            ]
              .filter(Boolean)
              .join(", ")}
          </p>
        </div>
        <a className="button secondary noPrint" href={displayHref ?? `/t/${initial.id}/display`}>
          Open venue display
        </a>
      </header>

      {initial.demo && (
        <div className="demoBanner" role="note">
          <strong>Preview only.</strong>{" "}
          {practiceResults
            ? "These players and results are made up. Results you try below stay in this browser session and are not saved."
            : "Read-only public preview of your saved practice event. This is not an official event or a shareable public record."}
        </div>
      )}
      {!cancelled && allComplete && (
        <div className="notice">
          <strong>Pool complete.</strong> Final leading player
          {rows.filter((row) => row.place === 1).length === 1 ? "" : "s"}:{" "}
          {rows
            .filter((row) => row.place === 1)
            .map((row) => row.player.name)
            .join(", ")}
          . Apply the announced tiebreak policy before awarding prizes.
        </div>
      )}

      <RoundRail rounds={snapshot.rounds} />

      <div className="liveLayout">
        <section aria-label="Live boards">
          <div className="liveHead">
            <h2>{cancelled ? "No more games will be played" : headline.title}</h2>
            {!cancelled && <p>{headline.detail}</p>}
          </div>
          {!cancelled && wall.length > 0 && (
            <div className="boardWall">
              {wall.map((board) => (
                <BoardTile
                  key={board.match.id}
                  board={board}
                  now={now}
                  mine={board.match.whiteId === currentId || board.match.blackId === currentId}
                  poolName={poolLabel(board.match.pool)}
                />
              ))}
            </div>
          )}
          {!cancelled && snapshot.currentByes.length > 0 && (
            <p className="wallNote">
              Sitting out this round, no point: {snapshot.currentByes.map((p) => p.name).join(", ")}
            </p>
          )}
        </section>

        <div className="liveSide">
          <div className="finder playerTracker" id="follow-player" tabIndex={-1}>
            <h2>Find my board</h2>
            <select
              value={currentId}
              onChange={(e) => {
                const id = e.target.value;
                setSelectedPlayer(id);
                const assigned = pools.find((p) => p.players.some((player) => player.id === id));
                if (assigned) setPoolNumber(assigned.number);
              }}
              aria-label="Choose player"
            >
              <option value="">Choose your name</option>
              {initial.players.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            {next ? (
              <div className="finderResult">
                <strong>
                  Board {next.match.board} against {next.opponent.name}
                </strong>
                <span>
                  {next.match.whiteId === currentId ? "You play White" : "You play Black"}
                </span>
                <span>
                  {seat?.status === "playing" && seat.match.id === next.match.id
                    ? `Your round ${next.match.round} game is in progress`
                    : `Round ${next.match.round}`}
                </span>
              </div>
            ) : (
              <div className="finderResult">
                <strong>
                  {cancelled
                    ? "Event cancelled"
                    : !current
                      ? "See your opponent, board and color"
                      : !matches.length
                        ? "Pairings not published"
                        : allComplete
                          ? "Tournament complete"
                          : "Your games are complete"}
                </strong>
                {(cancelled || current) && (
                  <p className="small">
                    {cancelled
                      ? "Contact the organizer for event updates."
                      : !matches.length
                        ? "Check back when the organizer publishes the schedule."
                        : "All your scheduled games have a result. Follow the standings for the rest of the pool."}
                  </p>
                )}
              </div>
            )}
            {!cancelled && byeRounds.length > 0 && (
              <p className="byeNote">
                Bye (sits out, no point) in round{byeRounds.length > 1 ? "s" : ""}{" "}
                {byeRounds.join(", ")}.
              </p>
            )}
            {!initial.demo && initial.status === "registration" && (
              <div className="registration">
                <h3>Playing in this tournament?</h3>
                <Registration tournamentId={initial.id} enabled={registrationEnabled} />
              </div>
            )}
            {!initial.demo && initial.status !== "registration" && (
              <p className="small registration">
                {cancelled
                  ? "Registration is closed. Contact the organizer for event updates."
                  : "Registration is closed. Choose your name above to follow your games."}
              </p>
            )}
          </div>

          {!cancelled && snapshot.phase === "playing" && snapshot.upNext.length > 0 && (
            <section className="sideBlock" aria-label="Up next">
              <h2>Up next: round {snapshot.nextRound}</h2>
              <UpNextList boards={snapshot.upNext} mineId={currentId} />
              {snapshot.upNextByes.length > 0 && (
                <p className="byeNote">
                  Sitting out: {snapshot.upNextByes.map((p) => p.name).join(", ")}
                </p>
              )}
            </section>
          )}
        </div>
      </div>

      <div id="pairings" tabIndex={-1}>
        {pools.length > 1 && (
          <div className="filterRow">
            <label>
              View pool{" "}
              <select
                aria-label="View pool"
                value={pool.number}
                onChange={(e) => {
                  setPoolNumber(Number(e.target.value));
                  setSelectedPlayer("");
                }}
              >
                {pools.map((p) => (
                  <option key={p.number} value={p.number}>
                    {p.name} ({p.players.length} players)
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        <div className="tabbar eventTabs" role="tablist" aria-label="Tournament sections">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`${viewId}-tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`${viewId}-tabpanel`}
              tabIndex={tab === t.id ? 0 : -1}
              className={tab === t.id ? "active" : ""}
              onClick={() => setTab(t.id)}
              onKeyDown={(e) => {
                let index = TABS.findIndex((item) => item.id === tab);
                if (e.key === "ArrowRight") index = (index + 1) % TABS.length;
                else if (e.key === "ArrowLeft") index = (index + TABS.length - 1) % TABS.length;
                else if (e.key === "Home") index = 0;
                else if (e.key === "End") index = TABS.length - 1;
                else return;
                e.preventDefault();
                setTab(TABS[index].id);
                const buttons =
                  e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
                    '[role="tab"]',
                  );
                buttons?.[index]?.focus();
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div
          role="tabpanel"
          id={`${viewId}-tabpanel`}
          aria-labelledby={`${viewId}-tab-${tab}`}
          tabIndex={0}
        >
          {tab === "pairings" && (
            <RoundList
              key={pool.number}
              players={players}
              matches={matches}
              renderActions={
                initial.demo && practiceResults && !cancelled
                  ? (m) => (
                      <select
                        className="resultSelect"
                        aria-label={`Practice result for round ${m.round}, board ${m.board}`}
                        value={m.result || ""}
                        onChange={(e) =>
                          setPractice((old) => ({
                            ...old,
                            [m.id]: (e.target.value as Result) || null,
                          }))
                        }
                      >
                        <option value="">Try result</option>
                        <option value="1-0">White wins</option>
                        <option value="0-1">Black wins</option>
                        <option value="1/2-1/2">Draw</option>
                      </select>
                    )
                  : undefined
              }
            />
          )}

          {tab === "standings" && <StandingsTable rows={rows} />}

          {tab === "players" && (
            <div className="tableScroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Player</th>
                    <th scope="col">Seed rating (optional)</th>
                    <th scope="col">Played</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.player.id}>
                      <td>{r.player.name}</td>
                      <td>{r.player.rating ?? "Unrated"}</td>
                      <td>{r.played}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <details className="utilityDetails">
        <summary>Format and event rules</summary>
        <p>
          Each pair within a pool plays once. Win 1, draw ½, loss 0, bye 0. Pools have separate
          standings, and there is no advancement between pools.
        </p>
        {initial.settings.rules && <p>Event notes: {initial.settings.rules}</p>}
      </details>
      {!initial.demo && (
        <p className="tiny muted noPrint">
          The organizer enters results after each game. This page updates every 15 seconds.{" "}
          <button className="smallButton" onClick={() => router.refresh()}>
            Refresh now
          </button>
        </p>
      )}
    </section>
  );
}
