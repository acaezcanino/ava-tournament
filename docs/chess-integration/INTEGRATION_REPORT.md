# Existing repository integration report

Snapshot taken before integrating the chess round-robin starter (2026-11-06).

- Existing repository: `C:\dev\AVA-TOURNAMENT` → GitHub `acaezcanino/ava-tournament`
- Starter/reference source: `C:\dev\AVA-TOURNAMENT\chess-round-robin-starter` (not modified)
- Work branch: `claude/chess-tournament-app-2f0ffa` (git worktree)

## What existed before

| Item                                           | State                        | Where it went now                                    |
| ---------------------------------------------- | ---------------------------- | ---------------------------------------------------- |
| `swiss.js` — Swiss pairing, standings, Elo     | committed on `main`          | `legacy/swiss-prototype/swiss.js`                    |
| `test.js` — console simulation of swiss.js     | committed on `main`          | `legacy/swiss-prototype/test.js`                     |
| `index.html`, `src/main.js`, `src/supabase.js` | uncommitted in main checkout | copied to `legacy/vite-supabase-prototype/`          |
| `supabase/schema.sql` (players/sections/...)   | uncommitted in main checkout | copied to `legacy/vite-supabase-prototype/supabase/` |
| Vite `package.json` changes                    | uncommitted in main checkout | copied to `legacy/vite-supabase-prototype/`          |
| `.env` with `VITE_SUPABASE_*`                  | uncommitted, git-ignored     | **not copied** (secrets stay where they are)         |

The original files in the main checkout (`C:\dev\AVA-TOURNAMENT`) were not touched.

The repository was **not** a Next.js app before: it was plain JavaScript logic plus a small Vite
page that tested a Supabase connection.

## Conflicts found

1. **Swiss vs round robin** — the old `swiss.js` re-pairs by score; the starter's rules require
   round robin only. Resolution: keep `swiss.js` as reference in `legacy/`, use the starter's
   round-robin scheduler.
2. **Database schema** — both schemas define `players`, `tournaments`, `entries` with different
   columns. The new schema now refuses to run if the old tables are detected; see
   `docs/DEPLOYMENT.md`.
3. **Supabase access model** — the old prototype used the browser anon key with RLS read policies;
   the new app uses a server-only service-role key and no browser policies.
4. **React version** — starter pinned React 19.2.0, but `@clerk/nextjs` 7.9.25 requires ≥ 19.2.3;
   bumped to 19.2.3.
