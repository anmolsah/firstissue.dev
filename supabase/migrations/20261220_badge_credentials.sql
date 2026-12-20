-- Only github-sync writes here. The ordinary contributions table permits user
-- edits, so it cannot be the authority for a public award.
begin;
create table public.badge_activity (
  user_id uuid not null references auth.users(id) on delete cascade,
  github_id text not null,
  repo text not null,
  issue_number integer not null,
  pr_number integer,
  pr_status text,
  activity_at timestamptz not null,
  primary key (user_id, github_id, repo, issue_number)
);
alter table public.badge_activity enable row level security;
revoke all on public.badge_activity from public, anon, authenticated;
grant select, insert, update on public.badge_activity to service_role;

-- Older attestations used a client-supplied handle. Require matching synced PR
-- evidence for those. New attestations carry the author ID checked by the server.
alter table public.user_attestations add column verified_github_id text;
revoke insert, update, delete on public.user_attestations from public, anon, authenticated;

-- Anonymous feedback may remain unattributed, but an attributed correction
-- must belong to the account submitting it.
create policy badge_feedback_owner on public.ai_learned_solutions
  as restrictive for insert to anon, authenticated
  with check (user_id is null or user_id = auth.uid());

create table public.badge_credentials (
  user_id uuid not null references auth.users(id) on delete cascade,
  github_id text not null,
  badge_id text not null,
  verification_id uuid not null default gen_random_uuid() unique,
  issued_at timestamptz not null default now(),
  primary key (user_id, badge_id)
);
alter table public.badge_credentials enable row level security;
revoke all on public.badge_credentials from public, anon, authenticated;

-- Keep this helper inaccessible through the API. Handle changes come only from
-- the GitHub OAuth identity, never from an editable profile or user_metadata.
create schema if not exists badge_private;
revoke all on schema badge_private from public, anon, authenticated;

create function badge_private.eligible(owner_id uuid, gh_id text, requested text)
returns boolean language sql stable set search_path = '' as $$
  with activity as (
    select * from public.badge_activity
    where user_id = owner_id and github_id = gh_id
  ), days as (
    select distinct (activity_at at time zone 'UTC')::date as day from activity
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
  select case requested
    when 'first-contribution' then total >= 1
    when 'first-merge' then merged >= 1
    when 'contributor-5' then total >= 5
    when 'contributor-10' then total >= 10
    when 'contributor-25' then total >= 25
    when 'contributor-50' then total >= 50
    when 'contributor-100' then total >= 100
    when 'merge-master-5' then merged >= 5
    when 'merge-master-10' then merged >= 10
    when 'merge-master-25' then merged >= 25
    when 'streak-7' then streak >= 7
    when 'streak-30' then streak >= 30
    when 'perfect-score' then merged >= 5 and unmerged = 0
    when 'early-adopter' then owner_id in (
      select id from auth.users order by created_at, id limit 150
    )
    when 'pow-1' then proofs >= 1
    when 'pow-10' then proofs >= 10
    when 'pow-20' then proofs >= 20
    when 'project-1' then projects >= 1
    when 'project-5' then projects >= 5
    when 'firstmate-mentor' then exists (
      select 1 from public.ai_learned_solutions where user_id = owner_id
        and nullif(btrim(user_correction), '') is not null
    )
    else false
  end from stats
$$;

-- 'status' never publishes. Issuing twice returns the same unguessable link.
-- A credential records the award at issuance even if e.g. a streak later ends.
create function public.my_badge_credential(p_badge_id text, p_action text default 'status',
  p_verification_id uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  gh_id text;
  handle text;
  award public.badge_credentials;
  earned boolean;
begin
  if owner_id is null then raise insufficient_privilege; end if;
  if p_action = 'revoke' then
    delete from public.badge_credentials
      where user_id = owner_id and badge_id = p_badge_id and verification_id = p_verification_id;
    return jsonb_build_object('revoked', found);
  end if;
  select provider_id, coalesce(identity_data->>'user_name', identity_data->>'preferred_username')
    into gh_id, handle from auth.identities
    where user_id = owner_id and provider = 'github';
  if gh_id is null or handle is null or handle !~ '^[a-zA-Z0-9-]{1,39}$' then
    raise exception 'Reconnect GitHub to verify your identity';
  end if;

  select * into award from public.badge_credentials
    where user_id = owner_id and badge_id = p_badge_id and github_id = gh_id;
  earned := found or badge_private.eligible(owner_id, gh_id, p_badge_id);
  if p_action = 'issue' then
    if not earned then raise insufficient_privilege; end if;
    insert into public.badge_credentials as existing (user_id, github_id, badge_id)
      values (owner_id, gh_id, p_badge_id)
      on conflict (user_id, badge_id) do update set
        github_id = excluded.github_id,
        verification_id = case when existing.github_id = excluded.github_id
          then existing.verification_id else excluded.verification_id end,
        issued_at = case when existing.github_id = excluded.github_id
          then existing.issued_at else excluded.issued_at end
      returning * into award;
  elsif p_action = 'download' then
    if award.verification_id is null or p_verification_id is distinct from award.verification_id then
      raise insufficient_privilege;
    end if;
  elsif p_action is distinct from 'status' then
    raise exception 'Invalid credential action';
  end if;
  return jsonb_build_object('earned', earned, 'badge_id', p_badge_id, 'username', handle,
    'verification_id', award.verification_id, 'issued_at', award.issued_at);
end
$$;

-- No list endpoint. The sole public lookup requires an exact verification ID.
create function public.verify_badge_credential(p_verification_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('badge_id', c.badge_id, 'issued_at', c.issued_at,
    'username', coalesce(i.identity_data->>'user_name', i.identity_data->>'preferred_username'))
  from public.badge_credentials c
  join auth.identities i on i.user_id = c.user_id and i.provider = 'github'
    and i.provider_id = c.github_id
  where c.verification_id = p_verification_id
$$;

revoke all on function public.my_badge_credential(text,text,uuid) from public, anon, authenticated;
grant execute on function public.my_badge_credential(text,text,uuid) to authenticated;
revoke all on function public.verify_badge_credential(uuid) from public, anon, authenticated;
grant execute on function public.verify_badge_credential(uuid) to anon, authenticated;
commit;
