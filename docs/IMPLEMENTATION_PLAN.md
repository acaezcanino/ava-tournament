# Implementation roadmap for the two developers

## Stage 0: deployable foundation (included in ZIP)

- Next.js 16 / TypeScript public site with demo round-robin event.
- Pairings scheduler, standings, next opponent, basic PGN recorder/replay.
- Privileged organizer page and server-side routes for tournaments, player registration, fixture publication, and official results.
- SQL schema with Postgres RPC transactions and RLS.
- CI + PowerShell bootstrapping + Claude Code instructions.
- External accounts and real deployment still require the owner's authorization.

## Stage 1: operating MVP (validate end-to-end)

Owner:

- Configure Clerk and Supabase and deploy env vars. Execute migration once.
- Claim an organizer ID; verify both invited admins are approved.
- Create one tournament; add 8 players; publish pairings; finalize a match; verify public standings and PGN.
- Add a database-level acceptance test or isolated test project for RPC validation.
  Teammate:
- Make registration and mobile score views clearer.
- Add round-by-round filters and a clean pending/completed state.
- Verify responsive board and dark mode accessibility.

## Stage 2: high-priority chess improvements

- Explicit tournament rules: default 1/0.5/0 scoring, announced tie-break order; optional FIDE-style alternative tie-break configurations.
- Better color distribution and seeding rules (reliable pre-event color assignment and adjustment with arbiter approval).
- Admin participant verification, withdrawals, no-show and free-point byes (distinct from pairing byes), rescheduling and round locks.
- Structured score-sheet import, per-match game sheets, correction/reopen workflow with audit trail.
- Game PGN autosave, import/export and move playback controls; avoid losing incomplete notation.
- Public schedule by round/table/time; simple participant profile with past standings.
- Live updates via Supabase Realtime or polling (don't leak service role key).
- Organizers can maintain multiple concurrent tournaments (current starter shows latest by default).

## Stage 3: production hardening

- Backup/restore runbook, role/permission audits, rate limits, privacy controls, test coverage for RPC, error monitoring, Sentry or equivalent, abuse throttling, anti-cheating policy, incident recovery.
- Separate optional imported FIDE/US Chess rating identifiers from any internal rating; don't calculate official ratings.
- In-person check-in QR code, public streaming embeds, exports, attendance reports, printable match cards.

## Do not introduce Swiss pairings

Even if players request score-based next opponents, **that is not round robin**. If the organizers ever change their mind, handle Swiss as a separate explicitly designed product module—not a hidden option in this scheduler.
