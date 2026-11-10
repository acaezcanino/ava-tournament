"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import {
  generateRoundRobin,
  standings,
  withoutAbandonedGames,
  type Player,
  type RoundMatch,
  type Result,
} from "@/lib/tournament";
import { PlayerChips, StandingsTable, leaveConfirmMessage } from "./shared";
import { ResultEntry } from "./ResultEntry";
import { RoundList } from "./RoundList";

/* ---------- Local-only state, persisted to localStorage when available ---------- */

type DemoState = {
  name: string;
  venue: string;
  players: Player[];
  matches: RoundMatch[];
  published: boolean;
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

/* ---------- Dashboard ---------- */

export function DemoAdminDashboard() {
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
      <div className="eyebrow">DEMO · LOCAL PRACTICE MODE</div>
      <h1>Demo organizer dashboard</h1>
      <p>
        Try the full organizer workflow: register players, generate the round-robin schedule, enter
        results, record moves and watch standings update.
      </p>

      <div className="demoBanner" role="note">
        <strong>PREVIEW · PRACTICE ONLY</strong>
        <p>
          This dashboard runs entirely in your browser as a local practice. Nothing is saved to the
          database, and none of this appears on the public tournament page. Connect Clerk and
          Supabase for official events.
        </p>
      </div>

      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}

      {state ? (
        <DemoTournament state={state} save={save} setNotice={setNotice} reset={reset} />
      ) : (
        <CreateDemoTournament
          onCreate={(name, venue) => {
            save({ name, venue, players: [], matches: [], published: false });
            setNotice("Practice tournament created.");
          }}
        />
      )}

      <div className="card">
        <h3>Going live</h3>
        <p>
          To unlock verified administrator access and permanent results, configure Clerk, Supabase,
          the SQL migration, and <code>ADMIN_CLERK_USER_IDS</code> in your local{" "}
          <code>.env.local</code> and Vercel environment variables. See <code>README.md</code> and{" "}
          <code>docs/DEPLOYMENT.md</code>.
        </p>
      </div>
    </div>
  );
}

function CreateDemoTournament({ onCreate }: { onCreate: (name: string, venue: string) => void }) {
  const [name, setName] = useState("Practice Round Robin");
  const [venue, setVenue] = useState("");

  return (
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onCreate(name.trim(), venue.trim());
      }}
    >
      <h2>Create a practice tournament</h2>
      <div className="formGrid">
        <label>
          Event name
          <input value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label>
          Venue
          <input
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
            placeholder="Venue / room"
          />
        </label>
      </div>
      <div className="row" style={{ marginTop: 16 }}>
        <button type="submit" className="button" disabled={!name.trim()}>
          Create practice tournament
        </button>
      </div>
    </form>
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
  const schedule = useMemo(() => withoutAbandonedGames(players, matches), [players, matches]);
  const rows = useMemo(() => standings(players, schedule), [players, schedule]);
  const openMatches = schedule.filter((m) => !m.result);
  const completed = schedule.length - openMatches.length;

  function addPlayer(name: string, rating: number | null) {
    if (players.length >= MAX_PLAYERS) {
      setNotice(`A round robin supports at most ${MAX_PLAYERS} players.`);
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

  function generate() {
    if (!window.confirm("Generate all round-robin pairings? Registration will be locked.")) return;
    try {
      save({ ...state, matches: generateRoundRobin(players), published: true });
      setNotice("All round-robin pairings generated. Registration is now locked.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not generate pairings.");
    }
  }

  function recordResult(matchId: string, result: Exclude<Result, null>, pgn: string): boolean {
    save({
      ...state,
      matches: matches.map((m) =>
        m.id === matchId ? { ...m, result, pgn: pgn.trim() || null } : m,
      ),
    });
    setNotice("Result saved locally (practice only).");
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
      <div className="card">
        <div className="panelHead">
          <div>
            <h2>{state.name}</h2>
            <p>
              {state.venue ? `${state.venue} · ` : ""}
              {players.length} registered · {published ? "pairings generated" : "registration open"}{" "}
              · practice
            </p>
          </div>
          <button type="button" className="button danger" onClick={reset}>
            Reset demo
          </button>
        </div>

        {published ? (
          <p className="muted">
            Pairings generated. New players cannot be added. If someone has to leave, use Mark as
            left beside their name.
          </p>
        ) : (
          <>
            <AddPlayerForm onAdd={addPlayer} />
            <div className="row" style={{ marginTop: 8 }}>
              <button
                type="button"
                className="button secondary"
                disabled={players.length < 2}
                onClick={generate}
              >
                Generate all round-robin pairings
              </button>
              {players.length < 2 && <span className="tiny muted">Add at least 2 players.</span>}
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
          <h2>Enter match result</h2>
          <p>Enter the outcome of a physical game. Move notation is optional.</p>
          <ResultEntry
            players={players}
            openMatches={openMatches}
            confirmMessage="Save this practice result?"
            submitLabel="Save practice result"
            onSubmit={recordResult}
          />
        </div>
      )}

      {published && openMatches.length === 0 && (
        <div className="card">
          <h2>All games complete</h2>
          <p>
            Every practice game has a result. Review the standings below, or reset the demo to start
            over.
          </p>
        </div>
      )}

      {published && (
        <>
          <div className="card">
            <div className="panelHead">
              <h2>Live standings</h2>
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
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Player's full name"
        />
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
