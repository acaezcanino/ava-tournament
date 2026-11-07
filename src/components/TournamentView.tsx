"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SignInButton, useAuth } from "@clerk/nextjs";
import type { TournamentData } from "@/lib/db";
import { standings, nextOpponent, type Result } from "@/lib/tournament";
import { RoundList } from "./RoundList";
import { StandingsTable, byesForRound, roundNumbers } from "./shared";
import { eventPools } from "@/lib/event-settings";

type Tab = "pairings" | "standings" | "players";

const TABS: { id: Tab; label: string }[] = [
  { id: "pairings", label: "Pairings" },
  { id: "standings", label: "Standings" },
  { id: "players", label: "Players" },
];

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

type Props = { initial: TournamentData; registrationEnabled?: boolean; practiceResults?: boolean };

export function TournamentView({
  initial,
  registrationEnabled = false,
  practiceResults = true,
}: Props) {
  const router = useRouter();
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
  const [selectedPlayer, setSelectedPlayer] = useState(players[0]?.id || "");
  // Practice results for the illustrative demo only; never applied to live data.
  const [practice, setPractice] = useState<Record<string, Result>>({});
  const cancelled = initial.status === "cancelled";

  const matches = (
    initial.demo && practiceResults && !cancelled
      ? initial.matches.map((m) => (m.id in practice ? { ...m, result: practice[m.id] } : m))
      : initial.matches
  ).filter((m) => (m.pool ?? 1) === pool.number);

  const rows = standings(players, matches);
  const rounds = roundNumbers(matches);
  const completed = matches.filter((m) => m.result).length;
  const allComplete = matches.length > 0 && completed === matches.length;

  const current = players.find((p) => p.id === selectedPlayer) ?? players[0];
  const currentId = current?.id ?? "";
  const next = current && !cancelled ? nextOpponent(current.id, matches, players) : null;
  const byeRounds = current
    ? rounds.filter((r) => byesForRound(players, matches, r).some((p) => p.id === current.id))
    : [];

  return (
    <section className="event" id="event">
      {cancelled && (
        <div className="notice" role="alert">
          <strong>This event has been cancelled.</strong> Previously recorded results remain
          visible. Do not attend an upcoming pairing without confirmation from the organizer.
        </div>
      )}
      <div className="notice">
        <strong>
          {initial.settings.minutes}+{initial.settings.increment} time control ·{" "}
          {initial.players.length}/{initial.settings.capacity} registered · {pools.length} pool(s)
        </strong>
        <p>Standard chess scoring: win 1 · draw ½ · loss 0 · rest 0.</p>
        {initial.settings.rules && <p>Event notes: {initial.settings.rules}</p>}
        {pools.length > 1 && (
          <label>
            View pool
            <select
              aria-label="View pool"
              value={pool.number}
              onChange={(e) => setPoolNumber(Number(e.target.value))}
            >
              {pools.map((p) => (
                <option key={p.number} value={p.number}>
                  {p.name} ({p.players.length} players)
                </option>
              ))}
            </select>
          </label>
        )}
        {pools.length > 1 && (
          <p>
            Standings and opponents below are for {pool.name}. Each pool has its own final ranking.
          </p>
        )}
      </div>
      <div className="eventHeading">
        <div>
          <div className="eyebrow">
            {initial.demo
              ? "ILLUSTRATIVE DATA · NOT A LIVE EVENT"
              : `TOURNAMENT · ${initial.status.toUpperCase()}`}
          </div>
          <h2>{initial.name}</h2>
          <p>
            {initial.venue}
            {initial.startsAt ? ` · ${new Date(initial.startsAt).toLocaleDateString()}` : ""}
          </p>
        </div>
        <div className="stats">
          <div>
            <strong>{players.length}</strong>
            <span>Players</span>
          </div>
          <div>
            <strong>{rounds.length}</strong>
            <span>Rounds</span>
          </div>
          <div>
            <strong>
              {completed}/{matches.length}
            </strong>
            <span>Results</span>
          </div>
        </div>
      </div>

      {initial.demo ? (
        <div className="notice">
          <strong>Preview only:</strong>{" "}
          {practiceResults
            ? "Practice with results below. Changes stay in this browser session and are not saved to the database."
            : "Read-only public preview of your saved practice event. This is not an official event or a shareable public record."}
        </div>
      ) : (
        <div className="notice">
          Public results are entered by the organizer after over-the-board play. This page checks
          for updates every 15 seconds while visible and online.{" "}
          <button className="smallButton" onClick={() => router.refresh()}>
            Refresh results now
          </button>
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

      <div className="split">
        <div className="panel">
          <div className="panelHead">
            <h3>Follow a player</h3>
            <span>Next pairing</span>
          </div>
          <select
            value={currentId}
            onChange={(e) => setSelectedPlayer(e.target.value)}
            aria-label="Choose player"
          >
            {players.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          {next ? (
            <div className="nextMatch">
              <small>
                ROUND {next.match.round} · BOARD {next.match.board}
              </small>
              <strong>
                {current?.name} <em>vs</em> {next.opponent.name}
              </strong>
              <span>{next.match.whiteId === currentId ? "You play White" : "You play Black"}</span>
            </div>
          ) : (
            <div className="nextMatch">
              <strong>
                {cancelled
                  ? "Event cancelled"
                  : allComplete
                    ? "Tournament complete"
                    : "No scheduled match"}
              </strong>
            </div>
          )}
          {byeRounds.length > 0 && (
            <p className="byeNote">
              Bye (sits out, no point) in round{byeRounds.length > 1 ? "s" : ""}{" "}
              {byeRounds.join(", ")}.
            </p>
          )}

          <div className="registration">
            <h4>Playing in this tournament?</h4>
            {initial.demo ? (
              <p className="small">This is a practice event. Registration is not open.</p>
            ) : initial.status === "registration" ? (
              <Registration tournamentId={initial.id} enabled={registrationEnabled} />
            ) : (
              <p className="small">Registration is closed. Follow your scheduled games above.</p>
            )}
          </div>
        </div>

        <div className="panel mainPanel">
          <div className="tabbar" role="tablist" aria-label="Tournament sections">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`tab-${t.id}`}
                aria-selected={tab === t.id}
                aria-controls="tabpanel"
                className={tab === t.id ? "active" : ""}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div role="tabpanel" id="tabpanel" aria-labelledby={`tab-${tab}`}>
            {tab === "pairings" && (
              <RoundList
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
      </div>
    </section>
  );
}
