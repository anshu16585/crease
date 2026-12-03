# SPEC-001 — Team foundation: sign-in, membership, roles and profiles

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
- Membership: a set of roles, active/removed status, and the MWCL-registered flag.
- Admin actions: change roles, remove and restore members. Captain/admin action: set the MWCL-registered flag.
- Own profile: name, photo, phone, playing role, including clearing the phone and removing the photo.
- Team screen (roster, roles, invite link for admins) and the profile part of the Me screen (PD, Key screens 5–6).
- The team-scoped access rule that every later spec relies on: who counts as a member, and how a role check is asked.
- Audit entries for team creation, joins, role changes, removals, restores, MWCL-flag changes and invite-link regeneration (BR-FOUND-14).
- Keeping the free database awake (PD, Free-tier limits).

**Out of scope**

- Fixtures, venues, availability, selection, umpiring: their own specs, written later.
- Push and email notifications, notification settings and the install walkthrough: the Notifications spec, not written yet.
- Approved breaks (injury, travel) that exclude a player from umpiring: the umpiring spec.
- More than one team per deployment, team switching, creating a second team: PD non-goal "Multi-team or league-wide admin".
- Season rollover and editing team details after setup.
- A player leaving the team on their own, and account deletion (see §11).
- A screen for reading the audit log.
- Demo mode and the "Log in as captain" button: PD, roadmap step 5.

**Depends on:** nothing. Every later spec depends on this one.

## 3. Behavior

### 3.1 Entities

| Entity | What it holds | Source |
|---|---|---|
| Profile | One per login. Full name, phone, photo, playing role (batter, bowler, all-rounder, keeper). | PD, Basics; PD, Data model |
| Team | Name, league, season. The app creates one per deployment in the MVP (BR-FOUND-3). | PD, Data model; PD non-goals |
| Membership | Links a person to a team: a **set of roles**, a status (`active` or `removed`), the MWCL-registered flag and the date joined. One per person per team. | PD, Data model; A-2026-11-30 (roles as a set; flag on membership) |
| Invite link | The team's single current join link. | PD, Basics; A-2026-11-30 |
| Audit entry | Team, who acted, the action, the entity it applies to, the state before and after, and the time. | PD, Data model (`audit_log`) |

**Roles** are any non-empty set drawn from `player`, `vice_captain`, `captain` and `admin`. The permissions of each role are defined by the PD "Users and roles" table, not here. This spec implements its rows "Mark a player MWCL-registered" and "Invite or remove players, change roles". Roster visibility comes from PD Key screens 5 ("Team: roster, roles") and the PD security checklist.

**A member** means a person with an **active** membership in the team. Every team-scoped permission in this and later specs is asked as one question: does this person have an active membership in team T that holds at least one of roles R? The question is answered in one place in the database (CONV, "Security lives in the database").

### 3.2 Membership states

```mermaid
stateDiagram-v2
    [*] --> active: claim setup (first admin) / join via invite link
    active --> removed: admin removes
    removed --> active: admin restores (roles reset to {player})
```

A removed membership is kept so that past records (XIs, duties, audit entries) still show who it was. It grants nothing: a removed person has the same access to that team as a stranger.

### 3.3 Sequences

*Pre* lists what must hold for the sequence to succeed. When a pre-condition fails, the operation returns the error §5 names for it.

**S1. Sign in**

- *Pre:* none.
- 1. The person chooses Google or, if it's offered, an email magic link.
- 2. On their first sign-in a profile is created. If the provider supplies a name and photo, those are used.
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

**S5. Change a member's roles** (admin)

- *Pre:* member with `admin`; the target has an active membership in the same team.
- 1. The admin submits the target's complete new role set.
- 2. The set must include `player` (BR-FOUND-7).
- 3. If the set equals the current one, nothing is written.
- 4. Otherwise the change must leave at least one active admin (BR-FOUND-8).
- 5. The roles are updated and an audit entry `member.roles_changed` (before and after sets) is written in one transaction.
- *Post:* the target's roles equal the submitted set, and the team still has at least one active admin.

**S6. Set MWCL-registered** (captain or admin)

