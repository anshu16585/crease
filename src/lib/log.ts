/**
 * The app's log events (SPEC-001 §9). Fields are limited to these names so
 * names, phones, emails, codes and tokens can't be logged (BR-FOUND-16).
 */
const EVENTS = {
  "setup.claim_rejected": "warn",
  "invite.join_rejected": "info",
  "auth.signin_failed": "info",
} as const;

export type LogEvent = keyof typeof EVENTS;

export type LogFields = {
  user_id?: string;
  team_id?: string;
  reason?: string;
};

export function logEvent(event: LogEvent, fields: LogFields): void {
  const level = EVENTS[event];
  const line = JSON.stringify({ level, event, ...fields, at: new Date().toISOString() });
  if (level === "warn") console.warn(line);
  else console.info(line);
}
