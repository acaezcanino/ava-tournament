# Contributing

## Workflow

1. Create a branch from `main` named `feat/short-description`. `main` deploys to production, so never push to it directly.
2. Make a focused change. Any change to [`src/lib/tournament.ts`](src/lib/tournament.ts) needs tests in [`tests/`](tests).
3. Run the same checks as CI:

   ```bash
   npm run format:check
   npm run lint
   npm run typecheck
   npm test
   npm run build
   ```

4. Open a pull request and fill in the template. Merge only after CI passes and another person has reviewed it.

## Rules the app depends on

The tournament rules (formats, scoring, byes, tiebreaks) and the security model are listed in [`CLAUDE.md`](CLAUDE.md). Changes that alter any of them need to be called out in the pull request.

## Database changes

Edit [`supabase/schema.sql`](supabase/schema.sql) so it stays safe to run more than once, using `if not exists` and `create or replace`. Never run destructive changes against the shared database without the project owner's approval.

## Secrets

Never commit `.env.local` or paste keys into code, issues or chat. Only `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` is safe for the browser.
