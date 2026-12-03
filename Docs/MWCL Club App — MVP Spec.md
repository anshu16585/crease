# MWCL Club App — MVP Spec

Nov 30, 2026 · @Anshuman

## Overview

Working name: **Crease**. A free mobile web app that replaces the WhatsApp-and-spreadsheet routine for one MWCL team: who is available, who plays, where and when, and who umpires. The pilot team has 18 players in a 14-team league; the MVP runs on free tiers only.

**Problems it solves (from the pilot team)**

1. **Finalizing the XI is slow.** Captains chase availability across WhatsApp polls and DMs, then post the team late.
2. **Venue and timing get lost.** Ground address, start time and reporting time are buried in chat; players turn up at the wrong ground or late.
3. **Umpiring duty feels unfair.** MWCL assigns umpiring duty to a team for a match, and the team decides who goes. Nobody tracks who has done how many, so the same reliable people get asked every time.

**Goals for the MVP**

- Captain posts the final XI at least 48 hours before every match.
- Every player can see venue, map link and times for their next match in one tap.
- Umpiring duties are assigned by a transparent rotation; the gap between the most and least-loaded player stays at 1 duty or less over a season.
- 15 of 18 players active weekly within 4 weeks of launch.
- $0 running cost.

**Non-goals for the MVP**

- Ball-by-ball scoring and stats (other league tools already cover this).
- Payments and dues collection.
- Multi-team or league-wide admin. The data model allows it; the UI ships for one team first.
- Native iOS or Android apps.

## Users and roles

Four roles, enforced in the database with row-level security, not just hidden in the UI.

| Action | Player | Vice-captain | Captain | Team admin |
| --- | --- | --- | --- | --- |
| See fixtures, venue, XI, umpiring roster | Yes | Yes | Yes | Yes |
| Set own availability | Yes | Yes | Yes | Yes |
| Swap an umpiring duty with a teammate | Yes (needs captain OK) | Yes | Yes | Yes |
| Create or edit fixtures and venues | No | Yes | Yes | Yes |
| Pick and publish the XI | No | Draft only | Yes | Yes |
| Generate and publish umpiring roster | No | No | Yes | Yes |
| Mark a player MWCL-registered | No | No | Yes | Yes |
| Invite or remove players, change roles | No | No | No | Yes |

One person can hold several roles (the captain is usually also team admin). Roles are per team, so the same login can later belong to more than one team.

## MVP features

Three features, one per pain point, plus the basics they need.

**F1. Availability and team selection**

- Each fixture opens an availability poll: *In*, *Out*, *Maybe*, with an optional note ("can bat, can't bowl", "arriving 30 min late").
- Players answer from a notification or the home screen in one tap.
- Captain sees a live board: counts, who hasn't answered, and a one-tap "nudge non-responders."
- Captain drags available players into the XI, marks 12th man and standby, and assigns roles (captain, keeper).
- Publishing the XI locks the selection, notifies the team, and creates a shareable summary for the WhatsApp group.
- Availability deadline per fixture (default: 72 hours before start), after which "no answer" counts as Out.

**F2. Venue and timing**

- Venue library: name, address, map pin, parking notes, ground photo, and which pitch or field number.
- Each fixture shows start time, reporting time (default 45 min before), opponent, format and venue, with an Open in Maps button.
- Match-day card on the home screen: "Next: vs Strikers, Sat 9:00 AM at Shawnee Mission Park Field 2. Report by 8:15."
- Any change to time or venue re-notifies everyone and shows a "changed" badge.
- Add to calendar (.ics download) so the match lands in each player's phone calendar.

**F3. Fair umpiring rotation**

- Captain enters the umpiring duties the league assigns to the team (date, match, venue, slots needed).
- The app proposes umpires using the fairness rules in the algorithm section, shows *why* each person was picked, and lets the captain adjust before publishing.
- Season leaderboard of duties done, so everyone can see the load is fair.
- Players can request a swap; the teammate accepts; the captain approves.
- Track completion: marked done, no-show, or swapped, which feeds the next rotation.

