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

## Database tests

Files in `supabase/tests` start with `\ir helpers.psql`, which creates invented people and teams inside the test's own transaction. Everything is rolled back at the end.
