import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { issueSetupCode, resetData } from "../tests/support/db";
import { createPerson } from "../tests/support/people";
import { player, teamWithAdmin } from "./fixtures";
import { signInAs } from "./support";

test.beforeEach(resetData);
test.afterAll(resetData);

/** WCAG 2.2 AA, including colour contrast. */
async function expectAccessible(page: Page, screen: string) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    results.violations.map((v) => `${screen}: ${v.id} on ${v.nodes.map((n) => n.target).join(", ")}`),
  ).toEqual([]);
}

/** Every visible control is at least 44 by 44 px (CLAUDE.md). */
async function expectTapTargets(page: Page, screen: string) {
  const small = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("a, button, input, select, textarea, [role=button]")]
      .filter((el) => el.offsetParent !== null && (el as HTMLInputElement).type !== "hidden")
      .map((el) => ({ el, box: el.getBoundingClientRect() }))
      .filter(({ box }) => box.width < 44 || box.height < 44)
      .map(({ el, box }) => `${el.tagName} "${el.textContent?.trim() ?? ""}" ${Math.round(box.width)}x${Math.round(box.height)}`),
  );
  expect(small.map((s) => `${screen}: ${s}`)).toEqual([]);
}

async function check(page: Page, screen: string, heading: string) {
  await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
  await expectAccessible(page, screen);
  await expectTapTargets(page, screen);
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} mode at 375 px`, () => {
    test.use({ colorScheme });

    test("every screen meets WCAG 2.2 AA and has 44 px tap targets", async ({ page, context }) => {
      await page.goto("/sign-in");
      await check(page, "sign-in", "Crease");

      const ray = await createPerson("Ray Test");
      await issueSetupCode();
      await signInAs(context, ray);
      await page.goto("/setup");
      await check(page, "setup", "Set up your team");
      await page.getByRole("button", { name: "Set up the team" }).click();
      await expectAccessible(page, "setup with error");

      await resetData();
      const { admin, token } = await teamWithAdmin();
      await context.clearCookies();
      await page.goto(`/join/${token}`);
      await check(page, "join signed out", "Join Alpha");
      await page.goto(`/join/${"x".repeat(32)}`);
      await check(page, "dead link", "This invite link doesn't work");

      const nameless = await createPerson(null);
      await signInAs(context, nameless);
      await page.goto(`/join/${token}`);
      await check(page, "join signed in", "Join Alpha");
      await page.getByRole("button", { name: "Join Alpha" }).click();
      await check(page, "name prompt", "What should your team call you?");

      const outsider = await createPerson("Olly Test");
      await signInAs(context, outsider);
      await page.goto("/");
      await check(page, "not in a team", "Not in a team yet");

      await signInAs(context, admin);
      await page.goto("/home");
      await check(page, "home", "Home");
      await page.goto("/team");
      await check(page, "team as admin", "Team");

      await signInAs(context, await player(token));
      await page.goto("/team");
      await check(page, "team as player", "Team");
    });
  });
}
