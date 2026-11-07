"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { TournamentData } from "@/lib/db";
import { PlayerChips } from "./shared";
import { ResultEntry } from "./ResultEntry";
import { EventSettingsForm } from "./EventSettingsForm";
import { PoolOverview } from "./PoolOverview";
import { ResultCorrection, AuditHistory, type AuditRow } from "./ResultCorrection";
import { EventDownloads } from "./EventDownloads";
import {
  OrganizerSteps,
  OrganizerStage,
  PublishReview,
  MoreTools,
  SetupRecap,
  duplicateNameMessage,
} from "./OrganizerSteps";
import { RoundControl } from "./RoundControl";
import { ParticipantEditor } from "./ParticipantEditor";
import { CancelEvent, EventActivity, type ActivityRow } from "./EventLifecycle";
import { defaultEventSettings, schedulePreview } from "@/lib/event-settings";

/** Live organizer console. Every change goes through authenticated server routes. */
export function AdminConsole({
  initial,
  audit = [],
  activity = [],
}: {
  initial: TournamentData | null;
  audit?: AuditRow[];
  activity?: ActivityRow[];
}) {
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);

  async function request(url: string, payload?: unknown, method = "POST"): Promise<boolean> {
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: method === "DELETE" ? undefined : JSON.stringify(payload || {}),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
      setNotice(data.message || "Saved successfully.");
      if (url === "/api/admin/tournaments") setCreating(false);
      router.refresh();
      return true;
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Request failed.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  const guidance = (
    <details className="card organizerTools">
      <summary>Organizer guidance</summary>
      <p>
        Confirm participant names before publishing. Record results from the physical game sheets,
        use a reason when correcting a result, and keep an event backup.
      </p>
    </details>
  );

  return (
    <div className="adminLayout">
      <h1>Organizer dashboard</h1>
      <p>Set up, publish and record results from your physical games.</p>
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
      {creating && (
        <button className="button secondary" onClick={() => setCreating(false)}>
          Back to previous event
        </button>
      )}
      {initial && !creating ? (
        <TournamentSection
          key={initial.id}
          initial={initial}
          busy={busy}
          request={request}
          audit={audit}
          activity={activity}
          onNext={() => setCreating(true)}
          tools={guidance}
        />
      ) : (
        <>
          <OrganizerSteps exists={false} ready={false} published={false} remaining={0} />
          <OrganizerStage stage={1} title="Set up event">
            <CreateTournament busy={busy} request={request} />
          </OrganizerStage>
        </>
      )}

      {!initial || creating ? <MoreTools>{guidance}</MoreTools> : null}
    </div>
  );
}

type SectionProps = {
  busy: boolean;
  request: (url: string, payload?: unknown, method?: string) => Promise<boolean>;
};

function CreateTournament({ busy, request }: SectionProps) {
  return (
    <EventSettingsForm
      initial={{ name: "Chess Club Round Robin", venue: "", settings: defaultEventSettings() }}
      players={[]}
      busy={busy}
      onSave={(details) =>
        request("/api/admin/tournaments", { ...details, capacity: details.settings.capacity })
      }
    />
  );
}

