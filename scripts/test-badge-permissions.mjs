// Use a disposable PGlite install, never a connected Supabase database.
// npm install --prefix ./.tmp-badge-test --no-save --ignore-scripts @electric-sql/pglite
// node scripts/test-badge-permissions.mjs ./.tmp-badge-test
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';

const require = createRequire(resolve(process.argv[2] || '.', 'package.json'));
const { PGlite } = require('@electric-sql/pglite');
const db = new PGlite();
try {
  // Minimal Supabase fixtures. The real migration supplies the tables, grants
  // and RPCs under test. SET LOCAL ROLE exercises the actual PostgreSQL grants.
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    grant usage on schema auth to authenticated;
    create table auth.users(id uuid primary key, created_at timestamptz default now());
    create table auth.identities(user_id uuid,provider text,provider_id text,identity_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true), '')::uuid
    $$;
    create table public.user_attestations(user_id uuid, repo_name text, pr_number int);
    create table public.user_projects(user_id uuid,live_url text,tech_stack text[]);
    create table public.ai_learned_solutions(user_id uuid, user_correction text);
    create table public.profiles(id uuid primary key, github_token text, github_token_expires_at timestamptz);
    create table public.bookmarks(user_id uuid, issue_url text, created_at timestamptz);
    create table public.contributions(user_id uuid, pr_url text, pr_created_at timestamptz,
      pr_merged_at timestamptz, discovered_on_firstissue boolean, attributed_via text, discovered_at timestamptz);
    alter table public.user_attestations add merged_at timestamptz, add discovered_on_firstissue boolean,
      add attributed_via text, add discovered_at timestamptz;
    grant usage on schema auth to anon;
    grant select on public.profiles to anon, authenticated;
    grant select, insert, update, delete on public.contributions, public.bookmarks to authenticated;
    grant select on public.user_attestations to service_role;
    insert into auth.users(id) values ('10000000-0000-4000-8000-000000000001');
    insert into public.profiles values ('10000000-0000-4000-8000-000000000001','fixture',now()+interval '1 day');
  `);
  for (const path of [
    'migrations/20261220_badge_credentials.sql',
    'migrations/20260919_create_issue_click_events.sql',
    'migrations/20261221_private_github_and_attribution.sql',
    'tests/github_connections_and_attribution.sql',
    'migrations/20261227_badge_summary.sql',
    'tests/badge_credentials.sql',
  ]) {
    await db.exec(await readFile(new URL('../supabase/' + path, import.meta.url), 'utf8'));
  }
  console.log('Badge, token isolation, discovery and PR reporting checks passed.');
} finally {
  await db.close();
}
