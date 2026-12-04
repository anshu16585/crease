import type { Metadata } from "next";
import { SignOutButton } from "@/components/sign-out-button";
import { Unavailable } from "@/components/unavailable";
import { requireMember } from "@/lib/member";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Home · Crease" };

export default async function HomePage() {
  const db = await createClient();
  const member = await requireMember(db, "/home");
  if ("unavailable" in member) return <Unavailable retryHref="/home" />;

  return (
    <main className="mx-auto flex max-w-sm flex-col gap-6 px-6 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">Home</h1>
      <p className="text-muted-foreground">
        Your next match and umpiring duty will show here once fixtures are added.
      </p>
      <SignOutButton />
    </main>
  );
}
