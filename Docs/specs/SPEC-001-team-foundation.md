# SPEC-001 — Team foundation: sign-in, setup and joining

> **Key:** FOUND — rule IDs read `BR-FOUND-1`, criteria `AC-1`
> **Status:** Reviewed
> **Created:** 2026-11-30
> **Last updated:** 2026-12-02
> **Sources:** [Product doc](../MWCL%20Club%20App%20—%20MVP%20Spec.md) (Anshuman, Nov 30, 2026) — referred to below as **PD**; Anshuman's answers in the spec sessions of 2026-11-30, 2026-12-01 and 2026-12-02 — referred to as **A-2026-11-30**, **A-2026-12-01** and **A-2026-12-02**; `CLAUDE.md` Conventions — **CONV**

## 1. Problem

The pilot team's 18 players exist only as a WhatsApp group. Nobody has a record of who is in the team, who is captain, vice-captain or admin, or who is registered with MWCL. Without that record, F1–F3 can't decide who may see or change anything. The roadmap gate for weeks 1–2 is "your 18 players can sign in" (PD, Roadmap 1).

## 2. Scope

**In scope**

- Sign-in with Google; sign-in with an email magic link once email sign-in is enabled in the auth settings (BR-FOUND-2).
- One-time creation of the team and its first captain/admin, using a setup code, and the operator step that generates that code (§9).
- One team invite link: joining with it, and the admin regenerating it.
- Membership: a set of roles, active/removed status, and the MWCL-registered flag (stored here, set in SPEC-002).
- Own full name, and the photo the sign-in provider supplies.
- Team screen: roster with roles, and the invite link for admins (PD, Key screens 5).
- The team-scoped access rule that every later spec relies on: who counts as a member, and how a role check is asked.
- Audit entries for team creation, joins and invite-link regeneration (BR-FOUND-14).
- Keeping the free database awake (PD, Free-tier limits).

**Out of scope**

- Changing roles, setting the MWCL-registered flag, removing and restoring members: [SPEC-002](SPEC-002-managing-members.md).
- Phone, playing role, uploaded photos and the Me screen: [SPEC-003](SPEC-003-player-profile.md).
- Fixtures, venues, availability, selection, umpiring: their own specs, written later.
- Push and email notifications, notification settings and the install walkthrough: the Notifications spec, not written yet.
- Approved breaks (injury, travel) that exclude a player from umpiring: the umpiring spec.
- More than one team per deployment, team switching, creating a second team: PD non-goal "Multi-team or league-wide admin".
- Season rollover and editing team details after setup.
- A player leaving the team on their own, and account deletion (SPEC-002 §11).
- A screen for reading the audit log.
- Demo mode and the "Log in as captain" button: PD, roadmap step 5.

**Depends on:** nothing. Every later spec depends on this one.

## 3. Behavior

### 3.1 Entities

| Entity | What it holds | Source |
|---|---|---|
| Profile | One per login. Full name and photo. SPEC-003 adds phone and playing role. | PD, Basics; PD, Data model |
| Team | Name, league, season. The app creates one per deployment in the MVP (BR-FOUND-3). | PD, Data model; PD non-goals |
| Membership | Links a person to a team: a **set of roles**, a status (`active` or `removed`), the MWCL-registered flag and the date joined. One per person per team. | PD, Data model; A-2026-11-30 (roles as a set; flag on membership) |
| Invite link | The team's single current join link. | PD, Basics; A-2026-11-30 |
| Audit entry | Team, who acted, the action, the entity it applies to, the state before and after, and the time. | PD, Data model (`audit_log`) |

**Roles** are any non-empty set drawn from `player`, `vice_captain`, `captain` and `admin`. The permissions of each role are defined by the PD "Users and roles" table, not here. This spec implements the "Invite" part of its last row; SPEC-002 implements the rest of that row and "Mark a player MWCL-registered". Roster visibility comes from PD Key screens 5 ("Team: roster, roles") and the PD security checklist.

**A member** means a person with an **active** membership in the team. Every team-scoped permission in this and later specs is asked as one question: does this person have an active membership in team T that holds at least one of roles R? The question is answered in one place in the database (CONV, "Security lives in the database").

### 3.2 Membership states

```mermaid
stateDiagram-v2
    [*] --> active: claim setup (first admin) / join via invite link
    active --> removed: SPEC-002
    removed --> active: SPEC-002
```

