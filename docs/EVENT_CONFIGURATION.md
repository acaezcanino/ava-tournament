# Dynamic event configuration

The organizer configures each event through `/admin`. The fictional eight-player home-page event is a sample, not the event-size limit. Supported event capacity is 2–128 players.

Before publishing, the organizer can edit:

- Event name and venue.
- Maximum registrations, without lowering the limit below the current roster.
- Number of pools (up to 64, with at least two players in each pool before publication).
- Player assignments: default distribution follows registration order evenly across pools; individual players can be moved manually. "Distribute players evenly" clears manual overrides. Pool distribution is not rating-based seeding.
- Minutes per player and increment seconds. These describe physical clocks; the app does not run a game clock.
- Event notes / house rules. Notes do not change automatic scoring or tiebreak calculations.

Save the settings, then review the projected games and rounds. Unsaved settings block publication. Each pool runs its own complete single round robin; there are no cross-pool games, playoffs, or advancement. Standings are separate for each pool, so scores from different pools are not presented as an overall ranking.

Examples:

| Registered players | Pools            | Games | Rounds |
| ------------------ | ---------------- | ----- | ------ |
| 8                  | one pool of 8    | 28    | 7      |
| 8                  | two pools of 4   | 12    | 3      |
| 7                  | pools of 4 and 3 | 9     | 3      |

Rounds are derived from actual pool sizes, not a manually entered round limit. Odd pools give each participant one scheduled rest worth zero points. A pool that finishes earlier has no further games; it does not acquire additional byes from another pool's rounds. Board numbers are unique within each event round even across pools.

Scoring remains win 1 / draw 0.5 / loss 0. Provisional tiebreaks remain Sonneborn–Berger then wins; the organizer must approve and communicate these before real competition. Ratings are optional imported values, not calculated official ratings.

## Local test workflow

1. Open http://localhost:3000/admin. Create/save an event with capacity 8 and two pools.
2. Add eight fictional players. Review the player-to-pool selectors and the 12-game, three-round preview. Change settings and save them; try an invalid capacity or a pool with fewer than two players.
3. Generate pairings, review the publication message, then confirm publication. Settings and roster are now locked.
4. Record a win, a loss and a draw. Check each pool's standings and match list, including move replay if PGN was supplied.
5. Use "Preview public page" to inspect the same saved practice roster, results and pool selector through the public-view component. This local preview is read-only and is not an externally shareable event.
6. Reload `/admin`: practice settings, roster and results should persist in this browser's localStorage. Real public pages use Supabase once services are enabled. The home-page fictional demo remains a separate sample.

An older stored organizer demo without settings loads with one pool and a compatible default capacity. Saved results now use audited corrections with reasons instead of unaudited clearing. Local drafts and backup/restore are described in [KEYLESS_READINESS.md](KEYLESS_READINESS.md). Live corrections still require migration and connected-service verification.

## Live backend and migration

Settings creation, updates and schedule generation are wired to authorized server routes. The new `PATCH /api/admin/tournaments/[id]/settings` requires an approved Clerk administrator. Settings are saved through `update_tournament_settings`, which locks the event row and rejects edits after publication or capacity below enrollment.

`supabase/schema.sql` now adds `tournaments.settings` and `matches.pool_number` without dropping data from a compatible round-robin schema. Its publication function validates the settings snapshot, pool membership, every pair exactly once, round/board bounds and duplicate appearances. Changes to settings or enrollment between reading and publishing cause rejection rather than publishing a stale schedule.

The old Vite prototype schema is still incompatible. Its detection guard deliberately refuses installation. Do not run the reset script or apply SQL to the existing Supabase project without owner review and approval. No remote migration was applied during this task.

## Verification

`npm test` includes pure scheduler tests, settings-route tests and an embedded PostgreSQL database suite (`@electric-sql/pglite`, development only). The database suite executes the actual schema/functions in memory, omitting only optional pgcrypto installation because UUID generation is built in. It covers pool publication, stale settings, cross-pool rejection/rollback, capacity limits, results/audit completion, anonymous permissions and legacy schema rejection.

Embedded PostgreSQL is a single connection and does not establish production concurrency behavior, real Clerk sessions or Supabase API configuration. Those still need staging verification. Use Node 24, run `npm run format:check`, then `npm run check` before requesting review.
