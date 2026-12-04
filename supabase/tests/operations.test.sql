-- Setup claim, team-exists check, invite preview, join and regenerate.
begin;
\ir helpers.psql
select no_plan();

select tests.person('olly', 'Olly Test');
select tests.person('pat', 'Pat Test');
select tests.person('vik', 'Vik Test');
select tests.person('cara', 'Cara Test');
select tests.person('remy', 'Remy Test');
select tests.person('bea', 'Bea Test');
create temp table t (k text primary key, v text);
grant select, insert, update on t to anon, authenticated;

-- The operator step returns a code once and keeps only its hash (AC-27).
insert into t select 'code', private.issue_setup_code();
select ok(char_length((select v from t where k = 'code')) >= 32, 'the setup code has at least 32 characters');
select is((select code_hash from private.setup_code), private.sha256_hex((select v from t where k = 'code')),
  'only the code''s hash is stored');
select is((select count(*)::int from private.setup_code where code_hash = (select v from t where k = 'code')), 0,
  'the plain code is not stored');

-- Before any team exists.
select tests.act_as('olly');
select is(public.team_exists(), false, 'no team exists yet');

-- Claim failures, in the spec's order (AC-4's database half).
reset role;
delete from private.setup_code;
select tests.act_as('olly');
select throws_ok($$ select public.claim_setup('anything', 'Alpha', 'MWCL', '2027') $$,
  'P0001', 'SETUP_DISABLED', 'with no hash stored, setup is disabled');
reset role;
update t set v = private.issue_setup_code() where k = 'code';
select tests.act_as('olly');
select throws_ok($$ select public.claim_setup('wrong-code', 'Alpha', 'MWCL', '2027') $$,
  'P0001', 'SETUP_CODE_INVALID', 'a wrong code is refused');
select throws_ok($$ select public.claim_setup(null, 'Alpha', 'MWCL', '2027') $$,
  'P0001', 'SETUP_CODE_INVALID', 'a missing code is refused');
select throws_ok(format($$ select public.claim_setup(%L, '   ', 'MWCL', '2027') $$, (select v from t where k = 'code')),
  'P0001', 'VALIDATION_FAILED', 'the right code with an empty team name fails validation');

-- A successful claim (AC-3).
insert into t select 'team', public.claim_setup((select v from t where k = 'code'), '  Alpha  ', 'MWCL', '2027')::text;
reset role;
select is((select name from public.teams), 'Alpha', 'the team is created with its name trimmed');
select is((select roles from public.team_members where user_id = tests.id('olly')),
  '{player,captain,admin}'::public.team_role[], 'the claimant is player, captain and admin');
select is((select status from public.team_members where user_id = tests.id('olly')),
  'active'::public.member_status, 'the claimant is active');
select ok((select char_length(token) >= 32 from public.team_invites where team_id = (select v from t where k = 'team')::uuid),
  'an invite link with at least 32 characters is issued');
select is((select count(*)::int from public.audit_log where action = 'team.created' and actor_id = tests.id('olly')), 1,
  'team.created is recorded with the claimant as actor');

