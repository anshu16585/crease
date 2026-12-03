# SPEC-002 — Managing members: roles, MWCL flag, removal

> **Key:** MEMBER — rule IDs read `BR-MEMBER-1`, criteria `AC-1`
> **Status:** Draft
> **Created:** 2026-12-02
> **Last updated:** 2026-12-02
> **Sources:** split out of [SPEC-001](SPEC-001-team-foundation.md) after its review, with the behavior unchanged (A-2026-12-02). **PD**, **CONV** and **A-…** mean the same as there.

## 1. Problem

After SPEC-001 everyone who joins is a plain player. The admin can't name a vice-captain, remove someone who left, or record who is registered with MWCL, and only registered players may umpire (PD, Fair umpiring algorithm, Step 1).

## 2. Scope

**In scope:** changing a member's roles, setting the MWCL-registered flag, removing and restoring members, and the controls for these on the Team screen.

**Out of scope:** a player leaving on their own or deleting their account (§11); reading the audit log; approved breaks (the umpiring spec).

**Depends on:** SPEC-001, which owns memberships, the role check, the write rule (BR-FOUND-17), the audit rule (BR-FOUND-14), the role-set rule (BR-FOUND-7) and the error shape.

## 3. Behavior

```mermaid
stateDiagram-v2
    active --> removed: admin removes
    removed --> active: admin restores (roles reset to {player})
```

*Pre* lists what must hold for the sequence to succeed. When a pre-condition fails, the operation returns the error §5 names for it.

**M1. Change a member's roles** (admin)

- *Pre:* member with `admin`; the target has an active membership in the same team.
- 1. The admin submits the target's complete new role set.
- 2. The set must be valid (BR-FOUND-7).
- 3. If the set equals the current one, nothing is written.
- 4. Otherwise the change must leave at least one active admin (BR-MEMBER-1).
- 5. The roles are updated and an audit entry `member.roles_changed` (before and after sets) is written in one transaction.
- *Post:* the target's roles equal the submitted set, and the team still has at least one active admin.

**M2. Set MWCL-registered** (captain or admin)

- *Pre:* member with `captain` or `admin`; the target has an active membership in the same team.
- 1. The flag is set or cleared.
- 2. If it changed, an audit entry `member.league_registration_changed` is written in the same transaction.
- *Post:* the flag holds the submitted value.

**M3. Remove a member** (admin)

- *Pre:* member with `admin`; the target has an active membership in the same team.
- 1. Removing the target must leave at least one active admin. This covers an admin removing themselves.
- 2. Status becomes `removed` and an audit entry `member.removed` is written in one transaction.
- *Post:* the target loses all access to the team's data on their next request.

**M4. Restore a member** (admin)

- *Pre:* member with `admin`; the target has a removed membership in the same team.
- 1. Status becomes `active` and roles become {player}. The MWCL-registered flag is kept.
- 2. An audit entry `member.restored` is written in the same transaction.
- *Post:* the target is an active player.

**M5. Team screen additions**

- Members also see each active member's MWCL-registered flag.
- Admins also see removed members listed, with a Restore action.
- On historical records (from later specs), a removed member appears by name and photo only.

## 4. Rules

| # | Rule | Source |
|---|---|---|
| BR-MEMBER-1 | A team MUST always have at least one active member holding `admin`. This MUST hold when two changes run at the same time. | Anshuman, 2026-11-30 (approved). Setup can't run again (BR-FOUND-3), so a team with no admin could never be administered |
| BR-MEMBER-2 | Only `admin` MAY change roles, remove or restore members. Only `captain` or `admin` MAY set the MWCL-registered flag. | PD role table, last two rows; A-2026-11-30 (flag) |
| BR-MEMBER-3 | Removing a member MUST keep their membership and history. Only an admin restores them. **[DIRECTIONAL]** | PD, Data model (`status` on membership) |

## 5. Contracts

| Operation | Who | Inputs | Returns | Repeat call |
|---|---|---|---|---|
| Set roles | admin | team, member (req) · role set (non-empty, req) | membership | same set → no write, same result |
| Set MWCL-registered | captain, admin | team, member (req) · registered (bool, req) | membership | same value → no write |
| Remove member | admin | team, member (req) | membership | already removed → `MEMBER_NOT_ACTIVE` |
| Restore member | admin | team, member (req) | membership | already active → `MEMBER_NOT_REMOVED` |

The codes `UNAUTHENTICATED`, `FORBIDDEN`, `VALIDATION_FAILED` and `UNAVAILABLE` mean what SPEC-001 §5 says. New here, none retryable:

