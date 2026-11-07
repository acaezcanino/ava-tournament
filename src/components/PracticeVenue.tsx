"use client";

import { useMemo, useSyncExternalStore } from "react";
import { recoverPracticeEvent, practiceStatus } from "@/lib/practice-event";
import { VenueBoard } from "./VenueDisplay";

const STORAGE_KEY = "chess-round-demo-organizer-v1";
/** Server render and hydration cannot see browser storage yet. */
const LOADING = "loading";

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
}

function read(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Reads the practice event from this browser and follows the organizer tab as it changes. */
export function PracticeVenue() {
  const raw = useSyncExternalStore(subscribe, read, () => LOADING);
  const event = useMemo(() => {
    if (!raw || raw === LOADING) return null;
    try {
      return recoverPracticeEvent(raw);
    } catch {
      return null;
    }
  }, [raw]);

  if (raw === LOADING) return <div className="venue" />;

  if (!event) {
    return (
      <div className="venue">
        <div className="venueMessage">
          <h2>No practice event in this browser</h2>
          <p>
            Create one in <a href="/practice">the practice workspace</a>, then open this display
            again.
          </p>
        </div>
      </div>
    );
  }

  return (
    <VenueBoard
      preview
      exitHref="/practice"
      event={{
        name: event.name,
        status: practiceStatus(event),
        players: event.players,
        matches: event.matches,
        settings: event.settings,
      }}
    />
  );
}
