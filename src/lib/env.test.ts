import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

const valid = {
  SUPABASE_URL: "http://127.0.0.1:55321",
  SUPABASE_PUBLISHABLE_KEY: "test-key",
};

describe("parseEnv", () => {
  it("returns the settings when all are present", () => {
    expect(parseEnv(valid)).toEqual(valid);
  });

  it("names a missing setting", () => {
    expect(() => parseEnv({ ...valid, SUPABASE_URL: undefined })).toThrow(
      "Missing or invalid settings: SUPABASE_URL",
    );
  });

  it("names every bad setting without printing its value", () => {
    expect(() =>
      parseEnv({ SUPABASE_URL: "not-a-url", SUPABASE_PUBLISHABLE_KEY: "" }),
    ).toThrow(
      /^Missing or invalid settings: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY$/,
    );
  });
});
