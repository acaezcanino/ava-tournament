"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { TournamentData } from "@/lib/db";
import { nextSwissRound, type EventSettings, type Player } from "@/lib/tournament";
import { EventSettingsForm } from "./EventSettingsForm";
import { CreateTournament } from "./CreateTournament";
import { PlayerChips, formatSummary, leaveConfirmMessage, timeControlLabel } from "./shared";
import { ResultEntry } from "./ResultEntry";

/** Live organizer console. Every change goes through authenticated server routes. */
export function AdminConsole({ initial }: { initial: TournamentData | null }) {
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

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
      <h1>Organizer dashboard</h1>
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}

      {initial && <TournamentSection initial={initial} busy={busy} request={request} />}

      {(!initial || initial.status === "completed") && <CreateTournament />}
    </div>
  );
}

type SectionProps = {
  busy: boolean;
  request: (url: string, payload?: unknown, method?: string) => Promise<boolean>;
};

function TournamentSection({ initial, busy, request }: SectionProps & { initial: TournamentData }) {
  const [newPlayer, setNewPlayer] = useState("");
  const [newRating, setNewRating] = useState("");
  const openMatches = initial.matches.filter((m) => !m.result);
  const registering = initial.status === "registration";
  const active = initial.status === "active";
  const canDiscard = (registering || active) && initial.matches.every((m) => !m.result);
  const { settings, roundsPublished } = initial;
  const swiss = settings.format === "swiss";
  const nextRound =
    swiss && (registering || active)
      ? nextSwissRound(roundsPublished, initial.matches, settings.swissRounds)
      : null;
  const timeLabel = timeControlLabel(settings);

  function saveSettings(next: EventSettings) {
    request(`/api/admin/tournaments/${initial.id}/settings`, next, "PUT");
  }

  function discard() {
    if (window.confirm(`Discard ${initial.name}? This cannot be undone.`)) {
      request(`/api/admin/tournaments/${initial.id}/discard`);
    }
  }

  function finishEarly() {
    if (window.confirm("End this tournament now? No more rounds can be generated.")) {
      request(`/api/admin/tournaments/${initial.id}/finish`);
    }
  }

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

  function markLeft(player: Player) {
    if (window.confirm(leaveConfirmMessage(player.name))) {
      request(`/api/admin/tournaments/${initial.id}/players/${player.id}/leave`);
    }
  }

  function generate() {
    const message = swiss
      ? `Generate round ${nextRound}? These pairings will be locked once published.`
      : "Publish all round-robin pairings? They will be locked once published.";
    if (window.confirm(message)) {
      request(`/api/admin/tournaments/${initial.id}/generate`);
    }
  }

  return (
    <>
      {registering && (
        <EventSettingsForm
          initial={settings}
          playerCount={initial.players.length}
          busy={busy}
          onSave={saveSettings}
        />
      )}

      <div className="card">
        <div className="panelHead">
          <div>
            <h2>{initial.name}</h2>
            <p>
              {initial.players.length} registered · {initial.status}
            </p>
            <p className="muted">
              {formatSummary(settings, initial.players.length)}
              {timeLabel ? ` · ${timeLabel}` : ""}
            </p>
          </div>
          <div className="row">
            <Link className="smallButton" href={`/t/${initial.id}`}>
              Public view ↗
            </Link>
            {canDiscard && (
              <button type="button" className="smallButton" disabled={busy} onClick={discard}>
                Discard
              </button>
            )}
          </div>
        </div>

        {registering && (
          <>
            <label>
              Add player
              <input value={newPlayer} onChange={(e) => setNewPlayer(e.target.value)} />
            </label>
            <div className="row">
              <button
                type="button"
                className="button"
                disabled={busy || !newPlayer.trim()}
                onClick={addPlayer}
              >
                Add player
              </button>
              <button
                type="button"
                className="button secondary"
                disabled={busy || initial.players.length < 2}
                onClick={generate}
              >
                {swiss ? "Generate round 1" : "Generate all pairings"}
              </button>
            </div>
          </>
        )}

        <PlayerChips
          players={initial.players}
          onRemove={registering ? removePlayer : undefined}
          onLeave={initial.status === "active" ? markLeft : undefined}
        />
      </div>

      {openMatches.length > 0 && (
        <div className="card">
          <h2>Results</h2>
          <ResultEntry
            players={initial.players}
            openMatches={openMatches}
            busy={busy}
            onSubmit={(matchId, result) =>
              request(`/api/admin/matches/${matchId}/result`, { result })
            }
          />
        </div>
      )}

      {active && nextRound !== null && (
        <div className="card">
          <h2>Round {roundsPublished} finished</h2>
          <div className="row">
            <button type="button" className="button" disabled={busy} onClick={generate}>
              Generate round {nextRound}
            </button>
            <button type="button" className="button danger" disabled={busy} onClick={finishEarly}>
              End tournament now
            </button>
          </div>
        </div>
      )}

      {initial.matches.length > 0 && openMatches.length === 0 && nextRound === null && (
        <div className="card">
          <h2>All games complete</h2>
          {initial.status === "completed" && (
            <Link className="button" href="/results">
              See results
            </Link>
          )}
        </div>
      )}
    </>
  );
}
