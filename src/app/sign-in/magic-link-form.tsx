"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type MagicLinkState, sendMagicLink } from "./actions";

const MESSAGES: Record<MagicLinkState["status"], string> = {
  idle: "",
  sent: "Check your email for a sign-in link.",
  invalid: "Enter a valid email address.",
  failed: "We couldn't send a link. Try again, or use Google.",
};

export function MagicLinkForm({ next }: { next: string }) {
  const initial: MagicLinkState = { status: "idle" };
  const [state, action, pending] = useActionState(sendMagicLink, initial);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="next" value={next} />
      <Label htmlFor="email">Email</Label>
      <Input id="email" name="email" type="email" autoComplete="email" required />
      <Button type="submit" variant="outline" disabled={pending}>
        Email me a sign-in link
      </Button>
      <p aria-live="polite" className="text-sm text-muted-foreground">
        {MESSAGES[state.status]}
      </p>
    </form>
  );
}