A removed membership is kept so that past records (XIs, duties, audit entries) still show who it was. It grants nothing: a removed person has the same access to that team as a stranger.

### 3.3 Sequences

*Pre* lists what must hold for the sequence to succeed. When a pre-condition fails, the operation returns the error §5 names for it.

**S1. Sign in**

- *Pre:* none.
- 1. The person chooses Google or, if it's offered, an email magic link.
- 2. On their first sign-in a profile is created. If the provider supplies a name and photo, those are used; the photo is kept as a link to the provider's image.
- 3. Where they land:
  - sign-in started from an invite link → back to S3 step 1;
  - no active membership and no team exists yet → the setup screen (S2);
  - no active membership and a team exists → a "Not in a team yet — open your team's invite link" screen, with no team data;
  - active member with no full name → the name prompt (BR-FOUND-11), then Home;
  - otherwise → Home.
- *Post:* exactly one profile exists for the login. Signing in again creates nothing new.

**S2. Claim setup (first team and admin)**

- *Pre:* signed in; no team exists; a setup code hash is stored (§9).
- 1. The person enters the setup code, team name, league (prefilled "MWCL") and season.
- 2. The database runs these checks in this order and returns the first failure:
  - a team already exists → `SETUP_ALREADY_CLAIMED`;
  - no setup code hash is stored → `SETUP_DISABLED`;
  - the entered code doesn't match the stored hash → `SETUP_CODE_INVALID`;
  - team name, league or season fails its limits (§5) → `VALIDATION_FAILED`.
- 3. In one transaction, which re-checks that no team exists:
  - the team is created;
  - the person gets an active membership with roles {player, captain, admin}, MWCL-registered unset;
  - an invite link is issued;
  - an audit entry `team.created` is written.
- 4. If the claimant's profile has no full name, they get the name prompt before Home (BR-FOUND-11).
- *Post:* a team exists, so every later claim fails at step 2 with `SETUP_ALREADY_CLAIMED`, whatever code is entered. The setup screen is no longer shown.

**S3. Join via invite link**

- *Pre:* the link is the team's current one.
- 1. Opening the link shows "Join {team name}". A person who isn't signed in signs in (S1) and comes back to this step.
- 2. If they already hold a membership in the team:
  - active → they go to Home and nothing changes;
  - removed → the join is refused with `MEMBERSHIP_REMOVED` ("Ask your team admin to restore you").
- 3. Otherwise, in one transaction:
  - an active membership is created with roles {player}, MWCL-registered unset and today's join date;
  - an audit entry `member.joined` is written.
- 4. If their profile has no full name, they get the name prompt before Home (BR-FOUND-11). The same applies on the "already active" branch of step 2.
- *Post:* exactly one membership for this person in this team.

**S4. Regenerate invite link** (admin)

- *Pre:* member with `admin`.
- 1. A new link is issued and the previous one stops working at once.
- 2. An audit entry `invite.rotated` is written in the same transaction.
- *Post:* only the new link works. Existing memberships are untouched.

**S10. View the team**

- Members see every active member's name, photo and roles.
- Admins also see the current invite link with Copy and Regenerate.

**S11. Keep the database awake**

- The project's database receives a light read at least once a day. This stops Supabase from pausing an idle free project (PD, Free-tier limits).

## 4. Rules

