"use client";

import { useActionState } from "react";
import { FieldError } from "@/components/field-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type NameState, setNameAction } from "./actions";

export function NameForm() {
  const initial: NameState = {};
  const [state, action, pending] = useActionState(setNameAction, initial);
  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="full_name">Your name</Label>
        <Input
          id="full_name"
          name="full_name"
          autoComplete="name"
          maxLength={80}
          aria-invalid={state.invalid || undefined}
          aria-describedby={state.invalid ? "full_name-error" : undefined}
          required
        />
        <FieldError
          id="full_name-error"
          message={state.invalid ? "Enter your name, up to 80 characters." : undefined}
        />
      </div>
      {state.unavailable ? (
        <p role="alert" className="rounded-lg bg-muted p-3 text-sm">
          Crease is unavailable. Try again in a minute.
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={pending}>
        Continue
      </Button>
    </form>
  );
}
