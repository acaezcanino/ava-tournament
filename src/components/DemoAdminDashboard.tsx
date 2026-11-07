"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { type Result } from "@/lib/tournament";
import { RoundControl } from "./RoundControl";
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
  startPracticeRound,
  undoPracticeRoundStart,
} from "@/lib/practice-event";
import { PracticeBackup } from "./PracticeBackup";
import { ResultCorrection, AuditHistory } from "./ResultCorrection";
import {
  OrganizerSteps,
  OrganizerStage,
  PublishReview,
  MoreTools,
  SetupRecap,
  duplicateNameMessage,
} from "./OrganizerSteps";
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

  const createTournament = (name: string, venue: string, settings: EventSettings) => {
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
  };

  const tools = (
    <>
      <details
        id="practice-backup"
        tabIndex={-1}
        className="card organizerTools"
        open={storageWarning || Boolean(recovered.error)}
      >
        <summary>Backup and export</summary>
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
      </details>
      <details className="card organizerTools">
        <summary>Previous practice events</summary>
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
      </details>
      {state && (
        <details className="card organizerTools">
          <summary>Reset practice event</summary>
          <p>Download a backup before clearing the current practice event.</p>
          <button type="button" className="button danger" onClick={reset}>
            Reset demo
          </button>
        </details>
      )}
      <details className="card organizerTools noPrint">
        <summary>Going live</summary>
        <p>
          Official events require an approved organizer account and shared storage set up by the
          event owner. Practice data stays in this browser and never changes official results.
        </p>
        <Link href="/start">Read the quick start for organizers and players</Link>
      </details>
    </>
  );

  return (
    <div className="adminLayout">
      <h1>Practice event</h1>

      <div className="demoBanner" role="note">
        <strong>Practice only. This is not a live tournament.</strong>
        <p>
          Local practice only. Nothing is saved to the database or shown on the public tournament
          page.
        </p>
      </div>

      {!state && <OrganizerSteps exists={false} ready={false} published={false} remaining={0} />}

      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
      {storageWarning && (
        <p role="alert">
          Browser storage is unavailable or full. Changes are in memory only; download a backup
          before closing this page. <a href="#practice-backup">Open backup tools</a>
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
        />
      ) : !raw ? (
        <OrganizerStage stage={1} title="Set up event">
          <CreateDemoTournament onCreate={createTournament} />
        </OrganizerStage>
      ) : null}
      <MoreTools>{tools}</MoreTools>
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
};

