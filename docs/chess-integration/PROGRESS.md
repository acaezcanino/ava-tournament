# Progress — chess round-robin integration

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
