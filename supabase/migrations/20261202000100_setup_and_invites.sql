-- Setup claim and invite operations. Each runs in one transaction and writes
-- its audit entry in that same transaction.

-- ---------------------------------------------------------------------------
-- Internals used by the operations

-- 32 characters from 24 random bytes (192 bits), safe to put in a URL.
create function private.random_secret()
returns text
language sql
volatile
set search_path = ''
as $$
  select translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/', '-_');
$$;

create function private.sha256_hex(p_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(sha256(convert_to(p_value, 'UTF8')), 'hex');
$$;

create function private.write_audit(
  p_team_id uuid, p_action text, p_entity text, p_before jsonb, p_after jsonb
)
returns void
language sql
set search_path = ''
as $$
  insert into public.audit_log (team_id, actor_id, action, entity, before, after)
  values (p_team_id, (select auth.uid()), p_action, p_entity, p_before, p_after);
$$;

-- Raises the app's error shape: the code as the message, failing field names as JSON detail.
create function private.fail(p_code text, p_fields text[] default null)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_fields is null then
    raise exception using errcode = 'P0001', message = p_code;
  end if;
  raise exception using
    errcode = 'P0001',
    message = p_code,
    detail = json_build_object('fields', p_fields)::text;
end;
$$;

revoke all on function private.random_secret() from public;
revoke all on function private.sha256_hex(text) from public;
revoke all on function private.write_audit(uuid, text, text, jsonb, jsonb) from public;
revoke all on function private.fail(text, text[]) from public;

-- ---------------------------------------------------------------------------
-- Operator step: run in the SQL editor. Returns the code once; stores its hash.

create function private.issue_setup_code()
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_code text := private.random_secret();
begin
  insert into private.setup_code (id, code_hash)
  values (true, private.sha256_hex(v_code))
  on conflict (id) do update set code_hash = excluded.code_hash, created_at = now();
  return v_code;
end;
$$;

revoke all on function private.issue_setup_code() from public;

-- ---------------------------------------------------------------------------
-- Operations the app calls

create function public.team_exists()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.teams);
$$;

create function public.claim_setup(p_code text, p_name text, p_league text, p_season text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text;
  v_name text := btrim(coalesce(p_name, ''));
  v_league text := btrim(coalesce(p_league, ''));
  v_season text := btrim(coalesce(p_season, ''));
  v_bad text[] := '{}';
  v_team_id uuid;
begin
  -- Serialises claims, so two at once can't both see "no team yet".
  perform pg_advisory_xact_lock(hashtext('crease.claim_setup'));

  if exists (select 1 from public.teams) then
    perform private.fail('SETUP_ALREADY_CLAIMED');
  end if;

  select code_hash into v_hash from private.setup_code;
  if v_hash is null then
    perform private.fail('SETUP_DISABLED');
  end if;

  if private.sha256_hex(coalesce(p_code, '')) <> v_hash then
    perform private.fail('SETUP_CODE_INVALID');
  end if;

  if char_length(v_name) not between 1 and 60 then v_bad := array_append(v_bad, 'name'); end if;
  if char_length(v_league) not between 1 and 40 then v_bad := array_append(v_bad, 'league'); end if;
  if char_length(v_season) not between 1 and 20 then v_bad := array_append(v_bad, 'season'); end if;
  if cardinality(v_bad) > 0 then
    perform private.fail('VALIDATION_FAILED', v_bad);
  end if;

  insert into public.teams (name, league, season)
  values (v_name, v_league, v_season)
  returning id into v_team_id;

  insert into public.team_members (team_id, user_id, roles)
  values (v_team_id, (select auth.uid()), '{player,captain,admin}');

  insert into public.team_invites (team_id, token)
  values (v_team_id, private.random_secret());

  perform private.write_audit(
    v_team_id, 'team.created', 'team:' || v_team_id,
    null, jsonb_build_object('name', v_name, 'league', v_league, 'season', v_season)
  );

  return v_team_id;
end;
$$;

create function public.invite_preview(p_token text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  select t.name into v_name
  from public.team_invites i
  join public.teams t on t.id = i.team_id
  where i.token = p_token;

  if v_name is null then
    perform private.fail('INVITE_INVALID');
  end if;
  return v_name;
end;
$$;

create function public.join_team(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_team_id uuid;
  v_status public.member_status;
  v_inserted int;
begin
  select team_id into v_team_id from public.team_invites where token = p_token;
  if v_team_id is null then
    perform private.fail('INVITE_INVALID');
  end if;

  insert into public.team_members (team_id, user_id, roles)
  values (v_team_id, (select auth.uid()), '{player}')
  on conflict (team_id, user_id) do nothing;
  get diagnostics v_inserted = row_count;

  if v_inserted = 1 then
    perform private.write_audit(
      v_team_id, 'member.joined', 'member:' || (select auth.uid()),
      null, jsonb_build_object('roles', array['player'], 'status', 'active')
    );
    return v_team_id;
  end if;

  select status into v_status
  from public.team_members
  where team_id = v_team_id and user_id = (select auth.uid());

  if v_status = 'removed' then
    perform private.fail('MEMBERSHIP_REMOVED');
  end if;
  return v_team_id;
end;
$$;

create function public.regenerate_invite(p_team_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text := private.random_secret();
begin
  if not private.is_team_role(p_team_id, '{admin}') then
    perform private.fail('FORBIDDEN');
  end if;

  update public.team_invites
  set token = v_token, created_at = now()
  where team_id = p_team_id;

  -- The token is a secret, so the entry records only that it changed.
  perform private.write_audit(p_team_id, 'invite.rotated', 'invite:' || p_team_id, null, null);
  return v_token;
end;
$$;

revoke all on function public.team_exists() from public;
revoke all on function public.claim_setup(text, text, text, text) from public;
revoke all on function public.invite_preview(text) from public;
revoke all on function public.join_team(text) from public;
revoke all on function public.regenerate_invite(uuid) from public;

grant execute on function public.team_exists() to authenticated;
grant execute on function public.claim_setup(text, text, text, text) to authenticated;
grant execute on function public.invite_preview(text) to anon, authenticated;
grant execute on function public.join_team(text) to authenticated;
grant execute on function public.regenerate_invite(uuid) to authenticated;
