"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { regenerateAction, type RegenerateState } from "./actions";

const ERRORS: Record<NonNullable<RegenerateState["error"]>, string> = {
  FORBIDDEN: "Only an admin can make a new link.",
  UNAVAILABLE: "Crease is unavailable. Try again in a minute.",
  OTHER: "That didn't work. Try again.",
};

export function InviteLink({ url }: { url: string }) {
  // Which link was copied, so a new link shows "Copy link" again.
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const initial: RegenerateState = {};
  const [state, regenerate, pending] = useActionState(regenerateAction, initial);

  async function copy() {
    await navigator.clipboard.writeText(url);
    setCopiedUrl(url);
  }

  return (
    <section aria-labelledby="invite-heading" className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <h2 id="invite-heading" className="font-semibold">
        Invite link
      </h2>
      <p className="text-sm text-muted-foreground">
        Anyone with this link can join as a player. Share it in the team chat.
      </p>
      <p className="break-all rounded-lg bg-muted p-3 font-mono text-sm" data-testid="invite-url">
        {url}
      </p>
      <Button type="button" onClick={copy}>
        {copiedUrl === url ? "Copied" : "Copy link"}
      </Button>
      <form action={regenerate} className="flex flex-col gap-2">
        <Button type="submit" variant="outline" disabled={pending}>
          Make a new link
        </Button>
        <p className="text-sm text-muted-foreground">The old link stops working straight away.</p>
      </form>
      <p aria-live="polite" className="text-sm">
        {state.error ? ERRORS[state.error] : state.done ? "New link made." : ""}
      </p>
    </section>
  );
}