- *Pre:* member with `captain` or `admin`; the target has an active membership in the same team.
- 1. The flag is set or cleared.
- 2. If it changed, an audit entry `member.league_registration_changed` is written in the same transaction.
- *Post:* the flag holds the submitted value.

**S7. Remove a member** (admin)

- *Pre:* member with `admin`; the target has an active membership in the same team.
- 1. Removing the target must leave at least one active admin. This covers an admin removing themselves.
- 2. Status becomes `removed` and an audit entry `member.removed` is written in one transaction.
- *Post:* the target loses all access to the team's data on their next request.

**S8. Restore a member** (admin)

- *Pre:* member with `admin`; the target has a removed membership in the same team.
- 1. Status becomes `active` and roles become {player}. The MWCL-registered flag is kept.
- 2. An audit entry `member.restored` is written in the same transaction.
- *Post:* the target is an active player.

**S9. Edit own profile**

- *Pre:* signed in.
- 1. The person edits their full name, phone, playing role or photo. They can clear the phone and playing role and remove the photo; they can't clear the full name.
- 2. Each field is validated (BR-FOUND-11 to BR-FOUND-13).
- 3. A new photo replaces the old one. A removed or replaced uploaded file is deleted. A photo supplied by the sign-in provider is an external link, so replacing or removing it only drops the link.
- *Post:* the profile holds the submitted values. Nobody can edit another person's profile.

**S10. View the team**

- Members see every active member's name, photo, playing role, roles and MWCL-registered flag. They also see phone numbers (BR-FOUND-10).
- Admins also see removed members listed on the roster, with a Restore action, and the current invite link with Copy and Regenerate.
- On historical records (from later specs), a removed member appears by name and photo only.

**S11. Keep the database awake**

- The project's database receives a light read at least once a day. This stops Supabase from pausing an idle free project (PD, Free-tier limits).

## 4. Rules