| Failure | Code |
|---|---|
| Change would leave the team with no active admin | `LAST_ADMIN` |
| Target member not in this team | `MEMBER_NOT_FOUND` |
| Set roles, set MWCL-registered or remove on a removed member | `MEMBER_NOT_ACTIVE` |
| Restore on an active member | `MEMBER_NOT_REMOVED` |

## 6. Failure and edge behavior

| Condition | Expected behavior | Recovery |
|---|---|---|
| Two admins demote or remove each other at the same time, with no other admin | One change succeeds and the other is refused: `LAST_ADMIN`, or `FORBIDDEN` if its caller has already lost `admin` | Retry after reviewing roles |
| Member is removed while signed in | Their next read returns no team data. The next screen they load shows "Not in a team". | Admin restores |

## 7. Access and data handling

| Action | Required |
|---|---|
| See removed members in the roster (status, Restore); change roles; remove or restore | active member holding `admin` |
| Set MWCL-registered | active member holding `captain` or `admin` |

Enforced in the database and tested both ways (CONV). No new personal data.

## 10. Acceptance criteria

| # | Criterion | Tier |
|---|---|---|
| AC-1 | After an admin restores a removed member, they are active with roles {player}, their MWCL flag is unchanged and `member.restored` is written. | database |
| AC-2 | Setting roles without `player`, or to an empty set, returns `VALIDATION_FAILED`. Setting the same set writes no audit entry. A real change writes `member.roles_changed` with before and after. | database |
| AC-3 | Demoting or removing the last active admin, including the admin themselves, returns `LAST_ADMIN`. With two admins removing each other at the same time, exactly one succeeds. | database |
| AC-4 | Only admins can change roles, remove or restore. Captain, vice-captain, player and non-member each get `FORBIDDEN`. | database |
| AC-5 | Captain and admin can set the MWCL flag; vice-captain, player and non-member get `FORBIDDEN`. A change writes `member.league_registration_changed`. | database |
| AC-6 | Setting roles, setting the flag or removing a removed member returns `MEMBER_NOT_ACTIVE`; restoring an active one returns `MEMBER_NOT_REMOVED`. | database |
| AC-7 | An admin sees removed members on the Team screen; a player doesn't. | e2e |

## 11. Open questions

| # | Question | Who can answer | What unblocks it | Blocks build? |
|---|---|---|---|---|
| Q1 | Should a player be able to leave the team or delete their account themselves, rather than asking the admin? | Anshuman | Decision; affects a future spec | no |
| Q2 | Will the team ever have a non-playing admin (for example a club secretary)? If so, BR-FOUND-7 must allow role sets without `player`, and F1 and F3 must skip that person. | Anshuman | Decision | no |

## 13. Examples

Each starts from this team: Asha {player, captain, admin}, Ben {player, vice_captain}, Cy {player}.

**E1. Last-admin rule (BR-MEMBER-1).**

- Asha sets her own roles to {player, captain} → `LAST_ADMIN`; roles unchanged.
- Asha sets Ben to {player, vice_captain, admin} → OK; audit before {player, vice_captain}, after {player, vice_captain, admin}.
- Now Asha removes herself → OK (Ben is still an admin); Asha's status is removed.
- Ben removes Ben → `LAST_ADMIN`.

**E2. Role set validation (BR-FOUND-7).**

- Asha sets Cy to {captain} → `VALIDATION_FAILED` (must include `player`).
- Asha sets Cy to {player} → no change, no audit entry.

## 14. Implementation Plan

Written in stage 3 (`build-3-plan`).

## 15. Decision Log

| Date | Decision | Rationale | Impact |
|---|---|---|---|
| 2026-11-30 | Removal keeps the membership as `removed`; only an admin restores, with roles reset to {player}. **[DIRECTIONAL]** | Past XIs and duties must still name the person. Restoring with old roles could silently re-grant admin. | BR-MEMBER-3 |
| 2026-11-30 | At least one active admin at all times. Approved by Anshuman. | Setup can't run twice, so a team with no admin could never be administered again. | BR-MEMBER-1; AC-3 |
| 2026-12-01 | Setting roles or the MWCL flag on a removed member returns `MEMBER_NOT_ACTIVE`, the same code remove uses. | One code for "needs an active target". | §5; AC-6 |

## 16. Changelog

| Date | Change |
|---|---|
| 2026-12-02 | Split out of SPEC-001 (its S5–S8, BR-FOUND-8, AC-10, AC-11, AC-13 and parts of S10, BR-FOUND-9, BR-FOUND-15, AC-9, AC-12 and AC-19). AC-6 added for the removed-target codes |
