import Link from "next/link";
import type { TournamentData } from "@/lib/db";
import { BoardPointsEntry, CorrectableBoard, OrganizerBar, PlayerMenu } from "./HallOrganizer";
import {
  currentRound,
  nextSwissRound,
  plannedRounds,
  pointsByRound,
  standings,
  type Player,
  type Result,
  type RoundMatch,
} from "@/lib/tournament";
import {
  LeftBadge,
  RESULT_NAME,
  byesForRound,
  formatSummary,
  nameLookup,
  roundNumbers,
  swissByesForRound,
  timeControlLabel,
} from "./shared";

const RAIL_ROUNDS = 5;
const RAIL_BOARDS = 6;
const STANDINGS_SHOWN = 24;
const SCORE_COLUMNS = 10;

const cellPoints = (points: number | undefined) =>
  points === undefined ? "" : points === 0.5 ? "½" : String(points);

type Score = { label: string; tone: "win" | "loss" | "draw" };

function boardScores(result: Exclude<Result, null>): [Score, Score] {
  const win: Score = { label: "1", tone: "win" };
  const loss: Score = { label: "0", tone: "loss" };
  const draw: Score = { label: "½", tone: "draw" };
  if (result === "1-0" || result === "forfeit-white") return [win, loss];
  if (result === "0-1" || result === "forfeit-black") return [loss, win];
  return [draw, draw];
}

