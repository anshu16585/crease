/** Every call to Supabase gives up after this long, so a paused or slow project can't hang a page. */
export const SUPABASE_TIMEOUT_MS = 10_000;

export const fetchWithTimeout: typeof fetch = (input, init) =>
  fetch(input, {
    ...init,
    signal: init?.signal ?? AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
  });

/**
 * Shared by every app client. Reads aren't retried: an unreachable database
 * shows "unavailable, try again" after one attempt (SPEC-001 §6).
 */
export const clientOptions = {
  global: { fetch: fetchWithTimeout },
  db: { retry: false },
} as const;
