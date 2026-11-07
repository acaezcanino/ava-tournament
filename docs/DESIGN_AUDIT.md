# AVA design and journey audit

Date: 2026-11-06. Scope: public tournament, onboarding, organizer practice/live screens, responsive behavior and the shared visual system. Work remains on `feat/codex-main-local-verification` / PR #4.

## What the audit found

| Finding                                                                             | User impact                                                     | Change                                                                                |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| The repository says AVA, but the shell says Chess Round                             | The product has no consistent identity                          | AVA wordmark, page title, navigation and footer use one brand                         |
| Dark green cards, oversized heading and repeated warning blocks dominate the screen | Too much competing content before the next useful action        | Warm ivory surfaces, ink text, forest accents, restrained type and consistent spacing |
| Organizer steps are passive labels; history and cancellation precede result entry   | Repeated work gets harder as the event grows                    | Actionable stage links and numbered sections; secondary tools below the main workflow |
| Optional chess notation always occupies a large portion of result entry             | Administrators must pass a chessboard to submit a simple result | Optional move recording disclosed beneath the outcome; filtered match selection       |
| Watch and Play go to the same point                                                 | New visitors must work out which panel they need                | Separate pairings and player-following anchors                                        |
| The first player is silently selected and given “You play” instructions             | A visitor can read another player's board/color as their own    | Explicit name selection across the whole roster; pool follows the selected name       |
| A finished player can see “No scheduled match” while the pool continues             | Completion and unpublished schedules are ambiguous              | Distinct unpublished, individual-complete, pool-complete and cancelled states         |
| Public tabs lack arrow-key navigation and reuse DOM IDs                             | Keyboard navigation and embedded previews are less reliable     | Roving focus, arrow/Home/End handling and unique panel IDs                            |

The initial visual inspection used the rendered local practice screen; the journey audit also reviewed route/component source. Existing browser practice data was preserved. Before this design work, all 209 tests, the production build and both GitHub CI runs passed for commit `67ab013`.

## Product structure

- **Tournament:** event identity/status first; pairings, standings and players are public. An explicit name choice reveals the next opponent and board.
- **Get started:** Watch, Play and Organize each explain one outcome and one next action. Practice links directly to `/practice`, including from the organizer access screen.
- **Organize:** set up → roster → publish → record → review/export. Earlier editable sections remain available before publication; forms preserve their state while disclosed or collapsed.
- **Practice:** the same event workflow with persistent browser-only labeling, sample players, backup/recovery and previous local events.

The design uses reusable tokens and shared component classes so future event views can retain the same navigation, status, actions, forms and tables. Rating remains an imported seed value. The board remains optional capture/replay for physical games. No online chess or tournament-format change is introduced.

## Verification boundaries

Automated journey tests cover explicit player selection, automatic pool selection, distinct completion states, tab keyboard behavior, current navigation and role destinations. The organizer workflow, drafts, backups, corrections, cancellation, authorization and SQL remain regression requirements. Rendered desktop/mobile checks and final test/build results are recorded in the current progress handoff after integration.

Real Clerk sign-in and shared Supabase persistence still require private configuration and a compatible, approved schema migration. Vercel preview access remains a separate owner action. A visual overhaul does not complete those integrations or authorize production deployment.
