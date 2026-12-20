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
  `);
  for (const path of [
    'migrations/20261220_badge_credentials.sql',
    'tests/badge_credentials.sql',
  ]) {
    await db.exec(await readFile(new URL('../supabase/' + path, import.meta.url), 'utf8'));
  }
  console.log('Badge issuance, ownership, public verification and revocation passed.');
} finally {
  await db.close();
}
