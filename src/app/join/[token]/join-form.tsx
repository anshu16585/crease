"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { joinAction, type JoinState } from "./actions";

const MESSAGES: Partial<Record<NonNullable<JoinState["error"]>, string>> = {
  MEMBERSHIP_REMOVED: "You've been removed from this team. Ask your team admin to restore you.",
  INVITE_INVALID: "This invite link no longer works. Ask your captain for the new one.",
  UNAVAILABLE: "Crease is unavailable. Try again in a minute.",
};

export function JoinForm({ token, teamName }: { token: string; teamName: string }) {
  const initial: JoinState = {};
  const [state, action, pending] = useActionState(joinAction, initial);
  const message = state.error ? MESSAGES[state.error] : undefined;
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      {message ? (
        <p role="alert" className="rounded-lg bg-muted p-3 text-sm">
          {message}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={pending}>
        Join {teamName}
      </Button>
    </form>
  );
}
