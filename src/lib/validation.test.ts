import { describe, expect, it } from "vitest";
import { fullNameSchema } from "./validation";

describe("full name (AC-17)", () => {
  it.each([
    ["", false],
    ["   ", false],
    ["a".repeat(80), true],
    ["a".repeat(81), false],
    ["  Pat Test  ", true],
  ])("%j is valid: %s", (input, valid) => {
    expect(fullNameSchema.safeParse(input).success).toBe(valid);
  });

  it("stores the trimmed name", () => {
    expect(fullNameSchema.parse("  Pat Test  ")).toBe("Pat Test");
  });
});
