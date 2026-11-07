# AVA Tournament ♞

A web app for running **in-person, single round-robin chess tournaments**: player registration,
fixed round-robin pairings, manual result entry by organizers, live standings, and optional move
(PGN) recording.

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

For the latest local acceptance workflow, backup/recovery behavior and service blockers, read [keyless readiness](docs/KEYLESS_READINESS.md).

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

- Organizers can configure capacity, multiple pools, manual player assignments, time control and event notes before publication. Each pool runs an independent round robin. See [dynamic event settings and local test steps](docs/EVENT_CONFIGURATION.md).
- **Round robin only**: for N players in a pool there are N×(N−1)/2 games; every pair in that pool meets exactly once.
  Pairings are generated once (circle/Berger method) and never change based on scores.
- **Scoring**: win = 1, draw = ½, loss = 0. Forfeits count as a win/loss.
- **Odd number of players**: one player sits out each round (a bye) and gets **no** point.
- **Ranking**: points, then Sonneborn–Berger, then wins (provisional — publish your official
  tiebreak rules before the event).
- Games are played on real boards. The online board is only for recording/replaying moves.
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

The project owner can follow the short [`docs/OWNER_GO_LIVE.md`](docs/OWNER_GO_LIVE.md) checklist.
For the detail, follow [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) step by step. Copy `.env.example` to
`.env.local` for local secrets — **never commit `.env.local`** and never put the Supabase
service-role key or Clerk secret key in a `NEXT_PUBLIC_` variable.

Progress and remaining work: [`docs/chess-integration/PROGRESS.md`](docs/chess-integration/PROGRESS.md).
