# Deployment guide: Supabase + Clerk + Vercel

This guide takes you from "demo only" to a live tournament site. Do one step at a time and tick it off. You do not need to understand everything; just follow the steps in order.

**How the pieces fit**

- **Supabase** stores the data (tournaments, players, matches, results).
- **Clerk** handles sign-in. Supabase Auth is NOT used.
- **Vercel** hosts the website.
- The browser never talks to Supabase directly. Only the server does, using a secret key.

**Demo mode:** with no environment variables at all, the site works as a clearly labelled preview with fictional data. Practice events are saved in the current browser only; no official database records are changed. The public `/practice` route remains available even after real services are enabled. Deployment still requires owner approval.

**Project owner:** follow [OWNER_GO_LIVE.md](OWNER_GO_LIVE.md). It is the shortest path and skips the local setup. This guide has the detail behind each step.

**The short version, in order**

1. Create a new Supabase project and run `supabase/schema.sql` (Part A).
2. Create a Clerk application and find your user ID (Part B).
3. Try it on your computer with `ENABLE_LIVE_EVENTS=true` in `.env.local` (Part C).
4. Add the same six settings to Vercel and redeploy (Part D). The Vercel project owner must do this.
5. Run one small test event from start to finish (Part E).

---

## Part A. Supabase (the database)

1. Go to https://supabase.com/dashboard and sign in (GitHub login is fine).
2. Click **New project**. Pick a name (for example `ava-tournament`), choose a region close to you, and set a database password. Save the password in a password manager. Wait until the project finishes setting up.
3. **Decide which case you are in.**
   - **Case 1, a brand-new project (recommended).** Skip to step 5.
   - **Case 2, you used the old Vite prototype and may have already run its schema in this project.** Do step 4 first.
4. **Old prototype schema (read carefully).** The old prototype (`legacy/vite-supabase-prototype/supabase/schema.sql`) created tables with the same names as the new app (`players`, `entries`, `tournaments`) but different columns. They cannot be mixed. The new `supabase/schema.sql` detects this and stops with a clear error before changing anything. Choose ONE option:
   - **Option 1 (safest): use a new Supabase project.** Create another project and continue with step 5 there. Your old project stays untouched.
   - **Option 2: wipe the old tables in this project.** Only if the old tables hold no data you need.
     1. In Supabase open **Table Editor**, look at `players`, `tournaments`, `games`. Do they contain real members or results?
     2. If yes, export each table first: Table Editor, open the table, then **Export** to CSV. You can also check **Database, Backups**.
     3. When you are sure, open **SQL Editor, New query**, paste the whole contents of `supabase/reset_old_prototype.sql`, and click **Run**. It permanently deletes the old tables, policies and functions (`is_admin`, `set_player_pin`, `member_login`). There is no undo.
5. Open **SQL Editor, New query**, paste the whole contents of `supabase/schema.sql`, and click **Run**. Use the file from the same version of the code you are deploying, because older copies lack the columns and functions newer screens need. You should see "Success". It is safe to run again later.
6. Check it worked: open **Table Editor**. You should see `tournaments`, `players`, `entries`, `matches`, `result_audit`, `event_audit`, each marked with RLS enabled.
7. Get your keys: **Project Settings, API** (or "API Keys" in newer dashboards).
   - **Project URL** (looks like `https://abcd1234.supabase.co`) is your `SUPABASE_URL`.
   - The **service_role** key (labelled "secret" in newer dashboards) is your `SUPABASE_SERVICE_ROLE_KEY`.
8. **Keep the service_role key secret.** It bypasses all database protection. Never put it in a variable starting with `NEXT_PUBLIC_`, never paste it in chat, GitHub issues or code, and never commit it.

**Note:** the old prototype used `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` (the public anon key in the browser). That setup is replaced. The new app does not use the anon key at all; any old `VITE_*` variables can be deleted.

---

## Part B. Clerk (sign-in)

1. Go to https://dashboard.clerk.com and sign in.
2. Click **Create application**. Name it, and enable **Email** sign-in (add Google if you like). Create it.
3. Open **API keys**. Copy:
   - **Publishable key** (starts with `pk_`) is `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`.
   - **Secret key** (starts with `sk_`) is `CLERK_SECRET_KEY`. Keep it private.
4. Find **your own Clerk user ID**, needed for `ADMIN_CLERK_USER_IDS`:
   1. Finish Part C and run the site locally, then sign up on it with the account you will use as admin. (If you prefer, sign up later and come back to this step.)
   2. In the Clerk dashboard open **Users** and click your user.
   3. Copy the **User ID** (starts with `user_`).
5. `ADMIN_CLERK_USER_IDS` is a comma-separated list, for example `user_abc123,user_def456`. Only people in this list can open `/admin` or submit official results. Add only people you fully trust.
6. On a `vercel.app` address, use Clerk's **development** keys (`pk_test_`, `sk_test_`). Production keys need a domain you own and do not work on `vercel.app`. Development instances allow up to 100 users, and users do not transfer to a production instance. If you later add your own domain, add it to a Clerk production instance and replace both keys.

---

## Part C. Local setup (`.env.local`)

Use Node 24 (`node --version` starts with `v24`). This branch uses an explicit `ENABLE_LIVE_EVENTS` switch: keep it `false` while checking the demo; after reviewing/applying the compatible schema and adding credentials, set it to `true` for staging verification. Vercel also needs this setting and Node 24. Adding keys alone does not enable database operations.

Dynamic pool settings require the current schema functions and the `tournaments.settings` / `matches.pool_number` columns. Read [EVENT_CONFIGURATION.md](EVENT_CONFIGURATION.md) before upgrading an existing database. No database reset or migration is automatic.

