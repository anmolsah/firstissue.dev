-- Read-only, before or after migration. Run only in an authorized operator
-- session. Keep the output private. No article contents or vectors are read.
select source,
       case
         when source like 'https://%' then 'external'
         when source like 'firstissue-doc/%' then 'compare with committed guide list'
         when source like 'docs/%' then 'check against public allowlist'
         when bool_and(path = 'docs/' || source) then 'legacy basename - review before cleanup'
         else 'unknown - review before cleanup'
       end as category,
       count(*) as chunks, min(created_at) as first_seen, max(created_at) as last_seen
from public.kb_chunks
group by source
order by category, source;

-- Check effective access without inspecting any document.
select role_name, has_table_privilege(role_name, 'public.kb_chunks', 'SELECT') as can_select
from (values ('anon'), ('authenticated')) as r(role_name);

select policyname, roles, cmd, qual
from pg_policies where schemaname = 'public' and tablename = 'kb_chunks';
