import "server-only";
import { redirect } from "next/navigation";
import { requireUserId } from "@/lib/session";
import type { Db } from "@/lib/supabase/server";
import { landingFor } from "@/lib/team";

/**
 * For team screens: the signed-in, named, active member and their team.
 * Anyone else goes back to the landing screen, which sends them on
 * (BR-FOUND-11: the name prompt comes before any team screen).
 */
export async function requireMember(
  db: Db,
  path: string,
): Promise<{ userId: string; teamId: string } | { unavailable: true }> {
  const userId = await requireUserId(db, path);
  const landing = await landingFor(db, userId);
  if (!landing.ok) {
    if (landing.error.code === "UNAVAILABLE") return { unavailable: true };
    throw new Error(`Member check failed: ${landing.error.code}`);
  }
  if (landing.data.screen !== "home") redirect("/");
  return { userId, teamId: landing.data.teamId };
}
