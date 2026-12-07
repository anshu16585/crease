-- Hosted Supabase grants every new table, sequence and function in public to
-- the API roles directly. Revoking from PUBLIC doesn't remove those grants,
-- so revoke them by role, re-grant only what each operation needs, and stop
-- later objects starting open.

revoke execute on function
  public.team_exists(),
  public.claim_setup(text, text, text, text),
  public.invite_preview(text),
  public.join_team(text),
  public.regenerate_invite(uuid),
  public.keep_alive()
from anon, authenticated, service_role;

grant execute on function public.team_exists() to authenticated;
grant execute on function public.claim_setup(text, text, text, text) to authenticated;
grant execute on function public.invite_preview(text) to anon, authenticated;
grant execute on function public.join_team(text) to authenticated;
grant execute on function public.regenerate_invite(uuid) to authenticated;
grant execute on function public.keep_alive() to anon;

revoke all on sequence public.audit_log_id_seq from anon, authenticated, service_role;

alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke all on functions from anon, authenticated, service_role;
