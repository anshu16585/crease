-- Who can read what, and that nobody writes the protected tables directly.
begin;
\ir helpers.psql
select no_plan();

select tests.person('asha', 'Asha Test');      -- team A: player, captain, admin
select tests.person('vik', 'Vik Test');        -- team A: player, vice_captain
select tests.person('cara', 'Cara Test');      -- team A: player, captain
select tests.person('pat', 'Pat Test');        -- team A: player
select tests.person('remy', 'Remy Test');      -- team A: removed
select tests.person('bea', 'Bea Test');        -- team B: player, admin
select tests.person('olly', 'Olly Test');      -- in no team

create temp table ids as select tests.team('Alpha') as a, tests.team('Bravo') as b;
grant select on ids to authenticated;
select tests.member((select a from ids), 'asha', '{player,captain,admin}');
select tests.member((select a from ids), 'vik', '{player,vice_captain}');
select tests.member((select a from ids), 'cara', '{player,captain}');
select tests.member((select a from ids), 'pat', '{player}');
select tests.member((select a from ids), 'remy', '{player}', 'removed');
select tests.member((select b from ids), 'bea', '{player,admin}');
insert into public.team_invites (team_id, token)
  select a, repeat('a', 32) from ids union all select b, repeat('b', 32) from ids;
insert into public.audit_log (team_id, action, entity) select a, 'team.created', 'team:a' from ids;
insert into private.setup_code (code_hash) values ('not-a-real-hash');

-- A member reads their own team only (AC-14).
select tests.act_as('pat');
select results_eq('select id from public.teams', 'select a from ids',
  'a member sees only their own team');
select is((select count(*)::int from public.team_members), 4,
  'a member sees the four active members of their team');
select is((select count(*)::int from public.team_members where team_id = (select b from ids)), 0,
  'a member sees no members of another team');
select is((select count(*)::int from public.profiles where id = tests.id('bea')), 0,
  'a member sees no profile from another team');
select is((select count(*)::int from public.profiles where id = tests.id('olly')), 0,
  'a member sees no profile of someone in no team');
select is((select count(*)::int from public.team_invites), 0,
  'a player sees no invite link');
reset role;

-- Removed members keep their name on past records, and see nothing (AC-15).
select tests.act_as('remy');
select is((select count(*)::int from public.teams), 0, 'a removed member sees no team');
select is((select count(*)::int from public.team_members), 0, 'a removed member sees no members');
select is((select count(*)::int from public.profiles), 1, 'a removed member sees only their own profile');
reset role;
select tests.act_as('pat');
select is((select full_name from public.profiles where id = tests.id('remy')), 'Remy Test',
  'teammates still see a removed member''s name');
select is((select count(*)::int from public.team_members where user_id = tests.id('remy')), 0,
  'teammates don''t see the removed membership as active');
reset role;

-- Nobody but an admin reads an invite link, theirs or another team's (AC-12 reads).
select format('select tests.act_as(%L)', who),
       format('select is((select count(*)::int from public.team_invites), 0, %L)',
              who || ' reads no invite link'),
       'reset role'
from unnest(array['vik', 'cara', 'pat', 'remy', 'olly']) as who
\gexec

-- Admins read the invite link of their own team only (AC-12 reads).
select tests.act_as('asha');
select results_eq('select team_id from public.team_invites', 'select a from ids',
  'an admin sees their own team''s invite link');
reset role;
select tests.act_as('olly');
select is((select count(*)::int from public.teams), 0, 'someone in no team sees no team');
select is((select count(*)::int from public.profiles), 1, 'someone in no team sees only their own profile');
reset role;

-- Only the owner sets their name, and never to empty (AC-16).
select tests.act_as('pat');
update public.profiles set full_name = 'Changed' where id = tests.id('asha');
select lives_ok($$ update public.profiles set full_name = 'Pat Renamed' where id = tests.id('pat') $$,
  'a person can set their own name');
select throws_ok($$ update public.profiles set full_name = null where id = tests.id('pat') $$,
  '42501', null, 'a person can''t clear their own name');
