import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { clientOptions } from "@/lib/supabase/options";
import { unavailableRedirect } from "@/lib/unavailable";

/** Refreshes the sign-in session once per navigation, before the page renders. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    env().SUPABASE_URL,
    env().SUPABASE_PUBLISHABLE_KEY,
    {
      ...clientOptions,
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet, headers) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          Object.entries(headers).forEach(([key, value]) =>
            response.headers.set(key, value),
          );
        },
      },
    },
  );
  const { error } = await supabase.auth.getClaims();
  // Decide here, so the page doesn't wait through the same failing check again.
  const unavailable = unavailableRedirect(
    error,
    request.nextUrl.pathname + request.nextUrl.search,
  );
  if (unavailable) return NextResponse.redirect(new URL(unavailable, request.url));
  return response;
}

export const config = {
  // Not the unavailable screen itself: checking auth there would only wait again.
  matcher: ["/((?!unavailable|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};
