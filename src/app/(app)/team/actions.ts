"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/member";
import { createClient } from "@/lib/supabase/server";
import { regenerateInvite } from "@/lib/team";

export type RegenerateState = { error?: "FORBIDDEN" | "UNAVAILABLE" | "OTHER"; done?: boolean };

/** S4. The database checks that the caller is the team's admin. */
export async function regenerateAction(): Promise<RegenerateState> {
  const db = await createClient();
  const member = await requireMember(db, "/team");
  if ("unavailable" in member) return { error: "UNAVAILABLE" };
  const result = await regenerateInvite(db, member.teamId);
  if (!result.ok) {
    const code = result.error.code;
    return { error: code === "FORBIDDEN" || code === "UNAVAILABLE" ? code : "OTHER" };
  }
  revalidatePath("/team");
  return { done: true };
}