| # | Rule | Source |
|---|---|---|
| BR-FOUND-1 | Google sign-in MUST be available. | PD, Basics; PD, Roadmap 1 |
| BR-FOUND-2 | Email magic-link sign-in is governed by one switch: whether email sign-in is enabled in the auth provider's settings (§9). While it is disabled, the option isn't shown and the auth provider refuses magic-link requests. **[DIRECTIONAL]**: assumes custom SMTP lands after week 1; the built-in Supabase email only reaches the project's own team members. | PD, Free-tier limits; PD, Roadmap 1 |
| BR-FOUND-3 | Setup MUST create a team only while no team exists, and the app MUST offer no other way to create one. Setup MUST be impossible while no setup code hash is stored. The database checks the setup code against a stored one-way hash; the code itself is stored nowhere. Membership and access rules MUST still work for several teams, because the PD data model allows multi-team. | PD non-goals; PD, Data model; A-2026-11-30 (setup claim); A-2026-12-01 (check in the database against a hash) |
| BR-FOUND-4 | Each team MUST have exactly one working invite link. Joining with it gives roles {player} at once, with no approval step. The link doesn't expire by itself. Its token MUST be generated with at least 32 random characters, and an invalid token MUST reveal nothing about any team. | A-2026-11-30; token strength A-2026-12-01, because a guessed token opens the team's roster (BR-FOUND-10) |
| BR-FOUND-5 | A person MUST hold at most one membership per team. | PD, Data model ("drives every RLS check") |
| BR-FOUND-6 | Only active members MAY read a team's data. The exceptions are the yes/no answer to whether any team exists (§7) and the team name shown by a valid invite link (S3). A removed member or a non-member reading team data gets no rows, not an error. | PD, Security checklist; CONV |
| BR-FOUND-7 | Every role set MUST be non-empty and include `player`. **[DIRECTIONAL]**: non-playing admins are out of scope; see SPEC-002 §11. | PD role table (every role holds all Player rights) |
| BR-FOUND-9 | Only `admin` MAY read or regenerate the invite link. | PD role table, last row |
| BR-FOUND-10 | A profile's name and photo are visible to its owner and to anyone who has an active membership in a team where its owner has any membership. | PD, Security checklist |
| BR-FOUND-11 | Full name MAY be empty on a new profile. An active member with no full name MUST get the name prompt before any team screen, whichever way they arrive (S1 step 3, S2 step 4, S3 step 4). A save can't clear it. When set, it is 1–80 characters after trimming. Only the owner can change it. | **[DIRECTIONAL]** |
| BR-FOUND-14 | Every membership change, team creation and invite-link regeneration MUST write its audit entry in the same transaction as the change. A no-op writes no entry. No app role can read audit entries, and only the operations BR-FOUND-17 allows write them. | PD, Data model (`audit_log`: "every … role change"); A-2026-12-01 (the wider list of events); CONV, multi-table writes |
| BR-FOUND-15 | A person with a removed membership MUST NOT rejoin through the invite link. **[DIRECTIONAL]** | PD, Data model (`status` on membership) |
| BR-FOUND-16 | The setup code, invite tokens, sign-in provider tokens, phone numbers and email addresses MUST NOT appear in the app's own log events (§9) or in client-visible errors. | PD, Security checklist; CONV, no service-role key in browser |
| BR-FOUND-17 | Through the app, teams, memberships, invite links and audit entries MUST be inserted, updated or deleted only by S2–S4, or by an operation a later spec defines. The database MUST refuse every other write from every app role, admin included, including direct writes from a signed-in browser. Nobody can read or write the setup code hash through the app; only the operator sets or clears it (§9). | CONV, "Security lives in the database"; A-2026-12-01 |
| BR-FOUND-18 | Automated tests get sessions for seeded test identities through a test-only route that needs local or CI credentials. It MUST NOT depend on any sign-in method being enabled for users, so it is independent of the BR-FOUND-2 switch. Production MUST NOT accept it and MUST hold no seeded test identities. **[DIRECTIONAL]** on the route; the plan confirms it. | CONV (no real personal data in tests); A-2026-12-01; A-2026-12-02 (independent of the email switch) |

## 5. Contracts

Every operation except *Get invite preview* needs a signed-in caller; without one it fails with `UNAUTHENTICATED`. An unknown or replaced token on the preview returns `INVITE_INVALID`. "Member" means an active member of the team the operation targets.

| Operation | Who | Inputs | Returns | Repeat call |
|---|---|---|---|---|
| Claim setup | signed in | setup code (string, req) · team name (1–60, req) · league (1–40, req) · season (1–20, req) | team | `SETUP_ALREADY_CLAIMED` |
| Get invite preview | anyone | invite token (req) | team name | same result |
| Check whether a team exists | signed in | — | yes or no, nothing else | same result until setup is claimed |
| Join team | signed in | invite token (req) | membership | already active → same membership, no write |
| Regenerate invite link | admin | team (req) | new link | issues another new link; each call invalidates the previous |
| Set own full name | signed in | full name (1–80 after trimming, req) | profile | same value → same result |

