"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SignInButton, useAuth } from "@clerk/nextjs";
import type { TournamentData } from "@/lib/db";
import { standings, nextOpponent, plannedRounds, type Result } from "@/lib/tournament";
import { RoundList } from "./RoundList";
import {
  LeftBadge,
  StandingsTable,
  byesForRound,
  formatSummary,
  roundNumbers,
  timeControlLabel,
} from "./shared";

export type Tab = "pairings" | "standings" | "players";

const TABS: { id: Tab; label: string }[] = [
  { id: "pairings", label: "Pairings" },
  { id: "standings", label: "Standings" },
  { id: "players", label: "Players" },
];

/* ---------- Registration (Clerk hooks only run when auth is configured) ---------- */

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

type Props = { initial: TournamentData; initialTab?: Tab; registrationEnabled?: boolean };

export function TournamentView({
  initial,
  initialTab = "pairings",
  registrationEnabled = false,
}: Props) {
  const { players } = initial;
  const [tab, setTab] = useState<Tab>(initialTab);
  const [selectedPlayer, setSelectedPlayer] = useState(players[0]?.id || "");
  // Practice results for the illustrative demo only; never applied to live data.
  const [practice, setPractice] = useState<Record<string, Result>>({});

  const matches = useMemo(
    () =>
      initial.demo
        ? initial.matches.map((m) => (m.id in practice ? { ...m, result: practice[m.id] } : m))
        : initial.matches,
    [initial.demo, initial.matches, practice],
  );

  const { settings, byes, roundsPublished } = initial;
  const rows = useMemo(() => standings(players, matches, byes), [players, matches, byes]);
  const totalRounds = plannedRounds(settings, players.length);
  const moreRoundsToCome = settings.format === "swiss" && roundsPublished < totalRounds;
  const timeLabel = timeControlLabel(settings);
  const rounds = roundNumbers(matches);
  const completed = matches.filter((m) => m.result).length;
  const allComplete = matches.length > 0 && completed === matches.length && !moreRoundsToCome;

  const current = players.find((p) => p.id === selectedPlayer);
  const next = current ? nextOpponent(current.id, matches, players) : null;
  const byeRounds = current
    ? rounds.filter((r) => byesForRound(players, matches, r, byes).some((p) => p.id === current.id))
    : [];
  const pointByeRounds = byes.filter((b) => b.playerId === current?.id).map((b) => b.round);

  return (
    <section className="event">
      <div className="eventHeading">
        <div>
          <h2>{initial.name}</h2>
          <p>
            {initial.venue}
            {initial.startsAt ? ` · ${new Date(initial.startsAt).toLocaleDateString()}` : ""}
          </p>
          <p>
            {formatSummary(settings, players.length)}
            {timeLabel ? ` · ${timeLabel}` : ""}
          </p>
          {initial.status === "completed" && (
            <Link className="button seeResults" href="/results">
              See results
            </Link>
          )}
        </div>
        <div className="stats">
          <div>
            <strong>{players.length}</strong>
            <span>Players</span>
          </div>
          <div>
            <strong>{totalRounds}</strong>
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

      {initial.demo && (
        <div className="demoBanner">
          <strong>Preview only</strong>
        </div>
      )}

      <div className="split">
        <div className="panel">
          <div className="panelHead">
            <h3>Find a player</h3>
          </div>
          <select
            value={selectedPlayer}
            onChange={(e) => setSelectedPlayer(e.target.value)}
            aria-label="Choose player"
          >
            {players.map((p) => (
              <option key={p.id} value={p.id}>
                {p.left ? `${p.name} (left)` : p.name}
              </option>
            ))}
          </select>

          {next ? (
            <div className="nextMatch">
              <small>
                Round {next.match.round} · Board {next.match.board}
              </small>
              <strong>
                {current?.name} <em>vs</em> {next.opponent.name}
              </strong>
              <span>
                {next.match.whiteId === selectedPlayer ? "You play White" : "You play Black"}
              </span>
            </div>
          ) : (
            <div className="nextMatch">
              <strong>
                {current?.left
                  ? "Left the tournament"
                  : allComplete
                    ? "Tournament complete"
                    : moreRoundsToCome
                      ? "Next round not paired yet"
                      : "No scheduled match"}
              </strong>
            </div>
          )}
          {pointByeRounds.length > 0 && (
            <p className="byeNote">Bye (1 point) in round {pointByeRounds.join(", ")}.</p>
          )}
          {byeRounds.length > 0 && (
            <p className="byeNote">
              Bye in round{byeRounds.length > 1 ? "s" : ""} {byeRounds.join(", ")}.
            </p>
          )}

          {!initial.demo && registrationEnabled && initial.status === "registration" && (
            <div className="registration">
              <RegisteredJoin id={initial.id} />
            </div>
          )}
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
                swissByes={byes}
                renderActions={
                  initial.demo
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
                        <td>
                          {r.player.name}
                          {r.player.left && <LeftBadge />}
                        </td>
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
