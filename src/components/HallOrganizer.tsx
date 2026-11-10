"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { parsePoints, resultFromPoints } from "@/lib/tournament";
import { leaveConfirmMessage } from "./shared";

/** Posts to an organizer route, then refreshes the display. The server checks permission. */
function useOrganizerAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function run(url: string, payload?: unknown): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload ?? {}),
      });
      const data = await response.json();
      if (response.ok) {
        router.refresh();
        return true;
      }
      window.alert(data.error || `Request failed (${response.status})`);
      return false;
    } catch {
      window.alert("Request failed.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { busy, run };
}

/**
 * Typed points on an unfinished board. Typing one player's points fills in the other's.
 * The result is confirmed on Enter or when focus leaves the board.
 */
export function BoardPointsEntry({
  matchId,
  whiteName,
  blackName,
  white,
  black,
}: {
  matchId: string;
  whiteName: string;
  blackName: string;
  white: ReactNode;
  black: ReactNode;
}) {
  const { busy, run } = useOrganizerAction();
  const [whiteText, setWhiteText] = useState("");
  const [blackText, setBlackText] = useState("");
  // Guards against the blur that follows Enter or the confirmation dialog.
  const committing = useRef(false);

  function type(text: string, setSame: (v: string) => void, setOther: (v: string) => void) {
    setSame(text);
    const points = parsePoints(text);
    if (points !== null) setOther(String(1 - points));
    else if (text.trim() === "") setOther("");
  }

  async function commit() {
    if (committing.current || busy) return;
    const whitePoints = parsePoints(whiteText);
    const blackPoints = parsePoints(blackText);
    if (whitePoints === null || blackPoints === null) return;
    const result = resultFromPoints(whitePoints, blackPoints);
    if (!result) return;

    committing.current = true;
    const summary = `${whiteName} ${whitePoints} – ${blackPoints} ${blackName}`;
    const saved =
      window.confirm(`Confirm result? ${summary}`) &&
      (await run(`/api/admin/matches/${matchId}/result`, { result }));
    if (!saved) {
      setWhiteText("");
      setBlackText("");
    }
    committing.current = false;
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") commit();
  }

  const invalid = (text: string) => text.trim() !== "" && parsePoints(text) === null;

  return (
    <div
      className="tileEntry"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) commit();
      }}
    >
      <div className="tilePlayer">
        {white}
        <input
          className="tilePointsInput"
          inputMode="decimal"
          placeholder="–"
          aria-label={`${whiteName} points`}
          aria-invalid={invalid(whiteText)}
          disabled={busy}
          value={whiteText}
          onChange={(e) => type(e.target.value, setWhiteText, setBlackText)}
          onKeyDown={onKeyDown}
        />
      </div>
      <div className="tilePlayer">
        {black}
        <input
          className="tilePointsInput"
          inputMode="decimal"
          placeholder="–"
          aria-label={`${blackName} points`}
          aria-invalid={invalid(blackText)}
          disabled={busy}
          value={blackText}
          onChange={(e) => type(e.target.value, setBlackText, setWhiteText)}
          onKeyDown={onKeyDown}
        />
      </div>
    </div>
  );
}

/** Tournament-level actions shown to the organizer above the rounds. */
export function OrganizerBar({
  tournamentId,
  name,
  generateLabel,
  canFinish,
  canDiscard,
}: {
  tournamentId: string;
  name: string;
  generateLabel: string | null;
  canFinish: boolean;
  canDiscard: boolean;
}) {
  const { busy, run } = useOrganizerAction();
  const base = `/api/admin/tournaments/${tournamentId}`;

  if (!generateLabel && !canFinish && !canDiscard) return null;

  return (
    <div className="hallOrganizer">
      {generateLabel && (
        <button
          type="button"
          className="button"
          disabled={busy}
          onClick={() => {
            if (window.confirm(`${generateLabel}? These pairings will be locked.`)) {
              run(`${base}/generate`);
            }
          }}
        >
          {generateLabel}
        </button>
      )}
      {canFinish && (
        <button
          type="button"
          className="button secondary"
          disabled={busy}
          onClick={() => {
            if (window.confirm("End this tournament now? No more rounds can be generated.")) {
              run(`${base}/finish`);
            }
          }}
        >
          End tournament
        </button>
      )}
      {canDiscard && (
        <button
          type="button"
          className="button secondary"
          disabled={busy}
          onClick={() => {
            if (window.confirm(`Discard ${name}? This cannot be undone.`)) run(`${base}/discard`);
          }}
        >
          Discard
        </button>
      )}
    </div>
  );
}

const MENU_WIDTH = 170;
const MENU_HEIGHT = 56;

/** A player's name with a right-click menu. Also opens from the keyboard's menu key. */
export function PlayerMenu({
  tournamentId,
  playerId,
  name,
  children,
}: {
  tournamentId: string;
  playerId: string;
  name: string;
  children: ReactNode;
}) {
  const { busy, run } = useOrganizerAction();
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!position) return;
    const close = () => setPosition(null);
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("click", close);
    document.addEventListener("scroll", close, true);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("scroll", close, true);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [position]);

  return (
    <>
      <span
        className="playerMenuTarget"
        tabIndex={0}
        onContextMenu={(event) => {
          event.preventDefault();
          setPosition({
            x: Math.min(event.clientX, window.innerWidth - MENU_WIDTH),
            y: Math.min(event.clientY, window.innerHeight - MENU_HEIGHT),
          });
        }}
      >
        {children}
      </span>
      {position && (
        <div className="playerMenu" role="menu" style={{ left: position.x, top: position.y }}>
          <button
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => {
              if (window.confirm(leaveConfirmMessage(name))) {
                run(`/api/admin/tournaments/${tournamentId}/players/${playerId}/leave`);
              }
            }}
          >
            Mark as left
          </button>
        </div>
      )}
    </>
  );
}
