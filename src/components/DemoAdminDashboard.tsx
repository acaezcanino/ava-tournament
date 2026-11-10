"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  generateRoundRobin,
  standings,
  withoutAbandonedGames,
  DEFAULT_SETTINGS,
  maxSwissRounds,
  nextSwissRound,
  pairSwissRound,
  type EventSettings,
  type SwissRound,
  type TournamentFormat,
  type RoundBye,
  type Player,
  type RoundMatch,
  type Result,
} from "@/lib/tournament";
import { EventSettingsForm } from "./EventSettingsForm";
import { ResultsPodium } from "./ResultsPodium";
import { TournamentSetupForm } from "./TournamentSetupForm";
import {
  PlayerChips,
  StandingsTable,
  formatSummary,
  leaveConfirmMessage,
  timeControlLabel,
} from "./shared";
import { ResultEntry } from "./ResultEntry";
import { RoundList } from "./RoundList";

/* ---------- Local-only state, persisted to localStorage when available ---------- */

type DemoState = {
  name: string;
  venue: string;
  players: Player[];
  matches: RoundMatch[];
  published: boolean;
  settings?: EventSettings;
  byes?: RoundBye[];
};

const STORAGE_KEY = "chess-round-demo-organizer-v1";
const MAX_PLAYERS = 128;

let cache: string | null | undefined; // undefined = not read yet
const listeners = new Set<() => void>();

function readRaw(): string | null {
  if (cache === undefined) {
    try {
      cache = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      cache = null;
    }
  }
  return cache;
}

function writeRaw(value: string | null) {
  cache = value;
  try {
    if (value === null) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // Storage blocked: state still lives in memory for this page view.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function parseState(raw: string | null): DemoState | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as DemoState;
    if (
      typeof value?.name === "string" &&
      Array.isArray(value.players) &&
      Array.isArray(value.matches)
    ) {
      return value;
    }
  } catch {
    // fall through
  }
  return null;
}

function newPlayerId(): string {
  return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

function swissMatches(round: number, paired: SwissRound): RoundMatch[] {
  return paired.pairings.map((p) => ({
    id: `s${round}b${p.board}`,
    round,
    board: p.board,
    whiteId: p.whiteId,
    blackId: p.blackId,
    result: null,
    pgn: null,
  }));
}

/* ---------- Dashboard ---------- */

export function DemoAdminDashboard({ initialFormat }: { initialFormat?: TournamentFormat }) {
  const router = useRouter();
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  // Until the browser state is known (server render / hydration) the raw value is null.
  const state = useMemo(() => parseState(raw), [raw]);
  const [notice, setNotice] = useState("");

  const save = (next: DemoState | null) => writeRaw(next ? JSON.stringify(next) : null);

  function reset() {
    if (window.confirm("Reset the demo? All practice data in this browser will be deleted.")) {
      save(null);
      setNotice("Demo reset.");
    }
  }

  return (
    <div className="adminLayout">
      <h1>Organizer dashboard</h1>

      <div className="demoBanner" role="note">
        <strong>Preview only</strong>
      </div>

      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}

      {state ? (
        <DemoTournament state={state} save={save} setNotice={setNotice} reset={reset} />
      ) : (
        <TournamentSetupForm
          format={initialFormat}
          onCreate={({ name, venue, settings, names }) => {
            const players = names.map((n) => ({ id: newPlayerId(), name: n, rating: null }));
            const paired = settings.format === "swiss" ? pairSwissRound(players, [], []) : null;
            save({
              name,
              venue,
              settings,
              players,
              matches: paired ? swissMatches(1, paired) : generateRoundRobin(players),
              byes: paired?.byeId ? [{ round: 1, playerId: paired.byeId }] : [],
              published: true,
            });
            setNotice("Bracket created.");
            if (initialFormat) router.push("/admin");
          }}
        />
      )}
    </div>
  );
}

type TournamentProps = {
  state: DemoState;
  save: (next: DemoState | null) => void;
  setNotice: (message: string) => void;
  reset: () => void;
};

