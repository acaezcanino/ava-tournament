"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { TournamentData } from "@/lib/db";
import { PlayerChips } from "./shared";
import { ResultEntry } from "./ResultEntry";
import { EventSettingsForm } from "./EventSettingsForm";
import { PoolOverview } from "./PoolOverview";
import { ResultCorrection, AuditHistory, type AuditRow } from "./ResultCorrection";
import { EventDownloads } from "./EventDownloads";
import { OrganizerSteps } from "./OrganizerSteps";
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

  return (
    <div className="adminLayout">
      <div className="eyebrow">PRIVATE · ORGANIZER CONTROLS</div>
      <h1>Organizer dashboard</h1>
      <p>
        Set up the tournament, add players, publish the full schedule, and manually enter official
        results after every game.
      </p>
      <OrganizerSteps
        exists={Boolean(initial) && !creating}
        ready={Boolean(initial && !schedulePreview(initial.players, initial.settings).error)}
        published={Boolean(initial && initial.status !== "registration")}
        remaining={initial?.matches.filter((m) => !m.result).length ?? 0}
        cancelled={!creating && initial?.status === "cancelled"}
      />
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
      {initial && !creating && (
        <>
          <AuditHistory rows={audit} matches={initial.matches} />
          <EventActivity rows={activity} />
        </>
      )}
      {initial && !creating && (
        <section className="card noPrint">
          <h2>Export event</h2>
          <EventDownloads event={initial} />
        </section>
      )}

      {initial && !creating && ["completed", "cancelled"].includes(initial.status) && (
        <button className="button" onClick={() => setCreating(true)}>
          Create next event
        </button>
      )}
      {creating && (
        <button className="button secondary" onClick={() => setCreating(false)}>
          Back to previous event
        </button>
      )}
      {initial && !creating ? (
        <TournamentSection key={initial.id} initial={initial} busy={busy} request={request} />
      ) : (
        <CreateTournament busy={busy} request={request} />
      )}

      <div className="card">
        <h3>Organizer guidance</h3>
        <p>
          Confirm participant names before publishing. Record results from the physical game sheets,
          use a reason when correcting a result, and keep an event backup.
        </p>
      </div>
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

function TournamentSection({ initial, busy, request }: SectionProps & { initial: TournamentData }) {
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [newPlayer, setNewPlayer] = useState("");
  const [newRating, setNewRating] = useState("");
  const openMatches = initial.matches.filter((m) => !m.result);
  const registering = initial.status === "registration";
  const preview = schedulePreview(initial.players, initial.settings);
  const cancelled = initial.status === "cancelled";

  async function addPlayer() {
    const parsed = newRating.trim() === "" ? null : Number(newRating);
    const rating = parsed !== null && Number.isFinite(parsed) ? Math.round(parsed) : undefined;
    const ok = await request(`/api/admin/tournaments/${initial.id}/players`, {
      name: newPlayer,
      rating,
    });
    if (ok) {
      setNewPlayer("");
      setNewRating("");
    }
  }

  function removePlayer(playerId: string) {
    if (window.confirm("Remove this player from the tournament?")) {
      request(`/api/admin/tournaments/${initial.id}/players/${playerId}`, undefined, "DELETE");
    }
  }

  function generate() {
    if (window.confirm("Publish all round-robin pairings? They will be locked once published.")) {
      request(`/api/admin/tournaments/${initial.id}/generate`);
    }
  }

  return (
    <>
      {registering && (
        <EventSettingsForm
          key={JSON.stringify([initial.name, initial.venue, initial.settings])}
          initial={initial}
          players={initial.players}
          busy={busy}
          onDirtyChange={setSettingsDirty}
          onSave={(details) =>
            request(`/api/admin/tournaments/${initial.id}/settings`, details, "PATCH")
          }
        />
      )}
      <div className="card">
        <div className="panelHead">
          <div>
            <h2>{initial.name}</h2>
            <p>
              {initial.players.length} registered · {initial.status}
            </p>
          </div>
          <Link className="smallButton" href={`/t/${initial.id}`}>
            Public view ↗
          </Link>
        </div>

        {registering ? (
          <>
            <label>
              Add in-person participant
              <input
                value={newPlayer}
                placeholder="Player's full name"
                onChange={(e) => setNewPlayer(e.target.value)}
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
              <button
                type="button"
                className="button secondary"
                disabled={busy || settingsDirty || Boolean(preview.error)}
                onClick={generate}
              >
                Generate all pairings
              </button>
            </div>
          </>
        ) : (
          <p className="muted">
            {cancelled
              ? "This event is closed. Its roster and records are preserved."
              : "Pairings published. New players cannot be added during active play."}
          </p>
        )}

        <PlayerChips players={initial.players} onRemove={registering ? removePlayer : undefined} />
        {preview.error && registering && <p>{preview.error}</p>}
        {settingsDirty && registering && <p>Save event settings before publishing.</p>}
      </div>
      {registering && (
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
      )}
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

      {!cancelled && openMatches.length > 0 && (
        <div className="card">
          <h2>Enter match result</h2>
          <p>Use the game sheet to enter results. Move notation is optional but recommended.</p>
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
        </div>
      )}
      {!registering && !cancelled && (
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
      )}

      {!cancelled && initial.matches.length > 0 && openMatches.length === 0 && (
        <div className="card">
          <h2>All games complete</h2>
          <p>
            The public standings now reflect all finalized matches. Review the tie-break rules
            before declaring an official champion.
          </p>
        </div>
      )}
      {!registering && (
        <PoolOverview
          players={initial.players}
          matches={initial.matches}
          settings={initial.settings}
        />
      )}
    </>
  );
}
