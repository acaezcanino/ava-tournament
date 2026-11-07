# Ready to test without service keys

Open http://localhost:3000/admin. This is a clearly labeled local practice environment. The database and authentication integrations are prepared, but official shared events stay disabled until the owner configures and verifies them.

New users start at `/start`, which separates spectator, player and organizer paths. `/practice` always provides an account-free trial, even when `/admin` requires real sign-in. A five-step guide tracks organizer progress, and an empty practice event offers sample players for a quick test. Registration messages distinguish open, closed and practice events without asking public users to configure services.

## Implemented in this checkout

- Configurable capacity, automatic balanced pools, optional manual assignments, physical time-control settings and event notes. Each pool has its own locked round-robin schedule and standings.
- Manual win/loss/draw/forfeit recording, legal move entry, PGN import/replay and explicit result review before saving.
- Per-match outcome/PGN drafts stored in the current browser. Draft keys include the event and match so switching matches or events does not mix their moves. Failed saves keep the draft. Drafts clear only after an accepted result. Browser storage failures produce an in-memory warning.
- Corrections retain the previous result and PGN, the replacement and a reason. The local organizer shows an audit history. Live correction APIs/SQL use an expected revision to reject stale edits, and record the verified administrator ID.
- JSON practice backup, validated import preview with explicit confirmation, and an undo for the most recent restore while the page remains open. Restores never call live write endpoints. Malformed saved browser data is retained and can be downloaded for recovery.
- Standings CSV, schedule CSV and PGN export. Participant strings that could become spreadsheet formulas are escaped. Print styles focus on schedules/standings and hide forms and controls.
- Live public pages request fresh server data every 15 seconds while visible and online; there is also a manual refresh button. Fictional demos do not poll.
- Loading/error fallbacks and separate pool completion summaries.

## One local acceptance run

1. Create an eight-player practice event with two pools. Add eight fictional participants. The preview should show 12 games across three rounds.
2. Save settings, publish the schedule and confirm the publication review. The roster and pool setup should lock.
3. Enter two legal moves for a match, switch to another match, then switch back. The original draft should return. Reload and check it again.
4. Review and save a draw. Check its pool's points. Enter the remaining outcomes and confirm every game remains tied to the original pairing.
5. Use the correction form: select a completed match, change the outcome, enter a reason, review, then confirm. Verify the old/new values in Result history and the changed standings.
6. Download a JSON backup, export CSV/PGN, and try Print. Restore the JSON only after reviewing the file preview. Verify the event, pools and results; try Undo backup restore if replacing another practice event.
7. Open the public preview from the organizer and select each pool. It should reflect the saved local event while remaining read-only.

Browser drafts are not included in JSON backups; backups contain saved settings, participants, schedules, results, PGN and result history. JSON export/import is limited to 5 MB. Larger events should export CSV/PGN and require an appropriate database backup strategy before real use. CSV/PGN exports are not a full database restore format. Clearing browser data removes local practice records and drafts unless separately exported.

## Automated evidence and limits

The test suite exercises the complete two-pool organizer workflow in a simulated browser DOM, all 12 results, audited correction, remount recovery, draft retention after failed saves, blocked storage, import review and public polling behavior. Unit tests validate backup round-trips, schema tampering, malformed PGN and export escaping. Embedded PostgreSQL tests run the actual schema/functions and verify audit rows, completion, stale revision rejection, settings/roster locks and denied anonymous access.

These tests do not replace a real browser/mobile visual check, an actual Supabase API session, or a real Clerk sign-in. Embedded Postgres uses one connection and cannot establish real deployment concurrency behavior. No remote SQL or service setting was changed.

## Still requires the owner / connected services

1. Inspect the existing Supabase schema and approve a compatible migration or a separate development database. The old prototype schema remains incompatible and is protected by a guard. The current schema also requires match revisions and correction-audit columns/functions.
2. Add the Clerk publishable/secret keys, Supabase server URL/key and admin Clerk user IDs in ignored `.env.local`. Do not paste private credentials into chat. Keep `ENABLE_LIVE_EVENTS=false` until schema review is complete, then enable it for staging verification.
3. Test approved admin vs non-admin accounts, real registration, database persistence, audit visibility and server-side rejection of unauthorized changes. Confirm that public responses never contain private identity/audit fields.
4. Review the diff and authorize commit/push/PR and a Vercel preview. Verify Ready, public routes and real event flows before approving production deployment.

Before a public competition, also settle the official tiebreak policy, database backup/restore procedure, participant privacy, cancellation/withdrawal procedures and abuse/rate controls. In-progress drafts are local only; there is no shared move autosave, online chess opponent or synchronized chess clock.
