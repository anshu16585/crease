import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { claimSetup, invitePreview, inviteToken, joinTeam, regenerateInvite } from "@/lib/team";
import { issueSetupCode, resetData, sql } from "../support/db";
import { captureLogs } from "../support/logs";
import { clientFor, createPerson, type Person } from "../support/people";

let logs: ReturnType<typeof captureLogs>;
let admin: Person;
let teamId: string;

beforeEach(async () => {
  await resetData();
  admin = await createPerson("Asha Test");
  const code = await issueSetupCode();
  const claimed = await claimSetup(clientFor(admin), admin.id, {
    code,
    name: "Alpha",
    league: "MWCL",
    season: "2027",
  });
  if (!claimed.ok) throw new Error("setup failed");
  teamId = claimed.data.teamId;
  logs = captureLogs();
});
afterEach(() => logs.restore());
afterAll(async () => {
  await resetData();
  await sql.end();
});

describe("regenerating the invite link (AC-8)", () => {
  it("retires the old link without revealing the team and records the change", async () => {
    const before = await inviteToken(clientFor(admin), teamId);
    if (!before.ok || !before.data) throw new Error("admin should see the link");
    const oldToken = before.data;

    const regenerated = await regenerateInvite(clientFor(admin), teamId);
    if (!regenerated.ok) throw new Error("regenerate failed");
    const newToken = regenerated.data.token;
    expect(newToken.length).toBeGreaterThanOrEqual(32);
    expect(newToken).not.toBe(oldToken);

    const stale = await invitePreview(clientFor(null), oldToken);
    expect(stale).toEqual({ ok: false, error: { code: "INVITE_INVALID" } });
    expect(JSON.stringify(stale)).not.toContain("Alpha");

    expect(await invitePreview(clientFor(null), newToken)).toEqual({
      ok: true,
      data: { teamName: "Alpha" },
    });

    const eve = await createPerson("Eve Test");
    expect(await joinTeam(clientFor(eve), eve.id, oldToken)).toEqual({
      ok: false,
      error: { code: "INVITE_INVALID" },
    });
    expect(await joinTeam(clientFor(eve), eve.id, newToken)).toEqual({
      ok: true,
      data: { teamId },
    });

    const rotations = await sql`
      select before, after from public.audit_log where action = 'invite.rotated'`;
    expect(rotations).toEqual([{ before: null, after: null }]);
  });

  it("refuses a player", async () => {
    const token = await inviteToken(clientFor(admin), teamId);
    const pat = await createPerson("Pat Test");
    await joinTeam(clientFor(pat), pat.id, token.ok && token.data ? token.data : "");
    expect(await regenerateInvite(clientFor(pat), teamId)).toEqual({
      ok: false,
      error: { code: "FORBIDDEN" },
    });
    expect(await inviteToken(clientFor(pat), teamId)).toEqual({ ok: true, data: null });
  });
});

describe("join rejections are logged", () => {
  it("logs an invalid link and a removed member with their reasons", async () => {
    const token = await inviteToken(clientFor(admin), teamId);
    if (!token.ok || !token.data) throw new Error("admin should see the link");
    const remy = await createPerson("Remy Test");
    await sql`insert into public.team_members (team_id, user_id, roles, status)
              values (${teamId}, ${remy.id}, '{player}', 'removed')`;

    expect((await joinTeam(clientFor(remy), remy.id, "x".repeat(40))).ok).toBe(false);
    expect(await joinTeam(clientFor(remy), remy.id, token.data)).toEqual({
      ok: false,
      error: { code: "MEMBERSHIP_REMOVED" },
    });
    expect(logs.events().map((e) => [e.event, e.level, e.reason])).toEqual([
      ["invite.join_rejected", "info", "invalid"],
      ["invite.join_rejected", "info", "removed"],
    ]);
  });
});
