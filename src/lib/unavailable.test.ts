import { AuthRetryableFetchError, AuthSessionMissingError } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { unavailableRedirect } from "./unavailable";

describe("unavailableRedirect", () => {
  it("sends people to 'unavailable' when the auth server can't be reached", () => {
    expect(unavailableRedirect(new AuthRetryableFetchError("fetch failed", 0), "/team?x=1")).toBe(
      "/unavailable?next=%2Fteam%3Fx%3D1",
    );
  });

  it("leaves other answers alone", () => {
    expect(unavailableRedirect(new AuthSessionMissingError(), "/team")).toBeNull();
    expect(unavailableRedirect(null, "/team")).toBeNull();
  });

  it("never carries a path that leaves the site", () => {
    expect(
      unavailableRedirect(new AuthRetryableFetchError("fetch failed", 0), "//elsewhere.example"),
    ).toBe("/unavailable?next=%2F");
  });
});
