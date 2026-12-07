import "server-only";
import { z } from "zod";
import { env } from "@/lib/env";
import { fetchWithTimeout } from "@/lib/supabase/options";

const settingsSchema = z.object({
  external: z.object({ email: z.boolean(), google: z.boolean() }),
});

export type SignInOptions = { google: boolean; email: boolean };

/** The auth server didn't answer, or answered with an error status. */
export class AuthSettingsUnavailableError extends Error {}

/**
 * Which sign-in methods the auth server has switched on. The sign-in screen
 * follows these, so there is no second copy of the switch (BR-FOUND-2).
 */
export async function signInOptions(
  url: string = env().SUPABASE_URL,
  key: string = env().SUPABASE_PUBLISHABLE_KEY,
): Promise<SignInOptions> {
  let response: Response;
  try {
    response = await fetchWithTimeout(`${url}/auth/v1/settings`, { headers: { apikey: key } });
  } catch (error) {
    throw new AuthSettingsUnavailableError("Auth settings unreachable", { cause: error });
  }
  if (!response.ok) {
    throw new AuthSettingsUnavailableError(`Auth settings answered ${response.status}`);
  }
  // A changed response shape is a bug, not an outage, so it isn't wrapped.
  const { external } = settingsSchema.parse(await response.json());
  return { google: external.google, email: external.email };
}
