import "server-only";
import { type AppError, fail, fromDbError, ok, type Result } from "@/lib/errors";
import { logEvent } from "@/lib/log";
import type { Database } from "@/lib/database.types";
import type { Db } from "@/lib/supabase/server";
import {
  type ClaimInput,
  claimInputSchema,
  fullNameSchema,
  inviteTokenSchema,
} from "@/lib/validation";

/**
 * Team operations for SPEC-001. Each takes the request's database client;
 * the rules themselves are enforced by the database.
 */

const CLAIM_REJECT_REASONS: Partial<Record<AppError["code"], string>> = {
  SETUP_CODE_INVALID: "code_invalid",
  SETUP_ALREADY_CLAIMED: "already_claimed",
  SETUP_DISABLED: "disabled",
  VALIDATION_FAILED: "validation_failed",
};

const JOIN_REJECT_REASONS: Partial<Record<AppError["code"], string>> = {
  INVITE_INVALID: "invalid",
  MEMBERSHIP_REMOVED: "removed",
};

export async function teamExists(db: Db): Promise<Result<boolean>> {
  const { data, error } = await db.rpc("team_exists");
  return error ? { ok: false, error: fromDbError(error) } : ok(data);
}

export async function claimSetup(
  db: Db,
  userId: string,
  input: ClaimInput,
): Promise<Result<{ teamId: string }>> {
  const parsed = claimInputSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION_FAILED");
  const { data, error } = await db.rpc("claim_setup", {
    p_code: parsed.data.code,
    p_name: parsed.data.name,
    p_league: parsed.data.league,
    p_season: parsed.data.season,
  });
  if (!error) return ok({ teamId: data });

  const appError = fromDbError(error);
  const reason = CLAIM_REJECT_REASONS[appError.code];
  if (reason) logEvent("setup.claim_rejected", { user_id: userId, reason });
  return { ok: false, error: appError };
}

export async function invitePreview(
  db: Db,
  token: string,
): Promise<Result<{ teamName: string }>> {
  if (!inviteTokenSchema.safeParse(token).success) return fail("INVITE_INVALID");
  const { data, error } = await db.rpc("invite_preview", { p_token: token });
  return error ? { ok: false, error: fromDbError(error) } : ok({ teamName: data });
}

export async function joinTeam(
  db: Db,
  userId: string,
  token: string,
): Promise<Result<{ teamId: string }>> {
  if (!inviteTokenSchema.safeParse(token).success) {
    logEvent("invite.join_rejected", { user_id: userId, reason: "invalid" });
    return fail("INVITE_INVALID");
  }
  const { data, error } = await db.rpc("join_team", { p_token: token });
  if (!error) return ok({ teamId: data });

  const appError = fromDbError(error);
  const reason = JOIN_REJECT_REASONS[appError.code];
  if (reason) logEvent("invite.join_rejected", { user_id: userId, reason });
  return { ok: false, error: appError };
}

export async function regenerateInvite(
  db: Db,
  teamId: string,
): Promise<Result<{ token: string }>> {
  const { data, error } = await db.rpc("regenerate_invite", { p_team_id: teamId });
  return error ? { ok: false, error: fromDbError(error) } : ok({ token: data });
}

export async function setOwnName(
  db: Db,
  userId: string,
  fullName: string,
): Promise<Result<{ fullName: string }>> {
  const parsed = fullNameSchema.safeParse(fullName);
  if (!parsed.success) return fail("VALIDATION_FAILED", ["full_name"]);
  const { error } = await db
    .from("profiles")
    .update({ full_name: parsed.data })
    .eq("id", userId);
  return error ? { ok: false, error: fromDbError(error) } : ok({ fullName: parsed.data });
}

export type Landing =
  | { screen: "setup" }
  | { screen: "not_in_team" }
  | { screen: "name_prompt"; teamId: string }
  | { screen: "home"; teamId: string };

/** S1 step 3, for someone who signed in without an invite link. */
export function decideLanding(facts: {
  teamId: string | null;
  hasName: boolean;
  anyTeamExists: boolean;
}): Landing {
  if (!facts.teamId) return { screen: facts.anyTeamExists ? "not_in_team" : "setup" };
  return facts.hasName
    ? { screen: "home", teamId: facts.teamId }
    : { screen: "name_prompt", teamId: facts.teamId };
}

export async function landingFor(db: Db, userId: string): Promise<Result<Landing>> {
  const [membership, profile] = await Promise.all([
    db.from("team_members").select("team_id").eq("user_id", userId).limit(1).maybeSingle(),
    db.from("profiles").select("full_name").eq("id", userId).single(),
  ]);
  if (membership.error) return { ok: false, error: fromDbError(membership.error) };
  if (profile.error) return { ok: false, error: fromDbError(profile.error) };

  const teamId = membership.data?.team_id ?? null;
  let anyTeamExists = true;
  if (!teamId) {
    const exists = await teamExists(db);
    if (!exists.ok) return exists;
    anyTeamExists = exists.data;
  }
  return ok(decideLanding({ teamId, hasName: profile.data.full_name !== null, anyTeamExists }));
}

export type RosterEntry = {
  userId: string;
  fullName: string | null;
  avatarUrl: string | null;
  roles: Database["public"]["Enums"]["team_role"][];
};

/** Active members, read under the caller's own access rules. At most 50 (SPEC-001 §8). */
export async function roster(db: Db, teamId: string): Promise<Result<RosterEntry[]>> {
  const { data, error } = await db
    .from("team_members")
    .select("user_id, roles, profiles(full_name, avatar_url)")
    .eq("team_id", teamId)
    .order("joined_at");
  if (error) return { ok: false, error: fromDbError(error) };
  return ok(
    data.map((m) => ({
      userId: m.user_id,
      roles: m.roles,
      fullName: m.profiles.full_name,
      avatarUrl: m.profiles.avatar_url,
    })),
  );
}

/** The current invite token, or null for anyone but an admin of the team. */
export async function inviteToken(db: Db, teamId: string): Promise<Result<string | null>> {
  const { data, error } = await db
    .from("team_invites")
    .select("token")
    .eq("team_id", teamId)
    .maybeSingle();
  return error ? { ok: false, error: fromDbError(error) } : ok(data?.token ?? null);
}


