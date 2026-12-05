import "server-only";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { Db } from "@/lib/supabase/server";

/**
 * The signed-in person's id, verified by the auth server, or null when signed
 * out. When the auth server can't be reached the person may well be signed
 * in, so they see "unavailable" rather than the sign-in screen (§6).
 */
export async function currentUserId(db: Db, returnTo: string): Promise<string | null> {
  const { data, error } = await db.auth.getClaims();
  if (error && isAuthRetryableFetchError(error)) {
    redirect(`/unavailable?next=${encodeURIComponent(returnTo)}`);
  }
  return data?.claims.sub ?? null;
}

/** The signed-in person's id; anyone signed out goes to sign-in and comes back here. */
export async function requireUserId(db: Db, returnTo: string): Promise<string> {
  const userId = await currentUserId(db, returnTo);
  if (!userId) redirect(`/sign-in?next=${encodeURIComponent(returnTo)}`);
  return userId;
}
