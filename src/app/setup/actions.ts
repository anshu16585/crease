"use server";

import { redirect } from "next/navigation";
import type { ErrorCode } from "@/lib/errors";
import { requireUserId } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { claimSetup } from "@/lib/team";

export type SetupState = { error?: ErrorCode; fields?: string[] };

export async function claimSetupAction(_prev: SetupState, formData: FormData): Promise<SetupState> {
  const db = await createClient();
  const userId = await requireUserId(db, "/setup");
  const result = await claimSetup(db, userId, {
    code: String(formData.get("code") ?? ""),
    name: String(formData.get("name") ?? ""),
    league: String(formData.get("league") ?? ""),
    season: String(formData.get("season") ?? ""),
  });
  if (!result.ok) return { error: result.error.code, fields: result.error.fields };
  redirect("/");
}
