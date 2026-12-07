import { describe, expect, it } from "vitest";
import { decideLanding } from "./team";

describe("decideLanding (S1 step 3)", () => {
  it("sends someone with no team to setup while no team exists", () => {
    expect(decideLanding({ teamId: null, hasName: true, anyTeamExists: false })).toEqual({
      screen: "setup",
    });
  });

  it("sends someone with no team to 'not in a team' once a team exists", () => {
    expect(decideLanding({ teamId: null, hasName: false, anyTeamExists: true })).toEqual({
      screen: "not_in_team",
    });
  });

  it("asks a member with no name for one first", () => {
    expect(decideLanding({ teamId: "t", hasName: false, anyTeamExists: true })).toEqual({
      screen: "name_prompt",
      teamId: "t",
    });
  });

  it("sends a named member home", () => {
    expect(decideLanding({ teamId: "t", hasName: true, anyTeamExists: true })).toEqual({
      screen: "home",
      teamId: "t",
    });
  });
});
