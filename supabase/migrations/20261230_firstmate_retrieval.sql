-- Preserve the hybrid RPC signature, RLS, scoring, thresholds and grants.
-- Rank only the top candidates. Keep distance as the raw ORDER BY expression
-- so the planner can use the existing cosine HNSW index.
begin;
set local lock_timeout = '3s';

-- Do not accidentally introduce a new public RPC on an incomplete installation.
do $$
begin
  if to_regprocedure('public.match_kb_chunks_hybrid(text,vector,float,int,float,float,int)') is null then
    raise exception 'Install the existing FirstMate hybrid retrieval migrations first';
  end if;
end $$;

create or replace function public.match_kb_chunks_hybrid(
  query_text text, query_embedding vector(1536),
  match_threshold float default 0.25, match_count int default 10,
  full_text_weight float default 1.0, semantic_weight float default 1.0, rrf_k int default 50
) returns table (
  id uuid, source text, title text, path text, content text,
  similarity float, fts_rank float, hybrid_score float
)
language plpgsql stable security invoker
as $$
declare
  q tsquery := public.firstmate_build_or_tsquery(query_text);
  pool_size int := greatest(coalesce(match_count, 10) * 3, 24);
  smoothing int := greatest(coalesce(rrf_k, 50), 1);
begin
  return query
  with nearest as materialized (
    select k.id, k.embedding <=> query_embedding as distance
    from public.kb_chunks k
    where query_embedding is not null and k.embedding is not null
      and (1 - (k.embedding <=> query_embedding)) > match_threshold
    order by k.embedding <=> query_embedding
    limit pool_size
  ), lexical as materialized (
    select k.id, ts_rank_cd(k.fts, q, 32)::float as score
    from public.kb_chunks k
    where q is not null and k.fts @@ q
    order by score desc
    limit pool_size
  ), semantic as (
    select n.id, 1 - n.distance as sim, row_number() over (order by n.distance) as ix
    from nearest n
  ), full_text as (
    select l.id, l.score, row_number() over (order by l.score desc) as ix
    from lexical l where l.score > 0.01
  ), fused as (
    select coalesce(s.id, f.id) as chunk_id, s.sim, coalesce(f.score, 0.0)::float as ft,
      (coalesce(semantic_weight / (smoothing + s.ix), 0.0) +
       coalesce(full_text_weight / (smoothing + f.ix), 0.0))::float as combined
    from semantic s full outer join full_text f on s.id = f.id
  )
  select k.id, k.source, k.title, k.path, k.content,
    coalesce(r.sim, 1 - (k.embedding <=> query_embedding), 0.0)::float as similarity,
    r.ft, r.combined
  from fused r join public.kb_chunks k on k.id = r.chunk_id
  order by r.combined desc, 6 desc, r.ft desc
  limit coalesce(match_count, 10);
end;
$$;

revoke execute on function public.match_kb_chunks_hybrid(text,vector,float,int,float,float,int) from public, anon;
grant execute on function public.match_kb_chunks_hybrid(text,vector,float,int,float,float,int) to authenticated, service_role;
commit;
