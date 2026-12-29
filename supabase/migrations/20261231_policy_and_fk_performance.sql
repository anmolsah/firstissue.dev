-- Apply in a low-traffic window. A busy table aborts the whole transaction
-- instead of queuing behind production writes. Safe to re-run.
begin;
set local lock_timeout = '2s';
set local statement_timeout = '45s';
set local search_path = pg_catalog, public;

-- Alter only known column comparisons. Preserve policy names, roles, command,
-- restrictive/permissive mode and implicit WITH CHECK behavior. No changes
-- to grants, RLS enablement or arbitrary application-specific expressions.
do $$
declare
  p record;
  expr text;
  compact text;
  clauses text;
  part int;
begin
  for p in
    select * from pg_policies
    where schemaname = 'public'
      and tablename in ('bookmarks','profiles','manual_contributions','contributions',
        'chat_sessions','community_projects','contribution_kits','contribution_kit_usage',
        'ai_copilot_usage','ai_learned_solutions','issue_click_events','issue_feedback',
        'smart_match_usage','smart_match_events','supporters','supporter_events',
        'user_attestations','user_projects')
      and (qual like '%auth.uid()%' or with_check like '%auth.uid()%')
  loop
    clauses := '';
    for part in 1..2 loop
      expr := case part when 1 then p.qual else p.with_check end;
      if expr is null or expr not like '%auth.uid()%' or expr ilike '%select%' then continue; end if;
      compact := regexp_replace(expr, '[()[:space:]]', '', 'g');
      if compact ~ '^(auth[.]uid=(id|user_id|submitted_by)|(id|user_id|submitted_by)=auth[.]uid)$'
         or compact in ('user_idISNULLORuser_id=auth.uid','user_idISNULLORauth.uid=user_id',
                        'NOTuser_idISDISTINCTFROMauth.uid', 'NOTauth.uidISDISTINCTFROMuser_id')
         or (p.tablename = 'community_projects' and compact in (
           'status=''approved''::textORauth.uid=submitted_by',
           'status=''approved''::textORsubmitted_by=auth.uid'))
      then
        clauses := clauses || case part when 1 then ' using (' else ' with check (' end
          || replace(expr, 'auth.uid()', '(select auth.uid())') || ')';
      else
        raise notice 'Review custom expression on %.% manually', p.tablename, p.policyname;
      end if;
    end loop;
    if clauses <> '' then
      execute format('alter policy %I on public.%I%s', p.policyname, p.tablename, clauses);
    end if;
  end loop;
end $$;

-- Remove only redundant permissive policies for exactly the same roles
-- and command. A public SELECT true also subsumes a simple owner SELECT.
-- Never combine ALL with a write command or touch restrictive policies.
do $$
declare p record;
begin
  for p in
    select a.tablename, a.policyname
    from pg_policies a
    where a.schemaname = 'public'
      and a.tablename in ('bookmarks','profiles','manual_contributions')
      and a.permissive = 'PERMISSIVE' and a.cmd <> 'ALL'
      and exists (
        select 1 from pg_policies b
        where b.schemaname = a.schemaname and b.tablename = a.tablename
          and b.permissive = a.permissive and b.cmd = a.cmd and b.roles = a.roles
          and ((a.qual is not distinct from b.qual and a.with_check is not distinct from b.with_check
                and b.policyname < a.policyname)
            or (a.cmd = 'SELECT' and b.qual = 'true'
                and regexp_replace(a.qual, '[()[:space:]]', '', 'g') in
                ('SELECTauth.uidASuid=id', 'id=SELECTauth.uidASuid',
                 'SELECTauth.uidASuid=user_id', 'user_id=SELECTauth.uidASuid')))
      )
  loop
    raise notice 'Redundant permissive policy %.%', p.tablename, p.policyname;
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- Only single-column foreign keys on the four audited tables. Skip any
-- existing usable btree with the FK as its first key, including composite PKs.
do $$
declare fk record;
begin
  for fk in
    select distinct t.relname, a.attname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_attribute a on a.attrelid = t.oid and a.attnum = c.conkey[1]
    where c.contype = 'f' and cardinality(c.conkey) = 1
      and t.relnamespace = 'public'::regnamespace and t.relkind = 'r'
      and t.relname in ('ai_learned_solutions','community_projects','contributions','manual_contributions')
      and not exists (
        select 1 from pg_index i join pg_class idx on idx.oid = i.indexrelid
        join pg_am am on am.oid = idx.relam
        where i.indrelid = t.oid and i.indisvalid and i.indisready
          and i.indpred is null and am.amname = 'btree' and i.indkey[0] = a.attnum
      )
  loop
    execute format('create index %I on public.%I (%I)',
      'idx_' || fk.relname || '_' || fk.attname || '_fk', fk.relname, fk.attname);
  end loop;
end $$;
commit;
