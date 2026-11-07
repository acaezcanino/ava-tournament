"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { type Result } from "@/lib/tournament";
import { PlayerChips } from "./shared";
import { ResultEntry } from "./ResultEntry";
import { EventSettingsForm } from "./EventSettingsForm";
import { PoolOverview } from "./PoolOverview";
import { TournamentView } from "./TournamentView";
import { defaultEventSettings, schedulePreview, type EventSettings } from "@/lib/event-settings";
import { generateEventSchedule } from "@/lib/event-schedule";
import { validateResultPgn } from "@/lib/results";
import {
  recoverPracticeEvent,
  recordPracticeResult,
  type PracticeEvent,
  editPracticePlayer,
  cancelPracticeEvent,
  practiceStatus,
} from "@/lib/practice-event";
import { PracticeBackup } from "./PracticeBackup";
import { ResultCorrection, AuditHistory } from "./ResultCorrection";
import { OrganizerSteps } from "./OrganizerSteps";
import { ParticipantEditor } from "./ParticipantEditor";
import { CancelEvent, EventActivity } from "./EventLifecycle";
import { PracticeHistory } from "./PracticeHistory";

/* ---------- Local-only state, persisted to localStorage when available ---------- */

type DemoState = PracticeEvent;

const STORAGE_KEY = "chess-round-demo-organizer-v1";

let cache: string | null | undefined; // undefined = not read yet
let memoryOnly = false;
const listeners = new Set<() => void>();

function readRaw(): string | null {
  if (!memoryOnly) {
    try {
      cache = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      memoryOnly = true;
    }
  }
  return cache ?? null;
}

function writeRaw(value: string | null) {
  cache = value;
  let persisted = true;
  try {
    if (value === null) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    persisted = false;
  }
  memoryOnly = !persisted;
  listeners.forEach((listener) => listener());
  return persisted;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const changed = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      cache = event.newValue;
      listeners.forEach((fn) => fn());
    }
  };
  window.addEventListener("storage", changed);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", changed);
  };
}

