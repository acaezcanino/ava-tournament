# AVA.uprb ♞

A web app for running **in-person round-robin or Swiss chess tournaments**: player registration,
pairings, a time control shown to players, manual result entry by organizers, live standings, and a
venue display for the playing hall (`/display`).

Built with **Next.js 16 + TypeScript**, with **Clerk** (sign-in) and **Supabase** (database) as
optional services. Without them the app runs in **demo mode**: everything works in your browser,
but nothing is saved to a database and all data is clearly labeled as a preview.

## Quick start (Windows PowerShell)

```powershell
npm install
npm run dev
```

Open http://localhost:3000. The public tournament page is `/` and the organizer dashboard is
`/admin` (in demo mode it is a local practice dashboard).

## Commands

| Command                | What it does                                       |
| ---------------------- | -------------------------------------------------- |
| `npm run dev`          | Start the local development server                 |
| `npm test`             | Run the automated tests (Vitest)                   |
| `npm run typecheck`    | Check TypeScript types                             |
| `npm run lint`         | Check code quality with ESLint                     |
| `npm run format`       | Auto-format all files with Prettier                |
| `npm run format:check` | Check formatting without changing files            |
| `npm run build`        | Production build (same as Vercel runs)             |
| `npm run check`        | typecheck + lint + test + build in one go          |
| `npm run test:legacy`  | Run the old Swiss prototype simulation (reference) |

## How the tournament works

- **Choose the format before publishing pairings.**
- **Round robin**: for N players there are N×(N−1)/2 games; every pair meets exactly once.
  Pairings are generated once (circle/Berger method) and never change based on scores.
- **Swiss**: the organizer chooses the number of rounds, and each round is paired from current
  scores once the previous round is finished. No two players meet twice. This is a simplified
  Swiss, not a certified FIDE pairing engine, so arbiters should review each round.
- **Scoring**: win = 1, draw = ½, loss = 0. Forfeits count as a win/loss.
- **Odd number of players**: one player sits out each round. A round-robin bye gets **no** point.
  A Swiss bye gets **1** point, at most once per player.
- **Ranking**: points, then Sonneborn–Berger, then wins (provisional — publish your official
  tiebreak rules before the event).
- Games are played on real boards. Organizers enter only the final result.
- Only allow-listed organizers (Clerk user IDs in `ADMIN_CLERK_USER_IDS`) can change official
  data, and only through server routes.

The logic lives in [`src/lib/tournament.ts`](src/lib/tournament.ts) and is covered by tests in
[`tests/`](tests).

## Project layout

```
src/app/            Pages (/, /t/[id], /admin) and API routes (src/app/api)
src/components/     UI: TournamentView, AdminConsole, MoveRecorder, ...
src/lib/            tournament.ts (pairings + standings), db.ts (Supabase), permissions.ts (admins)
supabase/           SQL schema to run in Supabase
tests/              Automated tests
docs/               Deployment guide, teammate guide, roadmap, integration notes
legacy/             Earlier prototypes, kept for reference (not used by the app)
```

### About `legacy/`

- `legacy/swiss-prototype/` — the original Swiss pairing logic (`swiss.js`) and its test. The
  current tournament format is round robin, so this is kept as reference only.
- `legacy/vite-supabase-prototype/` — the first Vite + Supabase connection test and its database
  schema. **If you already ran that schema in Supabase, read
  [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) before running the new one** — the table names
  overlap.

## Going live (Supabase + Clerk + Vercel)

Follow [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) step by step. Copy `.env.example` to
`.env.local` for local secrets — **never commit `.env.local`** and never put the Supabase
service-role key or Clerk secret key in a `NEXT_PUBLIC_` variable.

Progress and remaining work: [`docs/chess-integration/PROGRESS.md`](docs/chess-integration/PROGRESS.md).