**Basics**

- Sign-in with Google or email magic link; invite link for the team.
- Player profile: name, photo, phone, role (batter, bowler, all-rounder, keeper).
- MWCL-registered flag (required to umpire), held on the team membership and set by the captain or admin, not the player.
- Notifications: web push, with email as backup.
- Installable to the home screen (PWA), works offline for read-only views.

## User flows and key screens

The app runs two loops each week. A player's whole job is one tap to answer, and the captain's is about five minutes to publish.

&#91;embedded content: user flows · match week and umpiring duty\]

Only published steps notify the team; drafts stay private to the captain.

**Key screens (MVP)**

1. **Home:** match-day card, your availability for the next fixture, your next umpiring duty.
2. **Matches:** upcoming and past fixtures; tap one for venue, times, XI and availability.
3. **Availability board (captain):** counts, non-responders, nudge button, drag into XI.
4. **Umpiring:** proposed roster with reasons, season leaderboard, swap requests.
5. **Team:** roster, roles, invite link (admin).
6. **Me:** profile, notification settings, install-app help.

## Fair umpiring algorithm

The app ranks eligible players by a fairness score and proposes the lowest scores. The captain can override, but every override is logged and shown on the season board.

**Step 1. Filter out who can't go**

- Players marked Out or unavailable on that date.
- Players in our own XI if our match clashes with the duty's time window.
- Players on an approved break (injury, travel).
- Players not registered with MWCL; only registered league players may umpire. No umpire certification is needed.

**Step 2. Score everyone left (lower = picked first)**

```latex
\text{score} = 10 \cdot \text{duties}_{season} + 4 \cdot \text{recent}_{4wk} + 6 \cdot \text{noshows} - 3 \cdot \text{swapsTaken} - 2 \cdot \text{weeksSinceLast}
```

- duties = duties completed this season (the main fairness driver)
- recent = duties in the last 4 weeks, so no one umpires back-to-back weekends
- noshows = missed duties count against you, so they come back to you
- swapsTaken = covering for a teammate earns credit
- weeksSinceLast = longer gap moves you up the list

Ties break by who played the fewest matches recently, then at random with a fixed seed so the result can be reproduced.

**Step 3. Explain the pick**

Each proposal shows a one-line reason, for example "Rahul: 2 duties this season (team average 3), last umpired 5 weeks ago." This transparency is what makes it feel fair.

**Fairness target:** across the season, the max minus min duties among regular players stays at 1 or less. The weights are a starting point; tune them after the first month.

The algorithm runs as a pure TypeScript function with unit tests, so it can be shown in interviews and changed safely.

## Data model and security

Postgres on Supabase. Every team-owned table carries `team_id`, and row-level security (RLS) limits reads and writes to members of that team. This is the same tenant-isolation pattern as a B2B SaaS, which makes the leap to multi-team later a UI change, not a rewrite.

| Table | Key columns | Notes |
| --- | --- | --- |
| `profiles` | id (auth user), full\_name, avatar\_url, playing\_role | One per login |
| `profile_phones` | user\_id, phone | Kept apart so a removed player's name can stay visible while their phone doesn't |
| `teams` | id, name, league, season | MWCL team for the pilot |
| `team_members` | team\_id, user\_id, roles (set of player, vice\_captain, captain, admin), status (active, removed), is\_league\_registered, joined\_at | Drives every RLS check |
| `venues` | id, team\_id, name, address, lat, lng, field\_label, parking\_notes, photo\_url | Reused across fixtures |
| `fixtures` | id, team\_id, opponent, venue\_id, starts\_at, report\_at, format, availability\_deadline, status | status: scheduled, changed, cancelled, done |
| `availability` | fixture\_id, user\_id, response (in, out, maybe), note, updated\_at | One row per player per fixture |
| `selections` | fixture\_id, user\_id, slot (xi, twelfth, standby), is\_captain, is\_keeper, published\_at | Locked once published |
| `umpire_duties` | id, team\_id, match\_label, venue\_id, starts\_at, ends\_at, slots\_needed | Entered from league schedule |
| `umpire_assignments` | duty\_id, user\_id, status (proposed, confirmed, done, no\_show, swapped), score\_snapshot, reason, overridden\_by | Keeps the score and reason for audit |
| `swap_requests` | assignment\_id, from\_user, to\_user, status, approved\_by | Player-to-player swaps |
| `push_subscriptions` | user\_id, endpoint, keys | Web push per device |
| `audit_log` | team\_id, actor\_id, action, entity, before, after, at | Every publish, override and role change |

