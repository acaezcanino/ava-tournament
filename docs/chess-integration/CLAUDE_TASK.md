# Claude Code task — integrate the chess starter into an EXISTING repository

You are helping a beginner student integrate a round-robin chess tournament application into her EXISTING GitHub repository. Work **in the existing repository**, not in the reference starter. Be clear, patient, and do most of the coding once you understand the project.

- Existing Git repo (modify this): `C:devAVA-TOURNAMENT (worktree branch claude/chess-tournament-app-2f0ffa)`
- Reference starter (read files here; don't edit this): `C:devAVA-TOURNAMENTess-round-robin-starter`

## Inspect first

1. Read this repository's `README.md`, `package.json`, lockfiles, `CLAUDE.md` (if present), and any app directories. Read `docs/chess-integration/INTEGRATION_REPORT.md`.
2. Read the starter's `CLAUDE.md`, `README.md`, and `docs/IMPLEMENTATION_PLAN.md`. The starter is a reference, NOT a drop-in replacement.
3. Explain in simple language which code already exists, which features are missing, and whether the repo is a Next.js application already.
4. List changes needed to reach a buildable demonstration. Identify any conflicts between existing code and reference modules before editing.

## Desired architecture and features

- Next.js App Router + TypeScript, using the current supported versions compatible with the existing repo.
- Two UIs: public tournament, participants, round-robin rounds/pairings, standings; private organizer dashboard with manual result entry.
- In-person games only; optional manual PGN move recorder using chess.js. Do NOT attempt to synchronize a physical board automatically.
- **SINGLE ROUND ROBIN**: every unique pair meets exactly once, published pairings do not change based on scores. 1 win, 0.5 draw, 0 loss. For odd player counts, one sit-out each round (no point by default, subject to organizer's official rules).
- Keep chess rating separate from tournament points and placement; label official ratings appropriately.
- Follow any existing design/branding. Prioritize a friendly and polished user experience.
- Clerk sign-in and Supabase persistence are a LATER milestone; first get a functioning honest DEMO, then integrate those services carefully with the owner.

## Safety and collaboration rules

- This is a Git repository with existing content. **Never overwrite existing files indiscriminately, delete code, replace `.git`, reset history, force push, or push to `main`.**
- You are already on a `feat/` branch. Keep work on this branch. Never use tokens or keys in source, comments or commits.
- Integrate in small logical commits. If a package.json exists, MERGE needed dependencies/scripts rather than replacing the file. Do not copy incompatible versions without checking.
- If merging reference files would clash with existing paths, prefer adapting the code and explain what changed.
- Preserve any preexisting auth, database, or hosting configuration until reviewed.
- Ask before irreversible or external actions (GitHub pushes, production deploys, migrations, credential changes). Ordinary code edits and local tests can proceed.

## Deliverables

1. Repo organized into understandable folders, without losing existing code.
2. Working local Next.js demo with chess rounds, standings, next opponent from schedule, and admin UI mock result entry.
3. `npm run typecheck`, `npm run test`, `npm run lint`, and `npm run build` (where scripts are present): run and fix errors. Set up Prettier only after checking existing formatter; provide `npm run format` and `npm run format:check` where appropriate.
4. Clear `README.md` and `.env.example` documenting setup without secrets.
5. CI checks and a production deploy plan for GitHub main -> Vercel (do not assume deploy is live).
6. Write a short `docs/chess-integration/PROGRESS.md` describing what works, what is demo-only, what credentials are needed and what remains.
7. Summarize changed files, tests and failures, and steps for opening a pull request for the experienced teammate to review.

Start with a concise audit and plan, then implement the first working milestone. When manual external account input is needed, explain one action at a time.
