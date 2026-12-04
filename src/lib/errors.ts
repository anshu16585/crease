/** The app's one error shape (SPEC-001 §5). Later specs add codes here. */
export const ERROR_CODES = [
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "VALIDATION_FAILED",
  "SETUP_DISABLED",
  "SETUP_CODE_INVALID",
  "SETUP_ALREADY_CLAIMED",
  "INVITE_INVALID",
  "MEMBERSHIP_REMOVED",
  "UNAVAILABLE",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export type AppError = { code: ErrorCode; fields?: string[] };

export type Result<T> = { ok: true; data: T } | { ok: false; error: AppError };

export const ok = <T>(data: T): Result<T> => ({ ok: true, data });
export const fail = <T>(code: ErrorCode, fields?: string[]): Result<T> => ({
  ok: false,
  error: fields ? { code, fields } : { code },
});

type DbError = { code?: string; message?: string; details?: string | null };

function isErrorCode(value: string | undefined): value is ErrorCode {
  return (ERROR_CODES as readonly string[]).includes(value ?? "");
}

function fieldsFrom(details: string | null | undefined): string[] | undefined {
  if (!details) return undefined;
  try {
    const parsed: unknown = JSON.parse(details);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "fields" in parsed &&
      Array.isArray(parsed.fields)
    ) {
      return parsed.fields.filter((f): f is string => typeof f === "string");
    }
  } catch {
    // Detail that isn't the database's field list carries no fields.
  }
  return undefined;
}

/**
 * Turns a database or API error into the app's error shape. An error the app
 * doesn't expect is a bug, so it's thrown rather than shown as a code.
 */
export function fromDbError(error: DbError): AppError {
  // Raised by the database's own operations: the code is the message.
  if (error.code === "P0001" && isErrorCode(error.message)) {
    const fields = fieldsFrom(error.details);
    return fields ? { code: error.message, fields } : { code: error.message };
  }
  if (error.code === "42501") return { code: "FORBIDDEN" };
  // The API rejected the session's token (expired or unreadable).
  if (error.code === "PGRST301" || error.code === "PGRST303") {
    return { code: "UNAUTHENTICATED" };
  }
  // No response at all: the request failed or timed out before an answer.
  if (!error.code) return { code: "UNAVAILABLE" };
  throw new Error(`Unexpected database error ${error.code}`, { cause: error });
}
