import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { safeNextPath } from "@/lib/next-path";

/**
 * Where to send someone whose auth check couldn't reach the server, or null
 * when the check answered. The answer comes after the auth library's own
 * refresh retries, which can't be turned off (Docs/tech-debt.md).
 */
export function unavailableRedirect(error: unknown, returnTo: string): string | null {
  if (!isAuthRetryableFetchError(error)) return null;
  return `/unavailable?next=${encodeURIComponent(safeNextPath(returnTo))}`;
}
