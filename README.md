<div align="center">

<img src="public/ava-logo.png" alt="AVA.uprb logo" width="96" />

# AVA.uprb

**A web app for running in-person chess tournaments, with round-robin and Swiss pairing, organizer-only result entry, and a live standings display for the playing hall.**

[![CI](https://github.com/acaezcanino/ava-tournament/actions/workflows/ci.yml/badge.svg)](https://github.com/acaezcanino/ava-tournament/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres-3FCF8E?logo=supabase&logoColor=white)
![Clerk](https://img.shields.io/badge/Auth-Clerk-6C47FF?logo=clerk&logoColor=white)
![Vitest](https://img.shields.io/badge/Tested_with-Vitest-6E9F18?logo=vitest&logoColor=white)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

[Live site](https://ava-tournament.vercel.app) · [Features](#key-features) · [Architecture](#architecture) · [Getting started](#getting-started) · [Testing](#testing)

</div>

---

## Overview

Running a chess tournament by hand means pairing players for every round, adding up scores after each game and keeping a standings sheet the whole room can see. Mistakes are easy to make, and players crowd the organizer's table asking who they play next.

AVA.uprb moves that work into a website. The organizer enters the players once and picks a format. The app then generates fair pairings, adds up the points and puts the boards and standings on a large screen in the hall. Games are still played on real boards with real clocks. The app only records the final result of each game, and only signed-in organizers can enter it.

It is built for chess clubs and student organizations running over-the-board events. From an engineering perspective, the interesting parts are the pairing algorithms, the database rules that keep tournament data consistent, and the separation between a public read-only site and a server-checked organizer workflow.

## Screenshots

<p align="center">
  <img src="docs/screenshots/home-signed-in.png" alt="Home page with the AVA.uprb logo over a chessboard background, signed in as an organizer" width="900" />
</p>

<p align="center"><em>Creating a Swiss tournament: 10 players, 5 rounds, rapid time control. The match and round counts update as you type.</em></p>
<p align="center">
  <img src="docs/screenshots/create-swiss-filled.png" alt="Swiss tournament setup form filled in with a name, venue, 10 players, 5 rounds and a rapid time control" width="900" />
</p>

<p align="center"><em>Venue display for the hall screen: round progress, current boards, points per round and the next round's pairings. Shown in demo mode with sample players.</em></p>
<p align="center">
  <img src="docs/screenshots/venue-display.png" alt="Venue display with round cards, board tiles, a points-by-round standings table and up-next pairings" width="900" />
</p>

<details>
<summary>More screenshots</summary>

<p align="center"><em>The empty Swiss setup form, with a suggested number of rounds for 8 players.</em></p>
<p align="center">
  <img src="docs/screenshots/create-swiss-empty.png" alt="Empty Swiss setup form with 8 player fields and Create bracket disabled" width="900" />
</p>

<p align="center"><em>Only one tournament can be open at a time, so the create page points back to the event in progress.</em></p>
<p align="center">
  <img src="docs/screenshots/create-tournament-open.png" alt="Create page showing that AVA Tournament is still open, with a button to the venue display" width="900" />
</p>

</details>

## Key features

**Tournament setup**

- Choose **round robin** or **Swiss** from the Create menu. The setup page shows the total matches and rounds as you go.
- Enter players one per field, or paste a list to fill the fields at once. Duplicate names are rejected, and an optional checkbox randomizes the seeding.
- Set the number of Swiss rounds, with a suggested default, and an informational time control such as "Rapid · 10 min each".
- **Create bracket** creates the tournament and publishes its first pairings in one step.

**Pairing and scoring**

- **Round robin** uses the circle (Berger) method, so every pair of players meets exactly once and colors are balanced.
- **Swiss** pairs each round from the current scores, never repeats an opponent and gives each player at most one bye.
- Scoring is win = 1, draw = ½, loss = 0. Standings rank by points, then Sonneborn–Berger, then wins, and fully tied players share a place.
- A player who leaves keeps their score. Their unplayed games are dropped and nobody is re-paired.

**Running the event (organizers only)**

- Type each game's points directly on the venue display. Entering one player's score fills in the opponent's, and only 1–0, ½–½ or 0–1 can be saved.
- Fix a mistyped result with **Edit**, including results in earlier rounds. Pairings are never changed by a correction.
- Generate the next Swiss round, end a tournament early, discard one before any results exist, or right-click a name to mark a player as left.

**Public views**

- **Venue display** (`/display`) for the hall screen, refreshing every 30 seconds.
- **Events** page with pairings by round, standings with tiebreaks, the player list and a "find a player" lookup for the next opponent.
- **Results** page with a podium for the top three once the tournament is complete.

**Demo mode**

- With no environment variables, the app runs with sample data and a local practice dashboard. Everything is labeled "Preview only" and nothing is saved.

## Engineering highlights

- **Pure, tested core logic.** All pairing and standings rules live in [`src/lib/tournament.ts`](src/lib/tournament.ts) as pure functions, with no framework or database code. The same functions run on the server when pairings are generated and in the browser when standings are displayed.
- **Swiss pairing search.** Players are ranked by score and paired within score groups, top half against bottom half. A backtracking search avoids repeat opponents, and when few new opponents remain, a second search pairs the most constrained players first. Colors are assigned from each player's color history.
- **Consistency enforced in the database.** Changes to entries, pairings and results go through Postgres functions in [`supabase/schema.sql`](supabase/schema.sql). They lock the tournament row, re-check the rules on the server (no rematches, one bye per player, no results for dropped games) and write the audit row in the same transaction.
- **Defense in depth.** Row Level Security is enabled on all 8 tables with no client policies, so the browser cannot read or write the database directly. Only server code holding the service-role key can. Organizer routes check the signed-in Clerk user against an allow-list, and request bodies are validated with Zod.
- **Full audit trail.** Results, corrections (old and new value), player withdrawals and tournament actions are each recorded with the organizer who made them.
- **Continuous integration.** Every pull request runs formatting, linting, type checking, tests and a production build in GitHub Actions.

## Technology stack

| Category        | Technologies                                                         |
| --------------- | -------------------------------------------------------------------- |
| Language        | TypeScript                                                           |
| Framework       | Next.js 16 (App Router, Server Components, Route Handlers), React 19 |
| Database        | Supabase (PostgreSQL) with Row Level Security and PL/pgSQL functions |
| Authentication  | Clerk                                                                |
| Validation      | Zod                                                                  |
| Chess utilities | chess.js (validates optional PGN move records)                       |
| Styling         | Plain CSS, Hanken Grotesk via `next/font`                            |
| Testing         | Vitest                                                               |
| Code quality    | ESLint, Prettier, `tsc --noEmit`                                     |
| CI and hosting  | GitHub Actions, Vercel                                               |

## Architecture

```mermaid
flowchart LR
    V[Visitor or hall screen] -->|reads pages| N
    O[Organizer, signed in] -->|enters results| N
    O -.->|sign-in| C[Clerk]

    subgraph N[Next.js app on Vercel]
        P[Pages<br/>Server Components]
        R[API route handlers<br/>Zod validation]
        A[Admin check<br/>permissions.ts]
        T[Pairing and standings logic<br/>tournament.ts]
        R --> A
        R --> T
        P --> T
    end

    P -->|service-role key, server only| S
    A -->|verifies session| C
    R -->|calls Postgres functions| S[(Supabase Postgres<br/>RLS on every table<br/>audit tables)]
```

- **Reading** happens in Server Components. They load the tournament with the server-only Supabase client in [`src/lib/db.ts`](src/lib/db.ts) and compute standings with `tournament.ts`.
- **Writing** happens only through route handlers under `src/app/api/admin`. Each one confirms the caller is an allow-listed organizer, validates the request, computes pairings where needed, then calls a Postgres function that re-validates and commits the change in one transaction.
- **Without configuration** the same pages render sample data from [`src/lib/demo.ts`](src/lib/demo.ts), and organizer actions are refused.

### Project structure

```text
ava-tournament/
├── src/
│   ├── app/                 Pages (home, events, display, create, results) and layout
│   │   └── api/             Route handlers: public reads, registration, organizer actions
│   ├── components/          UI: venue display, organizer controls, setup form, podium
│   ├── lib/
│   │   ├── tournament.ts    Pairing, standings and scoring logic (framework-free)
│   │   ├── db.ts            Server-only Supabase access and data loading
│   │   ├── permissions.ts   Organizer allow-list check
│   │   └── demo.ts          Sample data for demo mode
│   └── proxy.ts             Clerk session handling (Next.js 16 proxy)
├── supabase/schema.sql      Tables, Row Level Security, Postgres functions
├── tests/                   Vitest test suites
├── docs/                    Deployment guide, teammate guide, screenshots
├── legacy/                  Earlier prototypes, kept for reference only
└── .github/                 CI workflow and pull request template
```

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org/) 20.9 or newer (CI uses Node 22)
- npm, which comes with Node.js
- Git

### Run it locally in demo mode

No accounts or keys are needed.

```bash
git clone https://github.com/acaezcanino/ava-tournament.git
cd ava-tournament
npm ci
npm run dev
```

Open http://localhost:3000. The site runs with sample players, every page is labeled "Preview only", and the practice organizer dashboard at `/admin` keeps its data in your browser only.

### Connect a real database and sign-in

1. Copy the environment template:

   ```bash
   cp .env.example .env.local
   ```

2. Create a Supabase project, open the **SQL Editor**, and run all of [`supabase/schema.sql`](supabase/schema.sql).
3. Create a Clerk application and copy its keys.
4. Fill in `.env.local`:

   | Variable                            | Where it comes from                                        |
   | ----------------------------------- | ---------------------------------------------------------- |
   | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk → API keys                                           |
   | `CLERK_SECRET_KEY`                  | Clerk → API keys (server only)                             |
   | `ADMIN_CLERK_USER_IDS`              | Comma-separated Clerk user IDs allowed to act as organizer |
   | `SUPABASE_URL`                      | Supabase → Project Settings → API                          |
   | `SUPABASE_SERVICE_ROLE_KEY`         | Supabase → Project Settings → API (server only)            |

5. Restart `npm run dev`, sign in, and use **Create** in the header.

[`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) covers each step in detail, including deploying to Vercel. Never commit `.env.local`, and never prefix a secret with `NEXT_PUBLIC_`.

### Available scripts

| Command                | Description                                    |
| ---------------------- | ---------------------------------------------- |
| `npm run dev`          | Start the development server                   |
| `npm run build`        | Create a production build                      |
| `npm start`            | Serve the production build                     |
| `npm test`             | Run the test suite once                        |
| `npm run typecheck`    | Type-check with the TypeScript compiler        |
| `npm run lint`         | Lint with ESLint                               |
| `npm run format:check` | Check formatting with Prettier                 |
| `npm run check`        | Typecheck, lint, test and build in one command |

## Usage

1. **Create a tournament.** Sign in, open **Create** and pick **Swiss system** or **Round robin**. Name the event, set the player count and enter the names. Then press **Create bracket**.
2. **Show the venue display.** Open `/display` on the hall screen. Visitors see the boards, standings and next pairings, and the page refreshes itself.
3. **Enter results.** As an organizer on `/display`, type `1`, `0` or `0.5` beside a player and press Enter. The opponent's score fills in, and a confirmation appears before the result is saved.
4. **Fix mistakes.** Click **Edit** on a finished board. To reach an earlier round, click its card under **Round progress**.
5. **Advance a Swiss.** When every game in a round has a result, press **Generate round N**. A round robin publishes every round up front.
6. **Finish.** The event completes when the last game is entered, or earlier if you choose **End tournament** in a Swiss. **See results** then opens the podium.

## Testing

The test suite uses [Vitest](https://vitest.dev/) and focuses on the logic that decides who plays whom and who wins.

```bash
npm test
```

| Test file                                  | What it checks                                                                                   |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `schedule.test.ts`                         | Round robin for 2–20 players: each pair once, byes, color balance, determinism, input validation |
| `tournament.test.ts`                       | Round robin for 2–32 players: complete schedules with no player seated twice in a round          |
| `standings.test.ts`                        | Points per result, Sonneborn–Berger, forfeits, tie ordering, shared places, next opponent        |
| `swiss.test.ts`                            | Swiss pairing for up to 128 players: no rematches, one bye each, score groups, color balance     |
| `left-player.test.ts`                      | Withdrawn players keep their score, unfinished games are dropped, nobody is re-paired            |
| `scoreboard.test.ts`                       | Points per round, parsing typed scores, player name lists                                        |
| `current-round.test.ts`                    | Which round is in progress                                                                       |
| `demo.test.ts`, `legacy-preserved.test.ts` | Demo data integrity and the presence of preserved prototypes                                     |

Database rules in `supabase/schema.sql` aren't covered by the automated suite.

## Future improvements

These are not implemented yet:

- A custom domain with Clerk production keys, for public events.
- Managing more than one tournament at a time, with an archive of past events.
- Buchholz and other tiebreaks commonly used in Swiss events.
- Automated tests for the Postgres functions against a disposable database.
- Real-time updates instead of the venue display's 30-second refresh.
- Editing player names and ratings after a tournament is created.
- Rate limiting on the public registration endpoint.

The Swiss pairing is a simplified method, not a certified FIDE pairing engine, so arbiters should review each round for rated events.

## Project history

The project began as a plain JavaScript Swiss-pairing prototype and a small Vite + Supabase connection test. Both are kept in [`legacy/`](legacy) for reference and are not used by the app.

## Author

**Alondra Caez** · [GitHub @acaezcanino](https://github.com/acaezcanino)

## License

Released under the [MIT License](LICENSE).
