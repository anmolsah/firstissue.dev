-- Run with scripts/test-badge-permissions.mjs in an isolated in-memory database.
begin;
insert into auth.users(id) values
  ('00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002');
insert into auth.identities(user_id, provider, provider_id, identity_data) values
  ('00000000-0000-4000-8000-000000000001','github','123','{"user_name":"alice"}'),
  ('00000000-0000-4000-8000-000000000002','github','456','{"user_name":"bob"}');
set local role service_role;
insert into public.badge_activity values
  ('00000000-0000-4000-8000-000000000001','123','org/project',12,22,'merged',now());

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
do $$
declare
  link uuid;
  badge jsonb;
begin
  badge := public.my_badge_credential('first-merge');
  assert (badge->>'earned')::boolean and badge->>'verification_id' is null;
  assert public.my_badge_summary() ? 'first-merge';
  assert public.my_badge_summary()->'first-merge' = 'null'::jsonb;
  assert not (public.my_badge_summary() ? 'pow-1');
  assert not (public.my_badge_credential('merge-master-5')->>'earned')::boolean;
  assert not (public.my_badge_credential('pow-1')->>'earned')::boolean;
  begin
    perform public.my_badge_credential('fake-badge','issue');
    raise exception 'Unknown badge accepted';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.badge_activity values (auth.uid(),'123','org/fake',15,15,'merged',now());
    raise exception 'Activity write allowed';
  exception when insufficient_privilege then null; end;
  badge := public.my_badge_credential('first-merge','issue');
  link := (badge->>'verification_id')::uuid;
  assert link is not null and badge->>'username' = 'alice';
  assert public.my_badge_summary()->>'first-merge' = badge->>'issued_at';
  assert position(link::text in public.my_badge_summary()::text) = 0;
  assert public.my_badge_credential('first-merge','issue') = badge;
  assert public.my_badge_credential('first-merge','download',link) = badge;
  perform set_config('test.link',link::text,true);
end $$;

set local role anon;
do $$
declare
  link uuid := current_setting('test.link')::uuid;
  badge jsonb := public.verify_badge_credential(link);
begin
  assert badge->>'username' = 'alice' and badge->>'badge_id' = 'first-merge';
  assert badge - 'username' - 'badge_id' - 'issued_at' = '{}'::jsonb;
  assert public.verify_badge_credential(gen_random_uuid()) is null;
  begin
    perform public.my_badge_summary();
    raise exception 'Anonymous summary allowed';
  exception when insufficient_privilege then null; end;
  begin
    perform * from public.badge_credentials;
    raise exception 'Anonymous list allowed';
  exception when insufficient_privilege then null; end;
  begin
    perform public.my_badge_credential('first-merge','download',link);
    raise exception 'Anonymous download allowed';
  exception when insufficient_privilege then null; end;
end $$;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
do $$
declare
  link uuid := current_setting('test.link')::uuid;
begin
  assert not (public.my_badge_credential('first-merge')->>'earned')::boolean;
  assert not (public.my_badge_summary() ? 'first-merge');
  begin
    perform public.my_badge_credential('first-merge','issue');
    raise exception 'Unearned credential';
  exception when insufficient_privilege then null; end;
  begin
    perform public.my_badge_credential('first-merge','download',link);
    raise exception 'Cross-account download';
  exception when insufficient_privilege then null; end;
  assert not (public.my_badge_credential('first-merge','revoke',link)->>'revoked')::boolean;
  assert public.verify_badge_credential(link) is not null;
end $$;

set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
do $$
declare
  link uuid := current_setting('test.link')::uuid;
begin
  assert (public.my_badge_credential('first-merge','revoke',link)->>'revoked')::boolean;
  assert public.verify_badge_credential(link) is null;
  assert public.my_badge_summary()->'first-merge' = 'null'::jsonb;
  assert public.my_badge_credential('first-merge','issue')->>'verification_id' <> link::text;
  begin
    perform public.my_badge_credential('first-merge','download',link);
    raise exception 'Revoked download';
  exception when insufficient_privilege then null; end;
end $$;

reset role;
-- Exercise every threshold and prove that duplicate PR links do not count
-- as multiple merges, even when several issues point to the same PR.
insert into public.badge_activity
  select auth.uid(), '123', 'org/project', n, 22, 'merged', now()
    from generate_series(101,105) n;
insert into public.user_attestations(user_id,repo_name,pr_number) values
  (auth.uid(),'org/unmatched',99);
insert into public.badge_activity
  select auth.uid(),'123','org/undated',n,null,null,null from generate_series(1,7) n;
insert into public.user_projects(user_id, live_url, tech_stack)
  select auth.uid(),'https://same.example.org',array['JS'] from generate_series(1,5);
insert into public.user_projects(user_id, live_url, tech_stack) values
  (auth.uid(),'https://empty.example.org',array[' ']), (auth.uid(),'invalid',array['JS']);
do $$
begin
  assert not (public.my_badge_summary() ?| array['pow-1','streak-7','project-5','merge-master-5']);
  assert public.my_badge_summary() ? 'project-1';
  assert not (public.my_badge_credential('merge-master-5')->>'earned')::boolean;
  assert not (public.my_badge_credential('pow-1')->>'earned')::boolean;
end $$;
insert into public.badge_activity
  select auth.uid(), '123', 'org/second', n, n, 'merged', now() - n * interval '1 day'
    from generate_series(1,100) n;
insert into public.user_projects(user_id, live_url, tech_stack)
  select auth.uid(), 'https://example.org/' || n, array['JS'] from generate_series(1,5) n;
insert into public.ai_learned_solutions(user_id,user_correction) values (auth.uid(),'Example correction');
insert into public.user_attestations(user_id,repo_name,pr_number,verified_github_id)
  select auth.uid(),'org/second',n,'123' from generate_series(1,19) n;
insert into public.user_attestations(user_id,repo_name,pr_number) values (auth.uid(),'ORG/PROJECT',22);
set local role authenticated;
do $$
declare
  slug text;
  badge jsonb;
  seen uuid[] := '{}';
begin
  foreach slug in array array[
    'first-contribution','first-merge','contributor-5','contributor-10','contributor-25',
    'contributor-50','contributor-100','merge-master-5','merge-master-10','merge-master-25',
    'streak-7','streak-30','perfect-score','early-adopter','pow-1','pow-10','pow-20',
    'project-1','project-5','firstmate-mentor'
  ] loop
    assert public.my_badge_summary() ? slug, slug;
    assert (public.my_badge_credential(slug)->>'earned')::boolean, slug;
    badge := public.my_badge_credential(slug, 'issue');
    assert (badge->>'verification_id')::uuid <> all(seen), slug;
    seen := array_append(seen, (badge->>'verification_id')::uuid);
  end loop;
end $$;
rollback;
