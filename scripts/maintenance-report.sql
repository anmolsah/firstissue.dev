-- Run manually in a dedicated SQL session with permission to view statistics.
-- Only counters, configuration and schema metadata. No query text or user rows.
begin read only;
set local statement_timeout = '5s';

select current_setting('server_version') as postgres_version,
       current_setting('max_connections')::int as max_connections,
       count(*) filter (where backend_type = 'client backend') as clients,
       count(*) filter (where wait_event_type = 'Lock') as waiting_for_lock,
       count(*) filter (where state = 'idle in transaction') as idle_in_transaction
from pg_stat_activity;

select stats_reset, deadlocks, temp_bytes, xact_commit, xact_rollback,
       round(100.0 * blks_hit / nullif(blks_hit + blks_read, 0), 2) as buffer_hit_pct
from pg_stat_database where datname = current_database();

select relname, n_live_tup, n_dead_tup, n_mod_since_analyze,
       last_vacuum, last_autovacuum, last_analyze, last_autoanalyze
from pg_stat_user_tables where schemaname = 'public'
order by n_dead_tup desc, relname;

select indexrelid::regclass as invalid_index
from pg_index where not indisvalid or not indisready;

-- Review intentionally exposed RPCs individually before changing any grants.
select p.oid::regprocedure as routine, p.prosecdef as security_definer,
       has_function_privilege('anon', p.oid, 'execute') as anon_execute,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated_execute,
       not exists (select 1 from unnest(p.proconfig) cfg where cfg like 'search_path=%') as default_path
from pg_proc p
where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
  and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass
                  and d.objid = p.oid and d.deptype = 'e')
order by 2 desc, 1;
rollback;