function newPlayerId(): string {
  return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/* ---------- Dashboard ---------- */

export function DemoAdminDashboard() {
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  // Until the browser state is known (server render / hydration) the raw value is null.
  const recovered = useMemo(() => {
    if (!raw) return { event: null, error: "" };
    try {
      return { event: recoverPracticeEvent(raw), error: "" };
    } catch {
      return {
        event: null,
        error:
          "The stored practice event could not be validated. It has not been overwritten. Restore a backup or reset it explicitly.",
      };
    }
  }, [raw]);
  const state = recovered.event;
  const [notice, setNotice] = useState("");
  const [storageWarning, setStorageWarning] = useState(false),
    [resetPending, setResetPending] = useState(false),
    [previous, setPrevious] = useState<PracticeEvent | null>(null);
  const [restoreVersion, setRestoreVersion] = useState(0);

  const save = (next: DemoState | null) => {
    setStorageWarning(!writeRaw(next ? JSON.stringify(next) : null));
  };

  function reset() {
    setResetPending(true);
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

      <OrganizerSteps
        exists={Boolean(state)}
        ready={Boolean(state && !schedulePreview(state.players, state.settings).error)}
        published={state?.published ?? false}
        remaining={state?.matches.filter((m) => !m.result).length ?? 0}
        cancelled={state?.cancelled ?? false}
      />

      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
      {storageWarning && (
        <p role="alert">
          Browser storage is unavailable or full. Changes are in memory only; download a backup
          before closing this page.
        </p>
      )}
      {recovered.error && (
        <div role="alert">
          <p>{recovered.error}</p>
          <button className="button" onClick={reset}>
            Reset invalid practice event
          </button>
        </div>
      )}
      {resetPending && (
        <div className="notice noPrint" role="alert">
          <p>Reset this practice event? Download a backup first. Official data is unaffected.</p>
          <button
            className="button danger"
            onClick={() => {
              save(null);
              setResetPending(false);
              setNotice("Practice event reset.");
            }}
          >
            Confirm reset practice event
          </button>{" "}
          <button className="button secondary" onClick={() => setResetPending(false)}>
            Cancel reset
          </button>
        </div>
      )}
      {previous && (
        <button
          className="button secondary noPrint"
          onClick={() => {
            save(previous);
            setRestoreVersion((value) => value + 1);
            setPrevious(null);
            setNotice("Previous practice event restored.");
          }}
        >
          Undo backup restore
        </button>
      )}

      {state ? (
        <DemoTournament
          key={`${state.id}:${restoreVersion}`}
          state={state}
          save={save}
          setNotice={setNotice}
          reset={reset}
        />
      ) : !raw ? (
        <CreateDemoTournament
          onCreate={(name, venue, settings) => {
            save({
              id: crypto.randomUUID(),
              name,
              venue,
              settings,
              players: [],
              matches: [],
              published: false,
              audit: [],
            });
            setNotice("Practice tournament created.");
          }}
        />
      ) : null}

      <PracticeBackup
        event={state}
        rawBackup={recovered.error ? (raw ?? undefined) : undefined}
        onRestore={(next) => {
          setPrevious(state);
          save(next);
          setRestoreVersion((value) => value + 1);
          setNotice("Practice backup restored. Official data was not changed.");
        }}
      />
      <PracticeHistory
        event={state}
        onStartNew={() => {
          save(null);
          setPrevious(null);
          setNotice("Previous event saved to local history. Set up your next practice event.");
        }}
        onRestore={(next) => {
          setPrevious(state);
          save(next);
          setRestoreVersion((v) => v + 1);
          setNotice("Archived practice event restored.");
        }}
      />
      <div className="card noPrint">
        <h3>Going live</h3>
        <p>
          Official events require an approved organizer account and shared storage set up by the
          event owner. Practice data stays in this browser and never changes official results.
        </p>
        <Link href="/start">Read the quick start for organizers and players</Link>
      </div>
    </div>
  );
}

function CreateDemoTournament({
  onCreate,
}: {
  onCreate: (name: string, venue: string, settings: EventSettings) => void;
}) {
  return (
    <EventSettingsForm
      initial={{ name: "Practice Round Robin", venue: "", settings: defaultEventSettings() }}
      players={[]}
      onSave={({ name, venue, settings }) => {
        onCreate(name, venue, settings);
        return true;
      }}
    />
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
  const preview = schedulePreview(players, state.settings);
  const [publishing, setPublishing] = useState(false);
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [showPublicPreview, setShowPublicPreview] = useState(false);
  const openMatches = matches.filter((m) => !m.result);
  const completed = matches.length - openMatches.length;
  const sampleCount = Math.min(state.settings.capacity, Math.max(8, state.settings.poolCount * 2));

  function addPlayer(name: string, rating: number | null) {
    if (published || state.cancelled) return;
    if (players.length >= state.settings.capacity) {
      setNotice(
        `The event is full (${state.settings.capacity} players). Increase capacity in event settings first.`,
      );
      return;
    }
    save({ ...state, players: [...players, { id: newPlayerId(), name, rating }] });
    setNotice(`Added ${name}.`);
  }

  function removePlayer(id: string) {
    if (published || state.cancelled) return;
    save({ ...state, players: players.filter((p) => p.id !== id) });
  }

  function generate() {
    if (state.cancelled) return;
    try {
      save({
        ...state,
        matches: generateEventSchedule(players, state.settings).map((m) => ({ ...m, revision: 0 })),
        published: true,
      });
      setPublishing(false);
      setNotice("All round-robin pairings generated. Registration is now locked.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not generate pairings.");
    }
  }

  function recordResult(matchId: string, result: Exclude<Result, null>, pgn: string): boolean {
    try {
      validateResultPgn(result, pgn);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Invalid PGN.");
      return false;
    }
    save(recordPracticeResult(state, matchId, result, pgn));
    setNotice("Result saved locally (practice only).");
    return true;
  }

  return (
    <>
      {!published && !state.cancelled && (
        <EventSettingsForm
          initial={{ name: state.name, venue: state.venue, settings: state.settings }}
          players={players}
          onDirtyChange={(dirty) => {
            setSettingsDirty(dirty);
            if (dirty) setPublishing(false);
          }}
          onSave={({ name, venue, settings }) => {
            save({ ...state, name, venue, settings });
            setNotice("Event settings saved. Review the pool preview before publishing.");
            setPublishing(false);
            return true;
          }}
        />
      )}
      <div className="card">
        <div className="panelHead">
          <div>
            <h2>{state.name}</h2>
            <p>
              {state.venue ? `${state.venue} · ` : ""}
              {players.length}/{state.settings.capacity} registered · {state.settings.poolCount}{" "}
              pool(s) · {state.settings.minutes}+{state.settings.increment} ·{" "}
              {state.cancelled
                ? "cancelled"
                : published
                  ? "pairings generated"
                  : "registration open"}{" "}
              · practice
            </p>
          </div>
          <button type="button" className="button danger" onClick={reset}>
            Reset demo
          </button>
        </div>

        {published || state.cancelled ? (
          <p className="muted">
            {state.cancelled
              ? "This event is closed. Its roster and records are preserved."
              : "Pairings generated. Players cannot be added or removed after the schedule is published."}
          </p>
        ) : (
          <>
            <AddPlayerForm onAdd={addPlayer} />
            {players.length === 0 && (
              <button
                className="button secondary"
                disabled={settingsDirty}
                onClick={() => {
                  save({
                    ...state,
                    players: Array.from({ length: sampleCount }, (_, i) => ({
                      id: newPlayerId(),
                      name: `Sample Player ${i + 1}`,
                      rating: null,
                    })),
                  });
                  setNotice("Sample players added. Review the schedule preview before publishing.");
                }}
              >
                Add {sampleCount} sample players
              </button>
            )}
            <div className="row" style={{ marginTop: 8 }}>
              <button
                type="button"
                className="button secondary"
                disabled={settingsDirty || Boolean(preview.error)}
                onClick={() => setPublishing(true)}
              >
                Generate all round-robin pairings
              </button>
              {players.length < 2 && <span className="tiny muted">Add at least 2 players.</span>}
            </div>
            {preview.error && <p className="small">{preview.error}</p>}
            {settingsDirty && <p role="status">Save event settings before publishing.</p>}
            {publishing && (
              <div className="notice" role="alert">
                <p>
                  Publish {preview.games} games across {state.settings.poolCount} pool(s)? Player
                  assignments and event settings will be locked.
                </p>
                <button className="button" onClick={generate}>
                  Confirm publish schedule
                </button>{" "}
                <button className="button secondary" onClick={() => setPublishing(false)}>
                  Cancel
                </button>
              </div>
            )}
          </>
        )}

        <PlayerChips
          players={players}
          onRemove={published || state.cancelled ? undefined : removePlayer}
        />
      </div>
      {!published && !state.cancelled && (
        <ParticipantEditor
          players={players}
          onSave={(id, name, rating) => {
            save(editPracticePlayer(state, id, { name, rating }));
            setNotice("Player details updated for this practice event.");
            return true;
          }}
        />
      )}
      <CancelEvent
        status={practiceStatus(state)}
        reason={state.cancelReason}
        onCancel={(reason) => {
          save(cancelPracticeEvent(state, reason));
          setNotice("Practice event cancelled; its records were preserved.");
          return true;
        }}
      />
      <EventActivity rows={state.activity ?? []} />

      {published && !state.cancelled && openMatches.length > 0 && (
        <div className="card">
          <h2>Enter match result</h2>
          <p>Enter the outcome of a physical game. Move notation is optional.</p>
          <ResultEntry
            players={players}
            openMatches={openMatches}
            confirmMessage="Save this practice result?"
            submitLabel="Save practice result"
            onSubmit={recordResult}
            draftScope={state.id}
          />
        </div>
      )}
      {published && !state.cancelled && (
        <>
          <ResultCorrection
            players={players}
            matches={matches}
            onCorrect={(match, result, pgn, reason) => {
              save(recordPracticeResult(state, match.id, result, pgn, reason));
              setNotice("Practice correction saved with audit history.");
              return true;
            }}
          />
        </>
      )}
      {published && <AuditHistory rows={state.audit} matches={matches} />}

      {published && !state.cancelled && openMatches.length === 0 && (
        <div className="card">
          <h2>All games complete</h2>
          <p>
            Every practice game has a result. Review the standings below, export a backup, then use
            Start another practice event to keep this record in local history.
          </p>
        </div>
      )}

      {published && (
        <>
          <button
            className="button secondary"
            onClick={() => setShowPublicPreview((value) => !value)}
          >
            {showPublicPreview ? "Hide public preview" : "Preview public page"}
          </button>
          {showPublicPreview && (
            <TournamentView
              practiceResults={false}
              initial={{
                id: "local-practice",
                name: state.name,
                venue: state.venue,
                startsAt: null,
                status: state.cancelled ? "cancelled" : "demo",
                players,
                matches,
                settings: state.settings,
                demo: true,
              }}
            />
          )}
          <p>
            {completed}/{matches.length} results · {state.settings.rules || "Standard chess rules"}
          </p>
          <PoolOverview players={players} matches={matches} settings={state.settings} />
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
    if (trimmed.length < 2 || trimmed.length > 100) return;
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
          required
          minLength={2}
          maxLength={100}
        />
      </label>
      <label style={{ flexBasis: 140, flexGrow: 0 }}>
        Rating (optional)
        <input
          type="number"
          min="0"
          max="4000"
          inputMode="numeric"
          value={rating}
          onChange={(e) => setRating(e.target.value)}
        />
      </label>
      <button type="submit" className="button" disabled={name.trim().length < 2}>
        Add player
      </button>
    </form>
  );
}
