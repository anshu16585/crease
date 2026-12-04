import { redirect } from "next/navigation";
import { ScreenMessage } from "@/components/screen-message";
import { SignOutButton } from "@/components/sign-out-button";
import { Unavailable } from "@/components/unavailable";
import { requireUserId } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { landingFor } from "@/lib/team";

/** S1 step 3: sends a signed-in person to the screen their state calls for. */
export default async function Landing() {
  const db = await createClient();
  const userId = await requireUserId(db, "/");
  const landing = await landingFor(db, userId);

  if (!landing.ok) {
    if (landing.error.code === "UNAVAILABLE") return <Unavailable retryHref="/" />;
    throw new Error(`Landing failed: ${landing.error.code}`);
  }

  switch (landing.data.screen) {
    case "setup":
      redirect("/setup");
    case "name_prompt":
      redirect("/welcome");
    case "home":
      redirect("/home");
    case "not_in_team":
      return (
        <ScreenMessage title="Not in a team yet">
          <p className="text-muted-foreground">
            Open your team&apos;s invite link to join. Ask your captain to share it in the team chat.
          </p>
          <SignOutButton />
        </ScreenMessage>
      );
  }
}
