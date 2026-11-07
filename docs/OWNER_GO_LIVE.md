# Go live: owner checklist

For the owner of the GitHub repo and the Vercel project. The code is finished, so this is one merge and six settings. It takes about 30 minutes, and you do not need to run anything on your computer.

You can stop after any step. The site stays in safe demo mode until the last setting in step 4 is on.

## 1. Merge the pull request

1. Open [PR #5](https://github.com/acaezcanino/ava-tournament/pull/5) and review it.
2. Check that the `verify` check is green. The **Vercel check is expected to be red**: Vercel blocks previews for commits by anyone outside your team.
3. Choose **Create a merge commit**, not squash or rebase. Vercel Hobby only deploys commits by the project owner, and the merge commit is yours.
4. In Vercel, open **Deployments** and wait for the newest one to say **Ready**. This is the first time Vercel builds this code.
5. Open https://ava-tournament.vercel.app. You should see the new white and blue design, still labelled as a preview with fictional data.

If the build fails, the previous version stays live. Send the build log to the team before going further.

## 2. Supabase (the database)

1. At https://supabase.com/dashboard, click **New project**. Use a new project rather than an old one, because the old prototype's tables are not compatible.
2. Save the database password in a password manager and wait for setup to finish.
3. Open [`supabase/schema.sql` on main](https://github.com/acaezcanino/ava-tournament/blob/main/supabase/schema.sql) and copy the whole file. It must come from main after step 1.
4. In Supabase, open **SQL Editor**, click **New query**, paste the file and click **Run**. You should see "Success".
5. Open **Project Settings**, then **API**, and keep the page open for step 4. You need the **Project URL** and the **service_role** key (labelled "secret" in newer dashboards).

## 3. Clerk (sign-in)

1. At https://dashboard.clerk.com, click **Create application** and turn on **Email** sign-in.
2. Open **API keys** and keep the page open for step 4. Use the **development** keys, which start with `pk_test_` and `sk_test_`.
3. Open **Users**, click **Create user** and add yourself with the email you will sign in with. Copy the **User ID**, which starts with `user_`. Add anyone else who will run events the same way.

**Why development keys:** Clerk's production keys [do not work on `vercel.app` addresses](https://clerk.com/docs/guides/development/deployment/vercel). They need a domain you own. Development keys allow up to 100 accounts, and spectators do not need one. Clerk does not recommend them for production workloads, so buy a domain and move to production keys if this outgrows a club event. Accounts do not carry over to production keys.

## 4. Vercel (turn it on)

In the `ava-tournament` project, open **Settings**, then **Environment Variables**, and add these six for **Production**:

| Name                                | Value                                      |
| ----------------------------------- | ------------------------------------------ |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key (`pk_test_...`)      |
| `CLERK_SECRET_KEY`                  | Clerk secret key (`sk_test_...`)           |
| `ADMIN_CLERK_USER_IDS`              | Your user ID. Separate several with commas |
| `SUPABASE_URL`                      | Supabase Project URL                       |
| `SUPABASE_SERVICE_ROLE_KEY`         | Supabase service_role key                  |
| `ENABLE_LIVE_EVENTS`                | `true`                                     |

Then open **Deployments**, click the three dots on the newest one and choose **Redeploy**. Settings only take effect after a redeploy.

Never put the two secret keys in chat, in GitHub, or in a name starting with `NEXT_PUBLIC_`.

## 5. Test it

1. Open the site. The preview banner should be gone.
2. Open `/admin` while signed out. You should not see the console.
3. Sign in. `/admin` should open.
4. Create a small event with 4 players and press **Generate all pairings**.
5. Press **Start round 1**, enter one result and check the standings.
6. Open the venue display on the screen you will use, and the event page on a phone.

The full list is in [Part E of the deployment guide](DEPLOYMENT.md#part-e-verification-checklist). A test event cannot be deleted from the site, so cancel it with a reason when you finish. The next event can then be created.

## If something goes wrong

- **Back to demo mode:** set `ENABLE_LIVE_EVENTS` to `false` and redeploy. Saved data stays in Supabase.
- **Back to the old site:** in **Deployments**, open the previous version and choose **Instant Rollback**.
- **`/admin` refuses you:** check that your user ID has no spaces and belongs to the Clerk app whose keys you added, then redeploy.
- **A page shows an error after step 4:** check that the schema ran in the same Supabase project as the URL you added.

More detail on every step is in the [deployment guide](DEPLOYMENT.md).
