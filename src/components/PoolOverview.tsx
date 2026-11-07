"use client";
import type { ReactNode } from "react";
import type { Player, RoundMatch } from "@/lib/tournament";
import { standings } from "@/lib/tournament";
import { eventPools, type EventSettings } from "@/lib/event-settings";
import { StandingsTable } from "./shared";
import { RoundList } from "./RoundList";

export function PoolOverview({
  players,
  matches,
  settings,
  renderActions,
}: {
  players: Player[];
  matches: RoundMatch[];
  settings: EventSettings;
  renderActions?: (match: RoundMatch) => ReactNode;
}) {
  return (
    <>
      {eventPools(players, settings).map((pool) => {
        const games = matches.filter((m) => (m.pool ?? 1) === pool.number);
        return (
          <section className="card" key={pool.number} aria-label={pool.name}>
            <h2>{pool.name}</h2>
            <p>
              {pool.players.length} players · {games.filter((m) => m.result).length}/{games.length}{" "}
              results
            </p>
            <StandingsTable rows={standings(pool.players, games)} />
            <RoundList players={pool.players} matches={games} renderActions={renderActions} />
          </section>
        );
      })}
    </>
  );
}
