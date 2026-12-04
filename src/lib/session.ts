import "server-only";
import { redirect } from "next/navigation";
import type { Db } from "@/lib/supabase/server";

/** The signed-in person's id, verified by the auth server, or null. */
export async function currentUserId(db: Db): Promise<string | null> {
  const { data } = await db.auth.getClaims();
  return data?.claims.sub ?? null;
}

/** The signed-in person's id; anyone signed out goes to sign-in and comes back here. */
export async function requireUserId(db: Db, returnTo: string): Promise<string> {
  const userId = await currentUserId(db);
  if (!userId) redirect(`/sign-in?next=${encodeURIComponent(returnTo)}`);
  return userId;
}
