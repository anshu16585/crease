import { createHmac, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { Db } from "@/lib/supabase/server";
import { stack } from "./stack";

export type Person = { id: string; email: string };

/** An invented person with a login (and so a profile). Never a real one. */
export async function createPerson(fullName: string | null = null): Promise<Person> {
  const { url, secretKey } = stack();
  const admin = createClient(url, secretKey, { auth: { persistSession: false } });
  const email = `${randomUUID()}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: fullName ? { full_name: fullName } : {},
  });
  if (error) throw new Error("Couldn't create a test person", { cause: error });
  return { id: data.user.id, email };
}

/**
 * A session for a test person, signed with the local stack's key. No sign-in
 * method is involved, so it works with email sign-in off (BR-FOUND-18).
 */
export function accessToken(userId: string): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const header = encode({ alg: "HS256", typ: "JWT" });
  const payload = encode({
    sub: userId,
    role: "authenticated",
    aud: "authenticated",
    iat: now,
    exp: now + 3600,
    aal: "aal1",
    is_anonymous: false,
  });
  const signature = createHmac("sha256", stack().jwtSecret)
    .update(`${header}.${payload}`)
    .digest("base64url");
  return `${header}.${payload}.${signature}`;
}

/** A database client acting as this person. */
export function clientFor(person: Person | null): Db {
  const { url, publishableKey } = stack();
  return createClient<Database>(url, publishableKey, {
    auth: { persistSession: false },
    global: person ? { headers: { Authorization: `Bearer ${accessToken(person.id)}` } } : {},
  });
}
