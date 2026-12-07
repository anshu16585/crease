import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { claimSetup, teamExists } from "@/lib/team";
import { issueSetupCode, resetData, sql } from "../support/db";
import { captureLogs } from "../support/logs";
import { clientFor, createPerson } from "../support/people";

const team = { name: "Alpha", league: "MWCL", season: "2027" };
let logs: ReturnType<typeof captureLogs>;

beforeEach(async () => {
  await resetData();
  logs = captureLogs();
});
afterEach(() => logs.restore());
afterAll(async () => {
  await resetData();
  await sql.end();
});

describe("setup claim error order (AC-4)", () => {
  it("returns each failure in the spec's order and logs it", async () => {
    const olly = await createPerson("Olly Test");
    const db = clientFor(olly);

    expect(await claimSetup(db, olly.id, { code: "x", ...team })).toEqual({
      ok: false,
      error: { code: "SETUP_DISABLED" },
    });

    const code = await issueSetupCode();
    expect(await claimSetup(db, olly.id, { code: "wrong", ...team })).toEqual({
      ok: false,
      error: { code: "SETUP_CODE_INVALID" },
    });
    expect(await claimSetup(db, olly.id, { code, ...team, name: "  " })).toEqual({
      ok: false,
      error: { code: "VALIDATION_FAILED", fields: ["name"] },
    });

    const claimed = await claimSetup(db, olly.id, { code, ...team });
    expect(claimed.ok).toBe(true);

    await sql`delete from private.setup_code`;
    const pat = await createPerson("Pat Test");
    expect(await claimSetup(clientFor(pat), pat.id, { code, ...team })).toEqual({
      ok: false,
      error: { code: "SETUP_ALREADY_CLAIMED" },
    });

    expect(logs.events().map((e) => [e.event, e.level, e.reason, e.user_id])).toEqual([
      ["setup.claim_rejected", "warn", "disabled", olly.id],
      ["setup.claim_rejected", "warn", "code_invalid", olly.id],
      ["setup.claim_rejected", "warn", "validation_failed", olly.id],
      ["setup.claim_rejected", "warn", "already_claimed", pat.id],
    ]);
  });

  it("checks the code before field lengths, and logs the rejection", async () => {
    await issueSetupCode();
    const olly = await createPerson("Olly Test");
    expect(
      await claimSetup(clientFor(olly), olly.id, { code: "wrong", ...team, name: "x".repeat(500) }),
    ).toEqual({ ok: false, error: { code: "SETUP_CODE_INVALID" } });
    expect(logs.events().map((e) => e.reason)).toEqual(["code_invalid"]);
  });
});

describe("operator setup-code step (AC-27)", () => {
  it("issues a strong code once, stores only its hash, and replaces it when rerun", async () => {
    const first = await issueSetupCode();
    expect(first.length).toBeGreaterThanOrEqual(32);
    expect(first).toMatch(/^[A-Za-z0-9_-]+$/);

    const stored = await sql`select row_to_json(s)::text as row from private.setup_code s`;
    expect(stored).toHaveLength(1);
    expect(stored[0].row).not.toContain(first);

    const second = await issueSetupCode();
    const olly = await createPerson("Olly Test");
    const db = clientFor(olly);
    expect((await claimSetup(db, olly.id, { code: first, ...team })).ok).toBe(false);
    expect((await claimSetup(db, olly.id, { code: second, ...team })).ok).toBe(true);
  });
});

describe("team-exists check (AC-26, data half)", () => {
  it("answers only yes or no, before and after a team exists", async () => {
    const olly = await createPerson("Olly Test");
    const db = clientFor(olly);
    expect(await teamExists(db)).toEqual({ ok: true, data: false });

    const code = await issueSetupCode();
    await claimSetup(db, olly.id, { code, ...team });
    const pat = await createPerson("Pat Test");
    expect(await teamExists(clientFor(pat))).toEqual({ ok: true, data: true });
  });
});
