import type { BrowserContext } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";
import { accessToken, type Person } from "../tests/support/people";
import { stack } from "../tests/support/stack";

/**
 * Signs a test person in by writing the session cookie the app itself would
 * write, built by the same library from a locally signed token (BR-FOUND-18).
 */
export async function signInAs(context: BrowserContext, person: Person): Promise<void> {
  const { url, publishableKey } = stack();
  const jar: { name: string; value: string }[] = [];
  const client = createServerClient(url, publishableKey, {
    cookies: {
      getAll: () => jar,
      setAll: (cookies) => {
        for (const c of cookies) {
          const i = jar.findIndex((j) => j.name === c.name);
          if (i >= 0) jar.splice(i, 1);
          if (c.value) jar.push({ name: c.name, value: c.value });
        }
      },
    },
  });
  const { error } = await client.auth.setSession({
    access_token: accessToken(person.id),
    refresh_token: "not-used-within-an-hour",
  });
  if (error) throw new Error("Couldn't build a test session", { cause: error });
  await context.addCookies(
    jar.map((c) => ({ ...c, domain: "localhost", path: "/", sameSite: "Lax" as const })),
  );
}