| # | Rule | Source |
|---|---|---|
| BR-FOUND-1 | Google sign-in MUST be available. | PD, Basics; PD, Roadmap 1 |
| BR-FOUND-2 | Email magic-link sign-in is governed by one switch: whether email sign-in is enabled in the auth provider's settings (§9). While it is disabled, the option isn't shown and the auth provider refuses magic-link requests. **[DIRECTIONAL]**: assumes custom SMTP lands after week 1; the built-in Supabase email only reaches the project's own team members. | PD, Free-tier limits; PD, Roadmap 1 |
| BR-FOUND-3 | Setup MUST create a team only while no team exists, and the app MUST offer no other way to create one. Setup MUST be impossible while no setup code hash is stored. The database checks the setup code against a stored one-way hash; the code itself is stored nowhere. Membership and access rules MUST still work for several teams, because the PD data model allows multi-team. | PD non-goals; PD, Data model; A-2026-11-30 (setup claim); A-2026-12-01 (check in the database against a hash) |
| BR-FOUND-4 | Each team MUST have exactly one working invite link. Joining with it gives roles {player} at once, with no approval step. The link doesn't expire by itself. Its token MUST be generated with at least 32 random characters, and an invalid token MUST reveal nothing about any team. | A-2026-11-30; token strength A-2026-12-01, because a guessed token exposes teammates' phones (BR-FOUND-10) |
| BR-FOUND-5 | A person MUST hold at most one membership per team. | PD, Data model ("drives every RLS check") |
| BR-FOUND-6 | Only active members MAY read a team's data. The exceptions are the yes/no answer to whether any team exists (§7) and the team name shown by a valid invite link (S3). A removed member or a non-member reading team data gets no rows, not an error. | PD, Security checklist; CONV |
| BR-FOUND-7 | Every role set MUST be non-empty and include `player`. **[DIRECTIONAL]**: non-playing admins are out of scope; see §11. | PD role table (every role holds all Player rights) |
| BR-FOUND-8 | A team MUST always have at least one active member holding `admin`. This MUST hold when two changes run at the same time. | Anshuman, 2026-11-30 (approved). Rationale: setup can't run again (BR-FOUND-3), so a team with no admin could never be administered |
| BR-FOUND-9 | Only `admin` MAY change roles, remove or restore members, or regenerate the invite link. Only `captain` or `admin` MAY set the MWCL-registered flag. | PD role table, last row; A-2026-11-30 (flag) |
| BR-FOUND-10 | A phone number MUST be visible only to people who share an active membership with its owner in at least one team. Name, photo and playing role are visible to anyone who has an active membership in a team where the subject has any membership. This covers uploaded photo files too: the stored file can be read only by that group and by its owner, and the app shows it through viewing links that stop working within 60 minutes. | PD, Security checklist ("phone numbers visible to teammates only"); A-2026-12-01 (photo files; 60-minute link lifetime) |
| BR-FOUND-11 | Full name MAY be empty on a new profile. An active member with no full name MUST get the name prompt before any team screen, whichever way they arrive (S1 step 3, S2 step 4, S3 step 4). A profile save can't clear it. When set, it is 1–80 characters after trimming. | **[DIRECTIONAL]** |
| BR-FOUND-12 | Phone is optional, and saving it empty clears it. When given, it MUST be a valid number and is stored in international format, assuming US (+1) when no country code is given. | **[DIRECTIONAL]**: the pilot team plays in the US (PD, F2 example venue) |
| BR-FOUND-13 | A profile photo MUST be JPEG, PNG or WebP and at most 2 MB. | **[DIRECTIONAL]**: keeps 18–50 photos far below the free storage cap |
| BR-FOUND-14 | Every change in S2–S8 MUST write its audit entry in the same transaction as the change. A no-op writes no entry. No app role can read audit entries, and only the operations BR-FOUND-17 allows write them. | PD, Data model (`audit_log`: "every … role change"); A-2026-12-01 (audit joins, removals, restores, flag changes, link regeneration and team creation as well); CONV, multi-table writes |
| BR-FOUND-15 | Removing a member MUST keep their membership and history. A removed person MUST NOT rejoin through the invite link; only an admin restores them. **[DIRECTIONAL]** | PD, Data model (`status` on membership) |
| BR-FOUND-16 | The setup code, invite tokens, sign-in provider tokens, phone numbers and email addresses MUST NOT appear in the app's own log events (§9) or in client-visible errors. | PD, Security checklist; CONV, no service-role key in browser |
| BR-FOUND-17 | Through the app, teams, memberships, invite links and audit entries MUST be inserted, updated or deleted only by S2–S8, or by an operation a later spec defines. The database MUST refuse every other write from every app role, admin included, including direct writes from a signed-in browser. Nobody can read or write the setup code hash through the app; only the operator sets or clears it (§9). | CONV, "Security lives in the database"; A-2026-12-01 |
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
| Set roles | admin | team, member (req) · role set (non-empty, req) | membership | same set → no write, same result; removed target → `MEMBER_NOT_ACTIVE` |
| Set MWCL-registered | captain, admin | team, member (req) · registered (bool, req) | membership | same value → no write; removed target → `MEMBER_NOT_ACTIVE` |
| Remove member | admin | team, member (req) | membership | already removed → `MEMBER_NOT_ACTIVE` |
| Restore member | admin | team, member (req) | membership | already active → `MEMBER_NOT_REMOVED` |
| Update own profile | signed in | full name · phone · playing role (each optional, at least one; an absent field is unchanged; an empty phone or playing role clears it) | profile | same values → same result |
| Upload own photo | signed in | image file (req) | a viewing link (BR-FOUND-10) | replaces again; last upload wins |
| Remove own photo | signed in | — | profile | no photo → same result, no write |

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
| Change would leave the team with no active admin | `LAST_ADMIN` | no |
| Target member not in this team | `MEMBER_NOT_FOUND` | no |
| Set roles, set MWCL-registered or remove on a removed member | `MEMBER_NOT_ACTIVE` | no |
| Restore on an active member | `MEMBER_NOT_REMOVED` | no |
| Any other write to teams, memberships, invite links or audit entries, or any read or write of the setup code hash (BR-FOUND-14, BR-FOUND-17) | refused by the database; no app code path produces one | no |
| Database unreachable or timed out | `UNAVAILABLE` | yes, by the user |

