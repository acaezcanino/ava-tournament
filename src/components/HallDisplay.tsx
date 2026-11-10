import type { TournamentData } from "@/lib/db";
import {
  currentRound,
  standings,
  type Player,
  type Result,
  type RoundMatch,
} from "@/lib/tournament";
import { LeftBadge, RESULT_NAME, byesForRound, nameLookup, roundNumbers } from "./shared";

const RAIL_ROUNDS = 5;
const RAIL_BOARDS = 6;
const STANDINGS_SHOWN = 12;

type Score = { label: string; tone: "win" | "loss" | "draw" };

function boardScores(result: Exclude<Result, null>): [Score, Score] {
  const win: Score = { label: "1", tone: "win" };
  const loss: Score = { label: "0", tone: "loss" };
  const draw: Score = { label: "½", tone: "draw" };
  if (result === "1-0" || result === "forfeit-white") return [win, loss];
  if (result === "0-1" || result === "forfeit-black") return [loss, win];
  return [draw, draw];
}

const pts = (points: number) => `${points.toFixed(1)} pts`;

/** At most RAIL_ROUNDS rounds, keeping the current round near the middle. */
function railWindow(rounds: number[], current: number | null): number[] {
  const index = current === null ? rounds.length - 1 : rounds.indexOf(current);
  const start = Math.max(0, Math.min(index - 2, rounds.length - RAIL_ROUNDS));
  return rounds.slice(start, start + RAIL_ROUNDS);
}

function RoundCard({
  round,
  matches,
  current,
  nameOf,
}: {
  round: number;
  matches: RoundMatch[];
  current: number | null;
  nameOf: (id: string) => string;
}) {
  const isCurrent = round === current;
  const isDone = matches.every((m) => m.result);
  const state = isCurrent ? "isCurrent" : isDone ? "isDone" : "isNext";
  const label = isCurrent ? "In progress" : isDone ? "Completed" : "Upcoming";
  const shown = matches.slice(0, RAIL_BOARDS);

  return (
    <div className={`railCard ${state}`}>
      <div className="railHead">
        <strong>Round {round}</strong>
        <span>{label}</span>
      </div>
      <ul>
        {shown.map((m) => (
          <li key={m.id}>
            <span>
              {nameOf(m.whiteId)} vs {nameOf(m.blackId)}
            </span>
            <b>{m.result ? RESULT_NAME[m.result] : "–"}</b>
          </li>
        ))}
      </ul>
      {matches.length > shown.length && <small>+{matches.length - shown.length} more boards</small>}
    </div>
  );
}

function PlayerLine({
  player,
  side,
  points,
  score,
}: {
  player: Player | undefined;
  side: "white" | "black";
  points: number;
  score: Score | null;
}) {
  return (
    <div className="tilePlayer">
      <span
        className={`disc ${side}`}
        role="img"
        aria-label={side === "white" ? "White pieces" : "Black pieces"}
      />
      <span className="tileName">{player?.name ?? "Unknown"}</span>
      {player?.rating != null && <span className="tileRating">{player.rating}</span>}
      {score ? (
        <span className={`tileScore ${score.tone}`}>{score.label}</span>
      ) : (
        <span className="tilePoints">{pts(points)}</span>
      )}
    </div>
  );
}

function BoardTile({
  match,
  playerById,
  pointsById,
}: {
  match: RoundMatch;
  playerById: Map<string, Player>;
  pointsById: Map<string, number>;
}) {
  const scores = match.result ? boardScores(match.result) : null;
  return (
    <article className={`boardTile ${match.result ? "isFinished" : "isPlaying"}`}>
      <div className="tileNumber">
        <strong>Board {match.board}</strong>
        {match.result && <span>Finished</span>}
      </div>
      <div className="tileBody">
        <PlayerLine
          player={playerById.get(match.whiteId)}
          side="white"
          points={pointsById.get(match.whiteId) ?? 0}
          score={scores && scores[0]}
        />
        <PlayerLine
          player={playerById.get(match.blackId)}
          side="black"
          points={pointsById.get(match.blackId) ?? 0}
          score={scores && scores[1]}
        />
        <div className="tileStatus">
          {match.result ? `Result recorded: ${RESULT_NAME[match.result]}` : "In play"}
        </div>
      </div>
    </article>
  );
}

