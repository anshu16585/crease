import { type NextRequest, NextResponse } from "next/server";
import { logEvent } from "@/lib/log";
import { safeNextPath } from "@/lib/next-path";
import { createClient } from "@/lib/supabase/server";

/** Where Google and magic links send people back: turns the one-time code into a session. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const next = safeNextPath(searchParams.get("next"));
  const code = searchParams.get("code");
  const retry = `${origin}/sign-in?error=signin&next=${encodeURIComponent(next)}`;

  if (!code) {
    // The provider sends people back without a code when they cancel or it fails.
    // The URL is anyone's to write, so only a fixed reason is logged.
    logEvent("auth.signin_failed", {
      reason: searchParams.has("error") ? "provider_error" : "no_code",
    });
    return NextResponse.redirect(retry);
  }

  const db = await createClient();
  const { error } = await db.auth.exchangeCodeForSession(code);
  if (error) {
    logEvent("auth.signin_failed", { reason: "exchange_failed" });
    return NextResponse.redirect(retry);
  }
  return NextResponse.redirect(`${origin}${next}`);
}