| Failure | Code | Retryable? |
|---|---|---|
| Not signed in | `UNAUTHENTICATED` | no (sign in first) |
| Lacks the required role, or isn't a member of the target team | `FORBIDDEN` | no |
| Input fails validation (per-field reasons included) | `VALIDATION_FAILED` | no |
| No setup code hash stored | `SETUP_DISABLED` | no |
| Wrong setup code | `SETUP_CODE_INVALID` | no |
| A team already exists | `SETUP_ALREADY_CLAIMED` | no |
| Invite token unknown or replaced | `INVITE_INVALID` | no |
| Joiner has a removed membership | `MEMBERSHIP_REMOVED` | no |
| Any other write to teams, memberships, invite links or audit entries, or any read or write of the setup code hash (BR-FOUND-14, BR-FOUND-17) | refused by the database; no app code path produces one | no |
| Database unreachable or timed out | `UNAVAILABLE` | yes, by the user |

This spec owns the app's error shape. SPEC-002 and SPEC-003 reuse this shape (code, message, per-field reasons) and add their own codes.

## 6. Failure and edge behavior

| Condition | Expected behavior | Recovery |
|---|---|---|
| Two people claim setup at the same moment with the right code | Exactly one team is created. The other caller gets `SETUP_ALREADY_CLAIMED`. | none needed |
| Someone guesses setup codes or invite tokens | Each wrong guess gets `SETUP_CODE_INVALID` or `INVITE_INVALID`. Both secrets are generated with at least 32 random characters (§9, BR-FOUND-4), and that randomness is the defence: guessing is infeasible. Guesses made through the app also log `setup.claim_rejected` or `invite.join_rejected`; guesses sent straight to the database don't reach the app's logs. | Operator regenerates the setup code, or an admin regenerates the link, if a secret may have leaked |
| Same person opens the invite twice at once | One membership (BR-FOUND-5). Both requests end on Home. | none |
| Admin regenerates the link while someone is mid-join on the old one | The join fails with `INVITE_INVALID`. Nothing about the team beyond the error is revealed. | Ask for the new link |
| A signed-in person's membership is `removed` | Their next read returns no team data. The next screen they load shows "Not in a team". | SPEC-002 restores them |
| Google returns no name or photo | The profile is created with neither. The name prompt appears before any team screen (BR-FOUND-11). | — |
| Google sign-in cancelled or failed | Back to the sign-in screen with an error message. No profile is created. | Try again |
| Empty team (just after setup) | The roster shows only the admin, plus an empty state prompting them to share the invite link. | — |
| Cross-team access: a member of team A asks for team B's members or profiles (possible once more teams exist) | No rows for reads; `FORBIDDEN` for writes. | — |
| A signed-in user writes to the database directly with the public key, for example to insert a team or give themselves `admin` | Refused by the database (BR-FOUND-17). Nothing changes. | — |
| No setup code hash stored, before a team exists | The setup screen looks the same; a claim fails with `SETUP_DISABLED`, and the screen then says setup is unavailable. The rest of the app works. | Operator runs the setup-code step (§9); no redeploy needed |
| Keep-alive schedule silently stops: GitHub disables scheduled workflows in a public repo after 60 days with no repository activity, for example in the off-season | No daily read, so Supabase may pause the project. | Re-enable the workflow from the Actions tab, or resume the project in the Supabase dashboard |
| Supabase URL or public key missing | The app fails at startup with an error naming the missing setting. There is no partial mode. | Configure and redeploy |
| Database paused or unreachable | Pages show an "unavailable, try again" state (`UNAVAILABLE`). No automatic retry. | S11 makes this rare; resume the project in the Supabase dashboard |
| Volume | The roster is read without paging: 18 members expected, up to 50 supported (§8). | — |

## 7. Access and data handling

| Action | Required |
|---|---|
| Whether any team exists (yes or no only, used to choose the S1 landing screen) | any signed-in person |
| Read team, roster, roles | active member of that team |
| Read or regenerate the invite link | active member holding `admin` |
| Change a full name | the profile's owner only |
| Read audit entries | nobody through the app (BR-FOUND-14) |
| Claim setup | any signed-in person holding the setup code, until a team exists. The database checks the code (BR-FOUND-3). |
| Insert, update or delete teams, memberships, invite links or audit entries other than as BR-FOUND-17 allows; read or write the setup code hash | nobody, admins included (BR-FOUND-17) |