-- After a team exists (AC-4, AC-26's database half).
select tests.act_as('pat');
select is(public.team_exists(), true, 'a non-member learns only that a team exists');
select throws_ok(format($$ select public.claim_setup(%L, 'Beta', 'MWCL', '2027') $$, (select v from t where k = 'code')),
  'P0001', 'SETUP_ALREADY_CLAIMED', 'a second claim is refused, even with the right code');
reset role;
delete from private.setup_code;
select tests.act_as('pat');
select throws_ok($$ select public.claim_setup('anything', 'Beta', 'MWCL', '2027') $$,
  'P0001', 'SETUP_ALREADY_CLAIMED', 'with the hash cleared, a claim still says already claimed');
reset role;
select is((select count(*)::int from public.teams), 1, 'still exactly one team');

-- Invite preview: the team name for a valid token, nothing for any other.
insert into t select 'token', token from public.team_invites;
set local role anon;
select is(public.invite_preview((select v from t where k = 'token')), 'Alpha', 'a valid link shows the team name, signed out too');
select throws_ok($$ select public.invite_preview('not-a-token-not-a-token-not-a-tok') $$,
  'P0001', 'INVITE_INVALID', 'an unknown link reveals nothing');
select throws_ok($$ select public.join_team('anything') $$, '42501', null, 'signed-out callers can''t join');
select throws_ok($$ select public.claim_setup('a', 'b', 'c', 'd') $$, '42501', null, 'signed-out callers can''t claim');
select throws_ok($$ select public.team_exists() $$, '42501', null, 'signed-out callers can''t ask whether a team exists');
reset role;

-- Joining (AC-6).
select tests.act_as('pat');
select is(public.join_team((select v from t where k = 'token'))::text, (select v from t where k = 'team'), 'joining returns the team');
reset role;
select is((select roles from public.team_members where user_id = tests.id('pat')), '{player}'::public.team_role[],
  'a new member is a player');
select is((select count(*)::int from public.audit_log where action = 'member.joined' and actor_id = tests.id('pat')), 1,
  'member.joined is recorded');
select tests.act_as('pat');
select lives_ok(format($$ select public.join_team(%L) $$, (select v from t where k = 'token')), 'joining again succeeds');
reset role;
select is((select count(*)::int from public.team_members where user_id = tests.id('pat')), 1, 'joining again adds nothing');
select is((select count(*)::int from public.audit_log where action = 'member.joined' and actor_id = tests.id('pat')), 1,
  'joining again records nothing');

-- A removed member can't rejoin (AC-9).
select tests.member((select v from t where k = 'team')::uuid, 'remy', '{player}', 'removed');
select tests.act_as('remy');
select throws_ok(format($$ select public.join_team(%L) $$, (select v from t where k = 'token')),
  'P0001', 'MEMBERSHIP_REMOVED', 'a removed member can''t rejoin through the link');
reset role;
select is((select status from public.team_members where user_id = tests.id('remy')), 'removed'::public.member_status,
  'the removed membership is unchanged');
select is((select count(*)::int from public.audit_log where actor_id = tests.id('remy')), 0, 'nothing is recorded');

-- Only an admin of that team regenerates the link (AC-12, AC-14 writes).
select tests.member((select v from t where k = 'team')::uuid, 'vik', '{player,vice_captain}');
select tests.member((select v from t where k = 'team')::uuid, 'cara', '{player,captain}');
insert into t select 'bravo', tests.team('Bravo')::text;
select tests.member((select v from t where k = 'bravo')::uuid, 'bea', '{player,admin}');
insert into public.team_invites (team_id, token) select (select v from t where k = 'bravo')::uuid, repeat('b', 32);
select format('select tests.act_as(%L)', who),
       format('select throws_ok(%L, %L, %L, %L)',
              format('select public.regenerate_invite(%L)', (select v from t where k = 'team')), 'P0001', 'FORBIDDEN',
              who || ' can''t regenerate the link'),
       'reset role'
from unnest(array['pat', 'vik', 'cara', 'bea', 'remy']) as who
\gexec
select tests.act_as('olly');
select throws_ok(format($$ select public.regenerate_invite(%L) $$, (select v from t where k = 'bravo')),
  'P0001', 'FORBIDDEN', 'an admin can''t regenerate another team''s link');

-- Regenerating replaces the link at once (AC-8's database half).
insert into t select 'new', public.regenerate_invite((select v from t where k = 'team')::uuid);
reset role;
select ok(char_length((select v from t where k = 'new')) >= 32, 'the new link has at least 32 characters');
select isnt((select v from t where k = 'new'), (select v from t where k = 'token'), 'the link changed');
select is((select token from public.team_invites where team_id = (select v from t where k = 'team')::uuid),
  (select v from t where k = 'new'), 'the new link is stored');
select is((select count(*)::int from public.audit_log where action = 'invite.rotated' and before is null and after is null), 1,
  'invite.rotated is recorded without the token');
select is((select token from public.team_invites where team_id = (select v from t where k = 'bravo')::uuid), repeat('b', 32),
  'the other team''s link is untouched');
select tests.person('eve', 'Eve Test');
select tests.act_as('eve');
select throws_ok(format($$ select public.join_team(%L) $$, (select v from t where k = 'token')),
  'P0001', 'INVITE_INVALID', 'the old link no longer joins');
select lives_ok(format($$ select public.join_team(%L) $$, (select v from t where k = 'new')), 'the new link joins');
reset role;

select * from finish();
rollback;
