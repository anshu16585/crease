"use server";

import { redirect } from "next/navigation";
import type { ErrorCode } from "@/lib/errors";
import { requireUserId } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { joinTeam } from "@/lib/team";

export type JoinState = { error?: ErrorCode };

export async function joinAction(_prev: JoinState, formData: FormData): Promise<JoinState> {
  const token = String(formData.get("token") ?? "");
  const db = await createClient();
  const userId = await requireUserId(db, `/join/${encodeURIComponent(token)}`);
  const result = await joinTeam(db, userId, token);
  if (!result.ok) return { error: result.error.code };
  redirect("/");
}