function DemoTournament({ state, save, setNotice, reset }: TournamentProps) {
  const { players, matches, published } = state;
  const settings = state.settings ?? DEFAULT_SETTINGS;
  const byes = useMemo(() => state.byes ?? [], [state.byes]);
  const swiss = settings.format === "swiss";
  const schedule = useMemo(() => withoutAbandonedGames(players, matches), [players, matches]);
  const rows = useMemo(() => standings(players, schedule, byes), [players, schedule, byes]);
  const openMatches = schedule.filter((m) => !m.result);
  const completed = schedule.length - openMatches.length;
  const roundsPublished = Math.max(0, ...matches.map((m) => m.round), ...byes.map((b) => b.round));
  const nextRound = swiss ? nextSwissRound(roundsPublished, schedule, settings.swissRounds) : null;
  const timeLabel = timeControlLabel(settings);
  const [showResults, setShowResults] = useState(false);

  function addPlayer(name: string, rating: number | null) {
    if (players.length >= MAX_PLAYERS) {
      setNotice(`A tournament supports at most ${MAX_PLAYERS} players.`);
      return;
    }
    save({ ...state, players: [...players, { id: newPlayerId(), name, rating }] });
    setNotice(`Added ${name}.`);
  }

  function removePlayer(id: string) {
    if (published) return;
    save({ ...state, players: players.filter((p) => p.id !== id) });
  }

  function markLeft(player: Player) {
    if (!window.confirm(leaveConfirmMessage(player.name))) return;
    save({
      ...state,
      players: players.map((p) => (p.id === player.id ? { ...p, left: true } : p)),
    });
    setNotice(`${player.name} marked as left.`);
  }

  function saveSettings(next: EventSettings) {
    save({ ...state, settings: next });
    setNotice("Tournament settings saved.");
  }

  function generateSwissRound() {
    if (roundsPublished === 0 && (settings.swissRounds ?? 0) > maxSwissRounds(players.length)) {
      setNotice(
        `${players.length} players can play at most ${maxSwissRounds(players.length)} Swiss rounds.`,
      );
      return;
    }
    if (!window.confirm(`Generate round ${nextRound}? These pairings will be locked.`)) return;
    try {
      const round = roundsPublished + 1;
      const paired = pairSwissRound(players, schedule, byes);
      save({
        ...state,
        matches: [...matches, ...swissMatches(round, paired)],
        byes: paired.byeId ? [...byes, { round, playerId: paired.byeId }] : byes,
        published: true,
      });
      setNotice(`Round ${round} generated.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not generate pairings.");
    }
  }

  function generate() {
    if (swiss) {
      generateSwissRound();
      return;
    }
    if (!window.confirm("Generate all round-robin pairings? Registration will be locked.")) return;
    try {
      save({ ...state, matches: generateRoundRobin(players), published: true });
      setNotice("All round-robin pairings generated. Registration is now locked.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not generate pairings.");
    }
  }

  function recordResult(matchId: string, result: Exclude<Result, null>): boolean {
    save({
      ...state,
      matches: matches.map((m) => (m.id === matchId ? { ...m, result } : m)),
    });
    setNotice("Result saved.");
    return true;
  }

  function clearResult(matchId: string) {
    save({
      ...state,
      matches: matches.map((m) => (m.id === matchId ? { ...m, result: null, pgn: null } : m)),
    });
  }

  return (
    <>
      {!published && (
        <EventSettingsForm initial={settings} playerCount={players.length} onSave={saveSettings} />
      )}

      <div className="card">
        <div className="panelHead">
          <div>
            <h2>{state.name}</h2>
            <p>
              {state.venue ? `${state.venue} · ` : ""}
              {players.length} registered · {published ? "pairings generated" : "registration open"}{" "}
              · practice
            </p>
            <p className="muted">
              {formatSummary(settings, players.length)}
              {timeLabel ? ` · ${timeLabel}` : ""}
            </p>
          </div>
          <button type="button" className="button danger" onClick={reset}>
            Reset demo
          </button>
        </div>

        {!published && (
          <>
            <AddPlayerForm onAdd={addPlayer} />
            <div className="row" style={{ marginTop: 8 }}>
              <button
                type="button"
                className="button secondary"
                disabled={players.length < 2}
                onClick={generate}
              >
                {swiss ? "Generate round 1" : "Generate all round-robin pairings"}
              </button>
            </div>
          </>
        )}

        <PlayerChips
          players={players}
          onRemove={published ? undefined : removePlayer}
          onLeave={published ? markLeft : undefined}
        />
      </div>

      {published && openMatches.length > 0 && (
        <div className="card">
          <h2>Results</h2>
          <ResultEntry players={players} openMatches={openMatches} onSubmit={recordResult} />
        </div>
      )}

      {showResults && (
        <div className="resultsOverlay" role="dialog" aria-modal="true" aria-label="Results">
          <div className="demoBanner">
            <strong>Preview only</strong>
          </div>
          <button
            type="button"
            className="button secondary resultsClose"
            onClick={() => setShowResults(false)}
          >
            Close
          </button>
          <ResultsPodium title={state.name} rows={rows} />
        </div>
      )}

      {published && nextRound !== null && (
        <div className="card">
          <h2>Round {roundsPublished} finished</h2>
          <button type="button" className="button" onClick={generate}>
            Generate round {nextRound}
          </button>
        </div>
      )}

      {published && openMatches.length === 0 && nextRound === null && (
        <div className="card">
          <h2>All games complete</h2>
          <button type="button" className="button" onClick={() => setShowResults(true)}>
            See results
          </button>
        </div>
      )}

      {published && (
        <>
          <div className="card">
            <div className="panelHead">
              <h2>Standings</h2>
              <span>
                {completed}/{schedule.length} results
              </span>
            </div>
            <StandingsTable rows={rows} />
          </div>

          <div className="card">
            <h2>Schedule and results</h2>
            <RoundList
              players={players}
              matches={schedule}
              swissByes={byes}
              renderActions={(m) =>
                m.result ? (
                  <button
                    type="button"
                    className="smallButton"
                    aria-label={`Clear result for round ${m.round}, board ${m.board}`}
                    onClick={() => clearResult(m.id)}
                  >
                    Clear result
                  </button>
                ) : null
              }
            />
          </div>
        </>
      )}
    </>
  );
}

function AddPlayerForm({ onAdd }: { onAdd: (name: string, rating: number | null) => void }) {
  const [name, setName] = useState("");
  const [rating, setRating] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const parsed = rating.trim() === "" ? null : Number(rating);
    onAdd(trimmed, parsed !== null && Number.isFinite(parsed) ? Math.round(parsed) : null);
    setName("");
    setRating("");
  }

  return (
    <form className="row" onSubmit={submit}>
      <label>
        Player name
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label style={{ flexBasis: 140, flexGrow: 0 }}>
        Rating (optional)
        <input
          type="number"
          min="0"
          max="3500"
          inputMode="numeric"
          value={rating}
          onChange={(e) => setRating(e.target.value)}
        />
      </label>
      <button type="submit" className="button" disabled={!name.trim()}>
        Add player
      </button>
    </form>
  );
}
