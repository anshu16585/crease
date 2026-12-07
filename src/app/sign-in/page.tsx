import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { Unavailable } from "@/components/unavailable";
import {
  AuthSettingsUnavailableError,
  type SignInOptions,
  signInOptions,
} from "@/lib/auth-settings";
import { safeNextPath } from "@/lib/next-path";
import { signInWithGoogle } from "./actions";
import { MagicLinkForm } from "./magic-link-form";

export const metadata: Metadata = { title: "Sign in · Crease" };

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const params = await searchParams;
  const next = safeNextPath(typeof params.next === "string" ? params.next : null);
  let options: SignInOptions;
  try {
    options = await signInOptions();
  } catch (error) {
    if (!(error instanceof AuthSettingsUnavailableError)) throw error;
    // The auth server is paused or unreachable, so nobody can sign in (§6).
    return <Unavailable retryHref={`/sign-in?next=${encodeURIComponent(next)}`} />;
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-8 px-6 py-12">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Crease</h1>
        <p className="text-muted-foreground">Sign in to see your team, your matches and your duties.</p>
      </header>

      {params.error ? (
        <p role="alert" className="rounded-lg bg-muted p-3 text-sm">
          Sign-in didn&apos;t finish. Please try again.
        </p>
      ) : null}

      <form action={signInWithGoogle}>
        <input type="hidden" name="next" value={next} />
        <Button type="submit" size="lg" className="w-full">
          Continue with Google
        </Button>
      </form>

      {options.email ? <MagicLinkForm next={next} /> : null}
    </main>
  );
}
