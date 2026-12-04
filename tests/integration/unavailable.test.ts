import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import type { Database } from "@/lib/database.types";
import { fetchWithTimeout } from "@/lib/supabase/fetch";
import { teamExists } from "@/lib/team";

describe("database unreachable (§6)", () => {
  it("returns UNAVAILABLE rather than throwing", async () => {
    // Port 9 (discard) has nothing listening, so the connection is refused.
    const db = createClient<Database>("http://127.0.0.1:9", "key", {
      auth: { persistSession: false },
      global: { fetch: fetchWithTimeout },
    });
    expect(await teamExists(db)).toEqual({ ok: false, error: { code: "UNAVAILABLE" } });
  });
});
