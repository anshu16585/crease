import { expect, test } from "@playwright/test";
import { issueSetupCode, resetData, sql } from "../tests/support/db";
import { clientFor, createPerson } from "../tests/support/people";
import { signInAs } from "./support";

test.beforeEach(resetData);
test.afterAll(resetData);

async function teamWithLink(): Promise<{ teamId: string; token: string }> {
  const asha = await createPerson("Asha Test");
  const code = await issueSetupCode();
  const { data: teamId, error } = await clientFor(asha).rpc("claim_setup", {
    p_code: code, p_name: "Alpha", p_league: "MWCL", p_season: "2027",
  });
  if (error || !teamId) throw new Error("claim failed");
  const [{ token }] = await sql<{ token: string }[]>`
    select token from public.team_invites where team_id = ${teamId}`;
  return { teamId, token };
}

test("AC-7: open the link signed out, sign in, join, give a name, land on Home", async ({
  page,
  context,
}) => {
  const { token } = await teamWithLink();
  const kim = await createPerson(null);

  await page.goto(`/join/${token}`);
  await expect(page.getByRole("heading", { name: "Join Alpha" })).toBeVisible();
  const signIn = page.getByRole("link", { name: "Sign in to join" });
  await signIn.click();
  await expect(page).toHaveURL(new RegExp(`/sign-in\\?next=${encodeURIComponent(`/join/${token}`)}`));

  // Google can't run in a test; the test session stands in for it and the
  // browser goes where the sign-in callback would send it.
  await signInAs(context, kim);
  await page.goto(new URL(page.url()).searchParams.get("next") ?? "/");
  await page.getByRole("button", { name: "Join Alpha" }).click();

  await expect(page.getByRole("heading", { name: "What should your team call you?" })).toBeVisible();
  await page.getByLabel("Your name").fill("  Kim Test  ");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();

  const [{ full_name, roles }] = await sql`
    select p.full_name, m.roles::text[] as roles
    from public.profiles p join public.team_members m on m.user_id = p.id
    where p.id = ${kim.id}`;
  expect(full_name).toBe("Kim Test");
  expect(roles).toEqual(["player"]);
});

test("AC-7: an active member with no name gets the name prompt before Home on sign-in", async ({
  page,
  context,
}) => {
  const { token } = await teamWithLink();
  const lee = await createPerson(null);
  await clientFor(lee).rpc("join_team", { p_token: token });

  await signInAs(context, lee);
  await page.goto("/home");
  await expect(page.getByRole("heading", { name: "What should your team call you?" })).toBeVisible();
  await page.getByLabel("Your name").fill("Lee Test");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
});

test("AC-7: a setup claimant with no name gets the name prompt before Home", async ({
  page,
  context,
}) => {
  const code = await issueSetupCode();
  const ray = await createPerson(null);
  await signInAs(context, ray);

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Set up your team" })).toBeVisible();
  await page.getByLabel("Setup code").fill("not-the-code");
  await page.getByLabel("Team name").fill("Alpha");
  await page.getByRole("button", { name: "Set up the team" }).click();
  // Next.js keeps its own route announcer as an alert, so match on the text.
  await expect(page.getByRole("alert").filter({ hasText: "That setup code isn't right." })).toBeVisible();

  await page.getByLabel("Setup code").fill(code);
  await page.getByLabel("Team name").fill("Alpha");
  await page.getByRole("button", { name: "Set up the team" }).click();
  await expect(page.getByRole("heading", { name: "What should your team call you?" })).toBeVisible();
  await page.getByLabel("Your name").fill("Ray Test");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();

  await page.goto("/setup");
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
});

test("a replaced link says so and shows nothing about the team", async ({ page }) => {
  await teamWithLink();
  await page.goto(`/join/${"x".repeat(32)}`);
  await expect(page.getByRole("heading", { name: "This invite link doesn't work" })).toBeVisible();
  await expect(page.getByText("Alpha")).toHaveCount(0);
});

test("a removed member is told to ask the admin", async ({ page, context }) => {
  const { teamId, token } = await teamWithLink();
  const remy = await createPerson("Remy Test");
  await sql`insert into public.team_members (team_id, user_id, roles, status)
            values (${teamId}, ${remy.id}, '{player}', 'removed')`;
  await signInAs(context, remy);
  await page.goto(`/join/${token}`);
  await page.getByRole("button", { name: "Join Alpha" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Ask your team admin to restore you" }),
  ).toBeVisible();
});
