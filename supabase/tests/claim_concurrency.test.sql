-- Two claims at the same moment create one team (AC-5). Two real sessions
-- are needed, so this test commits through dblink and cleans up after itself.
-- It clears the local database's teams first.
begin;
create extension if not exists dblink with schema extensions;
select no_plan();

-- dblink insists on a password, so connect through the container's network
-- address (password required) rather than localhost (trusted).
create temp table conn as
  select format('host=%s dbname=postgres user=postgres password=postgres', host(inet_server_addr())) as s;
select extensions.dblink_connect(name, (select s from conn)) from unnest(array['setup', 'a', 'b']) as name;

select extensions.dblink_exec('setup', $$
  delete from public.teams;
  delete from private.setup_code;
  delete from auth.users where email in ('race-a@example.test', 'race-b@example.test');
  insert into auth.users (instance_id, id, aud, role, email, created_at, updated_at) values
    ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'race-a@example.test', now(), now()),
    ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'race-b@example.test', now(), now());
  insert into private.setup_code (code_hash) values (private.sha256_hex('race-code-race-code-race-code-12'));
$$);

-- A claims and holds its transaction open.
select extensions.dblink_exec('a', $$
  begin;
  set local role authenticated;
  set local "request.jwt.claims" to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
$$);
select ok((select t is not null from extensions.dblink('a',
  $$ select public.claim_setup('race-code-race-code-race-code-12', 'Alpha', 'MWCL', '2027') $$) as r(t uuid)),
  'the first claim succeeds inside its open transaction');

-- B claims while A is still open; it must wait, then lose.
select extensions.dblink_exec('b', $$
  begin;
  set local role authenticated;
  set local "request.jwt.claims" to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
$$);
select extensions.dblink_send_query('b',
  $$ select public.claim_setup('race-code-race-code-race-code-12', 'Bravo', 'MWCL', '2027') $$);
select pg_sleep(0.3);
select is(extensions.dblink_is_busy('b'), 1, 'the second claim waits for the first');

select extensions.dblink_exec('a', 'commit');
select throws_ok($$ select * from extensions.dblink_get_result('b') as r(t uuid) $$,
  null, 'SETUP_ALREADY_CLAIMED', 'the second claim is refused once the first commits');
-- Drain the finished query before reusing the connection.
select * from extensions.dblink_get_result('b', false) as r(t uuid);
select extensions.dblink_exec('b', 'rollback');

select is((select n from extensions.dblink('setup', 'select count(*)::int from public.teams') as r(n int)), 1,
  'exactly one team exists');

select extensions.dblink_exec('setup', $$
  delete from public.teams;
  delete from private.setup_code;
  delete from auth.users where email in ('race-a@example.test', 'race-b@example.test');
$$);
select extensions.dblink_disconnect('setup');
select extensions.dblink_disconnect('a');
select extensions.dblink_disconnect('b');

select * from finish();
rollback;