All team data is scoped by team. Every rule above is enforced in the database and tested both ways: the permitted role can, and every other role and a non-member can't (CONV).

**Personal data fields:** full name, photo, email address (from sign-in), sign-in provider account ID. BR-FOUND-16 governs logging. Seeds, demos and tests use invented people only (CONV).

## 8. Non-functional

- **Members per team:** 18 expected, 50 supported with no paging. Teams created by the app per deployment: 1.
- **Audit entries from this spec:** under 100 per season.
- **Database keep-alive:** at least one read every 24 hours (S11). Supabase pauses free projects after about a week of low activity (PD, Free-tier limits).
- **Screens:** 375 px first, 44 px tap targets, WCAG 2.2 AA, dark mode (CONV).

## 9. Configuration and observability

**Config introduced**

| Name | Required? | Missing or invalid value does |
|---|---|---|
| Supabase project URL and public (anon) key | required | App fails at startup, naming the setting |
| Setup code hash (set by the operator, outside the repo and the app) | optional | No hash stored → setup closed (`SETUP_DISABLED`). The operator runs a one-time setup-code step that generates a code of at least 32 random characters, shows it once and stores only its one-way hash; the code itself is stored nowhere and is never typed in by hand. Running the step again replaces the hash. The hash can be cleared once setup is claimed; claims then return `SETUP_ALREADY_CLAIMED` (S2 step 2). |
| Email sign-in (auth provider setting, with custom SMTP) | optional | Disabled: the magic-link option is hidden and the provider refuses requests (BR-FOUND-2). Enable it only after custom SMTP is configured in Supabase. No app-side copy of this switch. |
| Keep-alive target and credentials (CI secret) | required for S11 | The daily job fails visibly in CI; the app is unaffected. A disabled schedule fails silently (§6). |
| Google OAuth client | required | Configured in the Supabase dashboard, not the app. Without it, Google sign-in fails at the provider step. |
| Test session credentials | local and CI only | Absent: the tests that need a session fail, naming the missing setting. Never set in production (BR-FOUND-18); the AC-23 release check confirms it. |

**Log events worth keeping.** Field names: `user_id`, `team_id`, `reason`. Never names, phones, emails, tokens or codes (BR-FOUND-16).

| Event | Level | Fields |
|---|---|---|
| `setup.claim_rejected` | warn | `user_id`, `reason` (`code_invalid` / `already_claimed` / `disabled` / `validation_failed`) |
| `invite.join_rejected` | info | `user_id`, `reason` (`invalid` / `removed`) |
| `auth.signin_failed` | info | `reason` |

Membership changes are recorded as audit entries (BR-FOUND-14), not as log events.

## 10. Acceptance criteria

