import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { claimSetup, inviteToken, joinTeam, landingFor } from "@/lib/team";
import { issueSetupCode, resetData, sql } from "../support/db";
import { clientFor, createPerson } from "../support/people";

beforeEach(resetData);
afterAll(async () => {
  await resetData();
  await sql.end();
});

describe("landing after sign-in (AC-26, S1 step 3)", () => {
  it("sends a non-member to setup while no team exists, then to 'not in a team'", async () => {
    const nia = await createPerson("Nia Test");
    expect(await landingFor(clientFor(nia), nia.id)).toEqual({ ok: true, data: { screen: "setup" } });

    const asha = await createPerson("Asha Test");
    const code = await issueSetupCode();
    const claimed = await claimSetup(clientFor(asha), asha.id, {
      code, name: "Alpha", league: "MWCL", season: "2027",
    });
    if (!claimed.ok) throw new Error("claim failed");

    expect(await landingFor(clientFor(nia), nia.id)).toEqual({
      ok: true,
      data: { screen: "not_in_team" },
    });
    expect(await landingFor(clientFor(asha), asha.id)).toEqual({
      ok: true,
      data: { screen: "home", teamId: claimed.data.teamId },
    });

    const token = await inviteToken(clientFor(asha), claimed.data.teamId);
    if (!token.ok || !token.data) throw new Error("no link");
    const noName = await createPerson(null);
    await joinTeam(clientFor(noName), noName.id, token.data);
    expect(await landingFor(clientFor(noName), noName.id)).toEqual({
      ok: true,
      data: { screen: "name_prompt", teamId: claimed.data.teamId },
    });

    await sql`update public.team_members set status = 'removed' where user_id = ${noName.id}`;
    expect(await landingFor(clientFor(noName), noName.id)).toEqual({
      ok: true,
      data: { screen: "not_in_team" },
    });
  });
});