Error handling has no owner yet. These codes are this spec's own. When a second spec needs error codes, move the shape (code, message, per-field reasons) into `Docs/CONVENTIONS.md` and point both specs there (CLAUDE.md: "create once a rule has been decided twice").

## 6. Failure and edge behavior

| Condition | Expected behavior | Recovery |
|---|---|---|
| Two people claim setup at the same moment with the right code | Exactly one team is created. The other caller gets `SETUP_ALREADY_CLAIMED`. | none needed |
| Someone guesses setup codes or invite tokens | Each wrong guess gets `SETUP_CODE_INVALID` or `INVITE_INVALID`. Both secrets are generated with at least 32 random characters (§9, BR-FOUND-4), and that randomness is the defence: guessing is infeasible. Guesses made through the app also log `setup.claim_rejected` or `invite.join_rejected`; guesses sent straight to the database don't reach the app's logs. | Operator regenerates the setup code, or an admin regenerates the link, if a secret may have leaked |
| Same person opens the invite twice at once | One membership (BR-FOUND-5). Both requests end on Home. | none |
| Two admins demote or remove each other at the same time, each being the other's only fellow admin | One change succeeds and the other fails with `LAST_ADMIN` (BR-FOUND-8). | Retry after reviewing roles |
| Admin regenerates the link while someone is mid-join on the old one | The join fails with `INVITE_INVALID`. Nothing about the team beyond the error is revealed. | Ask for the new link |
| Member is removed while signed in | Their next read returns no team data. The next screen they load shows "Not in a team". | Admin restores |
| Google returns no name or photo | The profile is created with neither. The name prompt appears before any team screen (BR-FOUND-11). | — |
| Google sign-in cancelled or failed | Back to the sign-in screen with an error message. No profile is created. | Try again |
| Photo over 2 MB or wrong type | `VALIDATION_FAILED`. The old photo is kept. | Pick another file |
| Invalid phone | `VALIDATION_FAILED` with the phone reason. Nothing is saved. | Correct it |
| Empty team (just after setup) | The roster shows only the admin, plus an empty state prompting them to share the invite link. | — |
| Cross-team access: a member of team A asks for team B's members, profiles, phones or photo files (possible once more teams exist) | No rows (or no file) for reads; `FORBIDDEN` for writes. | — |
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
| Read team, roster, roles, MWCL flag | active member of that team |
| Read a teammate's phone | BR-FOUND-10 |
| See removed members in the roster (status, Restore); read or regenerate invite link; change roles; remove or restore | active member holding `admin` |
| Set MWCL-registered | active member holding `captain` or `admin` |
| Edit a profile, upload or remove a photo | the profile's owner only |
| Read an uploaded photo file | BR-FOUND-10: teammates as defined there, and the owner |
| Read audit entries | nobody through the app (BR-FOUND-14) |
| Claim setup | any signed-in person holding the setup code, until a team exists. The database checks the code (BR-FOUND-3). |
| Insert, update or delete teams, memberships, invite links or audit entries other than as BR-FOUND-17 allows; read or write the setup code hash | nobody, admins included (BR-FOUND-17) |

All team data is scoped by team. Every rule above is enforced in the database and tested both ways: the permitted role can, and every other role and a non-member can't (CONV).

**Personal data fields:** full name, phone, photo, email address (from sign-in), sign-in provider account ID. BR-FOUND-16 governs logging. Seeds, demos and tests use invented people only (CONV).

## 8. Non-functional