| # | Criterion | Tier |
|---|---|---|
| AC-1 | A new seeded test identity signs in through the test route (BR-FOUND-18), sees the "Not in a team" screen (a team exists), and has exactly one profile after signing in twice. | e2e |
| AC-2 | With email sign-in disabled in the auth settings, the magic-link option isn't shown and a direct magic-link request is refused by the auth provider. With it enabled, the option is shown. | integration |
| AC-3 | Claiming setup with the right code creates one team, gives the claimant {player, captain, admin}, issues an invite link and writes `team.created`, all in one transaction. | database |
| AC-4 | Error order follows S2 step 2. After a team exists, a claim returns `SETUP_ALREADY_CLAIMED` even with the hash cleared. Before that: no stored hash → `SETUP_DISABLED`; wrong code → `SETUP_CODE_INVALID`; right code with an empty team name → `VALIDATION_FAILED`. Each rejection logs `setup.claim_rejected`. | integration |
| AC-5 | Two simultaneous valid claims produce exactly one team. | database |
| AC-6 | Joining with the current link creates an active {player} membership and writes `member.joined`. Joining again changes nothing and writes nothing. | database |
| AC-7 | A brand-new seeded test identity opens an invite link, signs in through the test route, returns to the join, completes their name and lands on Home as a member. An active member with no name who signs in again gets the name prompt before Home, and so does a setup claimant with no name. | e2e |
| AC-8 | After the link is regenerated, the old link returns `INVITE_INVALID` without revealing the team name, the new link works and `invite.rotated` is written. Each issued token is at least 32 random characters. | integration |
| AC-9 | A removed person using the current link gets `MEMBERSHIP_REMOVED` and nothing is written. | database |
| AC-12 | Only admins can read or regenerate the invite link. Captain, vice-captain, player and non-member each get `FORBIDDEN` on regenerate and no rows on read. | database |
| AC-14 | A member of team A reads zero members and profiles of team B, and regenerating team B's link returns `FORBIDDEN`. Tested with two seeded teams. | database |
| AC-15 | A removed member reads zero rows of their former team. Active teammates still see the removed member's name and photo. | database |
| AC-16 | Nobody can change another person's profile. | database |
| AC-17 | Name validation (empty, whitespace-only, 80 and 81 characters) matches BR-FOUND-11. | unit |
| AC-19 | An admin sees the invite link on the Team screen; a player doesn't. | e2e |
| AC-20 | The keep-alive read succeeds against a running database and fails its job when the database is unreachable. | integration |
| AC-21 | None of the app's own log events (§9) from the flows in AC-3, AC-4, AC-6, AC-8 and AC-9 contain a phone, email, setup code, invite token or provider token. Checked by scanning the captured events. | integration |
| AC-22 | A signed-in non-member, a player, a vice-captain, a captain and an admin, using the database directly with the public key, can't insert, update or delete any team, membership, invite link or audit entry, can't read any audit entry, and can't read or write the setup code hash. Before any team exists, a signed-in non-member can't store or replace the hash. | database |
| AC-23 | Release check, done by hand on the deployed app before each release and noted in the pull request that ships it: real Google sign-in works; the test route is refused; production holds no seeded test identities; the keep-alive workflow is enabled with a daily schedule. Manual because it needs a real Google account, which tests may not use (CONV), and it inspects production settings. | manual |
| AC-26 | With no team, a signed-in non-member lands on the setup screen. The team-exists check returns only yes or no, with no name, ID or count, before and after a team exists. | integration |
| AC-27 | The operator's setup-code step generates a code of at least 32 random characters, shows it once and stores only its hash; the plain code is nowhere in the database. S2 accepts that code, and running the step again makes the previous code fail. | integration |

## 11. Open questions

None of these block the build.

| # | Question | Who can answer | What unblocks it | Blocks build? |
|---|---|---|---|---|
| Q1 | Who besides Anshuman will be vice-captain or admin in the pilot? | Anshuman | Team decision | no. Roles are set in-app after launch |
| Q4 | The PD's two embedded diagrams (user flows; architecture) aren't readable in the repo copy. Do they add anything about sign-in or joining? | Anshuman | Share the diagrams | no |

## 12. References

