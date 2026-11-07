# Progress — chess round-robin integration

## Current status: ready for the owner to merge

All work is in PR #5, which targets `main` and includes the earlier PR #4 commits. The remaining steps are in `docs/OWNER_GO_LIVE.md`. Real Clerk sign-in, a real Supabase project and a Vercel build of this code are still untested.

## Earlier update: organizer event lifecycle

Branch: `feat/codex-main-local-verification`, updating draft PR #4. Main remains at `85c7cb3`. No remote SQL, main merge or production deployment was performed.

Added pre-publication participant name/seed-rating editing with event-scoped snapshots and private activity; cancellation with reason/review and preserved read-only records; and next-event creation after completion/cancellation. Practice events can be saved to validated local history and restored after review. History saves before clearing/replacing the active event and refuses to continue on quota errors or corrupt history. History is browser-local, capped at 100 snapshots and storage capacity; export JSON separately.

Checks passed: `npm run check` (typecheck, lint, 209 tests and production build), `npm run format:check`, `git diff --check`, and a credential-pattern scan. The new tests cover immutability, historical snapshots, schema reapplication, scoped edits, cancellation locks, denied client roles, API authorization, stale cancellation, history failure/recovery and the organizer screens. Optimized localhost smoke checks returned 200 for `/`, `/start`, `/practice`, `/admin` and `/api/tournaments/demo`; both new live mutation endpoints correctly returned 503 without keys. No private identity/activity fields appeared in the demo public response.

Live activation still needs an approved compatible database upgrade, private Clerk/Supabase configuration and real-service verification. The schema adds snapshots, cancellation metadata, private activity, lifecycle RPCs and an index enforcing one open event. Review existing duplicates before migration. Vercel preview checks remain blocked by the commit author's project access; a successful build/push does not establish deployment readiness. Real mobile/browser visual QA and multi-connection concurrency remain unverified.

Next for the friend: follow the lifecycle test in `docs/TEAMMATE_GUIDE.md`, report confusing labels, and improve mobile spacing in a separate branch. Do not change scheduler, auth, API or SQL files concurrently. Next for the owner: review schema compatibility before adding keys through ignored local configuration.

The sections below are earlier snapshots; their test counts and uncommitted/unpushed statements are historical.

## Review branch: onboarding and release preparation

The owner authorized committing and pushing `feat/codex-main-local-verification`. This branch includes dynamic multi-pool configuration, draft recovery, audited corrections, exports/backups and simplified onboarding. The newer upstream Vercel framework and Supabase temporary-file ignore changes are preserved when preparing this branch. Production `main`, remote SQL and production deployment remain outside this push.

New user flow: `/start` offers spectator, player and organizer entry points; `/practice` stays publicly available without an account; `/admin` uses server-verified approved accounts when live services are enabled. The practice organizer has progress steps and sample players, while public registration distinguishes active/closed events and omits infrastructure setup jargon.

Onboarding and authorization tests now join the existing complete tournament, recovery and SQL tests. CI runs for feature-branch pushes as well as main and pull requests. Final check results and the pushed revision are reported in the handoff; real Clerk sign-in and Supabase compatibility still require owner configuration and staging verification.

Implementation notes below describe earlier local snapshots; their “uncommitted/not pushed” statements are historical.

## Current Codex work: readiness without keys

The current branch remains `feat/codex-main-local-verification`; changes are local and uncommitted. No push, merge, remote SQL or deployment was performed.

Added: validated JSON practice backup/restore with review and undo, protected recovery of malformed browser state, CSV/PGN exports for practice/live organizers, print styles, per-event/match draft recovery, inline result review, audited corrections and stale-revision rejection in SQL/API, administrator-only audit history, live public polling, completion summaries and loading/error fallbacks. Automatic size-balanced groups remain the default.

Final checks: `npm run check` passed (typecheck, lint, 179 tests and the full production build); `npm run format:check` and `git diff --check` also passed. Tests include a complete eight-player/two-pool component workflow, all 12 saved results, correction/audit history, reload/remount recovery, drafts after failed saves, blocked storage, import confirmation and live-only polling. The database tests execute actual SQL on isolated embedded PostgreSQL. Local HTTP checks returned 200 for `/`, `/admin` and the public demo API; the API excludes audit and secret fields. Dependency installation reported zero vulnerabilities.

Remaining service blockers: existing Supabase schema compatibility/migration, private database and Clerk configuration, real authentication and persistence verification, and approved Vercel deployment. Real browser/mobile visual QA remains a separate manual check; simulated DOM tests are not claimed as a Chrome end-to-end run. See docs/KEYLESS_READINESS.md for the acceptance run and operational gaps.

