import postgres from "postgres";
import { stack } from "./stack";

/** Direct database access for arranging and checking state. Tests only. */
// Idle connections close themselves, so suites that share this module needn't end it.
export const sql = postgres(stack().dbUrl, { max: 2, idle_timeout: 2, onnotice: () => {} });

/** Removes every team, the setup code hash and every invented person. */
export async function resetData(): Promise<void> {
  await sql`delete from public.teams`;
  await sql`delete from private.setup_code`;
  await sql`delete from auth.users where email like '%@example.test'`;
}

/** The operator step (§9): returns a fresh setup code. */
export async function issueSetupCode(): Promise<string> {
  const [row] = await sql<{ code: string }[]>`select private.issue_setup_code() as code`;
  return row.code;
}
