# Welcome! How to work on Chess Round with Claude Code (Windows)

You do NOT need to know Git or TypeScript deeply to make a useful contribution. Work on small, reviewable changes; keep the production `main` branch safe.

## First day

1. Ask your teammate for the GitHub repository link. Open the invitation email and **Accept invitation**.
2. Install Node.js LTS and Git on Windows, then restart PowerShell:

```powershell
winget install --id OpenJS.NodeJS.LTS --exact
winget install --id Git.Git --exact
```

3. Optional: install Claude Code (requires an Anthropic login/subscription or API billing):

```powershell
winget install --id Anthropic.ClaudeCode --exact
```

4. Get `setup-teammate.ps1` from the project owner and execute from the directory containing it:

```powershell
powershell -ExecutionPolicy Bypass -File .\setup-teammate.ps1 -RepoUrl "https://github.com/OWNER/chess-round-robin.git"
```

If you downloaded the full ZIP, use `scripts/setup-teammate.ps1` from inside it. If the script says it cannot clone, make sure you accepted the GitHub invite, then authenticate Git in your browser. It will start the site at http://localhost:3000. 5. Stop the development server with Ctrl+C. For future sessions open the repository folder and run `npm run dev`.

## Your daily workflow

1. Open a PowerShell window in the repository folder.
2. Start with a new branch:

```powershell
.\scripts\new-feature.ps1 -Name improve-mobile-ranking
```

3. Type `claude` and use this prompt:

> Read CLAUDE.md and docs/TEAMMATE_GUIDE.md. I am a beginner. Help me improve the public leaderboard layout on mobile without changing authentication, database migrations, or tournament pairing logic. Give me one small instruction at a time, explain any command before running it, and run tests before I push. Do not push to main.

4. After Claude finishes, run:

```powershell
npm run typecheck
npm test
npm run build
git status
git add .
git commit -m "feat: improve mobile leaderboard"
git push -u origin HEAD
```

5. Open GitHub in the browser. Choose **Compare & pull request**. Explain the change in a sentence, attach a screenshot if applicable, and request your friend's review.
6. Wait for approval and passing CI. The project owner will merge the PR into `main`.

## Current safe assignment: test organizer recovery on mobile

Start from the latest reviewed feature changes in your own `feat/*` branch, then open `/practice`. Use fictional names; no service keys are needed.

1. Create a four-player event. Correct one name and seed rating before publishing.
2. Publish the schedule, enter one result, then cancel with a reason. Check that the cancellation requires review, the result history stays visible and editing controls disappear.
3. Use **Start another practice event**, confirm saving to history, then review and restore the earlier event. Its names, pairing IDs, result and cancellation should return.
4. Repeat at a narrow mobile width. Report confusing wording, clipped buttons or horizontal scrolling. You may improve spacing, accessible labels and cancellation/history copy in the components, with tests and a PR. Leave scheduling, API routes, authentication and SQL to the owner for this task.

Suggested Claude prompt: “Read CLAUDE.md and docs/TEAMMATE_GUIDE.md. Help me test the practice event lifecycle on mobile, one step at a time. Improve only layout or explanatory copy in ParticipantEditor, EventLifecycle and PracticeHistory. Preserve callbacks and data behavior; do not edit API, auth, SQL or scheduling. Run checks and prepare a PR on my own feature branch.”

## If you get stuck

- `git clone` permission denied → accept invite, sign in with your own GitHub account.
- `node` or `npm` not found → reopen PowerShell after installing Node.
- `claude` not found → restart PowerShell after WinGet installation.
- Package errors → run `npm ci` from repo root; don't delete the lockfile.
- Port 3000 busy → stop the other running app or run `npm run dev -- --port 3001`.
- Site shows Demo mode → expected until the project owner connects services.

## Safety checklist

- Don't send passwords or API keys to Claude, GitHub issues or teammates by message.
- Don't share your `.env.local`; keep it out of Git.
- Don't modify Supabase or Clerk production settings without permission.
- Don't remove data or rewrite history to fix an error. Ask for review.
- Don't run `git push --force` or deploy scripts you don't understand.
- Never press **Confirm official result** for a live competition without checking the physical score sheet.
