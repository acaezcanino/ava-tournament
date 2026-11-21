# AVA.uprb — Claude Code operating instructions

You are contributing to a **real, in-person chess tournament app that runs round-robin or Swiss events**. These are project rules, not suggestions.

## Critical product invariants

1. **ROUND ROBIN OR SWISS, CHOSEN PER TOURNAMENT BEFORE PAIRINGS ARE PUBLISHED.** Round robin: generate all pairings once with the circle/Berger algorithm, and every unordered pair plays exactly once. Swiss: pair one round at a time from current scores, after the previous round is finished, and no two players meet twice. The one exception to playing a scheduled game is a player marked as left: they keep their score, their unfinished games are dropped, and nobody is re-paired. Do not implement elimination or advancement.
2. Points: win = 1, draw = 0.5, loss = 0. Byes occur only to balance odd player counts. A round-robin bye awards no point. A Swiss bye awards one point, and a player gets at most one.
3. Each match can have White win, Black win, draw, or documented forfeit. A draw is a normal final result, not a trigger for tiebreak games.
4. Tournament rankings are based on points, with Sonneborn–Berger and then wins as provisional secondary measures; organizers must publish official tiebreak policy before play. Do not invent or override FIDE/US Chess ratings.
5. Games occur **physically** and organizers enter only the final result. This is not network chess or automated adjudication, and time controls are informational because clocks are physical.
6. Admins, not players, submit official results. Only server-side authorization may modify tournament records. Audit everything. Anonymous visitors can view public data but must never mutate official data.
7. `src/lib/tournament.ts` contains the source-of-truth scheduling and standings logic. Add tests for any change to this file.
8. No secret keys in the client. `SUPABASE_SERVICE_ROLE_KEY`, `CLERK_SECRET_KEY`, and any Vercel token must never be checked into git or prefixed `NEXT_PUBLIC_`.
9. Do not advertise a demo as a live tournament; public demo data MUST remain labeled as a preview.
10. `main` is production. Work in `feat/*` branches and submit a PR. Do not force push to main. Do not run destructive DB migrations without approval.

## Existing implementation

- Framework: Next.js 16 App Router + TypeScript.
- Auth: Clerk conditional integration. Admin allowlist comes from `ADMIN_CLERK_USER_IDS`.
- Data: Supabase Postgres, server-only service role client, database RLS on every table. SQL schema/functions are in `supabase/schema.sql`.
- Public UI: `src/components/TournamentView.tsx`.
- Organizer UI: signed-in admins get score buttons, round controls and a right-click Mark as left on the venue display (`src/components/HallDisplay.tsx`, `src/components/HallOrganizer.tsx`). Creating a tournament is at `src/app/create`. Server-side permission gate in `src/lib/permissions.ts`.
- PGN: `chess.js` validates an optional PGN sent with a result. The move recorder component (`src/components/MoveRecorder.tsx`) is currently unused.
- Admin match results: `POST /api/admin/matches/[id]/result` records a result and `POST /api/admin/matches/[id]/correct` replaces one; both are atomic and audited in Postgres.
- Pairing generator: `src/lib/tournament.ts`, with tests in `tests/` (round robin, Swiss, standings, withdrawals).

## Before changing code

1. Read README.md, `docs/DEPLOYMENT.md`, `src/lib/tournament.ts`, and the relevant components/routes.
2. State a short plan with the files you intend to change and acceptance tests.
3. Implement the smallest safe version. Keep a working preview.
4. Run `npm run typecheck`, `npm test`, and `npm run build` before completing.
5. Summarize changes, remaining risks and which commands passed.
6. If you cannot execute a command, say so. Never claim tests passed without actually running them.

## Two-student collaboration

The more experienced developer owns environment variables, schema migration, branch policies, and admin authorization. The other developer works on accessible UI changes and isolated components using Claude Code, tests, and PR review. Either student may contribute to any file after review. Never share personal API tokens in chat or GitHub issues.

## Known MVP limitations / next work

- No admin UI to archive/reopen tournaments, edit players, or support multiple simultaneous events in one dashboard. Add these as reviewed features.
- No production rate-limiting, spam prevention or real-time subscriptions; public pages currently refresh manually.
- Rating is displayed only as an optional imported seed rating; there is no internal Elo engine.
- Match PGN saves on result finalization; in-progress game recovery and autosave are not implemented.
- Color allocation is heuristic. Official event arbiters should review the published schedule for color balance and local rules.
- Registration requires Clerk sign-in, and the admin can create an entry without an account. Profile claiming/merging is future work.

## Assignment: teammate onboarding

Ask your teammate to start with `docs/TEAMMATE_GUIDE.md`. The first safe issue is improving the public tournament card layout, without editing auth/database code or pushing to main.
