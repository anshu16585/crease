"use server";

import { redirect } from "next/navigation";
import { requireUserId } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { setOwnName } from "@/lib/team";

export type NameState = { invalid?: boolean; unavailable?: boolean };

export async function setNameAction(_prev: NameState, formData: FormData): Promise<NameState> {
  const db = await createClient();
  const userId = await requireUserId(db, "/welcome");
  const result = await setOwnName(db, userId, String(formData.get("full_name") ?? ""));
  if (!result.ok) {
    return result.error.code === "UNAVAILABLE" ? { unavailable: true } : { invalid: true };
  }
  redirect("/");
}
