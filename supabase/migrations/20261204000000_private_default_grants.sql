-- Postgres lets everyone (PUBLIC) run a new function unless told otherwise.
-- Each function so far revokes that itself; this makes it the default, so a
-- later helper that forgets starts closed. It has to be the global default:
-- a per-schema default can add privileges but not take PUBLIC's away.
alter default privileges for role postgres
  revoke execute on functions from public;
