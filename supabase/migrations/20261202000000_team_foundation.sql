-- Team foundation: profiles, teams, memberships, invite links, audit log and
-- the setup code hash. The API roles get only the reads that row-level
-- security allows; writes go through the operations in the next migration.

-- ---------------------------------------------------------------------------
-- Types

create type public.team_role as enum ('player', 'vice_captain', 'captain', 'admin');
create type public.member_status as enum ('active', 'removed');

-- ---------------------------------------------------------------------------
-- Tables

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (
    full_name is null
    or (full_name = btrim(full_name) and char_length(full_name) between 1 and 80)
  ),
  -- Only the sign-in provider's image host; users can't point teammates at other sites.
  avatar_url text check (
    avatar_url is null
    or avatar_url ~ '^https://[a-z0-9-]+\.googleusercontent\.com/'
  ),
  created_at timestamptz not null default now()
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 60),
  league text not null check (league = btrim(league) and char_length(league) between 1 and 40),
  season text not null check (season = btrim(season) and char_length(season) between 1 and 20),
  created_at timestamptz not null default now()
);

create table public.team_members (
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references public.profiles (id),
  roles public.team_role[] not null check ('player' = any (roles)),
  status public.member_status not null default 'active',
  is_league_registered boolean not null default false,
  joined_at date not null default current_date,
  primary key (team_id, user_id)
);

create index team_members_user_id_idx on public.team_members (user_id);

create table public.team_invites (
  team_id uuid primary key references public.teams (id) on delete cascade,
  token text not null unique check (char_length(token) >= 32),
  created_at timestamptz not null default now()
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  team_id uuid not null references public.teams (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  entity text not null,
  before jsonb,
  after jsonb,
  at timestamptz not null default now()
);

create index audit_log_team_id_at_idx on public.audit_log (team_id, at);

create schema private;

-- One row at most. Holds only the hash; the code itself is shown once and never stored.
create table private.setup_code (
  id boolean primary key default true check (id),
  code_hash text not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Privileges: nothing is reachable unless granted below.

revoke all on public.profiles, public.teams, public.team_members, public.team_invites, public.audit_log
  from anon, authenticated, service_role;
revoke all on schema private from public;
revoke all on all tables in schema private from public;

-- Policies call the helpers in private, so signed-in users need to resolve the schema.
-- No table in it is granted to them.
grant usage on schema private to authenticated;

grant select on public.profiles, public.teams, public.team_members, public.team_invites to authenticated;
grant update (full_name) on public.profiles to authenticated;

alter table public.profiles enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.team_invites enable row level security;
alter table public.audit_log enable row level security;
alter table private.setup_code enable row level security;

-- ---------------------------------------------------------------------------
-- Access helpers

-- The one place a team-scoped permission is asked: does the caller hold an
-- active membership in the team with at least one of these roles?
-- Every role set contains 'player', so '{player}' means "is a member".
create function private.is_team_role(p_team_id uuid, p_roles public.team_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.team_members m
    where m.team_id = p_team_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and m.roles && p_roles
  );
$$;

-- True when the caller is an active member of a team in which p_user_id has
-- any membership, active or removed (so past records still show the name).
create function private.shares_team(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.team_members subject
    join public.team_members viewer on viewer.team_id = subject.team_id
    where subject.user_id = p_user_id
      and viewer.user_id = (select auth.uid())
      and viewer.status = 'active'
  );
$$;

revoke all on function private.is_team_role(uuid, public.team_role[]) from public;
revoke all on function private.shares_team(uuid) from public;
grant execute on function private.is_team_role(uuid, public.team_role[]) to authenticated;
grant execute on function private.shares_team(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Read policies. The only write policy is a profile owner setting their name.

create policy "profiles: own or shares a team" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or private.shares_team(id));

create policy "profiles: owner sets own name" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()) and full_name is not null);

create policy "teams: members" on public.teams
  for select to authenticated
  using (private.is_team_role(id, '{player}'));

create policy "team_members: active rows, for members" on public.team_members
  for select to authenticated
  using (status = 'active' and private.is_team_role(team_id, '{player}'));

create policy "team_invites: admins" on public.team_invites
  for select to authenticated
  using (private.is_team_role(team_id, '{admin}'));

-- ---------------------------------------------------------------------------
-- Profile created with the login

create function private.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(left(btrim(coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name'
  )), 80));
  v_avatar text := coalesce(
    new.raw_user_meta_data ->> 'avatar_url',
    new.raw_user_meta_data ->> 'picture'
  );
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    nullif(v_name, ''),
    case when v_avatar ~ '^https://[a-z0-9-]+\.googleusercontent\.com/' then v_avatar end
  );
  return new;
end;
$$;

revoke all on function private.create_profile_for_new_user() from public;

create trigger create_profile_after_signup
  after insert on auth.users
  for each row execute function private.create_profile_for_new_user();
