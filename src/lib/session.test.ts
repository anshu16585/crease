import { AuthRetryableFetchError, AuthSessionMissingError } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import type { Db } from "@/lib/supabase/server";
import { currentUserId } from "./session";

// The auth client is the boundary here: these are the answers it gives.
function dbAnswering(answer: { data: unknown; error: unknown }): Db {
  return { auth: { getClaims: async () => answer } } as unknown as Db;
}

function redirectTarget(error: unknown): string | undefined {
  const digest = (error as { digest?: string }).digest ?? "";
  return digest.startsWith("NEXT_REDIRECT") ? digest.split(";")[2] : undefined;
}

describe("currentUserId", () => {
  it("returns the verified id", async () => {
    const db = dbAnswering({ data: { claims: { sub: "u1" } }, error: null });
    expect(await currentUserId(db, "/home")).toBe("u1");
  });

  it("treats no session as signed out", async () => {
    const db = dbAnswering({ data: null, error: new AuthSessionMissingError() });
    expect(await currentUserId(db, "/home")).toBeNull();
  });

  it("sends people to 'unavailable' when the auth server can't be reached", async () => {
    const db = dbAnswering({ data: null, error: new AuthRetryableFetchError("fetch failed", 0) });
    const thrown = await currentUserId(db, "/team").catch((e: unknown) => e);
    expect(redirectTarget(thrown)).toBe("/unavailable?next=%2Fteam");
  });
});
