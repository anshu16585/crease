import { describe, expect, it } from "vitest";
import { safeNextPath } from "./next-path";

describe("safeNextPath", () => {
  it.each([
    ["/join/abc", "/join/abc"],
    ["/", "/"],
    [null, "/"],
    ["", "/"],
    ["https://elsewhere.example", "/"],
    ["//elsewhere.example", "/"],
    ["/\\elsewhere.example", "/"],
    ["join", "/"],
    ["/\t/elsewhere.example", "/"],
    ["/\n/elsewhere.example", "/"],
    ["/ /elsewhere.example", "/"],
    ["/join/abc?next=%2Fteam", "/join/abc?next=%2Fteam"],
  ])("%j → %j", (input, expected) => {
    expect(safeNextPath(input)).toBe(expected);
  });
});
