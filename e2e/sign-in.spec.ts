import { expect, test } from "@playwright/test";
import { issueSetupCode, resetData, sql } from "../tests/support/db";
import { clientFor, createPerson } from "../tests/support/people";
import { signInAs } from "./support";

test.beforeEach(resetData);
test.afterAll(async () => {
  await resetData();
  await sql.end();
});

test("signed out, the app asks you to sign in, with Google only while email is off", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveCount(0);
});

test("AC-1: a new person sees 'Not in a team', and signing in twice keeps one profile", async ({
  page,
  context,
}) => {
  const asha = await createPerson("Asha Test");
  const code = await issueSetupCode();
  const { error } = await clientFor(asha).rpc("claim_setup", {
    p_code: code, p_name: "Alpha", p_league: "MWCL", p_season: "2027",
  });
  expect(error).toBeNull();

  const nia = await createPerson("Nia Test");
  await signInAs(context, nia);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Not in a team yet" })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in/);

  await signInAs(context, nia);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Not in a team yet" })).toBeVisible();

  const [{ count }] = await sql`select count(*)::int as count from public.profiles where id = ${nia.id}`;
  expect(count).toBe(1);
});
