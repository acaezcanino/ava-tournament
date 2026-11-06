# Deployment guide: GitHub → Vercel + Clerk + Supabase

## Stage A — Publish the starter (no secrets needed)
1. Owner: create a GitHub account, install Node LTS + Git + GitHub CLI. Extract ZIP and run `scripts/setup-owner.ps1` from PowerShell. This runs npm install, TypeScript and tournament tests, pushes a GitHub repo to `main` and optionally invites the teammate.
2. Owner: log in at https://vercel.com/new using GitHub, import the repository, choose Next.js and deploy.
3. Open the generated `*.vercel.app` URL. The page MUST show a banner identifying fictional demo data. You can practice result entries; changes are not persisted.
4. Vercel Project Settings → Git: verify production branch `main`. Every eligible push/merge to `main` initiates a production build/deployment.
5. To give the teammate access to code, invite them in GitHub repo Settings → Collaborators and accept the invitation on their account.

**Vercel Hobby warning:** Hobby only deploys commits authored by the project owner under the documented Git author verification rules. Having two code authors with automatic production Git deployments is best handled using a Vercel Pro team. With Hobby, start with a deployment authored by the project owner and do not assume every teammate-authored merge deploys. A GitHub push is NOT proof of a successful Vercel deploy. See https://vercel.com/docs/git .

## Stage B — Enable authenticated, persistent real tournaments
1. Create a Supabase project at https://supabase.com/dashboard. Project → SQL Editor → paste and run `supabase/schema.sql` as one migration. Ensure all tables and the three RPC functions exist.
2. Get the Project URL and **service_role / secret** API key from Supabase project settings. Do not publish the server secret or use it in a client component. Supabase is the database here; Clerk owns login sessions (we are NOT using Supabase Auth).
3. Create a Clerk application at https://dashboard.clerk.com/ with email-based sign-in enabled. Obtain publishable and secret keys.
4. In local `.env.local` and Vercel Project Settings → Environment Variables configure all five variables shown in `.env.example`.
5. Sign up with Clerk using the owner account. Retrieve the Clerk `user_...` ID from the Clerk dashboard and set `ADMIN_CLERK_USER_IDS=user_...`. For two organizers, separate with commas. Verify the second user is truly trusted before adding their ID.
6. Verify Clerk application domains/redirects for both localhost and Vercel domain. On Vercel, redeploy to activate variables.
7. Log in and open `/admin` to create a tournament. Add participants manually or let them join using the public `/t/<uuid>` URL, then press **Generate all pairings**. Confirm the schedule. Enter scores and optional PGN moves; public standings are computed from finalized match records.
8. Public guests must be able to browse `/t/<uuid>` without logging in; unauthenticated guests must not be able to POST official results.

### Database schema overview
- `tournaments`: metadata, status, capacity.
- `players`: display name, optional Clerk user ID, optional imported chess rating.
- `entries`: membership of players in tournaments; row lock prevents exceeding capacity in concurrent registration.
- `matches`: round, board, white/black, result, PGN.
- `result_audit`: result, editor, timestamp.

Server route → Clerk session/allowlist → Supabase service role → Postgres RPC for atomic registration, schedule publish, and result finalization. This deliberately does NOT provide an anon-key Supabase browser client.

## Stage C — Two-person Git workflow
- Each developer checks out `main`, pulls it, creates a `feat/my-change` branch using `scripts/new-feature.ps1`.
- Develop with Claude Code; run tests and `npm run build`.
- Push the feature branch, open a pull request, have the other developer review it, merge only after CI success.
- `main` triggers a production deployment for authorized Vercel commit authors. PRs may generate preview deployments when Git permissions allow.
- Keep Vercel and Supabase production keys limited to trusted admins. The novice teammate does not need the service role key to work on public UI in demo mode.

**GitHub branch protection:** Public GitHub repositories can enforce branch protection on Free; private repository enforceability depends on your GitHub plan. Set branch rules/rulesets to require pull requests and successful `verify` CI where available. Regardless of enforceability, agree not to push to main directly.

## Release smoke test
- Home loads with status banner and expected player count.
- Eight players produce 28 unique games in seven rounds. Seven players produce 21 games in seven rounds, with one bye per round.
- All round pairings remain fixed after score entry.
- White win = 1, draw = 0.5, Black win = 1 for Black.
- Entering official results requires a Clerk admin account.
- Public spectator cannot record or change an official result.
- PGN invalid notation is rejected, valid castling, en passant, promotions are legal through chess.js.
- A repeat submission for an already finalized match fails cleanly.
- `.env.local` and service role tokens are absent from the repository and client bundle.
- GitHub CI has passed and Vercel deployment is **Ready**, not merely queued.

## Real-world deployment caution
The starter is not a full anti-cheat or tournament-adjudication product. For public events, add abuse controls, privacy notices, backups, audit-driven corrections, uptime/availability planning, and organizer review of pairing and tie-break policy before relying on it for prizes or ratings.
