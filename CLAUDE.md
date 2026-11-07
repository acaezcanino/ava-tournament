# Chess Round — Claude Code operating instructions

You are contributing to a **real, in-person round-robin chess tournament app**. These are project rules, not suggestions.

## Critical product invariants

1. **ROUND ROBIN ONLY.** Generate all pairings once with the circle/Berger algorithm. Every unordered pair within each pool plays exactly once. Organizers may configure multiple independent pools before publication; there is no cross-pool advancement. Do not implement Swiss pairings, score-based re-pairing, elimination, or advancement.
2. Points: win = 1, draw = 0.5, loss = 0. Byes occur only to balance odd player counts and do not award a point in this single round-robin implementation.
3. Each match can have White win, Black win, draw, or documented forfeit. A draw is a normal final result, not a trigger for tiebreak games.
4. Tournament rankings are based on points, with Sonneborn–Berger and then wins as provisional secondary measures; organizers must publish official tiebreak policy before play. Do not invent or override FIDE/US Chess ratings.
5. Games occur **physically**. The board is for **manual PGN/move capture and replay**, not network chess or automated adjudication.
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
- Admin UI: `src/components/AdminConsole.tsx`; server-side permission gate in `src/app/admin/page.tsx` and `src/lib/permissions.ts`.
- PGN: `src/components/MoveRecorder.tsx` and `chess.js` for legal move validation. Underpromotion is supported.
- Admin match results: `POST /api/admin/matches/[id]/result`; finalization is atomic in Postgres.
- Pairing generator: `src/lib/tournament.ts` and tests in `tests/tournament.test.ts`.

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

- Organizers can edit event-scoped player names/seed ratings before publication, cancel an open event with an audited reason, and create the next event after completion/cancellation. Previous live records remain available by their public URL and in the database. Local practice has validated browser history and JSON backups. Reopening, mid-event withdrawals, and multiple simultaneous events are not supported. Migration and real-service verification remain required.
- No production rate-limiting, spam prevention or real-time subscriptions; live public pages poll every 15 seconds while visible/online and offer manual refresh.
- Rating is displayed only as an optional imported seed rating; there is no internal Elo engine.
- Match PGN saves officially on result finalization. Per-match outcome/PGN drafts recover locally in the browser; shared/server autosave is not implemented.
- Colors alternate by seat: odd fields never repeat a color, even fields repeat at most once per player. Arbiters should still check the published schedule against local rules.
- Registration requires Clerk sign-in, and the admin can create an entry without an account. Profile claiming/merging is future work.

## Assignment: teammate onboarding

Ask your teammate to start with `docs/TEAMMATE_GUIDE.md`. The first safe issue is improving the public tournament card layout, without editing auth/database code or pushing to main.
