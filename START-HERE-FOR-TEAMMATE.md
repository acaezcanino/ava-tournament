# START HERE — chess platform (beginner teammate)

You can use **Claude Code** to do most of the coding. Your job is to check what it proposes, test locally, and submit a GitHub pull request so your teammate can review it. You do **not** need to know Next.js to get started.

## First: important distinction

- The `.zip` is a **starter codebase**, NOT a live website or an already-created GitHub repository.
- The project owner must create the GitHub repo and deploy it to Vercel (see `docs/DEPLOYMENT.md`).
- You should have your own GitHub account. Accept your collaborator invitation before cloning.
- Claude Code needs its own Anthropic login or API billing; ChatGPT Plus does not include Claude Code access.

## Windows setup (after owner has pushed the repo)

1. Install **Node.js LTS** and **Git**; restart PowerShell after installation:

```powershell
winget install --id OpenJS.NodeJS.LTS --exact
winget install --id Git.Git --exact
```

2. Optionally install **Claude Code** (if not already installed), then restart PowerShell:

```powershell
winget install --id Anthropic.ClaudeCode --exact
```

3. Download this ZIP, extract it, and open **PowerShell in the extracted folder**.
4. Run (change `OWNER` to the actual GitHub username or organization):

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup-teammate.ps1 -RepoUrl "https://github.com/OWNER/chess-round-robin.git"
```

5. You will see the app at `http://localhost:3000`. Press **Ctrl+C** to stop it. Then type `claude` in the project folder and follow the prompt below.

If authentication fails, do **not** paste secrets into Claude prompts or GitHub issues. Ask the project owner to help with GitHub permissions.

## Prompt to paste into Claude Code

```text
I'm a beginner collaborating with another developer on this in-person chess tournament web application. Read CLAUDE.md, README.md, docs/TEAMMATE_GUIDE.md, docs/IMPLEMENTATION_PLAN.md and docs/DEPLOYMENT.md before changing anything.

Our application is SINGLE ROUND-ROBIN ONLY: each player faces every other player exactly once; pairings are fixed upfront and DO NOT change based on points. Admins manually enter results. Players and spectators read scores, pairings, standings, and the PGN move-recording board.

Act as my patient senior engineer and coding partner. Start by inspecting the repository and tell me:
1. What currently works, what is simulated, what is not implemented, and any blockers to real production use.
2. Which essential external credentials, projects and approvals the owner still needs to configure (GitHub, Vercel, Clerk, Supabase). Never ask me to paste secrets into this chat.
3. The safest first issue I can implement without altering production authentication, the database schema, or official tournament result logic.

For each coding task, propose a short plan and ask for my approval BEFORE destructive commands or production changes. Make the code changes yourself on a new `feat/` branch, explain what changed in beginner language, and run `npm run typecheck`, `npm test` and `npm run build` where possible. If a command fails, diagnose and fix it; don't claim success until verified. Never force-push, never commit credentials, never push directly to main. After local checks, help me open a GitHub pull request for owner review.

Guide me ONE ACTION AT A TIME and tell me precisely what to click or type, then wait for my confirmation when an external sign-in or manual website action is required. Keep a checklist of completed, remaining and blocked steps.
```

## Before opening a PR

```powershell
npm run typecheck
npm test
npm run build
git status
```

Claude may create and test code, but it **cannot substitute for the project owner's approval** to access GitHub/Vercel/Clerk/Supabase or prove a production deployment works unless the necessary accounts are connected.

## Where to find help

- `CLAUDE.md` — project rules that Claude should follow.
- `docs/TEAMMATE_GUIDE.md` — day-to-day workflow and beginner troubleshooting.
- `docs/IMPLEMENTATION_PLAN.md` — prioritized backlog and missing features.
- `docs/DEPLOYMENT.md` — setup for the project owner and environment variables.
