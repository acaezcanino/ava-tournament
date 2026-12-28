## Summary

What does this change do?

## How I tested it

- [ ] `npm run format:check`
- [ ] `npm run lint`
- [ ] `npm run typecheck`
- [ ] `npm test`
- [ ] `npm run build`
- [ ] Tested on mobile / desktop as appropriate
- [ ] No secrets or `.env.local` included

## Tournament invariants

- [ ] Round robin: circle/Berger, every pair plays exactly once, pairings never depend on scores
- [ ] Swiss: paired from current scores after the previous round, no repeat opponents
- [ ] Win 1, draw 0.5, loss 0; forfeits count as win/loss but are excluded from Sonneborn–Berger
- [ ] Round-robin byes award no point; a Swiss bye awards one point, at most once per player
- [ ] Ranking is points, then Sonneborn–Berger, then wins
- [ ] Changes to `src/lib/tournament.ts` have tests
- [ ] Demo data stays labeled as a preview

## Risk review

- [ ] No changes to the match format or standings rules (or documented below)
- [ ] Admin routes remain restricted to verified admins
- [ ] No unofficial Elo or rating changes

## Screenshots (if UI changes)

Attach before/after screenshots.
