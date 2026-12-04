import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Database } from "@/lib/database.types";
import { env } from "@/lib/env";
import { fetchWithTimeout } from "./fetch";

export type Db = SupabaseClient<Database>;

/** The request's Supabase client, acting as the signed-in person (or signed out). */
export async function createClient(): Promise<Db> {
  const cookieStore = await cookies();
  return createServerClient<Database>(
    env().SUPABASE_URL,
    env().SUPABASE_PUBLISHABLE_KEY,
    {
      global: { fetch: fetchWithTimeout },
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (toSet) => {
          try {
            toSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Server Components can't set cookies. The proxy refreshes the
            // session on every navigation, so a refresh here can be dropped.
          }
        },
      },
    },
  );
}
