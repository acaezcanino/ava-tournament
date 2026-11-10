"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { TournamentData } from "@/lib/db";
import type { Player } from "@/lib/tournament";
import { PlayerChips, leaveConfirmMessage } from "./shared";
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
      <div className="eyebrow">PRIVATE · ORGANIZER CONTROLS</div>
      <h1>Organizer dashboard</h1>
      <p>
        Set up the tournament, add players, publish the full schedule, and manually enter official
        results after every game.
      </p>
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}

      {initial ? (
        <TournamentSection initial={initial} busy={busy} request={request} />
      ) : (
        <CreateTournament busy={busy} request={request} />
      )}

      <div className="card">
        <h3>Organizer guidance</h3>
        <p>
          Always use a feature branch and PR for code changes. Confirm participant identities and
          results from the physical game sheets. Do not use browser mock data for official
          standings.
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
  const [name, setName] = useState("Chess Club Round Robin");
  const [venue, setVenue] = useState("");
  const [capacity, setCapacity] = useState(16);

  return (
    <div className="card">
      <h2>Create first tournament</h2>
      <div className="formGrid">
        <label>
          Event name
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Venue
          <input
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
            placeholder="Venue / room"
          />
        </label>
        <label>
          Maximum players
          <input
            type="number"
            min="2"
            max="128"
            value={capacity}
            onChange={(e) => setCapacity(Number(e.target.value))}
          />
        </label>
      </div>
      <div className="row" style={{ marginTop: 16 }}>
        <button
          type="button"
          className="button"
          disabled={busy}
          onClick={() => request("/api/admin/tournaments", { name, venue, capacity })}
        >
          Create tournament
        </button>
      </div>
    </div>
  );
}

function TournamentSection({ initial, busy, request }: SectionProps & { initial: TournamentData }) {
  const [newPlayer, setNewPlayer] = useState("");
  const [newRating, setNewRating] = useState("");
  const openMatches = initial.matches.filter((m) => !m.result);
  const registering = initial.status === "registration";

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
    if (window.confirm("Publish all round-robin pairings? They will be locked once published.")) {
      request(`/api/admin/tournaments/${initial.id}/generate`);
    }
  }

  return (
    <>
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
                Generate all pairings
              </button>
            </div>
          </>
        ) : (
          <p className="muted">
            Pairings published. New players cannot be added during active play. If someone has to
            leave, use Mark as left beside their name.
          </p>
        )}

        <PlayerChips
          players={initial.players}
          onRemove={registering ? removePlayer : undefined}
          onLeave={initial.status === "active" ? markLeft : undefined}
        />
      </div>

      {openMatches.length > 0 && (
        <div className="card">
          <h2>Enter match result</h2>
          <p>Use the game sheet to enter results. Move notation is optional but recommended.</p>
          <ResultEntry
            players={initial.players}
            openMatches={openMatches}
            busy={busy}
            confirmMessage="Finalize this result? It cannot be edited in the starter without an explicit correction workflow."
            onSubmit={(matchId, result, pgn) =>
              request(`/api/admin/matches/${matchId}/result`, { result, pgn })
            }
          />
        </div>
      )}

      {initial.matches.length > 0 && openMatches.length === 0 && (
        <div className="card">
          <h2>All games complete</h2>
          <p>
            The public standings now reflect all finalized matches. Review the tie-break rules
            before declaring an official champion.
          </p>
        </div>
      )}
    </>
  );
}
