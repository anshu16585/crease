# Crease

A free mobile web app (PWA) for one MWCL cricket team: availability and team selection, match venue and timing, and a fair umpiring rotation. Pilot: Anshuman's team, 18 players. Product spec: `Docs/MWCL Club App — MVP Spec.md`.

## Stack

Next.js (App Router) + TypeScript · Tailwind CSS + shadcn/ui · Supabase (Postgres, Auth, Storage, pg_cron) · Web Push (VAPID) · Vercel Hobby · Vitest, Playwright, pgTAP · GitHub Actions.

**Everything runs on free tiers.** Don't add a paid service or a dependency that needs one without asking.

## Build pipeline
- Spec folder: Docs/specs/
- Spec ID prefix: SPEC
- Verify command: pnpm verify     # lint + typecheck + unit tests; set up in week 1, ask if it doesn't exist yet
- Project standards (read by every stage, if present):
  - Docs/MWCL Club App — MVP Spec.md   # product scope, roles, data model, fairness algorithm
  - Docs/ARCHITECTURE.md               # create once the seams exist
  - Docs/CONVENTIONS.md                # create once a rule has been decided twice
- Estimation: story points
- Plan phases: backend, frontend, data migration

Every new requirement goes through the `build` skill.

## Conventions

- **Security lives in the database.** Every team-owned table has `team_id` and row-level security; access is checked with one helper (`is_team_role`), never ad hoc in components. RLS is tested in both directions with pgTAP.
- **Multi-table writes** (publish XI, publish umpiring roster) run as one Postgres function in one transaction.
- **The service-role key never reaches the browser.**
- **Mobile first.** Design at 375 px, 44 px minimum tap targets, WCAG 2.2 AA contrast, dark mode.
- **No real personal data in seeds, demos or tests.** The repo is meant to be public.
- **Proportionality.** Name the concrete input that triggers any defensive branch, retry, fallback or abstraction. If you can't, don't add it.

## Commits

One commit per sub-phase, each passing the verify command. Messages describe the behavior change; nothing durable references a plan step, phase number or `.claude/` path. Work on a branch, never directly on `master`.