Participant editing and event cancellation also require `entries.player_snapshot`, `tournaments.cancel_reason`, `event_audit`, `update_event_player` and `cancel_tournament` from the current schema. Existing entry snapshots are populated from player profiles only when empty; existing corrections are preserved on reapplication. Review older rosters before upgrading because past profile changes cannot be reconstructed automatically. The `tournaments_one_open_event` index allows only one registration/active event; inspect and resolve any preexisting duplicate open events with the owner before applying it. Do not delete or cancel historical events automatically to make a migration pass.

1. In the project folder, copy `.env.example` to a new file named `.env.local`.
2. Fill in the service values and the live-events switch:
   ```
   NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_...
   CLERK_SECRET_KEY=sk_...
   ADMIN_CLERK_USER_IDS=user_...
   SUPABASE_URL=https://....supabase.co
   SUPABASE_SERVICE_ROLE_KEY=...
   ENABLE_LIVE_EVENTS=false
   ```
   (Leave `ADMIN_CLERK_USER_IDS` empty for now if you do not know your user ID yet.)
3. `.env.local` is git-ignored. Never commit it.
4. Install and start: `npm install`, then `npm run dev`, and open http://localhost:3000.
5. If you did not have your user ID yet: sign in, copy your ID from Clerk (Part B step 4), put it in `.env.local`, and restart `npm run dev`.

---

## Part D. Vercel (hosting)

The `ava-tournament` project already exists on the owner's Vercel account, so for this repo start at step 4 under **Settings, Environment Variables**, then redeploy. Steps 1-3 are only for a new Vercel project.

1. Go to https://vercel.com/new and sign in with GitHub.
2. Under **Import Git Repository** choose **acaezcanino/ava-tournament** (grant Vercel access to it if asked).
3. Set **Framework Preset** to **Next.js**. Leave build and output settings at their defaults.
4. Open **Environment Variables** and add all six names from `.env.example`. Use separate staging credentials for live preview testing. Set `ENABLE_LIVE_EVENTS=true` only after the compatible schema and access controls are verified. Do not add `NEXT_PUBLIC_` to the Supabase or Clerk secret names.
5. Click **Deploy**.
6. After deploying, open **Project Settings, Git** and confirm the **Production Branch** is `main`. Every merge to `main` deploys to production.
7. If you add or change variables later, **redeploy** (Deployments, the three dots, Redeploy) so they take effect.

**Vercel Hobby warning:** Hobby only deploys commits authored by the project owner. If two people author commits, consider a Vercel Pro team, or have the owner merge with **Create a merge commit** so the commit on `main` is theirs. A GitHub push is not proof of a successful deploy; check the deployment says **Ready**. See https://vercel.com/docs/git

---

## Part E. Verification checklist

Go through these on the deployed site.

- [ ] Home page loads. If Supabase or Clerk is not configured, it shows the demo banner (fictional data).
- [ ] After configuring everything, the demo banner is gone and the page shows live data.
- [ ] Signed out, you cannot open `/admin` and visiting it does not show the console.
- [ ] Signed in as an admin, `/admin` opens. Signed in as a non-admin, it does not.
- [ ] Create a tournament in `/admin`. Add at least 4 players (optionally with a rating). Removing a player works while registration is open.
- [ ] Edit one enrolled name/rating before publication; verify the event snapshot and private activity. Older event rosters must remain unchanged.
- [ ] Press **Generate all pairings**. 8 players give 28 games over 7 rounds; 7 players give 21 games with one bye per round. Players can no longer be removed.
- [ ] Press **Start round 1**. Its boards show as playing on `/t/<tournament-id>`. Undo the start, confirm they go back to waiting, then start the round again. `event_audit` has a row for each action with the admin's user ID.
- [ ] Enter a result (with or without PGN). Standings update; entering the same match again is refused.
- [ ] Open **Open venue display** on the screen you will use at the event. Within 15 seconds of a result, the board and standings update. Check that names are readable from the back of the room.
- [ ] Open `/t/<tournament-id>` on a phone and use **Find my board**.
- [ ] On a separate staging event, review/confirm cancellation with a reason. Check the public cancellation notice, preserved results, private activity, and rejection of new/corrected results. Create the next event and verify that the previous `/t/<id>` still works.
- [ ] A signed-out visitor can open `/t/<tournament-id>` and `/api/tournaments/<tournament-id>` (public read, no secrets), but cannot post results (the API returns 403).
- [ ] In Supabase Table Editor, `result_audit` has a row for each result with the admin's user ID.
- [ ] `.env.local` is not in git, and the service_role key is not in the repository or browser bundle.
- [ ] GitHub CI passed and the Vercel deployment is **Ready**.

---

## API error codes (for developers)

| Status | Meaning                                                                         |
| ------ | ------------------------------------------------------------------------------- |
| 400    | Invalid input (message explains which field)                                    |
| 401    | Not signed in (public registration)                                             |
| 403    | Not an admin (admin routes)                                                     |
| 404    | Tournament, player or match not found                                           |
| 409    | Conflict: registration closed or full, pairings locked, match already finalized |
| 503    | Supabase or Clerk is not configured                                             |

## Two-person Git workflow

- Work on a `feat/my-change` branch (see `scripts/new-feature.ps1`), run tests and `npm run build`, open a pull request, and have the other person review it. Merge only after CI passes. Never push directly to `main`.
- Do not run destructive database changes (such as `reset_old_prototype.sql`) without the project owner's approval.
- Keep production keys limited to trusted admins. A teammate working on public UI only needs demo mode.

## Real-world caution

This app is not a full anti-cheat or adjudication product. For public events, add abuse controls, privacy notices, backups, and have organizers review pairings and the tiebreak policy before relying on it for prizes or ratings.
