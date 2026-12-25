-- Deploy before the corresponding Edge Functions. Existing usage tables remain
-- authoritative. Only completed generations increment their counters.
begin;
alter table public.community_projects add column issue_index_attempted_at timestamptz;
alter table public.trusted_repos add column issue_index_attempted_at timestamptz;

create table public.ai_reservations (
  request_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  feature text not null check (feature in ('chat','kit','match')),
  period_start date not null,
  expires_at timestamptz not null default now() + interval '10 minutes'
);
create index ai_reservations_owner on public.ai_reservations(user_id,feature);
alter table public.ai_reservations enable row level security;
revoke all on public.ai_reservations from public, anon, authenticated;

create function public.reserve_ai_usage(p_user_id uuid, p_feature text, p_limit integer, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'UTC')::date;
  bucket date;
  spent integer;
  pending integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || p_feature, 0));
  case p_feature
    when 'chat' then
      bucket := today;
      select message_count into spent from public.ai_copilot_usage where user_id=p_user_id and usage_date=bucket;
    when 'kit' then
      bucket := date_trunc('month',today::timestamp)::date;
      select kit_count into spent from public.contribution_kit_usage where user_id=p_user_id and usage_month=bucket;
    when 'match' then
      bucket := date '1970-01-01';
      select runs_used into spent from public.smart_match_usage where user_id=p_user_id;
    else raise exception 'Invalid feature';
  end case;
  spent := coalesce(spent,0);
  delete from public.ai_reservations where user_id=p_user_id and feature=p_feature and expires_at <= now();
  select count(*) into pending from public.ai_reservations
    where user_id=p_user_id and feature=p_feature and period_start=bucket;
  if spent + pending >= p_limit then
    return jsonb_build_object('allowed',false,'used',spent,'busy',spent < p_limit);
  end if;
  insert into public.ai_reservations(request_id,user_id,feature,period_start)
    values(p_request_id,p_user_id,p_feature,bucket);
  return jsonb_build_object('allowed',true,'used',spent+1);
end $$;

-- Deleting the reservation and posting the charge in one transaction makes
-- settlement idempotent, even if the caller loses the first response.
create function public.finish_ai_usage(p_user_id uuid, p_feature text, p_request_id uuid, p_success boolean)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  r public.ai_reservations;
  spent integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || p_feature, 0));
  delete from public.ai_reservations where request_id=p_request_id and user_id=p_user_id
    and feature=p_feature returning * into r;
  if not found or not p_success or r.expires_at <= now() then return null; end if;
  case p_feature
    when 'chat' then
      insert into public.ai_copilot_usage as u(user_id,usage_date,message_count)
        values(p_user_id,r.period_start,1) on conflict(user_id,usage_date) do update
        set message_count=u.message_count+1, updated_at=now() returning message_count into spent;
    when 'kit' then
      insert into public.contribution_kit_usage as u(user_id,usage_month,kit_count)
        values(p_user_id,r.period_start,1) on conflict(user_id,usage_month) do update
        set kit_count=u.kit_count+1, updated_at=now() returning kit_count into spent;
    when 'match' then
      insert into public.smart_match_usage as u(user_id,runs_used)
        values(p_user_id,1) on conflict(user_id) do update
        set runs_used=u.runs_used+1, updated_at=now() returning runs_used into spent;
  end case;
  return spent;
end $$;
revoke all on function public.reserve_ai_usage(uuid,text,integer,uuid),
  public.finish_ai_usage(uuid,text,uuid,boolean) from public, anon, authenticated;
grant execute on function public.reserve_ai_usage(uuid,text,integer,uuid),
  public.finish_ai_usage(uuid,text,uuid,boolean) to service_role;

-- The Edge preflight avoids unnecessary provider work. Serialize the final
-- check too, so two simultaneous submissions cannot both take slot ten.
create function public.check_proof_allowance() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,3));
  if not exists (select 1 from public.supporters where user_id=new.user_id
      and status in ('active','cancelled') and (expires_at is null or expires_at > now()))
    and (select count(*) from public.user_attestations where user_id=new.user_id) >= 10 then
    raise exception 'Proof allowance reached' using errcode='P1001';
  end if;
  return new;
end $$;
revoke all on function public.check_proof_allowance() from public, anon, authenticated;
create trigger check_proof_allowance before insert on public.user_attestations
  for each row execute function public.check_proof_allowance();
commit;
