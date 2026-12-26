-- Exactly one audit receipt and entitlement transition per verified delivery.
begin;
alter table public.supporter_events add column delivery_id text unique;
alter table public.supporters add column last_billing_event_at timestamptz;

create function public.apply_supporter_delivery(p_event jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  delivery text := nullif(p_event->>'delivery','');
  action text := p_event->>'action';
  sub text := nullif(p_event->>'subscription','');
  customer text := nullif(p_event->>'customer','');
  account uuid := (p_event->>'user')::uuid;
  bound uuid;
  occurred timestamptz := (p_event->>'occurred')::timestamptz;
  expiry timestamptz := (p_event->>'expiry')::timestamptz;
  prior public.supporters;
begin
  if delivery is null or occurred is null or action is null or
     action not in ('activate','renew','cancel','expire','update','record') then
    raise exception 'Invalid delivery';
  end if;
  if exists(select 1 from public.supporter_events where delivery_id=delivery) then return 'duplicate'; end if;

  -- Serialize the first activation as well as later updates, including
  -- deliveries without metadata that must be resolved by subscription.
  if sub is not null then
    perform pg_advisory_xact_lock(hashtextextended(sub,1));
    select user_id into bound from public.supporters where dodo_subscription_id=sub;
    if account is not null and bound is not null and account<>bound then
      raise exception 'Conflicting subscription binding';
    end if;
    account := coalesce(account,bound);
  end if;
  if account is null and customer is not null and (action <> 'activate' or sub is null) then
    account := (select user_id from public.supporters where dodo_customer_id=customer);
  end if;
  if account is not null then
    perform pg_advisory_xact_lock(hashtextextended(account::text,2));
    select * into prior from public.supporters where user_id=account for update;
  end if;
  insert into public.supporter_events(delivery_id,user_id,dodo_subscription_id,dodo_customer_id,
    event_type,dodo_status,cancel_reason)
  values(delivery,account,sub,customer,p_event->>'type',p_event->>'status',p_event->>'reason')
  on conflict(delivery_id) do nothing;
  if not found then return 'duplicate'; end if;
  if action='record' then return 'recorded'; end if;
  if account is null or (prior.id is null and action <> 'activate') then
    raise exception 'Waiting for subscription binding';
  end if;

  -- A delayed update from a replaced subscription must not mutate the
  -- current one. Retry unknown subscriptions that may still be activating.
  if sub is not null and prior.dodo_subscription_id is not null and sub<>prior.dodo_subscription_id then
    -- A previously replaced subscription must never supersede the current one.
    if exists (
      select 1 from public.supporter_events where user_id=account and dodo_subscription_id=sub
        and delivery_id is distinct from delivery and lower(replace(event_type,'_','.')) in
          ('subscription.active','subscription.created','payment.succeeded','payment.completed',
           'checkout.completed','order.completed','subscription.renewed','subscription.cancelled',
           'subscription.canceled','subscription.expired','cancel-subscription.api')
    ) then return 'unrelated'; end if;
    if action <> 'activate' then
      if occurred < coalesce(prior.last_billing_event_at,prior.started_at) then return 'stale'; end if;
      raise exception 'Waiting for new subscription activation';
    end if;
  end if;
  if occurred < prior.last_billing_event_at then return 'stale'; end if;
  if customer is not null and sub is null and prior.dodo_customer_id is not null
     and customer<>prior.dodo_customer_id then return 'unrelated'; end if;
  if action in ('activate','renew') and prior.status in ('cancelled','expired')
      and (sub is null or sub=prior.dodo_subscription_id) then return 'terminal'; end if;
  if action='cancel' and prior.status='expired' then return 'terminal'; end if;

  if action='activate' then
    insert into public.supporters as s(user_id,email,dodo_customer_id,dodo_subscription_id,plan,status,
        amount_cents,currency,started_at,expires_at,updated_at,last_billing_event_at)
      values(account,p_event->>'email',customer,sub,'supporter','active',
        (p_event->>'amount')::integer,p_event->>'currency',occurred,expiry,now(),occurred)
      on conflict(user_id) do update set
        email=coalesce(excluded.email,s.email), dodo_customer_id=coalesce(customer,s.dodo_customer_id),
        dodo_subscription_id=coalesce(sub,s.dodo_subscription_id), plan='supporter', status='active',
        amount_cents=excluded.amount_cents, currency=excluded.currency,
        started_at=case when sub is not null and sub is distinct from s.dodo_subscription_id
          then occurred else s.started_at end,
        expires_at=expiry, updated_at=now(), last_billing_event_at=occurred;
  else
    update public.supporters set
      status=case action when 'renew' then 'active' when 'cancel' then 'cancelled'
        when 'expire' then 'expired' else status end,
      expires_at=coalesce(expiry,expires_at),
      dodo_subscription_id=coalesce(sub,dodo_subscription_id),
      dodo_customer_id=coalesce(customer,dodo_customer_id),
      updated_at=now(),
      last_billing_event_at=case when action='update' then last_billing_event_at else occurred end
    where user_id=account;
  end if;
  return 'applied';
end $$;
revoke all on function public.apply_supporter_delivery(jsonb) from public, anon, authenticated;
grant execute on function public.apply_supporter_delivery(jsonb) to service_role;
commit;
