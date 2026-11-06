> **Already have an existing GitHub repository?** Do not run `scripts/setup-owner.ps1` inside it. Instead read [`START-HERE-IF-YOU-ALREADY-HAVE-A-REPO.md`](START-HERE-IF-YOU-ALREADY-HAVE-A-REPO.md) and use `scripts/prepare-existing-repo.ps1`. It prepares a safe feature branch and instructions for Claude Code to integrate with your existing code, without overwriting it.

# Chess Round ♞

A starter web application for **in-person, single round-robin chess tournaments**. It uses Next.js 16, TypeScript, Clerk, Supabase and GitHub/Vercel deployment. Includes a manual result-entry dashboard, public standings, seeded demo event, PGN board recorder/replay, automated scheduling tests, and Windows PowerShell onboarding.

> **The default deployed app is DEMO MODE.** All demo names, results and interactions are illustrative and not persisted. Enable Clerk + Supabase and run the migration to use the real event workflow.

**New teammate? Start with [`START-HERE-FOR-TEAMMATE.md`](START-HERE-FOR-TEAMMATE.md)**. It contains a copy/paste Claude Code onboarding prompt, a setup walkthrough, and a checklist of remaining responsibilities.

## Quickest path to a live starter URL

1. Extract this ZIP on the owner's Windows computer, open PowerShell in the project directory.
2. Install **Node.js LTS**, **Git**, and **GitHub CLI** (`winget install --id OpenJS.NodeJS.LTS`, `winget install --id Git.Git`, `winget install --id GitHub.cli`). Restart PowerShell afterwards.
3. Execute `powershell -ExecutionPolicy Bypass -File .\scripts\setup-owner.ps1 -RepoName chess-round-robin -TeammateGitHubUsername FRIEND_GITHUB_HANDLE`. The script installs packages, runs checks, creates a GitHub repo, pushes `main` and sends a collaborator invitation. Requires GitHub login and that the repo name is available.
4. Visit https://vercel.com/new → **Import Git Repository** → select it → Framework **Next.js** → Deploy. First deployment has a **public preview with fictional players and local result simulation**. No secrets required for initial demo deploy.
5. Verify the public URL. Go to Project → Settings → Git; production branch must be `main`.
6. Connect Clerk and Supabase when ready for real registration/results: see [Deployment instructions](docs/DEPLOYMENT.md).

The GitHub repository and Vercel project are **not** created automatically merely by downloading this ZIP. You must run the owner script and authorize the corresponding provider interfaces. Vercel import is manual.

## Student #2 on Windows

After accepting the GitHub collaborator invite, obtain `scripts/setup-teammate.ps1` from your friend (or clone the repo). Then:

```powershell
.\scripts\setup-teammate.ps1 -RepoUrl "https://github.com/OWNER/chess-round-robin.git" -InstallClaude
```

The script checks Node/Git, clones the repository, installs dependencies, creates a local `.env.local` file with blanks, and starts `http://localhost:3000`. It will not install missing Node/Git silently. Read [the novice guide](docs/TEAMMATE_GUIDE.md) before making edits. For new feature branches:

```powershell
.\scripts\new-feature.ps1 -Name public-leaderboard-card
claude
```

`claude` may require first-time sign-in with an eligible Anthropic account or API billing. ChatGPT Plus does not cover Claude Code usage.

## Developer commands

```bash
npm install
npm run dev
npm run typecheck
npm test
npm run build
```

Production should use `npm ci` after `package-lock.json` has been committed by the owner script.

## Environment variables

Copy `.env.example` to `.env.local`. Never commit `.env.local`:

- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`: Clerk public key
- `CLERK_SECRET_KEY`: Clerk secret key (server only)
- `SUPABASE_URL`: Project URL
- `SUPABASE_SERVICE_ROLE_KEY`: service role (server only; bypasses RLS)
- `ADMIN_CLERK_USER_IDS`: comma-separated **Clerk user IDs** of trusted organizers

Set the same values in Vercel Project Settings → Environment Variables, then redeploy. Create the database tables and server-only RPC functions by running [`supabase/schema.sql`](supabase/schema.sql) in Supabase SQL Editor first.

## Tournament logic

For N players, the schedule contains N×(N−1)/2 games. Every pair meets once, and each player plays N−1 games. For odd N, one player has a bye each round and no automatic point is awarded. Pairings do **not** change based on scores. The app computes live standings and provisional Sonneborn–Berger tiebreaks. `src/lib/tournament.ts` is the single source of truth.

## Security / limitations

- Admins are explicitly allowlisted by Clerk ID; authorization occurs in server routes.
- Supabase uses RLS with **no direct browser policies**; the server service role is the only DB client. Never use a service key from browser code.
- Finalized results cannot be edited via the MVP admin UI; corrections need a separately audited workflow.
- Match PGN is validated by chess.js when submitted. The app does not assert that an entered result follows from the final board position; games may end by resignation, timeout, etc.
- This is a technical starter, not a certified FIDE pairing/arbitration tool; review applicable event rules and the chosen tie-break order.
- Public leaderboard currently shows data from the most recently created tournament; use direct `/t/{id}` links for earlier tournaments. The admin dashboard handles one active event at a time in this starter.
- Vercel Hobby deployments can be rejected when commits are authored by a collaborator who is not the Hobby team owner. For seamless two-author Git-based deployments choose a Vercel Pro team; see docs.

## Key files

`CLAUDE.md` agent rules · `docs/DEPLOYMENT.md` infrastructure · `docs/TEAMMATE_GUIDE.md` novice instructions · `docs/IMPLEMENTATION_PLAN.md` prioritized backlog · `supabase/schema.sql` Postgres setup · `tests/tournament.test.ts` scheduler tests