- **Members per team:** 18 expected, 50 supported with no paging. Teams created by the app per deployment: 1.
- **Audit entries from this spec:** under 100 per season.
- **Photo storage:** at most 50 × 2 MB = 100 MB worst case, inside Supabase's free storage.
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
| AC-9 | A removed person using the current link gets `MEMBERSHIP_REMOVED`. After an admin restores them, they are active with roles {player}, their MWCL flag is unchanged and `member.restored` is written. | database |
| AC-10 | Setting roles without `player`, or to an empty set, returns `VALIDATION_FAILED`. Setting the same set writes no audit entry. A real change writes `member.roles_changed` with before and after. | database |
| AC-11 | Demoting or removing the last active admin, including the admin themselves, returns `LAST_ADMIN`. With two admins removing each other at the same time, exactly one succeeds. | database |
| AC-12 | Only admins can change roles, remove, restore or regenerate the link. Captain, vice-captain, player and non-member each get `FORBIDDEN`. | database |
| AC-13 | Captain and admin can set the MWCL flag; vice-captain, player and non-member get `FORBIDDEN`. A change writes `member.league_registration_changed`. | database |
| AC-14 | A member of team A reads zero members, profiles and phones of team B, can't read team B's uploaded photo files, and every write to team B returns `FORBIDDEN`. Tested with two seeded teams. | database |
| AC-15 | A removed member reads zero rows and no photo files of their former team. Active teammates still see the removed member's name and photo, but not their phone. | database |
| AC-16 | Nobody can update another person's profile, or upload, replace or remove their photo. | database |
| AC-17 | Name validation (empty, whitespace-only, 81 characters) and phone validation (US national, international, invalid, empty → stored form, rejection or cleared) match BR-FOUND-11 and BR-FOUND-12. Saving an empty playing role clears it. | unit |
| AC-18 | A photo of 2 MB + 1 byte, or a GIF, is rejected and the previous photo is kept. A valid upload replaces it and removes the old file. Removing the photo deletes the uploaded file and leaves no photo. | integration |
| AC-19 | An admin sees removed members and the invite link on the Team screen; a player sees neither. | e2e |
| AC-20 | The keep-alive read succeeds against a running database and fails its job when the database is unreachable. | integration |
| AC-21 | None of the app's own log events (§9) from the flows in AC-3, AC-4, AC-6, AC-8 and AC-9 contain a phone, email, setup code, invite token or provider token. Checked by scanning the captured events. | integration |
| AC-22 | A signed-in non-member, a player, a vice-captain, a captain and an admin, using the database directly with the public key, can't insert, update or delete any team, membership, invite link or audit entry, can't read any audit entry, and can't read or write the setup code hash. Before any team exists, a signed-in non-member can't store or replace the hash. | database |
| AC-23 | Release check, done by hand on the deployed app before each release and noted in the pull request that ships it: real Google sign-in works; the test route is refused; production holds no seeded test identities; the keep-alive workflow is enabled with a daily schedule. Manual because it needs a real Google account, which tests may not use (CONV), and it inspects production settings. | manual |
| AC-24 | A stored photo file can't be read by a non-teammate, and its owner can read it with no active membership. | database |
| AC-25 | Every photo viewing link the app issues has an expiry at most 60 minutes after it was issued. Checked on the link's expiry time, without waiting. | integration |
| AC-26 | With no team, a signed-in non-member lands on the setup screen. The team-exists check returns only yes or no, with no name, ID or count, before and after a team exists. | integration |
| AC-27 | The operator's setup-code step generates a code of at least 32 random characters, shows it once and stores only its hash; the plain code is nowhere in the database. S2 accepts that code, and running the step again makes the previous code fail. | integration |

## 11. Open questions

None of these block the build.

| # | Question | Who can answer | What unblocks it | Blocks build? |
|---|---|---|---|---|
| Q1 | Who besides Anshuman will be vice-captain or admin in the pilot? | Anshuman | Team decision | no. Roles are set in-app after launch |
| Q2 | Should a player be able to leave the team or delete their account themselves, rather than asking the admin? | Anshuman | Decision; affects a future spec | no. Out of scope here |
| Q3 | Will the team ever have a non-playing admin (for example a club secretary)? If so, BR-FOUND-7 must allow role sets without `player`, and F1 and F3 must skip that person. | Anshuman | Decision | no |
| Q4 | The PD's two embedded diagrams (user flows; architecture) aren't readable in the repo copy. Do they add anything about sign-in or joining? | Anshuman | Share the diagrams | no |

## 12. References

