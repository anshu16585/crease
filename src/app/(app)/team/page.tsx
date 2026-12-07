import type { Metadata } from "next";
import { Avatar } from "@/components/avatar";
import { Unavailable } from "@/components/unavailable";
import type { Database } from "@/lib/database.types";
import { requireMember } from "@/lib/member";
import { requestOrigin } from "@/lib/origin";
import { createClient } from "@/lib/supabase/server";
import { inviteToken, roster } from "@/lib/team";
import { InviteLink } from "./invite-link";

export const metadata: Metadata = { title: "Team · Crease" };

type Role = Database["public"]["Enums"]["team_role"];

// Every member is a player, so only the extra roles get a badge.
const BADGES: [Role, string][] = [
  ["captain", "Captain"],
  ["vice_captain", "Vice-captain"],
  ["admin", "Admin"],
];

/** S10: the roster, and for admins the invite link (S4). */
export default async function TeamPage() {
  const db = await createClient();
  const member = await requireMember(db, "/team");
  if ("unavailable" in member) return <Unavailable retryHref="/team" />;

  const [members, token] = await Promise.all([
    roster(db, member.teamId),
    inviteToken(db, member.teamId),
  ]);
  if (!members.ok || !token.ok) return <Unavailable retryHref="/team" />;
  const inviteUrl = token.data ? `${await requestOrigin()}/join/${token.data}` : null;

  return (
    <main className="mx-auto flex max-w-sm flex-col gap-6 px-6 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">Team</h1>

      {inviteUrl ? <InviteLink url={inviteUrl} /> : null}

      <section aria-labelledby="roster-heading" className="flex flex-col gap-3">
        <h2 id="roster-heading" className="font-semibold">
          Players <span className="text-muted-foreground">({members.data.length})</span>
        </h2>
        <ul className="flex flex-col divide-y rounded-xl border bg-card">
          {members.data.map((m) => (
            <li key={m.userId} className="flex items-center gap-3 p-3">
              <Avatar name={m.fullName} url={m.avatarUrl} />
              <div className="flex min-w-0 flex-col gap-1">
                <span className="truncate font-medium">{m.fullName ?? "New player"}</span>
                <span className="flex flex-wrap gap-1">
                  {BADGES.filter(([role]) => m.roles.includes(role)).map(([role, label]) => (
                    <span
                      key={role}
                      className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground"
                    >
                      {label}
                    </span>
                  ))}
                </span>
              </div>
            </li>
          ))}
        </ul>
        {members.data.length === 1 && inviteUrl ? (
          <p className="text-sm text-muted-foreground">
            It&apos;s just you so far. Copy the invite link above and share it with your team.
          </p>
        ) : null}
      </section>
    </main>
  );
}
