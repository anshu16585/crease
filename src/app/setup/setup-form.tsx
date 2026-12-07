"use client";

import { useActionState } from "react";
import { FieldError } from "@/components/field-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { claimSetupAction, type SetupState } from "./actions";

const MESSAGES: Partial<Record<NonNullable<SetupState["error"]>, string>> = {
  SETUP_DISABLED: "Setup is unavailable. Ask whoever runs Crease for a setup code.",
  SETUP_CODE_INVALID: "That setup code isn't right.",
  SETUP_ALREADY_CLAIMED: "Your team is already set up. Ask your captain for the invite link.",
  UNAVAILABLE: "Crease is unavailable. Try again in a minute.",
};

const FIELD_MESSAGES: Record<string, string> = {
  name: "Enter a team name of up to 60 characters.",
  league: "Enter a league of up to 40 characters.",
  season: "Enter a season of up to 20 characters.",
};

function Field({
  name, label, state, defaultValue, maxLength,
}: {
  name: string; label: string; state: SetupState; defaultValue?: string; maxLength?: number;
}) {
  const invalid = state.fields?.includes(name) ?? false;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={name}>{label}</Label>
      <Input
        id={name}
        name={name}
        defaultValue={defaultValue}
        autoComplete="off"
        maxLength={maxLength}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `${name}-error` : undefined}
        required
      />
      <FieldError id={`${name}-error`} message={invalid ? FIELD_MESSAGES[name] : undefined} />
    </div>
  );
}

export function SetupForm() {
  const initial: SetupState = {};
  const [state, action, pending] = useActionState(claimSetupAction, initial);
  const message = state.error ? MESSAGES[state.error] : undefined;
  return (
    <form action={action} className="flex flex-col gap-5">
      <Field name="code" label="Setup code" state={state} />
      <Field name="name" label="Team name" state={state} maxLength={60} />
      <Field name="league" label="League" state={state} defaultValue="MWCL" maxLength={40} />
      <Field
        name="season"
        label="Season"
        state={state}
        defaultValue={String(new Date().getFullYear())}
        maxLength={20}
      />
      {message ? (
        <p role="alert" className="rounded-lg bg-muted p-3 text-sm">
          {message}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={pending}>
        Set up the team
      </Button>
    </form>
  );
}
