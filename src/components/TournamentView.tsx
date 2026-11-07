"use client";

import { useEffect, useId, useState } from "react";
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
  const viewId=useId();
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

  const matches = (
    initial.demo && practiceResults && !cancelled
      ? initial.matches.map((m) => (m.id in practice ? { ...m, result: practice[m.id] } : m))
      : initial.matches
  ).filter((m) => (m.pool ?? 1) === pool.number);

  const rows = standings(players, matches);
  const rounds = roundNumbers(matches);
  const completed = matches.filter((m) => m.result).length;
  const allComplete = matches.length > 0 && completed === matches.length;

  const current = players.find((p) => p.id === selectedPlayer);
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
      <div className="eventHeading publicEventHeader">
        <div>
          <div className="eventStatus">{initial.demo?"Practice preview · ":""}{({registration:"Registration open",active:"In progress",completed:"Completed",cancelled:"Cancelled",demo:"Illustrative event"} as Record<string,string>)[initial.status]??initial.status}</div>
          <h2>{initial.name}</h2>
          <p>
            {initial.venue}
            {initial.startsAt ? ` · ${new Date(initial.startsAt).toLocaleDateString()}` : ""}
          </p>
        </div>
        <div className="stats eventMetrics">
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

      <div className="eventUtilityBar">
        <span>{initial.settings.minutes}+{initial.settings.increment} · Physical clocks</span>
        <span>{initial.players.length}/{initial.settings.capacity} places · Round robin</span>
        {pools.length>1&&<label>View pool<select aria-label="View pool" value={pool.number} onChange={e=>{setPoolNumber(Number(e.target.value));setSelectedPlayer("");}}>{pools.map(p=><option key={p.number} value={p.number}>{p.name} ({p.players.length} players)</option>)}</select></label>}
        <details className="utilityDetails"><summary>Format and event rules</summary><p>Each pair within a pool plays once. Win 1 · draw ½ · loss 0 · rest 0. Pools have separate standings; there is no advancement between pools.</p>{initial.settings.rules&&<p>Event notes: {initial.settings.rules}</p>}</details>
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

      <div className="split eventMainGrid">
        <div className="panel playerTracker" id="follow-player" tabIndex={-1}>
          <div className="panelHead">
            <h3>Follow a player</h3>
            <span className="sectionLabel">YOUR NEXT BOARD</span>
          </div>
          <select
            value={currentId}
            onChange={(e) => {const id=e.target.value;setSelectedPlayer(id);const assigned=pools.find(p=>p.players.some(player=>player.id===id));if(assigned)setPoolNumber(assigned.number);}}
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
                  : !current
                    ? "Find your next pairing"
                    : !matches.length
                      ? "Pairings not published"
                      : allComplete
                        ? "Tournament complete"
                        : "Your games are complete"}
              </strong>
              <p className="small">{cancelled?"Contact the organizer for event updates.":!current?"Select your name to see your opponent, board and color.":!matches.length?"Check back when the organizer publishes the schedule.":"All your scheduled games have a result. Follow the standings for the rest of the pool."}</p>
            </div>
          )}
          {!cancelled && byeRounds.length > 0 && (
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
              <p className="small">{cancelled?"Registration is closed. Contact the organizer for event updates.":"Registration is closed. Choose your name above to follow your games."}</p>
            )}
          </div>
        </div>

        <div className="panel mainPanel" id="pairings" tabIndex={-1}>
          <div className="tabbar eventTabs" role="tablist" aria-label="Tournament sections">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`${viewId}-tab-${t.id}`}
                aria-selected={tab === t.id}
                aria-controls={`${viewId}-tabpanel`}
                tabIndex={tab===t.id?0:-1}
                className={tab === t.id ? "active" : ""}
                onClick={() => setTab(t.id)}
                onKeyDown={e=>{let index=TABS.findIndex(item=>item.id===tab);if(e.key==="ArrowRight")index=(index+1)%TABS.length;else if(e.key==="ArrowLeft")index=(index+TABS.length-1)%TABS.length;else if(e.key==="Home")index=0;else if(e.key==="End")index=TABS.length-1;else return;e.preventDefault();setTab(TABS[index].id);const buttons=e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]');buttons?.[index]?.focus();}}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div role="tabpanel" id={`${viewId}-tabpanel`} aria-labelledby={`${viewId}-tab-${tab}`} tabIndex={0}>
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
      </div>
    </section>
  );
}