**Security checklist**

- RLS on every table; a helper function `is_team_role(team_id, roles[])` keeps policies short and testable.
- Writes that touch several tables (publish XI, publish roster) run as Postgres functions in one transaction.
- Phone numbers visible to teammates only; never exposed to other teams.
- Service-role key only on the server, never in the browser.
- Database tests for RLS policies (pgTAP) run in CI.

## Tech stack and free-tier architecture

Everything runs on free tiers. The only optional cost later is a custom domain, roughly $10–15 a year.

&#91;embedded content: architecture · 3 free services, 3 helpers\]

The phone talks to the Next.js app on Vercel, which reads and writes Supabase through RLS; reminders and push go out from the server.

| Layer | Choice | Why |
| --- | --- | --- |
| Frontend | Next.js (App Router) + TypeScript | Industry standard; server components keep the phone fast |
| UI | Tailwind CSS + shadcn/ui + lucide icons | Accessible components you own, easy to theme |
| Forms and validation | React Hook Form + Zod | Same schema validates client and server |
| Backend | Supabase: Postgres, Auth, Storage, pg\_cron | Free, real Postgres, RLS built in |
| PWA | Web manifest + service worker (Serwist) | Home-screen install, offline read, push |
| Notifications | Web Push with VAPID keys (`web-push` library) | Free; no third-party service |
| Hosting | Vercel Hobby | Free, preview deploy per pull request |
| Testing | Vitest (unit), Playwright (end-to-end), pgTAP (RLS) | Shows engineering rigour |
| CI | GitHub Actions | Free for public repos |

**Free-tier limits to design around**