const OUTCOME: Record<Exclude<Result, null>, string> = {
  "1-0": "White wins",
  "0-1": "Black wins",
  "1/2-1/2": "Draw",
  "forfeit-white": "White wins by forfeit",
  "forfeit-black": "Black wins by forfeit",
};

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
  href,
  viewed,
}: {
  round: number;
  matches: RoundMatch[];
  current: number | null;
  nameOf: (id: string) => string;
  /** Set for organizers, who can open any round. */
  href?: string;
  viewed: boolean;
}) {
  const isCurrent = round === current;
  const isDone = matches.every((m) => m.result);
  const state = isCurrent ? "isCurrent" : isDone ? "isDone" : "isNext";
  const label = isCurrent ? "In progress" : isDone ? "Completed" : "Upcoming";
  const shown = matches.slice(0, RAIL_BOARDS);

  const card = (
    <div className={`railCard ${state}${viewed ? " isViewed" : ""}`}>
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

  if (!href) return card;
  return (
    <Link className="railLink" href={href} scroll={false} aria-label={`Open round ${round}`}>
      {card}
    </Link>
  );
}

function Pawn({ side }: { side: "white" | "black" }) {
  return (
    <svg
      className={`pawn ${side}`}
      viewBox="0 0 24 24"
      role="img"
      aria-label={side === "white" ? "White pieces" : "Black pieces"}
    >
      <path d="M12 2.5a3.6 3.6 0 0 0-2.3 6.4C8.6 9.7 8.3 10.5 8.3 11h7.4c0-.5-.3-1.3-1.4-2.1A3.6 3.6 0 0 0 12 2.5Z" />
      <path d="M9.8 11.5c0 3-1.3 5-3 6.5h10.4c-1.7-1.5-3-3.5-3-6.5Z" />
      <rect x="5.5" y="18.5" width="13" height="3" rx="1" />
    </svg>
  );
}

function PlayerIdentity({
  player,
  side,
  manageId,
}: {
  player: Player | undefined;
  side: "white" | "black";
  /** The tournament id when the organizer can act on this player. */
  manageId: string | null;
}) {
  const name = player?.name ?? "Unknown";
  return (
    <>
      <Pawn side={side} />
      <span className="tileName">
        {manageId && player && !player.left ? (
          <PlayerMenu tournamentId={manageId} playerId={player.id} name={name}>
            {name}
          </PlayerMenu>
        ) : (
          name
        )}
      </span>
      {player?.rating != null && <span className="tileRating">{player.rating}</span>}
    </>
  );
}

function PlayerLine({
  player,
  side,
  points,
  score,
  manageId,
}: {
  player: Player | undefined;
  side: "white" | "black";
  points: number;
  score: Score | null;
  manageId: string | null;
}) {
  return (
    <div className="tilePlayer">
      <PlayerIdentity player={player} side={side} manageId={manageId} />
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
  manageId,
  canCorrect,
  laterRounds,
}: {
  match: RoundMatch;
  playerById: Map<string, Player>;
  pointsById: Map<string, number>;
  manageId: string | null;
  canCorrect: boolean;
  laterRounds: boolean;
}) {
  const scores = match.result ? boardScores(match.result) : null;
  const white = playerById.get(match.whiteId);
  const black = playerById.get(match.blackId);
  const status = match.result ? OUTCOME[match.result] : "In play";
  const lines = (
    <>
      <PlayerLine
        player={white}
        side="white"
        points={pointsById.get(match.whiteId) ?? 0}
        score={scores && scores[0]}
        manageId={manageId}
      />
      <PlayerLine
        player={black}
        side="black"
        points={pointsById.get(match.blackId) ?? 0}
        score={scores && scores[1]}
        manageId={manageId}
      />
    </>
  );
  const whiteIdentity = <PlayerIdentity player={white} side="white" manageId={manageId} />;
  const blackIdentity = <PlayerIdentity player={black} side="black" manageId={manageId} />;
  const whiteName = white?.name ?? "White";
  const blackName = black?.name ?? "Black";

  return (
    <article className={`boardTile ${match.result ? "isFinished" : "isPlaying"}`}>
      <div className="tileNumber">
        <strong>Board {match.board}</strong>
        {match.result && <span>Finished</span>}
      </div>
      <div className="tileBody">
        {canCorrect && match.result ? (
          <CorrectableBoard
            matchId={match.id}
            board={match.board}
            current={match.result}
            laterRounds={laterRounds}
            whiteName={whiteName}
            blackName={blackName}
            white={whiteIdentity}
            black={blackIdentity}
            lines={lines}
            status={status}
          />
        ) : (
          <>
            {manageId && !match.result ? (
              <BoardPointsEntry
                matchId={match.id}
                whiteName={whiteName}
                blackName={blackName}
                white={whiteIdentity}
                black={blackIdentity}
              />
            ) : (
              lines
            )}
            <div className="tileStatus">{status}</div>
          </>
        )}
      </div>
    </article>
  );
}

export function HallDisplay({
  tournament,
  canManage = false,
  requestedRound,
}: {
  tournament: TournamentData;
  canManage?: boolean;
  /** A round the organizer opened from the round cards. */
  requestedRound?: number;
}) {
  const { players, matches } = tournament;
  const registering = tournament.status === "registration";
  const active = tournament.status === "active";
  const manageId = canManage && active ? tournament.id : null;
  const rounds = roundNumbers(matches);
  const current = currentRound(matches);
  const liveRound = current ?? rounds[rounds.length - 1] ?? null;
  const viewedRound =
    canManage && requestedRound !== undefined && rounds.includes(requestedRound)
      ? requestedRound
      : null;
  const shownRound = viewedRound ?? liveRound;
  const canCorrect = canManage && (active || tournament.status === "completed");
  const nextRound = current === null ? undefined : rounds[rounds.indexOf(current) + 1];

  const nameOf = nameLookup(players);
  const playerById = new Map(players.map((p) => [p.id, p]));
  const { settings, byes: roundByes, roundsPublished } = tournament;
  const rows = standings(players, matches, roundByes);
  const totalRounds = plannedRounds(settings, players.length);
  const moreRoundsToCome = settings.format === "swiss" && roundsPublished < totalRounds;
  const timeLabel = timeControlLabel(settings);
  const pointsById = new Map(rows.map((r) => [r.player.id, r.points]));
  const inRound = (round: number | undefined | null) => matches.filter((m) => m.round === round);

  const boards = inRound(shownRound);
  const concluded = boards.filter((m) => m.result).length;
  const inPlay = boards.length - concluded;
  const byes = shownRound === null ? [] : byesForRound(players, matches, shownRound, roundByes);
  const pointByes = shownRound === null ? [] : swissByesForRound(players, roundByes, shownRound);
  const finishedGames = matches.filter((m) => m.result).length;
  const percent = matches.length ? Math.round((finishedGames / matches.length) * 100) : 0;

  const scores = pointsByRound(matches, roundByes);
  const lastColumn = Math.max(liveRound ?? 0, Math.min(roundsPublished, SCORE_COLUMNS));
  const firstColumn = Math.max(1, lastColumn - SCORE_COLUMNS + 1);
  const scoreColumns = Array.from(
    { length: Math.max(0, lastColumn - firstColumn + 1) },
    (_, i) => firstColumn + i,
  );

  const swiss = settings.format === "swiss";
  const nextPairing =
    swiss && (registering || active)
      ? nextSwissRound(roundsPublished, matches, settings.swissRounds)
      : null;
  let generateLabel: string | null = null;
  if (nextPairing !== null) generateLabel = `Generate round ${nextPairing}`;
  else if (registering && !swiss) generateLabel = "Generate pairings";
  if (registering && players.length < 2) generateLabel = null;

  let title = "Pairings not published yet";
  if (current !== null) title = `Round ${current} of ${totalRounds}`;
  else if (moreRoundsToCome && rounds.length > 0) title = `Round ${roundsPublished} finished`;
  else if (rounds.length > 0) title = "All rounds finished";

  let boardsHeading = "Current pairings";
  if (current === null && shownRound !== null) {
    boardsHeading = moreRoundsToCome ? "Latest round" : "Final round";
  }
  if (viewedRound !== null && viewedRound !== liveRound) boardsHeading = `Round ${viewedRound}`;

  return (
    <div className="hall">
      {tournament.demo && (
        <div className="demoBanner">
          <strong>Preview only</strong>
        </div>
      )}

      <section className="hallSummary">
        <div className="hallTitle">
          <p>
            {tournament.name}
            {tournament.venue ? ` · ${tournament.venue}` : ""}
          </p>
          <p>
            {formatSummary(settings, players.length)}
            {timeLabel ? ` · ${timeLabel}` : ""}
          </p>
          <h1>
            {title}
            {current !== null && (
              <span>
                {inPlay} {inPlay === 1 ? "board" : "boards"} in play · {concluded} concluded
              </span>
            )}
          </h1>
          {tournament.status === "completed" && (
            <Link className="button seeResults" href="/results">
              See results
            </Link>
          )}
          {canManage && (
            <OrganizerBar
              tournamentId={tournament.id}
              name={tournament.name}
              generateLabel={generateLabel}
              canFinish={active && swiss && nextPairing !== null}
              canDiscard={(registering || active) && matches.every((m) => !m.result)}
            />
          )}
        </div>

        {rounds.length > 0 && (
          <>
            <h2 className="railLabel">Round progress</h2>
            <div className="roundRail">
              {railWindow(rounds, viewedRound ?? current).map((round) => (
                <RoundCard
                  key={round}
                  round={round}
                  matches={inRound(round)}
                  current={current}
                  nameOf={nameOf}
                  href={
                    canManage
                      ? round === liveRound
                        ? "/display"
                        : `/display?round=${round}`
                      : undefined
                  }
                  viewed={round === viewedRound && round !== liveRound}
                />
              ))}
            </div>
          </>
        )}
      </section>

      <div className="hallGrid">
        <section className="hallBoards">
          {boards.length > 0 && <h2>{boardsHeading}</h2>}
          {boards.map((m) => (
            <BoardTile
              key={m.id}
              match={m}
              playerById={playerById}
              pointsById={pointsById}
              manageId={manageId}
              canCorrect={canCorrect}
              laterRounds={m.round < roundsPublished}
            />
          ))}
          {pointByes.length > 0 && (
            <p className="byeNote">Bye (1 point): {pointByes.map((p) => p.name).join(", ")}</p>
          )}
          {byes.length > 0 && <p className="byeNote">Bye: {byes.map((p) => p.name).join(", ")}</p>}
        </section>

        <aside className="hallSide">
          <section className="hallCard">
            <h2>Standings</h2>
            <div className="scoreboard">
              <table>
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Player</th>
                    {scoreColumns.map((round) => (
                      <th key={round} scope="col" className="roundCell">
                        R{round}
                      </th>
                    ))}
                    <th scope="col" className="roundCell">
                      Pts
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, STANDINGS_SHOWN).map((r) => (
                    <tr key={r.player.id}>
                      <td>
                        <span className={`rank${r.place <= 3 ? ` rank${r.place}` : ""}`}>
                          #{r.place}
                        </span>
                      </td>
                      <td className="scoreName">
                        {manageId && !r.player.left ? (
                          <PlayerMenu
                            tournamentId={manageId}
                            playerId={r.player.id}
                            name={r.player.name}
                          >
                            {r.player.name}
                          </PlayerMenu>
                        ) : (
                          r.player.name
                        )}
                        {r.player.left && <LeftBadge />}
                      </td>
                      {scoreColumns.map((round) => (
                        <td key={round} className="roundCell">
                          {cellPoints(scores.get(r.player.id)?.get(round))}
                        </td>
                      ))}
                      <td className="roundCell scoreTotal">{r.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
