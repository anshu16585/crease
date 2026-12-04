/** Every call to Supabase gives up after this long, so a paused or slow project can't hang a page. */
export const SUPABASE_TIMEOUT_MS = 10_000;

export const fetchWithTimeout: typeof fetch = (input, init) =>
  fetch(input, {
    ...init,
    signal: init?.signal ?? AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
  });
