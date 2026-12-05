import { expect, test } from "@playwright/test";
import { resetData } from "../tests/support/db";
import { teamWithAdmin, player } from "./fixtures";
import { signInAs } from "./support";

test.beforeEach(resetData);
test.afterAll(resetData);

test("AC-19: an admin sees the invite link, can copy it and make a new one", async ({
  page,
  context,
}) => {
  const { admin, token } = await teamWithAdmin();
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signInAs(context, admin);

  await page.goto("/team");
  await expect(page.getByText("It's just you so far.")).toBeVisible();
  const url = page.getByTestId("invite-url");
  await expect(url).toHaveText(`http://localhost:3200/join/${token}`);

  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    `http://localhost:3200/join/${token}`,
  );

  await page.getByRole("button", { name: "Make a new link" }).click();
  await expect(page.getByText("New link made.")).toBeVisible();
  await expect(url).not.toHaveText(`http://localhost:3200/join/${token}`);
  await expect(url).toHaveText(/\/join\/[A-Za-z0-9_-]{32,}$/);
  await expect(page.getByRole("button", { name: "Copy link" })).toBeVisible();
});

test("AC-19: a player sees the roster but no invite link", async ({ page, context }) => {
  const { token } = await teamWithAdmin();
  const pat = await player(token);
  await signInAs(context, pat);

  await page.goto("/team");
  const roster = page.getByRole("list").filter({ hasText: "Asha Test" });
  await expect(roster.getByRole("listitem")).toHaveCount(2);
  await expect(roster.getByText("Captain")).toBeVisible();
  await expect(roster.getByText("Admin")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Invite link" })).toHaveCount(0);
  await expect(page.getByText(token)).toHaveCount(0);
});

test("the tab bar marks the current screen", async ({ page, context }) => {
  const { admin } = await teamWithAdmin();
  await signInAs(context, admin);
  await page.goto("/home");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "Team" }).click();
  await expect(page.getByRole("heading", { name: "Team" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Team" })).toHaveAttribute("aria-current", "page");
});
