import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Unavailable } from "@/components/unavailable";
import { requireUserId } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { teamExists } from "@/lib/team";
import { SetupForm } from "./setup-form";

export const metadata: Metadata = { title: "Set up your team · Crease" };

/** S2. Shown only while no team exists. */
export default async function SetupPage() {
  const db = await createClient();
  await requireUserId(db, "/setup");
  const exists = await teamExists(db);
  if (!exists.ok) return <Unavailable retryHref="/setup" />;
  if (exists.data) redirect("/");

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col gap-8 px-6 py-12">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Set up your team</h1>
        <p className="text-muted-foreground">
          You&apos;ll become the team&apos;s captain and admin, and get a link to invite everyone else.
        </p>
      </header>
      <SetupForm />
    </main>
  );
}