- [Product doc](../MWCL%20Club%20App%20—%20MVP%20Spec.md): "Users and roles" (permission table), "Basics", "Data model and security", "Free-tier limits to design around", "Roadmap".
- `CLAUDE.md`, "Conventions" section.
- [Supabase: free project pausing](https://supabase.com/kb/faqs/platform/free-project-pausing), via the PD.
- [Supabase: custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp), via the PD.
- [GitHub: events that trigger workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows): scheduled workflows in public repos are disabled after 60 days without repository activity (checked 2026-12-01).

## 13. Examples

E1, E2 and E3 each start from the team in E1's table. E4 continues from the end of E3, after Asha removes Dee again.

**E1. Last-admin rule (BR-FOUND-8).** Team members:

| Member | Roles |
|---|---|
| Asha | {player, captain, admin} |
| Ben | {player, vice_captain} |
| Cy | {player} |

- Asha sets her own roles to {player, captain} → `LAST_ADMIN`; roles unchanged.
- Asha sets Ben to {player, vice_captain, admin} → OK; audit before {player, vice_captain}, after {player, vice_captain, admin}.
- Now Asha removes herself → OK (Ben is still an admin); Asha's status is removed.
- Ben removes Ben → `LAST_ADMIN`.

**E2. Role set validation (BR-FOUND-7).**

- Asha sets Cy to {captain} → `VALIDATION_FAILED` (must include `player`).
- Asha sets Cy to {player} → no change, no audit entry.

**E3. Invite lifecycle (BR-FOUND-4, BR-FOUND-15).** Link L1 is current.

- Dee joins with L1 → active, {player}.
- Asha regenerates the link → L2. Eve opens L1 → `INVITE_INVALID`; Eve opens L2 → active, {player}.
- Asha removes Dee; Dee opens L2 → `MEMBERSHIP_REMOVED`.
- Asha restores Dee → active, {player}.

**E4. Phone visibility (BR-FOUND-10).** Eve is active; Dee is removed.

- Ben sees Eve's phone; Ben does not see Dee's phone but does see Dee's name on past records.
- Dee sees no one's phone and no team data.

## 14. Implementation Plan

Written in stage 3 (`build-3-plan`).

## 15. Decision Log

| Date | Decision | Rationale | Impact |
|---|---|---|---|
| 2026-11-30 | A membership holds a **set** of roles, not one role. | PD says one person can hold several roles (captain + admin). A set keeps both labels; a single "highest role" would hide "Captain". (A-2026-11-30) | PD data-model row for `team_members` updated to match |
| 2026-11-30 | The first team and admin are created by a one-time setup-code claim. | Seeding a real admin would put personal data in a public repo (CONV); a create-team screen is multi-team UI, a PD non-goal. (A-2026-11-30) | Adds the setup code config; BR-FOUND-3 |
| 2026-11-30 | The invite link joins immediately as Player, is reusable, doesn't expire, and an admin can regenerate it. | Fastest path for 18 people from one WhatsApp group; regenerating handles a leaked link. (A-2026-11-30) | Membership has no "pending" status |
| 2026-11-30 | The MWCL-registered flag lives on the membership and only captain or admin set it. | It gates umpire eligibility. If players set it themselves, someone could untick it to dodge duty. (A-2026-11-30) | PD Basics bullet and role table updated to match |
| 2026-11-30 | Removal keeps the membership as `removed`; only an admin restores, with roles reset to {player}. **[DIRECTIONAL]** | Past XIs and duties must still name the person. Restoring with old roles could silently re-grant admin. | BR-FOUND-15 |
| 2026-11-30 | Magic-link sign-in follows the auth provider's own email setting, disabled until custom SMTP exists. **[DIRECTIONAL]** | The PD roadmap ships Google only in weeks 1–2, and the built-in Supabase email can't reach players. One switch, because the magic-link request goes to the auth provider, not through the app. | BR-FOUND-2 |
| 2026-11-30 | At least one active admin at all times. Approved by Anshuman. | Setup can't run twice (BR-FOUND-3), so a team with no admin could never be administered again. | BR-FOUND-8; AC-11 |
| 2026-11-30 | The one-team limit applies to the setup path, not to the data: the app creates one team, but access rules work for several. | A data-level limit would make the cross-team test (AC-14) impossible, and the PD data model allows multi-team. | BR-FOUND-3 |
| 2026-11-30 | A new profile may have no name; an active member must set one before any team screen. **[DIRECTIONAL]** | Google may return no name, so a hard "required at creation" rule can't hold. | BR-FOUND-11 |
| 2026-12-01 | Uploaded photo files are readable only by teammates (BR-FOUND-10). | Photos are personal data; this matches the phone rule. A link anyone could open would pass every other test. (A-2026-12-01) | BR-FOUND-10; AC-14, AC-15 |
| 2026-12-01 | The database checks the setup code against a stored one-way hash, and refuses every other way of creating a team or membership or changing roles. | Supabase lets a signed-in browser write to the database directly, so the guard must live there (CONV). (A-2026-12-01) | BR-FOUND-3, BR-FOUND-17; setup code is no longer an app setting; AC-22 |
| 2026-12-01 | The audit log also records joins, removals, restores, MWCL-flag changes, link regeneration and team creation. | All change who can see team data or who may umpire. (A-2026-12-01) | BR-FOUND-14 |
| 2026-12-01 | Google sign-in is proved by a manual release check; automated tests get sessions for seeded test identities through a test-only route that needs local or CI credentials and no user sign-in method. | Automated Google sign-in needs a real account, which tests may not use (CONV). A test sign-in method sharing the email switch would come on in production with magic link. (A-2026-12-01, A-2026-12-02) | AC-1, AC-7, AC-23; BR-FOUND-18 |
| 2026-12-01 | Invite tokens are at least 32 random characters. | A guessed token joins the team and exposes teammates' phones. (A-2026-12-01) | BR-FOUND-4; AC-8 |
| 2026-12-01 | Players can clear their phone and playing role and remove their photo. | Phone and photo are personal data; a player must be able to withdraw them. (A-2026-12-01) | S9; §5; AC-17, AC-18 |
| 2026-12-01 | Setting roles or the MWCL flag on a removed member returns `MEMBER_NOT_ACTIVE`, the same code remove uses. | One code for "needs an active target" across S5–S7. | §5 |
| 2026-12-01 | Through the app, only S2–S8 and operations later specs define may write teams, memberships, invite links and audit entries, for every role including admin; nobody reads or writes the setup code hash through the app. | Before setup is claimed, a stranger who could store a hash could claim the team; an admin with direct write access could skip the last-admin rule and the audit entry. (A-2026-12-01) | BR-FOUND-14, BR-FOUND-17; AC-22 |
| 2026-12-01 | The setup code is generated by a one-time operator step, never typed in by hand. | The database sees only the hash, so it can't check the code's strength; generating it makes strength hold by construction. (A-2026-12-01) | §9; §6; AC-27 |
| 2026-12-01 | Photo viewing links stop working within 60 minutes; owners can always read their own photo. | Private files are shown through links that work for whoever holds them, so the link's lifetime bounds the exposure. (A-2026-12-01) | BR-FOUND-10; AC-24, AC-25 |
| 2026-12-01 | Any signed-in person may learn whether a team exists (yes or no only). | S1 must choose between the setup screen and "Not in a team", and non-members can read no team data. (A-2026-12-01) | §7; S1; AC-26 |

## 16. Changelog

| Date | Change |
|---|---|
| 2026-11-30 | Initial version |
| 2026-11-30 | Self-review fixes: setup error order, single email sign-in switch, examples share a starting team, admin rule approved |
| 2026-12-01 | Stage 2 review fixes: name prompt on every path, validation in setup error order, `MEMBER_NOT_ACTIVE` widened, phone clearing and photo removal, invite token strength, direct-write refusal, audit read/delete refusal, keep-alive 60-day caveat, test-identity sign-in, citation and example fixes |
| 2026-12-01 | Delta review fixes: direct-write rule covers all writes, all roles and the setup code hash; generated setup code; photo link lifetime and owner access; test sign-in limited to local and CI; team-exists readable; `validation_failed` log reason; release check recorded per release; pre-condition meaning stated once |
| 2026-12-02 | Second delta review fixes: audit-read test restored, tests added for the team-exists check, setup-code step and link expiry, write rule leaves room for later specs, test sessions independent of the email switch. Status set to Reviewed |
