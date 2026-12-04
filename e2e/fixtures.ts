import { issueSetupCode, sql } from "../tests/support/db";
import { clientFor, createPerson, type Person } from "../tests/support/people";

/** A team named Alpha whose admin is Asha, with its current invite token. */
export async function teamWithAdmin(): Promise<{ admin: Person; teamId: string; token: string }> {
  const admin = await createPerson("Asha Test");
  const code = await issueSetupCode();
  const { data: teamId, error } = await clientFor(admin).rpc("claim_setup", {
    p_code: code, p_name: "Alpha", p_league: "MWCL", p_season: "2027",
  });
  if (error || !teamId) throw new Error("claim failed");
  const [{ token }] = await sql<{ token: string }[]>`
    select token from public.team_invites where team_id = ${teamId}`;
  return { admin, teamId, token };
}

/** An invented player who has joined with the link. */
export async function player(token: string, name = "Pat Test"): Promise<Person> {
  const person = await createPerson(name);
  const { error } = await clientFor(person).rpc("join_team", { p_token: token });
  if (error) throw new Error("join failed");
  return person;
}
