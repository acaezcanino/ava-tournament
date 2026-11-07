/**
 * What is happening in the room right now, derived only from the published schedule, each
 * game's start time and its result. Pure and display-only: it never changes pairings or scores.
 *
 * Rounds start together across every pool, so one round number describes the whole event.
 */
import type { Player, RoundMatch } from "./tournament";

export type BoardStatus = "waiting" | "playing" | "finished";
export type RoundState = "done" | "live" | "next" | "later";
export type LivePhase = "unpublished" | "ready" | "playing" | "between" | "complete";

export type LiveBoard = {
  match: RoundMatch;
  white: Player | undefined;
  black: Player | undefined;
  status: BoardStatus;
};

export type RoundProgress = {
  round: number;
  total: number;
  finished: number;
  playing: number;
  state: RoundState;
};

export type LiveSnapshot = {
  phase: LivePhase;
  rounds: RoundProgress[];
  /** The round the room is on: the latest round with a game in play, else the next to start. */
  currentRound: number | null;
  /** The only round the organizer may start now; null when every open game has started. */
  nextRound: number | null;
  /** Games being played now, in any round, by round then board. */
  playing: LiveBoard[];
  /** Games already finished in the current round. */
  finished: LiveBoard[];
  /** Games in `nextRound` that have not started. */
  upNext: LiveBoard[];
  /** Players sitting out `nextRound`. */
  upNextByes: Player[];
  /** Players sitting out `currentRound`. */
  currentByes: Player[];
  totalGames: number;
  finishedGames: number;
};

export function boardStatus(match: RoundMatch): BoardStatus {
  if (match.result) return "finished";
  return match.startedAt ? "playing" : "waiting";
}

const byBoard = (a: RoundMatch, b: RoundMatch) => a.round - b.round || a.board - b.board;

function sittingOut(players: Player[], matches: RoundMatch[], round: number | null): Player[] {
  if (round === null) return [];
  const inRound = matches.filter((m) => m.round === round);
  const pools = new Set(inRound.map((m) => m.pool ?? 1));
  const seated = new Set(inRound.flatMap((m) => [m.whiteId, m.blackId]));
  // A pool with fewer rounds has finished, so its players are not "sitting out" this round.
  const inPlayingPool = new Set(
    matches.filter((m) => pools.has(m.pool ?? 1)).flatMap((m) => [m.whiteId, m.blackId]),
  );
  return players.filter((p) => inPlayingPool.has(p.id) && !seated.has(p.id));
}

export function liveSnapshot(players: Player[], matches: RoundMatch[]): LiveSnapshot {
  const lookup = new Map(players.map((p) => [p.id, p]));
  const board = (match: RoundMatch): LiveBoard => ({
    match,
    white: lookup.get(match.whiteId),
    black: lookup.get(match.blackId),
    status: boardStatus(match),
  });
  const sorted = [...matches].sort(byBoard);
  const open = sorted.filter((m) => !m.result);
  const playingMatches = open.filter((m) => m.startedAt);
  const unstarted = open.filter((m) => !m.startedAt);

  const nextRound = unstarted.length ? unstarted[0].round : null;
  const latestPlaying = playingMatches.length
    ? playingMatches[playingMatches.length - 1].round
    : null;
  const currentRound = latestPlaying ?? nextRound;

  const roundNumbers = [...new Set(sorted.map((m) => m.round))];
  const rounds: RoundProgress[] = roundNumbers.map((round) => {
    const games = sorted.filter((m) => m.round === round);
    const finished = games.filter((m) => m.result).length;
    const playing = games.filter((m) => !m.result && m.startedAt).length;
    const state: RoundState =
      finished === games.length
        ? "done"
        : playing > 0
          ? "live"
          : round === nextRound
            ? "next"
            : "later";
    return { round, total: games.length, finished, playing, state };
  });

  const phase: LivePhase = !sorted.length
    ? "unpublished"
    : !open.length
      ? "complete"
      : playingMatches.length
        ? "playing"
        : open.length === sorted.length
          ? "ready"
          : "between";

  return {
    phase,
    rounds,
    currentRound,
    nextRound,
    playing: playingMatches.map(board),
    finished: sorted.filter((m) => m.result && m.round === currentRound).map(board),
    upNext: unstarted.filter((m) => m.round === nextRound).map(board),
    upNextByes: sittingOut(players, sorted, nextRound),
    currentByes: sittingOut(players, sorted, currentRound),
    totalGames: sorted.length,
    finishedGames: sorted.length - open.length,
  };
}

/** The board a player should look for: their game in play, else their next unstarted game. */
export function playerBoard(playerId: string, snapshot: LiveSnapshot): LiveBoard | null {
  const mine = (b: LiveBoard) => b.match.whiteId === playerId || b.match.blackId === playerId;
  return snapshot.playing.find(mine) ?? snapshot.upNext.find(mine) ?? null;
}
