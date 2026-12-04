import { execFileSync } from "node:child_process";

export type Stack = {
  url: string;
  publishableKey: string;
  secretKey: string;
  jwtSecret: string;
  dbUrl: string;
};

let cached: Stack | undefined;

/**
 * The local Supabase stack's credentials, read from the CLI. These exist only
 * locally and in CI; production has different ones (BR-FOUND-18).
 */
export function stack(): Stack {
  if (cached) return cached;
  let out: string;
  try {
    out = execFileSync("node_modules/.bin/supabase", ["status", "-o", "env"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch (error) {
    throw new Error("The local Supabase stack isn't running. Start it with `pnpm db:start`.", {
      cause: error,
    });
  }
  const vars = Object.fromEntries(
    out
      .split("\n")
      .map((line) => line.match(/^([A-Z_]+)="?(.*?)"?$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map((m) => [m[1], m[2]]),
  );
  const pick = (name: string): string => {
    const value = vars[name];
    if (!value) throw new Error(`The local Supabase stack didn't report ${name}.`);
    return value;
  };
  cached = {
    url: pick("API_URL"),
    publishableKey: pick("PUBLISHABLE_KEY"),
    secretKey: pick("SECRET_KEY"),
    jwtSecret: pick("JWT_SECRET"),
    dbUrl: pick("DB_URL"),
  };
  return cached;
}
