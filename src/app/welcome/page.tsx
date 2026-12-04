import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ScreenMessage } from "@/components/screen-message";
import { Unavailable } from "@/components/unavailable";
import { requireUserId } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { landingFor } from "@/lib/team";
import { NameForm } from "./name-form";

export const metadata: Metadata = { title: "Your name · Crease" };

/** BR-FOUND-11: a member with no name sets one before any team screen. */
export default async function WelcomePage() {
  const db = await createClient();
  const userId = await requireUserId(db, "/welcome");
  const landing = await landingFor(db, userId);
  if (!landing.ok) return <Unavailable retryHref="/welcome" />;
  if (landing.data.screen !== "name_prompt") redirect("/");

  return (
    <ScreenMessage title="What should your team call you?">
      <p className="text-muted-foreground">Your teammates see this on the roster and team sheets.</p>
      <NameForm />
    </ScreenMessage>
  );
}
