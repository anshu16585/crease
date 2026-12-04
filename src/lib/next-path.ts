/**
 * Where to send someone after sign-in. Only a path on this site is allowed,
 * so a crafted link can't bounce them to another site.
 */
export function safeNextPath(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return "/";
  }
  return value;
}
