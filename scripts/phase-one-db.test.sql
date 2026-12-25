-- Run only in a disposable local database with the fixture auth user below.
-- No external calls. Roll back all fixture writes.
begin;
do $$
declare
  owner_id uuid := gen_random_uuid();
  req uuid;
  feature_name text;
  payment jsonb;
  output jsonb;
  end_date timestamptz := now() + interval '1 month';
begin
  insert into auth.users(id) values(owner_id);
  foreach feature_name in array array['chat','kit','match'] loop
    req := gen_random_uuid();
    output := public.reserve_ai_usage(owner_id,feature_name,1,req);
    assert (output->>'allowed')::boolean;
    assert (public.reserve_ai_usage(owner_id,feature_name,1,gen_random_uuid())->>'busy')::boolean;
    perform public.finish_ai_usage(owner_id,feature_name,req,false);
    req := gen_random_uuid();
    assert (public.reserve_ai_usage(owner_id,feature_name,1,req)->>'allowed')::boolean;
    assert public.finish_ai_usage(owner_id,feature_name,req,true)=1;
    assert public.finish_ai_usage(owner_id,feature_name,req,true) is null;
    assert not (public.reserve_ai_usage(owner_id,feature_name,1,gen_random_uuid())->>'allowed')::boolean;
  end loop;

  payment := jsonb_build_object('delivery','one','user',owner_id,'action','activate',
    'type','subscription.active','subscription','sub-one','occurred',now(),'expiry',end_date,
    'amount',900,'currency','USD');
  begin
    perform public.apply_supporter_delivery(payment || '{"amount":"invalid"}');
    raise exception 'invalid amount accepted';
  exception when invalid_text_representation then null;
  end;
  assert not exists(select 1 from public.supporter_events where delivery_id='one');
  assert public.apply_supporter_delivery(payment)='applied';
  assert public.apply_supporter_delivery(payment)='duplicate';
  assert public.apply_supporter_delivery((payment-'user') || '{"delivery":"two","action":"cancel","type":"subscription.updated"}')='applied';
  assert (select status='cancelled' and expires_at=end_date from public.supporters where user_id=owner_id);
  assert public.apply_supporter_delivery(payment || '{"delivery":"three","action":"renew"}')='terminal';
  begin
    perform public.apply_supporter_delivery(payment || '{"delivery":"early","subscription":"sub-two","action":"cancel","type":"subscription.cancelled"}');
    raise exception 'unknown subscription was acknowledged' using errcode='P1002';
  exception when raise_exception then null;
  end;
  assert not exists(select 1 from public.supporter_events where delivery_id='early');
  assert public.apply_supporter_delivery(payment || '{"delivery":"four","subscription":"sub-two"}')='applied';
  assert public.apply_supporter_delivery(payment || '{"delivery":"five","action":"expire"}')='unrelated';
  assert public.apply_supporter_delivery(payment || '{"delivery":"six"}')='unrelated';
  assert (select status='active' and dodo_subscription_id='sub-two' from public.supporters where user_id=owner_id);
  assert public.apply_supporter_delivery(payment || '{"delivery":"seven","action":"expire","subscription":"sub-two"}')='applied';
  assert (select status='expired' from public.supporters where user_id=owner_id);
  assert not has_function_privilege('authenticated','public.apply_supporter_delivery(jsonb)','execute');
  assert not has_function_privilege('anon','public.reserve_ai_usage(uuid,text,integer,uuid)','execute');
end $$;
rollback;
