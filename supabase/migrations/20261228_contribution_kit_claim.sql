-- Serialize cache misses across tabs and Edge isolates. A crashed worker
-- cannot block an issue forever or overwrite a replacement worker's kit.
begin;
create table public.contribution_kit_claims (
  user_id uuid not null references auth.users(id) on delete cascade,
  repo text not null,
  issue_number integer not null,
  request_id uuid not null unique,
  expires_at timestamptz not null,
  primary key (user_id, repo, issue_number)
);
alter table public.contribution_kit_claims enable row level security;
revoke all on public.contribution_kit_claims from public, anon, authenticated;

create function public.claim_contribution_kit(p_user uuid, p_repo text, p_number integer, p_request uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  cached jsonb;
begin
  -- Same lock order as finish_contribution_kit. Preserve mixed-case legacy keys.
  perform pg_advisory_xact_lock(hashtextextended(p_user::text || lower(p_repo) || '#' || p_number, 4));
  select kit into cached from public.contribution_kits
    where user_id=p_user and lower(repo)=lower(p_repo) and issue_number=p_number
    order by created_at desc limit 1;
  if found then return jsonb_build_object('kit', cached); end if;
  insert into public.contribution_kit_claims as claim
    values (p_user, lower(p_repo), p_number, p_request, now()+interval '3 minutes')
    on conflict (user_id, repo, issue_number) do update
      set request_id=excluded.request_id, expires_at=excluded.expires_at
      where claim.expires_at <= now();
  return jsonb_build_object('claimed', found);
end $$;

create function public.finish_contribution_kit(p_user uuid, p_repo text, p_number integer,
  p_request uuid, p_kit jsonb, p_title text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text || lower(p_repo) || '#' || p_number, 4));
  delete from public.contribution_kit_claims where user_id=p_user and repo=lower(p_repo)
    and issue_number=p_number and request_id=p_request;
  if not found then return false; end if;
  if p_kit is not null then
    insert into public.contribution_kits(user_id,repo,issue_number,issue_url,issue_title,kit)
      values(p_user,p_repo,p_number,'https://github.com/' || p_repo || '/issues/' || p_number,p_title,p_kit);
  end if;
  return true;
end $$;

revoke all on function public.claim_contribution_kit(uuid,text,integer,uuid),
  public.finish_contribution_kit(uuid,text,integer,uuid,jsonb,text) from public, anon, authenticated;
grant execute on function public.claim_contribution_kit(uuid,text,integer,uuid),
  public.finish_contribution_kit(uuid,text,integer,uuid,jsonb,text) to service_role;
commit;
