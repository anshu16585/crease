import { expect, test } from "@playwright/test";
import { issueSetupCode, resetData, sql } from "../tests/support/db";
import { clientFor, createPerson } from "../tests/support/people";
import { signInAs } from "./support";

test.beforeEach(resetData);
test.afterAll(resetData);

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

test("a cancelled Google sign-in comes back to sign-in with a retry message (§6)", async ({ page }) => {
  await page.goto("/auth/callback?error=access_denied&next=%2Fjoin%2Fabc");
  await expect(page).toHaveURL(/\/sign-in\?error=signin&next=%2Fjoin%2Fabc$/);
  await expect(
    page.getByRole("alert").filter({ hasText: "Sign-in didn't finish. Please try again." }),
  ).toBeVisible();
});

test("a sign-in return path can't point at another site", async ({ page }) => {
  await page.goto("/auth/callback?error=access_denied&next=https%3A%2F%2Felsewhere.example");
  await expect(page).toHaveURL(/\/sign-in\?error=signin&next=%2F$/);
});

test("the unavailable screen's retry link can't leave the site", async ({ page }) => {
  await page.goto("/unavailable?next=%2F%09%2Felsewhere.example");
  await expect(page.getByRole("link", { name: "Try again" })).toHaveAttribute("href", "/");
  await page.goto("/unavailable?next=%2Fteam");
  await expect(page.getByRole("link", { name: "Try again" })).toHaveAttribute("href", "/team");
});