Next for the friend: run the local workflow in docs/KEYLESS_READINESS.md with fictional players, including backup/restore and a correction; record any confusing labels or mobile layout issues. Next for the owner: review the database schema before adding private keys in ignored local configuration.

## Current Codex work: dynamic event configuration

Branch: `feat/codex-main-local-verification`, based on merged PR #1 / main `69353f5`, in a separate worktree. Earlier Codex foundation work is preserved in its original checkout. Current changes are local and uncommitted; nothing was pushed, merged, deployed or applied to Supabase.

Implemented: editable event capacity, pool count, automatic/manual assignments, physical time-control settings and event notes. Live and practice setup share the same settings form and validation. Scheduling derives rounds from each pool's roster, keeps boards unique, and prohibits cross-pool games. Public views select a pool and calculate its standings independently. The organizer demo includes a read-only public preview of the saved practice event.

Live backend: authorized settings PATCH route; atomic locked settings updates; settings snapshot validation and per-pool scheduling in SQL. The SQL upgrade is additive for compatible round-robin databases and refuses the old prototype schema. Existing remote Supabase compatibility and credentials remain unresolved.

Checks: final `npm run check` passed (typecheck, lint, 162 tests and full production build), and `npm run format:check` passed. Tests include actual schema/functions running on an isolated embedded PostgreSQL database. Read-only localhost checks returned 200 for `/`, `/admin` and `/api/tournaments/demo`; the organizer response contains the capacity/pool settings form, and the public API includes normalized event settings. Interactive browser testing of the new form is still a manual follow-up; no new browser completion claim is made. See docs/EVENT_CONFIGURATION.md for test steps and verification limits.

Next for the friend: test a local eight-player/two-pool event (12 matches), change manual assignments before publication, record results, inspect the public preview and reload. Do not edit schema/auth files concurrently. Next for the owner: review the existing Supabase schema before approving any migration; add private credentials only through ignored environment files.

The sections below are the earlier merged-PR snapshot; their branch/push status and remaining-work list are historical.

Last updated: 2026-11-06 · Branch: `claude/chess-tournament-app-2f0ffa` (not pushed)

## Works now (demo mode, no accounts needed)

- Public page `/`: demo tournament (clearly labeled illustrative), pairings by round with round
  filter, byes, standings (points → Sonneborn–Berger → wins), players list, "follow a player"
  next-opponent finder, read-only move replay.
- Organizer page `/admin` (demo): create a practice tournament, add/remove players (optional
  rating), generate all round-robin pairings, enter results (incl. forfeits), record moves on a
  legal-move board (undo, flip, replay, PGN import/copy), live standings, reset. Stored only in
  this browser (localStorage).
- Mobile layout checked at 375 px wide (no sideways scrolling).

## Built but not yet tested against real services

- Clerk sign-in, admin allow-list (`ADMIN_CLERK_USER_IDS`), player self-registration.
- Supabase persistence via server-only routes: create tournament, add/remove player, publish
  pairings, finalize result with audit log, public read endpoint `GET /api/tournaments/[id]`.
- `supabase/schema.sql` (refuses to run if the old prototype tables exist) and
  `supabase/reset_old_prototype.sql` (deletes the old tables — only after you confirm). No SQL
  has been run anywhere yet.

## Checks (all run locally and passing)

`npm run format:check` · `npm run lint` (0 warnings) · `npm run typecheck` · `npm test` (143
tests) · `npm run build`. CI in `.github/workflows/ci.yml` runs the same on every PR.

## Credentials needed (you add them, never commit them)

| Variable                            | From     | Where                     |
| ----------------------------------- | -------- | ------------------------- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk    | `.env.local` + Vercel     |
| `CLERK_SECRET_KEY`                  | Clerk    | `.env.local` + Vercel     |
| `SUPABASE_URL`                      | Supabase | `.env.local` + Vercel     |
| `SUPABASE_SERVICE_ROLE_KEY`         | Supabase | server only, never public |
| `ADMIN_CLERK_USER_IDS`              | Clerk    | `.env.local` + Vercel     |

The old `VITE_SUPABASE_URL` / `VITE_SUPABASE_KEY` in your main folder's `.env` are not used by the
new app.

## Remaining work

1. Decide what to do with the old prototype tables in Supabase (new project, or export + reset).
2. Run `supabase/schema.sql`, add env vars, test one real event end to end.
3. Push branch, open PR, merge to `main`, import into Vercel.
4. Backlog (see `docs/IMPLEMENTATION_PLAN.md`): correcting finalized results, multiple concurrent
   tournaments, live updates, PGN autosave, rate limiting.
5. Dev-only dependencies report audit warnings (`npm audit`); production dependencies report 0.
