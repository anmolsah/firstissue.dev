-- In-memory fixtures only. See scripts/test-badge-permissions.mjs.
begin;
grant insert on public.issue_click_events to authenticated, anon;
grant select on public.issue_click_events to authenticated;
insert into auth.users (id) values ('10000000-0000-4000-8000-000000000002');
set local role anon;
do $$
begin
  assert not exists (select 1 from public.profiles where github_token is not null);
  assert not has_table_privilege('public.github_connections','select');
  assert not has_function_privilege('public.save_my_github_token(text)','execute');
end $$;
insert into public.issue_click_events(issue_url,source,user_id)
values ('anonymous','seo','10000000-0000-4000-8000-000000000001');

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
do $$
begin
  assert not public.has_my_github_token();
  assert not has_table_privilege('public.github_connections','select');
  assert not has_table_privilege('public.github_connections','update');
  assert not has_table_privilege('public.contributions','insert');
  assert not has_table_privilege('public.verified_firstissue_prs','select');
  perform public.save_my_github_token('second-fixture');
  assert public.has_my_github_token();
  perform public.clear_my_github_token();
  assert not public.has_my_github_token();
end $$;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
do $$
begin
  assert public.has_my_github_token();
  assert not exists (select 1 from public.issue_click_events where issue_url = 'anonymous');
  insert into public.issue_click_events(issue_url,source,user_id,created_at)
    values ('example','seo','10000000-0000-4000-8000-000000000002','2001-01-01');
  assert exists (select 1 from public.issue_click_events where issue_url = 'example'
    and user_id = auth.uid() and created_at >= now());
  insert into public.bookmarks(issue_url,created_at) values ('example','2001-01-01');
  assert exists (select 1 from public.bookmarks where user_id = auth.uid() and created_at >= now());
  begin
    update public.bookmarks set issue_url = 'changed';
    raise exception 'Mutable discovery';
  exception when raise_exception then
    assert sqlerrm = 'Discovery identity and timestamp are immutable';
  end;
end $$;
reset role;
insert into public.contributions(user_id,pr_url,pr_created_at,pr_merged_at,discovered_on_firstissue,discovered_at,attributed_issue_url)
values
  (auth.uid(),'https://github.com/org/project/pull/9',now(),now(),true,now()-interval '1 hour','https://github.com/org/project/issues/2'),
  (auth.uid(),'https://github.com/org/project/pull/10',now(),now(),true,now()-interval '1 hour',null),
  (auth.uid(),'https://github.com/org/project/pull/11',now(),now(),true,now()+interval '1 hour','https://github.com/org/project/issues/2');
insert into public.user_attestations(user_id,repo_name,pr_number,pr_created_at,merged_at,discovered_on_firstissue,discovered_at,attributed_issue_url,verified_github_id)
values (auth.uid(),'ORG/project',9,now(),now(),true,now()-interval '1 hour','https://github.com/org/project/issues/2','123'),
       (auth.uid(),'ORG/project',15,now(),now(),true,now()-interval '1 hour','https://github.com/org/project/issues/2','123');
set local role service_role;
do $$
begin
  assert (select access_token from public.github_connections) = 'fixture';
  assert (select count(*) from public.verified_firstissue_prs) = 2;
  assert (select count(*) from public.verified_firstissue_prs where pr_url = 'https://github.com/org/project/pull/9') = 1;
end $$;
rollback;
