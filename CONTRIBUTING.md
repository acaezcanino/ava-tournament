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

Changes that alter any of these need to be called out in the pull request.

### Tournament rules

- Each tournament is a round robin or a Swiss, chosen before pairings are published. There is no elimination format.
- **Round robin:** all pairings are generated once with the circle/Berger method, and every pair plays exactly once.
- **Swiss:** each round is paired from current scores after the previous round is finished, and no two players meet twice.
- A win is 1 point, a draw 0.5 and a loss 0. A draw is a normal final result. A forfeit counts as a win for the opponent but is left out of Sonneborn–Berger.
- Byes only balance odd player counts. A round-robin bye awards no point. A Swiss bye awards one point, at most once per player.
- Ranking is points, then Sonneborn–Berger, then wins. Organizers publish the official tiebreak policy before play.
- A player who leaves keeps their score. Their unfinished games are dropped and nobody is re-paired.
- Games are played on physical boards with physical clocks. The app records only the final result.
- Ratings are optional and for display. The app never calculates or overrides official ratings.

### Security model

- Only signed-in organizers on the server-side allowlist can create tournaments, publish pairings or enter results. Signed-in players can only register themselves, and signed-out visitors can only read public data.
- Every result, correction and player removal is audited.
- Secret keys stay on the server and never get a `NEXT_PUBLIC_` prefix.
- Demo data must stay labeled as a preview.

## Database changes

Edit [`supabase/schema.sql`](supabase/schema.sql) so it stays safe to run more than once, using `if not exists` and `create or replace`. Never run destructive changes against the shared database without the project owner's approval.

## Secrets

Never commit `.env.local` or paste keys into code, issues or chat. Only `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` is safe for the browser.
