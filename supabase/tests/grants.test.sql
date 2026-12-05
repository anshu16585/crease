-- Every privilege the API roles hold, compared with an explicit list. A new
-- table, sequence or function must be added here on purpose, so nothing is
-- exposed by a platform default.
begin;
select plan(5);

select results_eq(
  $$ select p.proname::text collate "default", coalesce(r.rolname::text, 'PUBLIC') collate "default"
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
     -- An empty list means the defaults, which include PUBLIC, so unpack those.
     cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
     left join pg_roles r on r.oid = a.grantee
     where n.nspname in ('public', 'private')
       and (a.grantee = 0 or r.rolname in ('anon', 'authenticated', 'service_role'))
       and a.privilege_type = 'EXECUTE'
     order by 1, 2 $$,
  $$ values
       ('claim_setup', 'authenticated'),
       ('invite_preview', 'anon'),
       ('invite_preview', 'authenticated'),
       ('is_team_role', 'authenticated'),
       ('join_team', 'authenticated'),
       ('keep_alive', 'anon'),
       ('regenerate_invite', 'authenticated'),
       ('shares_team', 'authenticated'),
       ('team_exists', 'authenticated') $$,
  'API roles and PUBLIC can run only the intended functions'
);

select results_eq(
  $$ select c.relname::text collate "default", r.rolname::text collate "default", a.privilege_type::text collate "default"
     from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
     cross join lateral aclexplode(c.relacl) a
     join pg_roles r on r.oid = a.grantee
     where n.nspname in ('public', 'private')
       and r.rolname in ('anon', 'authenticated', 'service_role')
     order by 1, 2, 3 $$,
  $$ values
       ('profiles', 'authenticated', 'SELECT'),
       ('team_invites', 'authenticated', 'SELECT'),
       ('team_members', 'authenticated', 'SELECT'),
       ('teams', 'authenticated', 'SELECT') $$,
  'API roles hold only these table privileges'
);

select results_eq(
  $$ select a.attname::text collate "default", r.rolname::text collate "default", x.privilege_type::text collate "default"
     from pg_attribute a
     join pg_class c on c.oid = a.attrelid
     join pg_namespace n on n.oid = c.relnamespace
     cross join lateral aclexplode(a.attacl) x
     join pg_roles r on r.oid = x.grantee
     where n.nspname in ('public', 'private')
       and r.rolname in ('anon', 'authenticated', 'service_role')
     order by 1, 2, 3 $$,
  $$ values ('full_name', 'authenticated', 'UPDATE') $$,
  'the only column grant lets people set a name (row policy limits it to their own)'
);

select is(
  (select count(*)::int from pg_default_acl d
   join pg_roles o on o.oid = d.defaclrole
   join pg_namespace n on n.oid = d.defaclnamespace
   cross join lateral aclexplode(d.defaclacl) a
   join pg_roles r on r.oid = a.grantee
   where o.rolname = 'postgres' and n.nspname = 'public'
     and r.rolname in ('anon', 'authenticated', 'service_role')),
  0,
  'new objects in public start with no API grants'
);

-- A function created without any revoke: nobody but its owner may run it.
create function private.probe_new_helper() returns int language sql as 'select 1';
select is(
  (select count(*)::int from pg_proc p cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
   where p.proname = 'probe_new_helper' and a.grantee <> p.proowner),
  0,
  'a new function in private starts with no grant to PUBLIC or the API roles'
);

select * from finish();
rollback;
