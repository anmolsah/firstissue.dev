-- Run after 20261220_badge_credentials.sql, in one transaction.
begin;

-- Public profile SELECT policies must never grant access to OAuth credentials.
create table public.github_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  access_token text not null,
  expires_at timestamptz not null
);
alter table public.github_connections enable row level security;
revoke all on public.github_connections from public, anon, authenticated;
grant select on public.github_connections to service_role;

lock table public.profiles in share row exclusive mode;
insert into public.github_connections(user_id, access_token, expires_at)
  select id, github_token, coalesce(github_token_expires_at, now() + interval '60 days')
  from public.profiles where nullif(github_token, '') is not null;
update public.profiles set github_token = null, github_token_expires_at = null
  where github_token is not null or github_token_expires_at is not null;
alter table public.profiles add constraint no_profile_credentials
  check (github_token is null and github_token_expires_at is null);

create function public.save_my_github_token(p_token text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or nullif(btrim(p_token),'') is null or length(p_token) > 4096 then
    raise insufficient_privilege;
  end if;
  insert into public.github_connections(user_id, access_token, expires_at)
    values(auth.uid(), p_token, now() + interval '60 days')
    on conflict (user_id) do update set access_token = excluded.access_token,
      expires_at = excluded.expires_at
      where github_connections.access_token is distinct from excluded.access_token;
end $$;

create function public.has_my_github_token()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.github_connections where user_id = auth.uid() and expires_at > now())
$$;

create function public.clear_my_github_token()
returns void language sql security definer set search_path = '' as $$
  delete from public.github_connections where user_id = auth.uid()
$$;

revoke all on function public.save_my_github_token(text), public.has_my_github_token(),
  public.clear_my_github_token() from public, anon, authenticated;
grant execute on function public.save_my_github_token(text), public.has_my_github_token(),
  public.clear_my_github_token() to authenticated;

-- Never trust client-supplied owners or a backdated discovery timestamp.
create function public.stamp_discovery() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.user_id := auth.uid();
    new.created_at := statement_timestamp();
  elsif new.user_id is distinct from old.user_id or new.issue_url is distinct from old.issue_url
        or new.created_at is distinct from old.created_at then
    raise exception 'Discovery identity and timestamp are immutable';
  end if;
  return new;
end $$;
create trigger stamp_issue_click before insert on public.issue_click_events
  for each row when (current_user in ('anon','authenticated')) execute function public.stamp_discovery();
create trigger stamp_bookmark before insert or update on public.bookmarks
  for each row when (current_user in ('anon','authenticated')) execute function public.stamp_discovery();
drop policy if exists "Anyone can insert click events" on public.issue_click_events;
create policy "Record own or anonymous discovery" on public.issue_click_events
  for insert to anon, authenticated with check (user_id is not distinct from auth.uid());
revoke update, delete on public.issue_click_events from public, anon, authenticated;

-- Only github-sync may write PR status or attribution. Preserve owner reads.
revoke insert, update, delete on public.contributions from public, anon, authenticated;
grant select, insert, update on public.contributions to service_role;

alter table public.contributions add column attributed_issue_url text;
alter table public.user_attestations add column attributed_issue_url text,
  add column if not exists pr_created_at timestamptz;
-- An assignment with no known event date cannot prove a streak.
alter table public.badge_activity alter column activity_at drop not null;

-- Ignore historical guesses, count a PR only once even when multiple assigned
-- issues link to it or both the sync and Proof of Work have observed it.
create view public.verified_firstissue_prs with (security_invoker = true) as
  with candidates as (
    select user_id, lower(pr_url) as pr_url, attributed_issue_url, attributed_via,
      discovered_at, pr_created_at, pr_merged_at
    from public.contributions where discovered_on_firstissue and discovered_at < pr_created_at
    union all
    select user_id, 'https://github.com/' || lower(repo_name) || '/pull/' || pr_number,
      attributed_issue_url, attributed_via, discovered_at, pr_created_at, merged_at
    from public.user_attestations where discovered_on_firstissue and discovered_at < pr_created_at
      and verified_github_id is not null
  )
  select distinct on (user_id, pr_url) *
  from candidates
  where attributed_issue_url is not null and pr_url is not null and discovered_at is not null
  order by user_id, pr_url, pr_merged_at desc nulls last, pr_created_at nulls last, discovered_at;
revoke all on public.verified_firstissue_prs from public, anon, authenticated;
grant select on public.verified_firstissue_prs to service_role;
commit;
