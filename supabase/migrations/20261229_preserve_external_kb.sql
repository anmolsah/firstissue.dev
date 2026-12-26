-- Apply after 20261222_safe_kb_sync. No changes to active rows at install time.
begin;

create schema if not exists kb_private;
revoke all on schema kb_private from public, anon, authenticated;
grant usage on schema kb_private to service_role;

-- Keep displaced text once, outside search and the Data API. Re-embed on recovery.
create table if not exists kb_private.external_history (
  fingerprint bytea primary key,
  source text not null check (source like 'https://%'),
  path text,
  title text not null,
  content text not null,
  sync_digest text,
  archived_at timestamptz not null default now()
);
revoke all on kb_private.external_history from public, anon, authenticated, service_role;
grant insert on kb_private.external_history to service_role;

-- Identify reviewed passages by exact content. git-diff has two different
-- EXAMPLES sections. A title alone would discard one of them.
create or replace function public.kb_external_pins()
returns table(source text, title text, content text, position_index int)
language sql stable security invoker set search_path = pg_catalog, pg_temp as $$
  with pins(url, fingerprint, ordinal) as (values
    ('https://git-scm.com/docs/git-merge','1ed12225012181c7a7596be6cade8da3d51e7928831896fd5ce8bba3b2e868af',1),
    ('https://git-scm.com/docs/git-merge','b2973fa271c26bab8fe6a18c91f55fd83eec1e73e90358c628c43031710eb990',2),
    ('https://git-scm.com/docs/git-diff','f7061758978325abf6e7548a6876638c04890603cb19cefa47485d48ee4d3011',1)
  )
  select k.source, k.title, k.content, p.ordinal
  from pins p join public.kb_chunks k on k.source = p.url
    and sha256(convert_to(k.content,'UTF8')) = decode(p.fingerprint,'hex')
  order by k.source, p.ordinal, k.id
$$;

create or replace function public.replace_external_kb(p_document jsonb)
returns void language plpgsql security invoker set search_path = public, extensions, pg_temp as $$
declare
  src text := p_document->>'source';
  previous public.kb_source_inventory%rowtype;
begin
  if src is null or src !~ '^https://[^[:space:]]+$'
     or coalesce(p_document->>'digest','') !~ '^[a-f0-9]{64}$'
     or jsonb_typeof(p_document->'chunks') is distinct from 'array'
     or jsonb_array_length(p_document->'chunks') < 1 then
    raise exception 'Invalid external document';
  end if;
  perform pg_advisory_xact_lock(hashtext(src));
  select * into previous from public.kb_source_inventory where source = src;
  if p_document ? 'expected_digest' and
     (previous.digest is distinct from (p_document->>'expected_digest')
      or coalesce(previous.chunk_count,0) is distinct from (p_document->>'expected_count')::int) then
    raise exception 'External source changed during refresh';
  end if;

  if exists (
    select 1 from public.kb_external_pins() p where p.source = src
    and not exists (select from jsonb_array_elements(p_document->'chunks') c
                    where btrim(c->>'content') = p.content)
  ) then
    raise exception 'Refresh would remove protected knowledge';
  end if;

  -- Archive only superseded passages. If either insertion fails, PostgreSQL
  -- rolls back both history and the active index for this URL.
  insert into kb_private.external_history(fingerprint,source,path,title,content,sync_digest)
    select sha256(convert_to(jsonb_build_array(k.source,k.path,k.title,k.content)::text,'UTF8')),
           k.source,k.path,k.title,k.content,k.sync_digest
    from public.kb_chunks k where k.source = src
      and not exists (select from jsonb_array_elements(p_document->'chunks') c
                      where btrim(c->>'title') = k.title and btrim(c->>'content') = k.content)
    on conflict do nothing;
  delete from public.kb_chunks where source = src;
  insert into public.kb_chunks(source,path,title,content,embedding,sync_digest)
    select src, src, nullif(btrim(c->>'title'),''), nullif(btrim(c->>'content'),''),
      (c->>'embedding')::vector(1536), p_document->>'digest'
    from jsonb_array_elements(p_document->'chunks') c;
  if exists (select 1 from public.kb_chunks where source = src and embedding is null) then
    raise exception 'Missing external vector';
  end if;
end $$;

revoke all on function public.kb_external_pins(), public.replace_external_kb(jsonb)
  from public, anon, authenticated;
grant execute on function public.kb_external_pins(), public.replace_external_kb(jsonb)
  to service_role;
commit;
