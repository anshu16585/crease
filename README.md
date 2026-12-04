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
