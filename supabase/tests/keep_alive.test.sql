begin;
select plan(2);
set local role anon;
select is(public.keep_alive(), 1, 'a signed-out caller can run the keep-alive read');
reset role;
select is(
  (select count(*)::int from information_schema.role_routine_grants
   where routine_name = 'keep_alive' and grantee = 'authenticated'), 0,
  'the keep-alive read is granted only to signed-out callers');
select * from finish();
rollback;
