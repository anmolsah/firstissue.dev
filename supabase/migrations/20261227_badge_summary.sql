-- Compute the rules once per collection. The existing single-badge RPC uses
-- the same rules and retains its separate ownership and verification checks.
begin;

create function badge_private.eligible_ids(owner_id uuid, gh_id text)
returns text[] language sql stable set search_path = '' as $$
  with activity as (
    select * from public.badge_activity
    where user_id = owner_id and github_id = gh_id
  ), days as (
    select distinct (activity_at at time zone 'UTC')::date as day from activity where activity_at is not null
  ), runs as (
    select day - (row_number() over (order by day))::int as start_day from days
  ), stats as (
    select count(*) as total,
      count(distinct (repo, pr_number)) filter (where pr_status = 'merged' and pr_number is not null) as merged,
      count(*) filter (where pr_status = 'closed') as unmerged,
      (select coalesce(max(n), 0) from (select count(*) n from runs group by start_day) r) as streak,
      (select count(distinct (lower(a.repo_name), a.pr_number))
        from public.user_attestations a
        where a.user_id = owner_id and (a.verified_github_id = gh_id or
          (a.verified_github_id is null and exists (
            select 1 from activity c where c.repo = lower(a.repo_name)
            and c.pr_number = a.pr_number and c.pr_status = 'merged'
          )))
      ) as proofs,
      (select count(distinct p.live_url) from public.user_projects p where p.user_id = owner_id
        and p.live_url ~* '^https?://[^[:space:]]+' and exists (
          select 1 from unnest(p.tech_stack) as tech where btrim(tech) <> ''
        )) as projects
    from activity
  )
  select array_remove(array[
    case when total >= 1 then 'first-contribution' end,
    case when merged >= 1 then 'first-merge' end,
    case when total >= 5 then 'contributor-5' end,
    case when total >= 10 then 'contributor-10' end,
    case when total >= 25 then 'contributor-25' end,
    case when total >= 50 then 'contributor-50' end,
    case when total >= 100 then 'contributor-100' end,
    case when merged >= 5 then 'merge-master-5' end,
    case when merged >= 10 then 'merge-master-10' end,
    case when merged >= 25 then 'merge-master-25' end,
    case when streak >= 7 then 'streak-7' end,
    case when streak >= 30 then 'streak-30' end,
    case when merged >= 5 and unmerged = 0 then 'perfect-score' end,
    case when owner_id in (
      select id from auth.users order by created_at, id limit 150
    ) then 'early-adopter' end,
    case when proofs >= 1 then 'pow-1' end,
    case when proofs >= 10 then 'pow-10' end,
    case when proofs >= 20 then 'pow-20' end,
    case when projects >= 1 then 'project-1' end,
    case when projects >= 5 then 'project-5' end,
    case when exists (
      select 1 from public.ai_learned_solutions where user_id = owner_id
        and nullif(btrim(user_correction), '') is not null
    ) then 'firstmate-mentor' end
  ], null) from stats
$$;
revoke all on function badge_private.eligible_ids(uuid,text) from public, anon, authenticated;

create or replace function badge_private.eligible(owner_id uuid, gh_id text, requested text)
returns boolean language sql stable set search_path = '' as $$
  select requested = any(badge_private.eligible_ids(owner_id, gh_id))
$$;

-- Only the current account can read its badge IDs and optional issue dates.
-- This endpoint never publishes a link or returns a verification ID.
create function public.my_badge_summary()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  gh_id text;
  handle text;
begin
  if owner_id is null then raise insufficient_privilege; end if;
  select provider_id, coalesce(identity_data->>'user_name', identity_data->>'preferred_username')
    into gh_id, handle from auth.identities
    where user_id = owner_id and provider = 'github';
  if gh_id is null or handle is null or handle !~ '^[a-zA-Z0-9-]{1,39}$' then
    raise exception 'Reconnect GitHub to verify your identity';
  end if;
  return (
    select coalesce(jsonb_object_agg(badge_id, issued_at), '{}'::jsonb)
    from (
      select unnest(badge_private.eligible_ids(owner_id, gh_id)) as badge_id
    ) eligible
    full join (
      select c.badge_id, c.issued_at from public.badge_credentials c
      where c.user_id = owner_id and c.github_id = gh_id
    ) awards using (badge_id)
  );
end
$$;
revoke all on function public.my_badge_summary() from public, anon, authenticated;
grant execute on function public.my_badge_summary() to authenticated;
commit;