function DemoTournament({ state, save, setNotice }: TournamentProps) {
  const { players, matches, published } = state;
  const preview = schedulePreview(players, state.settings);
  const [publishing, setPublishing] = useState<string | null>(null);
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [showPublicPreview, setShowPublicPreview] = useState(false);
  const openMatches = matches.filter((m) => !m.result);
  const completed = matches.length - openMatches.length;
  const sampleCount = Math.min(state.settings.capacity, Math.max(8, state.settings.poolCount * 2));
  const publicationSnapshot = JSON.stringify([state.name, state.venue, state.settings, players]);
  const reviewing = publishing === publicationSnapshot && !settingsDirty && !preview.error;
  const poolsText = `${state.settings.poolCount} ${state.settings.poolCount === 1 ? "pool" : "pools"}`;

  function addPlayer(name: string, rating: number | null): boolean {
    if (published || state.cancelled) return false;
    const duplicate = duplicateNameMessage(players, name);
    if (duplicate) {
      setNotice(duplicate);
      return false;
    }
    if (players.length >= state.settings.capacity) {
      setNotice(
        `The event is full (${state.settings.capacity} players). Increase capacity in event settings first.`,
      );
      return false;
    }
    save({ ...state, players: [...players, { id: newPlayerId(), name, rating }] });
    setNotice(`Added ${name}.`);
    return true;
  }

  function removePlayer(id: string) {
    if (published || state.cancelled) return;
    save({ ...state, players: players.filter((p) => p.id !== id) });
  }

  function generate() {
    if (state.cancelled || published || !reviewing) return;
    try {
      save({
        ...state,
        matches: generateEventSchedule(players, state.settings).map((m) => ({ ...m, revision: 0 })),
        published: true,
      });
      setPublishing(null);
      setNotice("All round-robin pairings generated. Registration is now locked.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not generate pairings.");
    }
  }

  function startRound(round: number) {
    try {
      save(startPracticeRound(state, round));
      setNotice(`Round ${round} started.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : `Round ${round} could not be started.`);
    }
  }

  function undoRound(round: number) {
    try {
      save(undoPracticeRoundStart(state, round));
      setNotice(`Start of round ${round} undone.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : `Round ${round} could not be undone.`);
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

  const setupStages = (
    <>
      <OrganizerStage stage={1} title="Set up event">
        {!published && !state.cancelled && (
          <details className="organizerTools" open={players.length === 0}>
            <summary>Edit event settings</summary>
            <EventSettingsForm
              initial={{ name: state.name, venue: state.venue, settings: state.settings }}
              players={players}
              onDirtyChange={(dirty) => {
                setSettingsDirty(dirty);
                if (dirty) setPublishing(null);
              }}
              onSave={({ name, venue, settings }) => {
                save({ ...state, name, venue, settings });
                setNotice("Event settings saved. Review the pool preview before publishing.");
                setPublishing(null);
                return true;
              }}
            />
          </details>
        )}
        {(published || state.cancelled) && <p>Event settings are locked. {state.settings.rules}</p>}
        {settingsDirty && (
          <p role="status">Unsaved event settings. Save event settings before publishing.</p>
        )}
      </OrganizerStage>
      <OrganizerStage stage={2} title="Add players">
        <details className="card organizerTools" open={!published && !state.cancelled}>
          <summary>{`Registered players (${players.length})`}</summary>
          {published || state.cancelled ? (
            <p className="muted">
              {state.cancelled
                ? "This event is closed. Its roster and records are preserved."
                : "Pairings are published. Players cannot be added or removed now."}
            </p>
          ) : (
            <>
              <AddPlayerForm players={players} onAdd={addPlayer} />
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
                    setNotice(
                      "Sample players added. Review the schedule preview before publishing.",
                    );
                  }}
                >
                  Add {sampleCount} sample players
                </button>
              )}
            </>
          )}

          <PlayerChips
            players={players}
            onRemove={published || state.cancelled ? undefined : removePlayer}
          />
          {!published && !state.cancelled && (
            <details className="organizerTools">
              <summary>Edit a registered player</summary>
              <ParticipantEditor
                players={players}
                onSave={(id, name, rating) => {
                  save(editPracticePlayer(state, id, { name, rating }));
                  setNotice("Player details updated for this practice event.");
                  return true;
                }}
              />
            </details>
          )}
        </details>
      </OrganizerStage>
      <OrganizerStage stage={3} title="Publish pairings">
        {!published && !state.cancelled ? (
          <div className="card">
            <p>{`Schedule preview: ${preview.games} games, up to ${preview.rounds} rounds, ${poolsText}.`}</p>
            {preview.error && <p role="status">{preview.error}</p>}
            {settingsDirty && <p role="status">Save event settings before publishing.</p>}
            {!reviewing && (
              <button
                type="button"
                className="button"
                disabled={settingsDirty || Boolean(preview.error)}
                onClick={() => setPublishing(publicationSnapshot)}
              >
                Generate all round-robin pairings
              </button>
            )}
            {reviewing && (
              <PublishReview
                preview={preview}
                poolCount={state.settings.poolCount}
                onConfirm={generate}
                onCancel={() => setPublishing(null)}
              />
            )}
          </div>
        ) : (
          <p>
            {state.cancelled
              ? "Event closed. Existing schedule is preserved."
              : "Schedule published. Roster and event settings are locked."}
          </p>
        )}
      </OrganizerStage>
    </>
  );

  return (
    <>
      <div className="organizerSummary">
        <h2>{state.name}</h2>
        <p>
          {`${state.venue ? `${state.venue}. ` : ""}${players.length} of ${state.settings.capacity} registered, ${poolsText}, ${state.settings.minutes}+${state.settings.increment}. Status: ${practiceStatus(state)}. Practice event.`}
        </p>
      </div>
      <OrganizerSteps
        exists
        ready={!preview.error}
        published={published}
        remaining={openMatches.length}
        cancelled={state.cancelled}
        settingsDirty={settingsDirty}
      />

      {published && !state.cancelled && (
        <OrganizerStage stage={4} title="Run rounds">
          <RoundControl
            players={players}
            matches={matches}
            settings={state.settings}
            onStartRound={startRound}
            onUndoRound={undoRound}
            onRecord={recordResult}
            displayHref="/practice/display"
            draftScope={state.id}
            confirmMessage="Save this practice result?"
            submitLabel="Save practice result"
          />
        </OrganizerStage>
      )}

      {published ? (
        <SetupRecap
          summary={`Setup: ${state.name}, ${players.length} players, ${poolsText}, pairings published.`}
        >
          {setupStages}
        </SetupRecap>
      ) : (
        setupStages
      )}

      {(!published || state.cancelled) && (
        <OrganizerStage stage={4} title="Run rounds">
          <p>
            {state.cancelled
              ? "Event cancelled. Result entry is closed."
              : "Publish the schedule before you start a round."}
          </p>
        </OrganizerStage>
      )}

      <OrganizerStage stage={5} title="Finish and export">
        {published && (
          <>
            <p>{`${completed} of ${matches.length} results saved. ${state.settings.rules || "Standard chess rules."}`}</p>
            <details className="card organizerTools">
              <summary>Standings and schedule</summary>
              <PoolOverview players={players} matches={matches} settings={state.settings} />
            </details>
          </>
        )}
        {published && !state.cancelled && completed > 0 && (
          <details className="card organizerTools">
            <summary>Correct a saved result</summary>
            <ResultCorrection
              players={players}
              matches={matches}
              onCorrect={(match, result, pgn, reason) => {
                save(recordPracticeResult(state, match.id, result, pgn, reason));
                setNotice("Practice correction saved with audit history.");
                return true;
              }}
            />
          </details>
        )}
        <details className="card organizerTools">
          <summary>Result history and event activity</summary>
          {published && <AuditHistory rows={state.audit} matches={matches} />}
          <EventActivity rows={state.activity ?? []} />
          {!state.audit.length && !state.activity?.length && <p>No changes recorded yet.</p>}
        </details>
      </OrganizerStage>

      {state.cancelled && (
        <CancelEvent status="cancelled" reason={state.cancelReason} onCancel={() => false} />
      )}

      <MoreTools title="Event tools">
        {published && !state.cancelled && openMatches.length > 0 && (
          <details className="card organizerTools">
            <summary>Record any game by hand</summary>
            <p>Pick any unfinished game. Move notation is optional.</p>
            <ResultEntry
              players={players}
              openMatches={openMatches}
              confirmMessage="Save this practice result?"
              submitLabel="Save practice result"
              onSubmit={recordResult}
              draftScope={state.id}
            />
          </details>
        )}
        {published && (
          <div className="card organizerTools">
            <button
              type="button"
              className="button secondary"
              aria-expanded={showPublicPreview}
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
          </div>
        )}
        {!state.cancelled && practiceStatus(state) !== "completed" && (
          <details className="card organizerTools">
            <summary>Event controls</summary>
            <CancelEvent
              status={practiceStatus(state)}
              onCancel={(reason) => {
                save(cancelPracticeEvent(state, reason));
                setNotice("Practice event cancelled; its records were preserved.");
                return true;
              }}
            />
          </details>
        )}
      </MoreTools>
    </>
  );
}

function AddPlayerForm({
  players,
  onAdd,
}: {
  players: { name: string }[];
  onAdd: (name: string, rating: number | null) => boolean;
}) {
  const [name, setName] = useState("");
  const [rating, setRating] = useState("");
  const [error, setError] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 100) return;
    const duplicate = duplicateNameMessage(players, trimmed);
    if (duplicate) {
      setError(duplicate);
      return;
    }
    const parsed = rating.trim() === "" ? null : Number(rating);
    if (onAdd(trimmed, parsed !== null && Number.isFinite(parsed) ? Math.round(parsed) : null)) {
      setName("");
      setRating("");
      setError("");
    }
  }

  return (
    <form className="row" onSubmit={submit}>
      <label>
        Player name
        <input
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError("");
          }}
          placeholder="Player's full name"
          required
          minLength={2}
          maxLength={100}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "add-player-error" : undefined}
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
      {error && (
        <p id="add-player-error" role="alert" className="fieldError">
          {error}
        </p>
      )}
    </form>
  );
}
