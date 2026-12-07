import { describe, expect, it } from "vitest";
import { fromDbError } from "./errors";

describe("fromDbError", () => {
  it("passes through a code the database raised", () => {
    expect(fromDbError({ code: "P0001", message: "SETUP_DISABLED" })).toEqual({
      code: "SETUP_DISABLED",
    });
  });

  it("keeps the failing fields the database listed", () => {
    expect(
      fromDbError({
        code: "P0001",
        message: "VALIDATION_FAILED",
        details: '{"fields": ["name", "season"]}',
      }),
    ).toEqual({ code: "VALIDATION_FAILED", fields: ["name", "season"] });
  });

  it("treats a refused privilege as forbidden", () => {
    expect(fromDbError({ code: "42501", message: "permission denied" })).toEqual({
      code: "FORBIDDEN",
    });
  });

  it("treats a rejected token as signed out", () => {
    expect(fromDbError({ code: "PGRST303", message: "JWT expired" })).toEqual({
      code: "UNAUTHENTICATED",
    });
  });

  it("treats no response as unavailable", () => {
    expect(fromDbError({ code: "", message: "TypeError: fetch failed" })).toEqual({
      code: "UNAVAILABLE",
    });
  });

  it("throws on an error the app doesn't expect", () => {
    expect(() => fromDbError({ code: "23514", message: "check violation" })).toThrow(
      "Unexpected database error 23514",
    );
  });

  it("throws on a raised message that isn't a known code", () => {
    expect(() => fromDbError({ code: "P0001", message: "SOMETHING_ELSE" })).toThrow();
  });
});
