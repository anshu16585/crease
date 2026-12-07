-- A query that keeps the free project from pausing for inactivity. Callable
-- signed out; it reads no data, so it reveals nothing.
create function public.keep_alive()
returns integer
language sql
stable
set search_path = ''
as $$
  select 1;
$$;

revoke all on function public.keep_alive() from public;
grant execute on function public.keep_alive() to anon;
