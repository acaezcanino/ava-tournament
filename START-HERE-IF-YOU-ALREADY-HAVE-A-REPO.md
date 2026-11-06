# Already have a GitHub repo? Use this workflow instead.

**Do NOT run `scripts/setup-owner.ps1` inside your existing project.** That script is designed to initialize/push a new starter and is not a migration tool.

This package supports **Claude-assisted, non-destructive integration** with an existing project. It will create a separate feature branch and an integration task file; Claude Code then makes the actual code changes after inspecting your repository. This prevents automatically overwriting code or changing your existing Git history.

## Windows instructions (beginner-friendly)

1. Download/extract this ZIP. Keep its folder separate from your existing Git repository.
2. Open your own GitHub repo on your computer (clone it first if needed):

   ```powershell
   git clone https://github.com/OWNER/EXISTING-REPO.git
   ```

   Replace `OWNER/EXISTING-REPO` with your actual repo URL, and make sure you have permission to clone it.

3. Save any changes in your existing repo: commit or stash. The preparation script refuses to run if there are uncommitted changes.
4. Open PowerShell **inside this extracted starter folder**, then run (adjust the path):

   ```powershell
   .\scripts\prepare-existing-repo.ps1 -RepoPath 'C:\Users\YourName\Projects\EXISTING-REPO'
   ```

   If Windows blocks script execution, use:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\prepare-existing-repo.ps1 -RepoPath 'C:\Users\YourName\Projects\EXISTING-REPO'
   ```

5. The script creates a `feat/chess-round-robin-...` Git branch in the existing repository and writes two new documents under `docs/chess-integration/`. **It does not overwrite the existing application or push anything.**
6. Open PowerShell in your **existing repo**, launch Claude Code using `claude`, and say:

   > Read `docs/chess-integration/CLAUDE_TASK.md` and follow it. Audit this repository, use the separate chess starter as reference, and implement the simplest working demo on this feature branch. Guide me through anything requiring manual action.

7. Claude Code should inspect and adapt the project, install necessary dependencies, set up formatting and tests, run a local build, and explain missing Supabase/Clerk/Vercel steps. **It cannot connect or publish services without appropriate account access/approval.**
8. Review the changes and open a pull request. Merge after checks pass. A Vercel project connected to `main` will deploy merges subject to your plan and permissions.

## What 'automatic' means

- **The PowerShell script automatically:** checks for Git, ensures a clean repo, starts a safe feature branch, inventories existing files, writes integration instructions for Claude.
- **Claude Code then does most development work:** merging the Next.js starter with existing files, dependency setup, formatting, tests, and build fixes.
- **A human still must do:** login, approve access, review PR, add environment variables, and configure GitHub/Vercel/Clerk/Supabase when ready.

If her repo contains almost no useful code and you're okay discarding it, you can instead create a fresh repository using `scripts/setup-owner.ps1` in the extracted starter; that is a different workflow.