export function HallDisplay({ tournament }: { tournament: TournamentData }) {
  const { players, matches } = tournament;
  const rounds = roundNumbers(matches);
  const current = currentRound(matches);
  const shownRound = current ?? rounds[rounds.length - 1] ?? null;
  const nextRound = current === null ? undefined : rounds[rounds.indexOf(current) + 1];

  const nameOf = nameLookup(players);
  const playerById = new Map(players.map((p) => [p.id, p]));
  const rows = standings(players, matches);
  const pointsById = new Map(rows.map((r) => [r.player.id, r.points]));
  const inRound = (round: number | undefined | null) => matches.filter((m) => m.round === round);

  const boards = inRound(shownRound);
  const concluded = boards.filter((m) => m.result).length;
  const inPlay = boards.length - concluded;
  const byes = shownRound === null ? [] : byesForRound(players, matches, shownRound);
  const finishedGames = matches.filter((m) => m.result).length;
  const percent = matches.length ? Math.round((finishedGames / matches.length) * 100) : 0;

  let title = "Pairings not published yet";
  if (current !== null) title = `Round ${current} of ${rounds.length}`;
  else if (rounds.length > 0) title = "All rounds finished";

  return (
    <div className="hall">
      {tournament.demo && (
        <div className="demoBanner">
          <strong>Preview only.</strong> This is sample data, not a live tournament.
        </div>
      )}

      <section className="hallSummary">
        <div className="hallTitle">
          <p>
            {tournament.name}
            {tournament.venue ? ` · ${tournament.venue}` : ""} · Round robin
          </p>
          <h1>
            {title}
            {current !== null && (
              <span>
                {inPlay} {inPlay === 1 ? "board" : "boards"} in play · {concluded} concluded
              </span>
            )}
          </h1>
        </div>

        {rounds.length > 0 && (
          <>
            <h2 className="railLabel">Round progress</h2>
            <div className="roundRail">
              {railWindow(rounds, current).map((round) => (
                <RoundCard
                  key={round}
                  round={round}
                  matches={inRound(round)}
                  current={current}
                  nameOf={nameOf}
                />
              ))}
            </div>
          </>
        )}
      </section>

      <div className="hallGrid">
        <section className="hallBoards">
          <h2>{current === null && shownRound !== null ? "Final round" : "Current pairings"}</h2>
          {boards.length === 0 ? (
            <p className="muted">Pairings will appear here when the organizer publishes them.</p>
          ) : (
            boards.map((m) => (
              <BoardTile key={m.id} match={m} playerById={playerById} pointsById={pointsById} />
            ))
          )}
          {byes.length > 0 && (
            <p className="byeNote">
              Bye (sits out, no point): {byes.map((p) => p.name).join(", ")}
            </p>
          )}
        </section>

        <aside className="hallSide">
          <section className="hallCard">
            <h2>Standings</h2>
            <ol className="hallStandings">
              {rows.slice(0, STANDINGS_SHOWN).map((r) => (
                <li key={r.player.id}>
                  <span className={`rank${r.place <= 3 ? ` rank${r.place}` : ""}`}>#{r.place}</span>
                  <span className="standingName">
                    {r.player.name}
                    {r.player.left && <LeftBadge />}
                  </span>
                  <strong>{pts(r.points)}</strong>
                </li>
              ))}
            </ol>
            {rows.length > STANDINGS_SHOWN && (
              <p className="tiny muted">+{rows.length - STANDINGS_SHOWN} more players</p>
            )}
            <p className="tiny muted">
              Ranked by points, then Sonneborn–Berger, then wins (provisional).
            </p>
          </section>

          {nextRound !== undefined && (
            <section className="hallCard">
              <h2>Up next: Round {nextRound}</h2>
              <ul className="upNext">
                {inRound(nextRound).map((m) => (
                  <li key={m.id}>
                    <span className="upNextBoard">Board {m.board}</span>
                    <span>{nameOf(m.whiteId)}</span>
                    <small>vs</small>
                    <span>{nameOf(m.blackId)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>

      <div className="hallFooter">
        <span>Results are entered by the organizer. This screen refreshes every 30 seconds.</span>
        <div className="hallProgress">
          <span>
            {finishedGames} of {matches.length} games finished
          </span>
          <div className="progressTrack" aria-hidden="true">
            <div style={{ width: `${percent}%` }} />
          </div>
        </div>
      </div>
    </div>
  );
}