function TournamentSection({
  initial,
  busy,
  request,
  audit,
  activity,
  onNext,
  tools,
}: SectionProps & {
  initial: TournamentData;
  audit: AuditRow[];
  activity: ActivityRow[];
  onNext: () => void;
  tools: ReactNode;
}) {
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [publishing, setPublishing] = useState<string | null>(null);
  const [newPlayer, setNewPlayer] = useState("");
  const [newRating, setNewRating] = useState("");
  const [nameError, setNameError] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);
  const openMatches = initial.matches.filter((m) => !m.result);
  const registering = initial.status === "registration";
  const preview = schedulePreview(initial.players, initial.settings);
  const cancelled = initial.status === "cancelled";
  const published = !registering;
  const completed = initial.matches.length - openMatches.length;
  const poolsText = `${initial.settings.poolCount} ${initial.settings.poolCount === 1 ? "pool" : "pools"}`;
  const publicationSnapshot = JSON.stringify([
    initial.name,
    initial.venue,
    initial.settings,
    initial.players,
  ]);
  const reviewing = publishing === publicationSnapshot && !settingsDirty && !preview.error;
  const removingPlayer = initial.players.find((p) => p.id === removing);

  async function addPlayer() {
    const duplicate = duplicateNameMessage(initial.players, newPlayer);
    if (duplicate) {
      setNameError(duplicate);
      return;
    }
    const parsed = newRating.trim() === "" ? null : Number(newRating);
    const rating = parsed !== null && Number.isFinite(parsed) ? Math.round(parsed) : undefined;
    const ok = await request(`/api/admin/tournaments/${initial.id}/players`, {
      name: newPlayer.trim(),
      rating,
    });
    if (ok) {
      setNewPlayer("");
      setNewRating("");
      setNameError("");
    }
  }

  async function removePlayer() {
    if (!removing) return;
    if (
      await request(`/api/admin/tournaments/${initial.id}/players/${removing}`, undefined, "DELETE")
    ) {
      setRemoving(null);
    }
  }

  async function generate() {
    if (busy || !registering || !reviewing) return;
    if (await request(`/api/admin/tournaments/${initial.id}/generate`)) setPublishing(null);
  }

  const setupStages = (
    <>
      <OrganizerStage stage={1} title="Set up event">
        {registering && (
          <details className="organizerTools" open={initial.players.length === 0}>
            <summary>Edit event settings</summary>
            <EventSettingsForm
              key={JSON.stringify([initial.name, initial.venue, initial.settings])}
              initial={initial}
              players={initial.players}
              busy={busy}
              onDirtyChange={(dirty) => {
                setSettingsDirty(dirty);
                if (dirty) setPublishing(null);
              }}
              onSave={(details) =>
                request(`/api/admin/tournaments/${initial.id}/settings`, details, "PATCH")
              }
            />
          </details>
        )}
        {!registering && (
          <p>{`Settings are locked. ${initial.venue || "No venue specified"}, ${initial.settings.minutes}+${initial.settings.increment}, ${poolsText}. ${initial.settings.rules}`}</p>
        )}
        {settingsDirty && (
          <p role="status">Unsaved event settings. Save event settings before publishing.</p>
        )}
      </OrganizerStage>

      <OrganizerStage stage={2} title="Add players">
        <details className="card organizerTools" open={registering}>
          <summary>{`Registered players (${initial.players.length})`}</summary>
          {registering ? (
            <>
              <label>
                Add in-person participant
                <input
                  value={newPlayer}
                  placeholder="Player's full name"
                  aria-invalid={nameError ? true : undefined}
                  aria-describedby={nameError ? "add-player-error" : undefined}
                  onChange={(e) => {
                    setNewPlayer(e.target.value);
                    setNameError("");
                  }}
                />
              </label>
              <label>
                Seed rating (optional)
                <input
                  type="number"
                  min={0}
                  max={4000}
                  step={1}
                  value={newRating}
                  onChange={(e) => setNewRating(e.target.value)}
                />
              </label>
              {nameError && (
                <p id="add-player-error" role="alert" className="fieldError">
                  {nameError}
                </p>
              )}
              <div className="row">
                <button
                  type="button"
                  className="button"
                  disabled={
                    busy || !newPlayer.trim() || initial.players.length >= initial.settings.capacity
                  }
                  onClick={addPlayer}
                >
                  Add player
                </button>
              </div>
            </>
          ) : (
            <p className="muted">
              {cancelled
                ? "This event is closed. Its roster and records are preserved."
                : "Pairings are published. New players cannot be added during active play."}
            </p>
          )}

          {removingPlayer && (
            <div className="notice" role="alert">
              <p>{`Remove ${removingPlayer.name} from the tournament?`}</p>
              <button
                type="button"
                className="button danger"
                disabled={busy}
                onClick={removePlayer}
              >
                Remove player
              </button>{" "}
              <button
                type="button"
                className="button secondary"
                disabled={busy}
                onClick={() => setRemoving(null)}
              >
                Keep player
              </button>
            </div>
          )}
          <PlayerChips players={initial.players} onRemove={registering ? setRemoving : undefined} />
          {registering && (
            <details className="organizerTools">
              <summary>Edit a registered player</summary>
              <ParticipantEditor
                players={initial.players}
                busy={busy}
                onSave={(playerId, name, rating) =>
                  request(
                    `/api/admin/tournaments/${initial.id}/players/${playerId}`,
                    { name, rating },
                    "PATCH",
                  )
                }
              />
            </details>
          )}
        </details>
      </OrganizerStage>

      <OrganizerStage stage={3} title="Publish pairings">
        {registering ? (
          <div className="card">
            <p>{`Schedule preview: ${preview.games} games, up to ${preview.rounds} rounds, ${poolsText}.`}</p>
            {preview.error && <p role="status">{preview.error}</p>}
            {settingsDirty && <p role="status">Save event settings before publishing.</p>}
            {!reviewing && (
              <button
                type="button"
                className="button"
                disabled={busy || settingsDirty || Boolean(preview.error)}
                onClick={() => setPublishing(publicationSnapshot)}
              >
                Generate all pairings
              </button>
            )}
            {reviewing && (
              <PublishReview
                preview={preview}
                poolCount={initial.settings.poolCount}
                busy={busy}
                onConfirm={generate}
                onCancel={() => setPublishing(null)}
              />
            )}
          </div>
        ) : (
          <p>
            {cancelled
              ? "Event closed. Existing schedule is preserved."
              : "Schedule published. Roster and event settings are locked."}
          </p>
        )}
      </OrganizerStage>
    </>
  );

  return (
    <>
      <div className="panelHead organizerSummary">
        <div>
          <h2>{initial.name}</h2>
          <p>{`${initial.players.length} registered. Status: ${initial.status}.`}</p>
        </div>
        {!published && (
          <Link className="smallButton" href={`/t/${initial.id}`}>
            Open public page
          </Link>
        )}
      </div>
      <OrganizerSteps
        exists
        ready={!preview.error}
        published={published}
        remaining={openMatches.length}
        cancelled={cancelled}
        settingsDirty={settingsDirty}
      />

      {published && !cancelled && (
        <OrganizerStage stage={4} title="Run rounds">
          <RoundControl
            players={initial.players}
            matches={initial.matches}
            settings={initial.settings}
            busy={busy}
            onStartRound={(round) =>
              request(`/api/admin/tournaments/${initial.id}/rounds/${round}/start`)
            }
            onUndoRound={(round) =>
              request(
                `/api/admin/tournaments/${initial.id}/rounds/${round}/start`,
                undefined,
                "DELETE",
              )
            }
            onRecord={(matchId, result, pgn) =>
              request(`/api/admin/matches/${matchId}/result`, { result, pgn })
            }
            displayHref={`/t/${initial.id}/display`}
            publicHref={`/t/${initial.id}`}
            draftScope={initial.id}
            confirmMessage="Record this official result?"
          />
        </OrganizerStage>
      )}

      {published ? (
        <SetupRecap
          summary={`Setup: ${initial.name}, ${initial.players.length} players, ${poolsText}, pairings published.`}
        >
          {setupStages}
        </SetupRecap>
      ) : (
        setupStages
      )}

      {(!published || cancelled) && (
        <OrganizerStage stage={4} title="Run rounds">
          <p>
            {cancelled
              ? "Event cancelled. Result entry is closed."
              : "Publish the schedule before you start a round."}
          </p>
        </OrganizerStage>
      )}

      <OrganizerStage stage={5} title="Finish and export">
        {published && (
          <>
            <p>{`${completed} of ${initial.matches.length} results saved.`}</p>
            <details className="card organizerTools">
              <summary>Standings and schedule</summary>
              <PoolOverview
                players={initial.players}
                matches={initial.matches}
                settings={initial.settings}
              />
            </details>
          </>
        )}
        {published && !cancelled && initial.matches.some((m) => m.result) && (
          <details className="card organizerTools">
            <summary>Correct a saved result</summary>
            <ResultCorrection
              players={initial.players}
              matches={initial.matches}
              busy={busy}
              onCorrect={(match, result, pgn, reason) =>
                request(
                  `/api/admin/matches/${match.id}/result`,
                  { result, pgn, reason, expectedRevision: match.revision ?? 1 },
                  "PATCH",
                )
              }
            />
          </details>
        )}
        <details className="card organizerTools">
          <summary>Result history and event activity</summary>
          <AuditHistory rows={audit} matches={initial.matches} />
          <EventActivity rows={activity} />
          {!audit.length && !activity.length && <p>No changes recorded yet.</p>}
        </details>
        <details className="card organizerTools">
          <summary>Export event</summary>
          <EventDownloads event={initial} />
        </details>
        {["completed", "cancelled"].includes(initial.status) && (
          <button className="button" onClick={onNext}>
            Create next event
          </button>
        )}
      </OrganizerStage>

      {cancelled && (
        <CancelEvent status={initial.status} busy={busy} onCancel={async () => false} />
      )}

      <MoreTools>
        {published && !cancelled && openMatches.length > 0 && (
          <details className="card organizerTools">
            <summary>Record any game by hand</summary>
            <p>Pick any unfinished game. Move notation is optional but recommended.</p>
            <ResultEntry
              players={initial.players}
              openMatches={openMatches}
              busy={busy}
              confirmMessage="Record this official result?"
              draftScope={initial.id}
              onSubmit={(matchId, result, pgn) =>
                request(`/api/admin/matches/${matchId}/result`, { result, pgn })
              }
            />
          </details>
        )}
        {!cancelled && ["registration", "active"].includes(initial.status) && (
          <details className="card organizerTools">
            <summary>Event controls</summary>
            <CancelEvent
              status={initial.status}
              busy={busy}
              onCancel={(reason) =>
                request(`/api/admin/tournaments/${initial.id}/cancel`, {
                  reason,
                  expectedStatus: initial.status,
                })
              }
            />
          </details>
        )}
        {tools}
      </MoreTools>
    </>
  );
}