- [Product doc](../MWCL%20Club%20App%20—%20MVP%20Spec.md): "Users and roles" (permission table), "Basics", "Data model and security", "Free-tier limits to design around", "Roadmap".
- `CLAUDE.md`, "Conventions" section.
- [Supabase: free project pausing](https://supabase.com/kb/faqs/platform/free-project-pausing), via the PD.
- [Supabase: custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp), via the PD.
- [GitHub: events that trigger workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows): scheduled workflows in public repos are disabled after 60 days without repository activity (checked 2026-12-01).

## 13. Examples

**E1. Invite lifecycle (BR-FOUND-4, BR-FOUND-15).** Asha is an admin. Link L1 is current. Fay has a removed membership.

- Dee joins with L1 → active, {player}.
- Asha regenerates the link → L2. Eve opens L1 → `INVITE_INVALID`; Eve opens L2 → active, {player}.
- Fay opens L2 → `MEMBERSHIP_REMOVED`.
- Dee opens L2 → Home; nothing is written.

## 14. Implementation Plan

Backend 5, frontend 5, combined 8 SP. All rules live in Postgres; the Next.js server calls them and renders. The repo starts with no app code.

**Layout:** `supabase/migrations`, `supabase/tests` (pgTAP) · `src/lib` (env, errors, logging, Supabase client, team operations) · `src/app` (screens, actions) · `tests/integration`, `e2e` · `.github/workflows`.

**Commands:** `pnpm verify` is lint, typecheck and unit tests. `pnpm test:db`, `pnpm test:integration` and `pnpm test:e2e` need the local Supabase stack, which uses ports 553xx so it can run beside other projects. CI runs all four.

**Later specs reuse:** the role check, the audit writer, the error shape, the logger and the test sessions.

### Phase 1: Backend — 5 SP

**Sub-phase 1a — Skeleton**
- [x] Next.js app, lint, typecheck, unit tests, `pnpm verify`, pinned Node 24 (CONV)
- [x] Local Supabase config on its own ports; email sign-in off (BR-FOUND-2)
- [x] Startup check that names a missing Supabase setting (§6)
- [x] CI workflow running verify (CONV)
- **Gate:** verify green; starting without the Supabase URL fails and names it · commit: 8903977

**Sub-phase 1b — Tables and access rules**
- [x] Profiles, teams, memberships, invite links, audit log, setup code hash (§3.1)
- [x] Role check, row-level security on every table, no direct writes (BR-FOUND-6, 9, 10, 17)
- [x] Profile created with the login (S1 step 2)
- **Gate:** AC-14 reads, AC-15, AC-16 and AC-22 green · commit: bcedd22

**Sub-phase 1c — Setup and invite operations**
- [x] Setup-code step, claim, team-exists check (S2, BR-FOUND-3)
- [x] Invite preview, join, regenerate (S3, S4, BR-FOUND-4, 5, 15)
- [x] Audit entry in each transaction (BR-FOUND-14)
- **Gate:** AC-3, AC-5, AC-6, AC-9, AC-12, AC-14 writes green · commit: d89b59e

**Sub-phase 1d — Server layer**
- [x] Session client, error shape, log events, team operations (§5, §9, BR-FOUND-16)
- [x] Test sessions signed with the local key; no route in the app (BR-FOUND-18)
- **Gate:** AC-2, AC-4, AC-8, AC-17, AC-21, AC-27 green · commit: da328a6

**Sub-phase 1e — Keep-alive**
- [x] Daily workflow and its read (S11)
- **Gate:** AC-20 green · commit: 985eeb0

### Phase 2: Frontend — 5 SP

**Sub-phase 2a — Sign-in and landing**
- [x] Sign-in screen, Google, magic link when enabled, callback, sign-out (S1, BR-FOUND-1, 2)
- [x] Landing rules, "Not in a team" and "unavailable" screens (S1 step 3, §6)
- **Gate:** AC-1, AC-26 green · commit: 54ed26d

**Sub-phase 2b — Setup, joining and the name prompt**
- [x] Setup screen, join screen, name prompt (S2, S3, BR-FOUND-11)
- [x] Home placeholder, reached only by named members (S1 step 3)
- **Gate:** AC-7 green · commit: 60bd8ce

**Sub-phase 2c — App shell and Team screen**
- [x] Tab bar with the screens that exist (§8)
- [x] Roster, invite link with Copy and Regenerate, empty state (S10, S4)
- **Gate:** AC-19 green; automated contrast and tap-target checks pass at 375 px in light and dark · commit: c7423d6

### Phase 3: Data migration — none

### Story total: 8 SP

Order is 1a to 1d, then 2a to 2c. 1e needs only 1b. AC-23 is checked by hand at the first release.

## 15. Decision Log

| Date | Decision | Rationale | Impact |
|---|---|---|---|
| 2026-11-30 | A membership holds a **set** of roles, not one role. | PD says one person can hold several roles (captain + admin). A set keeps both labels; a single "highest role" would hide "Captain". (A-2026-11-30) | PD data-model row for `team_members` updated to match |
| 2026-11-30 | The first team and admin are created by a one-time setup-code claim. | Seeding a real admin would put personal data in a public repo (CONV); a create-team screen is multi-team UI, a PD non-goal. (A-2026-11-30) | Adds the setup code config; BR-FOUND-3 |
| 2026-11-30 | The invite link joins immediately as Player, is reusable, doesn't expire, and an admin can regenerate it. | Fastest path for 18 people from one WhatsApp group; regenerating handles a leaked link. (A-2026-11-30) | Membership has no "pending" status |
| 2026-11-30 | The MWCL-registered flag lives on the membership and only captain or admin set it. | It gates umpire eligibility. If players set it themselves, someone could untick it to dodge duty. (A-2026-11-30) | PD Basics bullet and role table updated to match |
| 2026-11-30 | Magic-link sign-in follows the auth provider's own email setting, disabled until custom SMTP exists. **[DIRECTIONAL]** | The PD roadmap ships Google only in weeks 1–2, and the built-in Supabase email can't reach players. One switch, because the magic-link request goes to the auth provider, not through the app. | BR-FOUND-2 |
| 2026-11-30 | The one-team limit applies to the setup path, not to the data: the app creates one team, but access rules work for several. | A data-level limit would make the cross-team test (AC-14) impossible, and the PD data model allows multi-team. | BR-FOUND-3 |
| 2026-11-30 | A new profile may have no name; an active member must set one before any team screen. **[DIRECTIONAL]** | Google may return no name, so a hard "required at creation" rule can't hold. | BR-FOUND-11 |
| 2026-12-01 | The database checks the setup code against a stored one-way hash, and refuses every other way of creating a team or membership or changing roles. | Supabase lets a signed-in browser write to the database directly, so the guard must live there (CONV). (A-2026-12-01) | BR-FOUND-3, BR-FOUND-17; setup code is no longer an app setting; AC-22 |
| 2026-12-01 | The audit log also records joins, removals, restores, MWCL-flag changes, link regeneration and team creation. | All change who can see team data or who may umpire. (A-2026-12-01) | BR-FOUND-14 |
| 2026-12-01 | Google sign-in is proved by a manual release check; automated tests get sessions for seeded test identities through a test-only route that needs local or CI credentials and no user sign-in method. | Automated Google sign-in needs a real account, which tests may not use (CONV). A test sign-in method sharing the email switch would come on in production with magic link. (A-2026-12-01, A-2026-12-02) | AC-1, AC-7, AC-23; BR-FOUND-18 |
| 2026-12-01 | Invite tokens are at least 32 random characters. | A guessed token joins the team and opens its roster. (A-2026-12-01) | BR-FOUND-4; AC-8 |
| 2026-12-01 | Through the app, only S2–S4 and operations later specs define may write teams, memberships, invite links and audit entries, for every role including admin; nobody reads or writes the setup code hash through the app. | Before setup is claimed, a stranger who could store a hash could claim the team; an admin with direct write access could skip the last-admin rule and the audit entry. (A-2026-12-01) | BR-FOUND-14, BR-FOUND-17; AC-22 |
| 2026-12-01 | The setup code is generated by a one-time operator step, never typed in by hand. | The database sees only the hash, so it can't check the code's strength; generating it makes strength hold by construction. (A-2026-12-01) | §9; §6; AC-27 |
| 2026-12-01 | Any signed-in person may learn whether a team exists (yes or no only). | S1 must choose between the setup screen and "Not in a team", and non-members can read no team data. (A-2026-12-01) | §7; S1; AC-26 |
| 2026-12-02 | Managing members and the player profile moved to SPEC-002 and SPEC-003. | Together they size at 13 or more, which must be split. This spec alone meets the "18 players can sign in" gate. (A-2026-12-02) | Rule and criterion numbers that moved are left unused here |
| 2026-12-02 | Test sessions are signed by the test code with the local stack's key. | The app then needs no test route, and production has nothing to switch off: its key is different. | BR-FOUND-18 |

## 16. Changelog

| Date | Change |
|---|---|
| 2026-11-30 | Initial version |
| 2026-11-30 | Self-review fixes: setup error order, single email sign-in switch, examples share a starting team, admin rule approved |
| 2026-12-01 | Stage 2 review fixes: name prompt on every path, validation in setup error order, `MEMBER_NOT_ACTIVE` widened, phone clearing and photo removal, invite token strength, direct-write refusal, audit read/delete refusal, keep-alive 60-day caveat, test-identity sign-in, citation and example fixes |
| 2026-12-01 | Delta review fixes: direct-write rule covers all writes, all roles and the setup code hash; generated setup code; photo link lifetime and owner access; test sign-in limited to local and CI; team-exists readable; `validation_failed` log reason; release check recorded per release; pre-condition meaning stated once |
| 2026-12-02 | Second delta review fixes: audit-read test restored, tests added for the team-exists check, setup-code step and link expiry, write rule leaves room for later specs, test sessions independent of the email switch. Status set to Reviewed |
| 2026-12-02 | Split: S5–S8, BR-FOUND-8, AC-10, 11 and 13 moved to SPEC-002; S9, BR-FOUND-12 and 13, AC-18, 24 and 25 moved to SPEC-003; shared rules and criteria narrowed. Implementation Plan added |
