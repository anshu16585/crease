import { afterAll, describe, expect, it } from "vitest";
import { claimSetup, inviteToken, joinTeam, regenerateInvite } from "@/lib/team";
import { issueSetupCode, resetData, sql } from "../support/db";
import { captureLogs } from "../support/logs";
import { accessToken, clientFor, createPerson } from "../support/people";

afterAll(async () => {
  await resetData();
  await sql.end();
});

describe("log events carry no personal data or secrets (AC-21)", () => {
  it("drives the setup, join, regenerate and removed-member flows and scans every line", async () => {
    await resetData();
    const logs = captureLogs();
    const team = { name: "Alpha", league: "MWCL", season: "2027" };
    const secrets: string[] = [];
    try {
      const asha = await createPerson("Asha Test");
      const pat = await createPerson("Pat Test");
      const remy = await createPerson("Remy Test");
      secrets.push(asha.email, pat.email, remy.email, accessToken(asha.id));

      // AC-4: every rejection, then AC-3: the claim.
      await claimSetup(clientFor(asha), asha.id, { code: "no-hash-yet", ...team });
      const code = await issueSetupCode();
      secrets.push(code);
      await claimSetup(clientFor(asha), asha.id, { code: "wrong-code", ...team });
      await claimSetup(clientFor(asha), asha.id, { code, ...team, name: "" });
      const claimed = await claimSetup(clientFor(asha), asha.id, { code, ...team });
      if (!claimed.ok) throw new Error("claim failed");
      await claimSetup(clientFor(pat), pat.id, { code, ...team });

      // AC-6 and AC-8: join, regenerate, join with the stale link.
      const first = await inviteToken(clientFor(asha), claimed.data.teamId);
      if (!first.ok || !first.data) throw new Error("no link");
      secrets.push(first.data);
      await joinTeam(clientFor(pat), pat.id, first.data);
      const second = await regenerateInvite(clientFor(asha), claimed.data.teamId);
      if (!second.ok) throw new Error("regenerate failed");
      secrets.push(second.data.token);
      await joinTeam(clientFor(pat), pat.id, first.data);

      // AC-9: a removed member tries the link.
      await sql`insert into public.team_members (team_id, user_id, roles, status)
                values (${claimed.data.teamId}, ${remy.id}, '{player}', 'removed')`;
      await joinTeam(clientFor(remy), remy.id, second.data.token);

      const lines = logs.lines();
      expect(lines.length).toBeGreaterThanOrEqual(5);
      for (const line of lines) {
        for (const secret of secrets) expect(line).not.toContain(secret);
        expect(line).not.toMatch(/@example\.test|Test"/);
      }
      for (const event of logs.events()) {
        expect(Object.keys(event).sort()).toEqual(
          expect.arrayContaining(["at", "event", "level"]),
        );
        for (const key of Object.keys(event)) {
          expect(["at", "event", "level", "user_id", "team_id", "reason"]).toContain(key);
        }
      }
    } finally {
      logs.restore();
    }
  });
});
