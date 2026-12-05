# Crease

A free mobile web app for one cricket team: who is available, who plays, where and when, and who umpires.

- What it does and why: [product spec](Docs/MWCL%20Club%20App%20—%20MVP%20Spec.md)
- Feature specs: [Docs/specs](Docs/specs)

## Run it locally

You need [pnpm](https://pnpm.io) and Docker. pnpm downloads the right Node version for this project.

```bash
pnpm install
pnpm db:start                 # local Supabase on ports 553xx
cp .env.example .env.local    # then paste PUBLISHABLE_KEY from the output above
pnpm dev                      # http://localhost:3200
```

## Checks

| Command | What it runs |
|---|---|
| `pnpm verify` | lint, typecheck and unit tests; must pass before every commit |
| `pnpm test:db` | database tests (pgTAP) against the local stack: access rules and operations |
| `pnpm test:integration` | the app's server operations against the local stack |
| `pnpm test:e2e` | browser tests at 375 px; builds and starts the app on port 3200 |

Database and integration tests clear the local stack's teams and invented test people (emails ending `@example.test`).

## Database tests

Files in `supabase/tests` start with `\ir helpers.psql`, which creates invented people and teams inside the test's own transaction. Everything is rolled back at the end.

Integration tests create invented people through the local auth admin API and sign them in with a token signed by the local stack's key (`tests/support/people.ts`). No sign-in method is involved, and production's key is different, so these sessions work only locally and in CI. Browser tests put the same session in the cookie the app reads (`e2e/support.ts`).

## First deploy

Everything runs on free tiers. Do these once, in order:

1. **Supabase:** create a project and apply the migrations (`pnpm exec supabase link`, then `pnpm exec supabase db push`).
2. **Sign-in settings** in Supabase → Authentication:
   - Create an OAuth client in Google Cloud and enable the **Google** provider.
   - Turn the **Email** provider **off** if it's on. Magic links stay off until custom SMTP exists; the sign-in screen follows this switch.
   - Set **Site URL** to `https://<your-domain>` and add `https://<your-domain>/auth/callback**` to the redirect URLs. The app sends people back to `/auth/callback?next=…`, so the entry needs the trailing `**`.
3. **Vercel:** import the repo and set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. The build stops if either is missing.
4. **Setup code:** in the Supabase SQL editor run `select private.issue_setup_code();`. It shows the code once and stores only its hash. Sign in to the app, open `/`, and enter the code to create the team; you become its captain and admin. Afterwards you can run `delete from private.setup_code;`.
5. **Keep-alive:** add the repository secrets `KEEP_ALIVE_URL` (the Supabase project URL) and `KEEP_ALIVE_KEY` (its publishable key). The daily workflow fails visibly if the read fails. GitHub turns the schedule off after 60 days without repository activity; turn it back on from the Actions tab.

Email magic links stay off until custom SMTP is set up in Supabase; turning on the Email provider there makes the sign-in screen offer them.

### Release check (by hand, noted in the pull request that ships the release)

- Real Google sign-in works on the deployed app.
- The sign-in screen offers Google only (Email provider off, until custom SMTP exists).
- A session signed with the local stack's key is refused by production.
- Production holds no test people (no emails ending `@example.test`).
- The keep-alive workflow is enabled with its daily schedule.

