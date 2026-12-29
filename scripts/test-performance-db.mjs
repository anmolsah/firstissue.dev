// Run with the same isolated PostgreSQL and pgvector packages as scripts/kb/test-database.mjs.
import process from "node:process";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const require = createRequire(resolve("node_modules/.kb-sql-test/package.json"));
const { PGlite } = require("@electric-sql/pglite");
const { vector } = require("@electric-sql/pglite-pgvector");
const db = new PGlite({ extensions: { vector } });
const migration = name => readFileSync("supabase/migrations/" + name + ".sql", "utf8");
const rows = async sql => (await db.query(sql)).rows;
const snapshot = async () => JSON.stringify(await rows("select * from pg_policies order by tablename, policyname"));
const counts = async role => {
  await db.exec("set role " + role);
  try {
    return await rows("select (select count(*) from bookmarks) as bookmarks, (select count(*) from profiles) as profiles, (select count(*) from community_projects) as projects, (select count(*) from kb_chunks) as docs");
  } finally { await db.exec("reset role"); }
};
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users (id int primary key);
    insert into auth.users values (1),(2);
    create function auth.uid() returns int language sql stable as $$
      select nullif(current_setting('app.uid',true),'')::int
    $$;
    grant usage on schema auth to anon, authenticated;
    create table profiles (id int primary key);
    insert into profiles values (1),(2);
    create table bookmarks (id int primary key, user_id int);
    insert into bookmarks values (1,1),(2,2),(3,2);
    create table manual_contributions(user_id int references auth.users);
    create table community_projects(submitted_by int references auth.users,status text);
    insert into community_projects values (1,'approved'),(2,'pending');
    create table contributions(user_id int references auth.users,bookmark_id int references bookmarks);
    create index covered on contributions(user_id,bookmark_id);
    create table ai_learned_solutions(user_id int references auth.users);
    create index partial_idx on ai_learned_solutions(user_id) where user_id is not null;
    alter table bookmarks enable row level security;
    alter table profiles enable row level security;
    alter table community_projects enable row level security;
    create policy own on bookmarks for select to authenticated using (auth.uid() = user_id);
    create policy own_copy on bookmarks for select to authenticated using (auth.uid() = user_id);
    create policy limit_rows on bookmarks as restrictive for select to authenticated using (id < 3);
    create policy own_insert on bookmarks for insert with check (user_id = auth.uid());
    create policy own_update on bookmarks for update using (user_id = auth.uid()) with check (auth.uid() = user_id);
    create policy custom on bookmarks for delete using (user_id = auth.uid() and id < 9);
    create policy profile_read on profiles for select using (true);
    create policy profile_owner on profiles for select using (auth.uid() = id);
    create policy profile_special on profiles for select to authenticated using (id = auth.uid());
    create policy projects on community_projects for select using (status = 'approved' or auth.uid() = submitted_by);
    create policy feedback on ai_learned_solutions as restrictive for insert with check (user_id is null or user_id = auth.uid());
    grant select on profiles, bookmarks, community_projects to anon,authenticated;
    grant update,insert on bookmarks to authenticated;
  `);
  await db.exec(migration("20260527_create_kb_embeddings"));
  const hybrid = migration("20261127_firstmate_rag_upgrades");
  const marker = "TO anon, authenticated, service_role;";
  await db.exec(hybrid.slice(0,hybrid.indexOf(marker)+marker.length));
  await db.exec(migration("20261222_safe_kb_sync"));
  await db.exec(`
    insert into kb_chunks(source,path,title,content,embedding)
    select 'https://example.org/' || i,'/git','Git ' || i,repeat('rebase ', i) || ' history',
      (array[i::real,10::real] || array_fill(0::real,array[1534]))::vector
    from generate_series(1,50) i;
    insert into kb_chunks(source,path,title,content) values
      ('private.md','/private','Private','secret rebase'),('https://example.org/cli','/cli','Git','rebase');
  `);
  const vectorExpr = "(array[1::real,0::real] || array_fill(0::real,array[1534]))::vector";
  async function search() {
    await db.exec("set role authenticated");
    try {
      const results = [];
      for (const args of ["'rebase',"+vectorExpr+",0.25,12", "'rebase',null,0.25,12", "null,"+vectorExpr+",0.25,12", "'private',null", "'rebase',"+vectorExpr+",0.98,3,0.5,1.5,40"]) {
        results.push(await rows("select * from match_kb_chunks_hybrid(" + args + ")"));
      }
      assert.ok(results[0].length === 12 && results[1].length && results[2].length);
      assert.deepEqual(results[3],[]);
      return results;
    } finally { await db.exec("reset role"); }
  }
  const before = await search();
  const permissions = async () => {
    const result = [];
    for (const id of ["1","2",""]) {
      await db.exec("set app.uid = '" + id + "'");
      result.push(await counts("authenticated"));
    }
    await db.exec("set role anon");
    result.push(await rows("select (select count(*) from profiles) p,(select count(*) from bookmarks) b,(select count(*) from community_projects) c"));
    await db.exec("reset role");
    return result;
  };
  const original = await permissions();
  for (let i=0;i<2;i++) {
    await db.exec(migration("20261230_firstmate_retrieval"));
    await db.exec(migration("20261231_policy_and_fk_performance"));
    assert.deepEqual(await search(),before);
    assert.deepEqual(await permissions(),original);
    assert.equal((await rows("select count(*) n from kb_chunks"))[0].n,52);
    assert.equal((await rows("select count(*) n from pg_indexes where indexname like 'idx%_fk'"))[0].n,4);
    assert.equal((await rows("select has_function_privilege('anon','match_kb_chunks_hybrid(text,vector,float,int,float,float,int)','execute') allowed"))[0].allowed,false);
  }
  const policies = await snapshot();
  const report = readFileSync('scripts/maintenance-report.sql', 'utf8');
  assert.match(report, /begin read only;/i);
  const results = await db.exec(report);
  assert.ok(results.some(result => result.rows.some(row => row.postgres_version)));
  assert.ok(results.some(result => result.rows.some(row => row.relname === 'bookmarks')));
  assert.equal(await snapshot(), policies);
  assert.doesNotMatch(policies,/own_copy|profile_owner/);
  assert.match(policies,/limit_rows/);
  assert.match(policies,/profile_special/);
  assert.equal((await rows("select count(*) n from pg_policies where tablename in ('bookmarks','community_projects','ai_learned_solutions') and (qual like '%SELECT auth.uid%' or with_check like '%SELECT auth.uid%')"))[0].n,5);
  await db.exec("set app.uid = '1'; set role authenticated;");
  const plan = JSON.stringify(await rows("explain select * from bookmarks"));
  assert.match(plan,/InitPlan/);
  await db.exec("insert into bookmarks values (4,1)");
  await assert.rejects(db.exec("insert into bookmarks values (5,2)"),/row-level security/);
  await assert.rejects(db.exec("update bookmarks set user_id=2 where id=1"),/row-level security/);
  console.log("PASS: hybrid parity, KB visibility, grants, RLS, InitPlan, selective indexes, migration replay");
} catch (error) {
  console.error(error.message.slice(0,1400),error.detail,error.where,error.stack?.split("\n").slice(-4));
  process.exitCode=1;
} finally { await db.close(); }