select throws_ok($$ update public.profiles set avatar_url = null where id = tests.id('pat') $$,
  '42501', null, 'a person can''t change anything but their name directly');
reset role;
select is((select full_name from public.profiles where id = tests.id('asha')), 'Asha Test',
  'nobody can change another person''s name');
select is((select full_name from public.profiles where id = tests.id('pat')), 'Pat Renamed',
  'the owner''s own change stuck');

-- Nobody writes teams, memberships, invite links, the audit log or the setup
-- code directly, admins included, and nobody reads the audit log or the setup
-- code (AC-22). Each statement runs as each role.
create temp table attempts (sql text);
insert into attempts values
  ($$insert into public.teams (name, league, season) values ('X', 'MWCL', '2027')$$),
  ($$update public.teams set name = 'X'$$),
  ($$delete from public.teams$$),
  ($$insert into public.team_members (team_id, user_id, roles) values ((select a from ids), tests.id('olly'), '{player,admin}')$$),
  ($$update public.team_members set roles = '{player,admin}'$$),
  ($$update public.team_members set status = 'active'$$),
  ($$update public.team_members set is_league_registered = true$$),
  ($$delete from public.team_members$$),
  ($$insert into public.team_invites (team_id, token) values ((select a from ids), repeat('z', 32))$$),
  ($$update public.team_invites set token = repeat('z', 32)$$),
  ($$delete from public.team_invites$$),
  ($$select * from public.audit_log$$),
  ($$insert into public.audit_log (team_id, action, entity) values ((select a from ids), 'x', 'x')$$),
  ($$update public.audit_log set action = 'x'$$),
  ($$delete from public.audit_log$$),
  ($$select * from private.setup_code$$),
  ($$insert into private.setup_code (code_hash) values ('mine')$$),
  ($$update private.setup_code set code_hash = 'mine'$$),
  ($$delete from private.setup_code$$),
  ($$insert into public.profiles (id) values (gen_random_uuid())$$),
  ($$delete from public.profiles$$);
grant select on attempts to authenticated;

select format('select tests.act_as(%L)', who),
       format('select throws_ok(%L, %L, null, %L)', a.sql, '42501', who || ' refused: ' || left(a.sql, 60)),
       'reset role'
from unnest(array['olly', 'pat', 'vik', 'cara', 'asha']) as who, attempts a
\gexec

-- Nobody signed in runs the operator step or the internals directly.
select tests.act_as('asha');
select throws_ok($$ select private.issue_setup_code() $$, '42501', null, 'an admin can''t issue a setup code');
select throws_ok($$ select private.write_audit((select a from ids), 'x', 'x', null, null) $$, '42501', null,
  'an admin can''t write an audit entry directly');
reset role;

select is((select count(*)::int from public.teams), 2, 'no team was added or deleted');
select is((select count(*)::int from public.audit_log), 1, 'the audit log is unchanged');
select is((select code_hash from private.setup_code), 'not-a-real-hash', 'the setup code hash is unchanged');

-- Signed-out callers read nothing.
set local role anon;
select throws_ok('select * from public.teams', '42501', null, 'signed-out callers can''t read teams');
select throws_ok('select * from public.profiles', '42501', null, 'signed-out callers can''t read profiles');
reset role;

-- The profile is created with the login, keeping only a provider image link.
select tests.person('gia', null);
select is((select full_name from public.profiles where id = tests.id('gia')), null,
  'a login without a name gets a profile with no name');
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-0000-0000-000000000000', '11111111-1111-4111-8111-111111111111', 'authenticated', 'authenticated',
        'hal@example.test', '{"name": "  Hal Test  ", "picture": "https://tracker.example.test/p.png"}', now(), now());
select is((select full_name from public.profiles where id = '11111111-1111-4111-8111-111111111111'), 'Hal Test',
  'the provider name is trimmed');
select is((select avatar_url from public.profiles where id = '11111111-1111-4111-8111-111111111111'), null,
  'an image link outside the provider''s host is dropped');

select * from finish();
rollback;
