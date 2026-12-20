-- Apply after the hybrid retrieval migration. Existing local rows stay available
-- to operators for review, but are not searchable until replaced from Git.
begin;
alter table public.kb_chunks add column sync_digest text;
alter table public.kb_chunks enable row level security;
drop policy if exists "Allow public read access to knowledge base chunks" on public.kb_chunks;
revoke all on public.kb_chunks from public, anon, authenticated;
grant select on public.kb_chunks to authenticated;
grant select, insert, delete on public.kb_chunks to service_role;
create policy "Signed in readers of approved knowledge" on public.kb_chunks
  for select to authenticated
  using (source like 'https://%' or sync_digest is not null);

revoke execute on function public.match_kb_chunks(vector,float,int),
  public.match_kb_chunks_hybrid(text,vector,float,int,float,float,int) from public, anon;
grant execute on function public.match_kb_chunks(vector,float,int),
  public.match_kb_chunks_hybrid(text,vector,float,int,float,float,int) to authenticated, service_role;

-- A metadata-only inventory also works for the initial private-source audit.
create view public.kb_source_inventory with (security_invoker = true) as
  select source, count(*)::integer as chunk_count,
    bool_and(sync_digest is not null) as managed,
    case when count(sync_digest) = count(*) and min(sync_digest) = max(sync_digest)
      and count(embedding) = count(*) then min(sync_digest) end as digest,
    case when source like 'https://%' then 'external'
         when bool_and(sync_digest is not null) then 'approved'
         else 'review' end as visibility
  from public.kb_chunks group by source;
revoke all on public.kb_source_inventory from public, anon, authenticated;
grant select on public.kb_source_inventory to service_role;

-- One PostgREST request is one transaction. The local writer has no URL mode.
-- The scraper uses a separate RPC for one exact HTTPS source at a time.
create function public.replace_local_kb(p_documents jsonb, p_remove text[] default '{}')
returns void language plpgsql security invoker set search_path = public, extensions, pg_temp as $$
declare
  doc jsonb;
  src text;
  route text;
  seen text[] := '{}';
begin
  if jsonb_typeof(p_documents) is distinct from 'array' then raise exception 'Invalid document list'; end if;
  perform pg_advisory_xact_lock(hashtext('firstissue.local-kb'));
  foreach src in array p_remove loop
    if src is null or src !~ '^(firstissue-doc/[a-z0-9-]+/[a-z0-9-]+|docs/[A-Za-z0-9_-]+)\.md$' then
      raise exception 'Refusing non-local removal';
    end if;
    delete from public.kb_chunks where source = src and sync_digest is not null;
  end loop;

  for doc in select value from jsonb_array_elements(p_documents) loop
    src := doc->>'source';
    route := doc->>'path';
    if src is null or src = any(seen) or src = any(p_remove)
       or src !~ '^(firstissue-doc/[a-z0-9-]+/[a-z0-9-]+|docs/[A-Za-z0-9_-]+)\.md$'
       or route is distinct from (case when src like 'docs/%' then src
          else regexp_replace(src, '^firstissue-doc/(.*)\.md$', '/docs/\1') end)
       or coalesce(doc->>'digest','') !~ '^[a-f0-9]{64}$'
       or jsonb_typeof(doc->'chunks') is distinct from 'array' or jsonb_array_length(doc->'chunks') < 1 then
      raise exception 'Invalid local document';
    end if;
    seen := array_append(seen,src);
    delete from public.kb_chunks where source = src
      or (src like 'docs/%' and source = substring(src from 6) and path = src);
    insert into public.kb_chunks(source,path,title,content,embedding,sync_digest)
      select src, route, nullif(btrim(c->>'title'),''), nullif(btrim(c->>'content'),''),
        (c->>'embedding')::vector(1536), doc->>'digest'
      from jsonb_array_elements(doc->'chunks') c;
    if exists (select 1 from public.kb_chunks where source = src and embedding is null) then
      raise exception 'Missing local vector';
    end if;
  end loop;
end $$;

create function public.replace_external_kb(p_document jsonb)
returns void language plpgsql security invoker set search_path = public, extensions, pg_temp as $$
declare
  src text := p_document->>'source';
begin
  if src is null or src !~ '^https://[^[:space:]]+$'
     or coalesce(p_document->>'digest','') !~ '^[a-f0-9]{64}$'
     or jsonb_typeof(p_document->'chunks') is distinct from 'array'
     or jsonb_array_length(p_document->'chunks') < 1 then
    raise exception 'Invalid external document';
  end if;
  perform pg_advisory_xact_lock(hashtext(src));
  delete from public.kb_chunks where source = src;
  insert into public.kb_chunks(source,path,title,content,embedding,sync_digest)
    select src, src, nullif(btrim(c->>'title'),''), nullif(btrim(c->>'content'),''),
      (c->>'embedding')::vector(1536), p_document->>'digest'
    from jsonb_array_elements(p_document->'chunks') c;
  if exists (select 1 from public.kb_chunks where source = src and embedding is null) then
    raise exception 'Missing external vector';
  end if;
end $$;

revoke all on function public.replace_local_kb(jsonb,text[]), public.replace_external_kb(jsonb)
  from public, anon, authenticated;
grant execute on function public.replace_local_kb(jsonb,text[]), public.replace_external_kb(jsonb)
  to service_role;
commit;
