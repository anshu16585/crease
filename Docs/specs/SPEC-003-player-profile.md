# SPEC-003 — Player profile: phone, playing role and photo

> **Key:** PROFILE — rule IDs read `BR-PROFILE-1`, criteria `AC-1`
> **Status:** Draft
> **Created:** 2026-12-02
> **Last updated:** 2026-12-02
> **Sources:** split out of [SPEC-001](SPEC-001-team-foundation.md) after its review, with the behavior unchanged (A-2026-12-02). **PD**, **CONV** and **A-…** mean the same as there.

## 1. Problem

After SPEC-001 a player is a name and, at best, a Google photo. A captain picking an XI can't see who keeps or bowls, and teammates have no phone number to call on match day.

## 2. Scope

**In scope:** a player editing their own phone, playing role and photo, including clearing each; the profile part of the Me screen (PD, Key screens 6); showing these on the Team screen.

**Out of scope:** notification settings and install help on the Me screen (the Notifications spec).

**Depends on:** SPEC-001, which owns profiles, the full name and its rule (BR-FOUND-11), who may see a name and photo (BR-FOUND-10), the logging rule (BR-FOUND-16) and the error shape.

## 3. Behavior

**P1. Edit own profile**

- *Pre:* signed in.
- 1. The person edits their full name, phone, playing role (batter, bowler, all-rounder, keeper) or photo. They can clear the phone and playing role and remove the photo; they can't clear the full name.
- 2. Each field is validated (BR-FOUND-11, BR-PROFILE-2, BR-PROFILE-3).
- 3. A new photo replaces the old one. A removed or replaced uploaded file is deleted. A photo supplied by the sign-in provider is an external link, so replacing or removing it only drops the link.
- *Post:* the profile holds the submitted values. Nobody can edit another person's profile.

**P2. Team screen additions**

- Members also see each active member's playing role and phone number (BR-PROFILE-1).

## 4. Rules

| # | Rule | Source |
|---|---|---|
| BR-PROFILE-1 | A phone number MUST be visible only to its owner and to people who share an active membership with its owner in at least one team. | PD, Security checklist ("phone numbers visible to teammates only") |
| BR-PROFILE-2 | Phone is optional, and saving it empty clears it. When given, it MUST be a valid number and is stored in international format, assuming US (+1) when no country code is given. | **[DIRECTIONAL]**: the pilot team plays in the US (PD, F2 example venue) |
| BR-PROFILE-3 | A profile photo MUST be JPEG, PNG or WebP and at most 2 MB. | **[DIRECTIONAL]**: keeps 18–50 photos far below the free storage cap |
| BR-PROFILE-4 | A stored photo file MUST be readable only by its owner and the people who may see the photo (BR-FOUND-10). The app shows it through viewing links that stop working within 60 minutes. | A-2026-12-01 |

## 5. Contracts

| Operation | Who | Inputs | Returns | Repeat call |
|---|---|---|---|---|
| Update own profile | signed in | full name · phone · playing role (each optional, at least one; an absent field is unchanged; an empty phone or playing role clears it) | profile | same values → same result |
| Upload own photo | signed in | image file (req) | a viewing link (BR-PROFILE-4) | replaces again; last upload wins |
| Remove own photo | signed in | — | profile | no photo → same result, no write |

Failures use `UNAUTHENTICATED`, `FORBIDDEN`, `VALIDATION_FAILED` and `UNAVAILABLE` from SPEC-001 §5.

## 6. Failure and edge behavior

| Condition | Expected behavior | Recovery |
|---|---|---|
| Photo over 2 MB or wrong type | `VALIDATION_FAILED`. The old photo is kept. | Pick another file |
| Invalid phone | `VALIDATION_FAILED` with the phone reason. Nothing is saved. | Correct it |
| A member of team A asks for team B's phones or photo files | No rows, no file | — |

## 7. Access and data handling

| Action | Required |
|---|---|
| Read a phone | BR-PROFILE-1 |
| Read an uploaded photo file | BR-PROFILE-4 |
| Edit a profile, upload or remove a photo | the profile's owner only |

**Personal data fields:** phone, photo. BR-FOUND-16 governs logging.

## 8. Non-functional

- **Photo storage:** at most 50 × 2 MB = 100 MB worst case, inside Supabase's free storage.

## 10. Acceptance criteria

| # | Criterion | Tier |
|---|---|---|
| AC-1 | Phone validation (US national, international, invalid, empty → stored form, rejection or cleared) matches BR-PROFILE-2. Saving an empty playing role clears it. | unit |
| AC-2 | A photo of 2 MB + 1 byte, or a GIF, is rejected and the previous photo is kept. A valid upload replaces it and removes the old file. Removing the photo deletes the uploaded file and leaves no photo. | integration |
| AC-3 | A member of team A reads zero phones of team B and can't read team B's uploaded photo files. | database |
| AC-4 | A removed member reads no phones and no photo files of their former team. Active teammates can't read the removed member's phone, and can still read their photo. | database |
| AC-5 | Nobody can change another person's phone or playing role, or upload, replace or remove their photo. | database |
| AC-6 | A stored photo file can't be read by a non-teammate, and its owner can read it with no active membership. | database |
| AC-7 | Every photo viewing link the app issues has an expiry at most 60 minutes after it was issued. Checked on the link's expiry time, without waiting. | integration |

## 13. Examples

**E1. Phone visibility (BR-PROFILE-1).** Ben and Eve are active; Dee is removed from the same team.

- Ben sees Eve's phone. Ben doesn't see Dee's phone but does see Dee's name and photo.
- Dee sees no one else's phone and no team data.

## 14. Implementation Plan

Written in stage 3 (`build-3-plan`).

## 15. Decision Log

| Date | Decision | Rationale | Impact |
|---|---|---|---|
| 2026-12-01 | Uploaded photo files are readable only by teammates and the owner, through links that stop working within 60 minutes. | Photos are personal data; this matches the phone rule. Links work for whoever holds them, so their lifetime bounds the exposure. (A-2026-12-01) | BR-PROFILE-4; AC-3, AC-4, AC-6, AC-7 |
| 2026-12-01 | Players can clear their phone and playing role and remove their photo. | Phone and photo are personal data; a player must be able to withdraw them. (A-2026-12-01) | P1; §5; AC-1, AC-2 |
| 2026-12-02 | Phone numbers are stored apart from profiles, with their own access rule. | A removed member's name stays visible to teammates but their phone doesn't, and row-level security hides whole rows, not single columns. (A-2026-12-02) | PD data model updated |

## 16. Changelog

| Date | Change |
|---|---|
| 2026-12-02 | Split out of SPEC-001 (its S9, BR-FOUND-12, BR-FOUND-13, AC-18, AC-24, AC-25 and parts of S10, BR-FOUND-10, AC-14 to AC-17) |
