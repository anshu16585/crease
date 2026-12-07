const BASE = "https://crease.invalid";

/**
 * Where to send someone after sign-in or a retry. Only a path on this site is
 * allowed, so a crafted link can't bounce them to another site. Browsers drop
 * tabs and newlines from URLs, so "/\t/evil.example" would become
 * "//evil.example"; checking how the path actually resolves catches that.
 */
export function safeNextPath(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || /[\u0000- \\]/.test(value)) return "/";
  const resolved = new URL(value, BASE);
  if (resolved.origin !== BASE) return "/";
  return value;
}
