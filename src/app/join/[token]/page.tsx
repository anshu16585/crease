import type { Metadata } from "next";
import Link from "next/link";
import { ScreenMessage } from "@/components/screen-message";
import { buttonVariants } from "@/components/ui/button";
import { Unavailable } from "@/components/unavailable";
import { currentUserId } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { invitePreview } from "@/lib/team";
import { JoinForm } from "./join-form";

export const metadata: Metadata = { title: "Join your team · Crease" };

/** S3: open the link, sign in if needed, then join. */
export default async function JoinPage({ params }: PageProps<"/join/[token]">) {
  const { token } = await params;
  const db = await createClient();
  const preview = await invitePreview(db, token);

  if (!preview.ok) {
    if (preview.error.code === "UNAVAILABLE") return <Unavailable retryHref={`/join/${token}`} />;
    return (
      <ScreenMessage title="This invite link doesn't work">
        <p className="text-muted-foreground">
          It may have been replaced. Ask your captain for the team&apos;s current link.
        </p>
      </ScreenMessage>
    );
  }

  const { teamName } = preview.data;
  const signedIn = (await currentUserId(db, `/join/${token}`)) !== null;
  return (
    <ScreenMessage title={`Join ${teamName}`}>
      <p className="text-muted-foreground">
        See who&apos;s playing, where and when, and your umpiring duties.
      </p>
      {signedIn ? (
        <JoinForm token={token} teamName={teamName} />
      ) : (
        <Link
          href={`/sign-in?next=${encodeURIComponent(`/join/${token}`)}`}
          className={buttonVariants({ size: "lg" })}
        >
          Sign in to join
        </Link>
      )}
    </ScreenMessage>
  );
}