- **Supabase pauses idle free projects.** A Free project with too little database activity over a week gets paused ([Supabase](https://supabase.com/kb/faqs/platform/free-project-pausing)). Weekly match use should keep it awake; add a daily GitHub Actions ping as insurance. Free also caps database size at 0.5 GB per project, far more than one team needs.
- **Supabase's built-in email is for testing only.** It is capped at a few emails an hour and only sends to your project's team members ([Supabase](https://supabase.com/docs/guides/auth/auth-smtp)). Use Google sign-in as the main login, and a Gmail account with an app password as free SMTP for magic links. Resend's free plan (100 emails a day) is an option once you own a domain ([Resend](https://resend.com/docs/knowledge-base/resend-sending-limits)).
- **Vercel Hobby is for non-commercial, personal use only** ([Vercel](https://vercel.com/docs/limits/fair-use-guidelines)). A free pilot for your own team fits. Before charging other clubs, move to a paid plan or a host that allows commercial use on its free tier.
- **iPhone push needs a home-screen install.** iOS 16.4 and later support web push only for web apps added to the Home Screen ([Apple Developer Forums](https://developer.apple.com/forums/thread/732594)). Onboarding must walk iPhone users through Share → Add to Home Screen, with email as the fallback.

## Design system and portfolio quality

The goal is an app that looks and feels native on a phone and holds up in a technical interview. Design for one-handed use at the ground: big tap targets, high contrast in sunlight, and the next match always one tap away.

**Look and feel**

- Mobile-first layout at 375 px, bottom tab bar: Home, Matches, Umpiring, Team, Me.
- Palette: deep pitch green as primary, cream background, one amber accent for "needs your action." Full dark mode.
- Type: Inter for UI, tabular numbers for times and counts.
- 44 px minimum tap targets; WCAG 2.2 AA contrast.
- Motion only where it carries meaning: drag-to-select the XI, a check animation when you answer.

**Component inventory (shadcn/ui + custom)**

| Component | Used for |
| --- | --- |
| MatchDayCard | Home screen: next fixture, venue, report time, your status |
| AvailabilityToggle | In / Out / Maybe in one tap, with note |
| AvailabilityBoard | Captain view: counts, non-responders, nudge button |
| SquadPicker | Drag players into XI, 12th, standby; role badges |
| VenueSheet | Bottom sheet with map preview, Open in Maps, parking notes |
| UmpireRosterCard | Proposed umpires with the "why" line, override control |
| FairnessLeaderboard | Season duties per player, team average marker |
| SwapRequestDialog | Ask a teammate to cover a duty |
| InstallPrompt | iPhone Add to Home Screen walkthrough |
| EmptyState, Skeleton, Toast, ErrorBoundary | Polish states on every screen |

**What makes it portfolio-grade**

- Public GitHub repo with a clear README: problem, screenshots, architecture diagram, how to run locally.
- A live demo with seeded fake data (never real phone numbers) and a "Log in as captain" demo button.
- Tests in CI and a coverage badge; RLS policies tested.
- Lighthouse scores of 90+ for performance, accessibility and PWA.
- Short architecture decision records (ADRs) in `/docs`: why Supabase, why PWA, how the fairness algorithm works.
- A 2-minute Loom walkthrough for recruiters.

## Roadmap, risks and open questions

At 1–2 hours a day, the MVP is about 8 weeks to your own team using it on match days. Each phase ships something the team can use.

1. **Weeks 1–2: Foundation.** Repo, CI, Supabase schema and RLS, Google sign-in, team invite link, profiles. Gate: your 18 players can sign in.
2. **Weeks 3–4: Fixtures and venues (F2).** Venue library, fixture list, match-day card, calendar export, change alerts. Gate: next match details live in the app, not WhatsApp.
3. **Weeks 5–6: Availability and selection (F1).** Polls, captain board, squad picker, publish and share to WhatsApp. Gate: one match picked entirely in the app.
4. **Weeks 7–8: Umpiring rotation (F3).** Duty entry, fairness algorithm, roster, swaps, leaderboard. Gate: a month of duties assigned with no complaints.
5. **After MVP: Show and grow.** Polish, demo mode, README, Loom. Then offer it to 2–3 other MWCL teams for free and gather feedback before any pricing.

**Risks**

- *Players don't install the app.* Fallback: every publish also produces a WhatsApp-ready message and email, so nobody is left out.
- *iPhone push is missed.* Fallback: email reminders, and a clear install walkthrough at first sign-in.
- *Captain overrides make the rotation feel unfair again.* Mitigation: overrides are logged and visible on the leaderboard.
- *Employer conflict.* Cricket club software is outside HR and payroll, but confirm your employment agreement's side-project and IP clauses before going public.

**Open questions**

- [ ] Does the league publish fixtures in a format we can import (CSV, website, CricClubs)? Until answered, the captain enters fixtures by hand.
- [ ] Who besides you will be vice-captain or admin in the pilot?

**Decided (Nov 30, 2026)**

- MWCL assigns umpiring duty by team per match; the captain enters each duty and the app picks who goes.
- No certified umpires required. A player must be registered with MWCL to be eligible.
- Pilot: your team, with you as captain and team admin.
- Name: Crease.

**Sources**

- [Supabase: free project pausing](https://supabase.com/kb/faqs/platform/free-project-pausing)
- [Supabase: custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
- [Vercel: fair use guidelines](https://vercel.com/docs/limits/fair-use-guidelines)
- [Resend: sending limits](https://resend.com/docs/knowledge-base/resend-sending-limits)
- [Apple Developer Forums: PWA push on iOS](https://developer.apple.com/forums/thread/732594)
