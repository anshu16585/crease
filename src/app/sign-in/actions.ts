"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { logEvent } from "@/lib/log";
import { safeNextPath } from "@/lib/next-path";
import { requestOrigin } from "@/lib/origin";
import { createClient } from "@/lib/supabase/server";

function callbackUrl(origin: string, next: string): string {
  return `${origin}/auth/callback?next=${encodeURIComponent(safeNextPath(next))}`;
}

export async function signInWithGoogle(formData: FormData): Promise<void> {
  const next = safeNextPath(String(formData.get("next") ?? "/"));
  const db = await createClient();
  const { data, error } = await db.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callbackUrl(await requestOrigin(), next) },
  });
  if (error || !data.url) {
    logEvent("auth.signin_failed", { reason: "provider_unavailable" });
    redirect(`/sign-in?error=signin&next=${encodeURIComponent(next)}`);
  }
  redirect(data.url);
}

export type MagicLinkState = { status: "idle" | "sent" | "invalid" | "failed" };

const emailSchema = z.email().max(254);

export async function sendMagicLink(
  _prev: MagicLinkState,
  formData: FormData,
): Promise<MagicLinkState> {
  const email = emailSchema.safeParse(String(formData.get("email") ?? "").trim());
  if (!email.success) return { status: "invalid" };
  const next = safeNextPath(String(formData.get("next") ?? "/"));
  const db = await createClient();
  const { error } = await db.auth.signInWithOtp({
    email: email.data,
    options: { emailRedirectTo: callbackUrl(await requestOrigin(), next) },
  });
  if (error) {
    logEvent("auth.signin_failed", { reason: "magic_link_refused" });
    return { status: "failed" };
  }
  return { status: "sent" };
}

export async function signOut(): Promise<void> {
  const db = await createClient();
  await db.auth.signOut();
  redirect("/sign-in");
}
