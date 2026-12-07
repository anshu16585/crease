import { createClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/database.types";
import { clientOptions } from "@/lib/supabase/options";
import { landingFor, teamExists } from "@/lib/team";

// Port 9 (discard) has nothing listening, so every connection is refused.
const unreachable = () =>
  createClient<Database>("http://127.0.0.1:9", "key", {
    ...clientOptions,
    auth: { persistSession: false },
  });

afterEach(() => vi.restoreAllMocks());

describe("database unreachable (§6)", () => {
  it("returns UNAVAILABLE from an operation", async () => {
    expect(await teamExists(unreachable())).toEqual({ ok: false, error: { code: "UNAVAILABLE" } });
  });

  it("returns UNAVAILABLE from a read after one attempt, with no automatic retry", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const started = Date.now();
    const result = await landingFor(unreachable(), "00000000-0000-4000-8000-000000000000");
    expect(result).toEqual({ ok: false, error: { code: "UNAVAILABLE" } });
    // landingFor reads the membership and the profile at once: two requests, no retries.
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(Date.now() - started).toBeLessThan(1000);
  });
});
