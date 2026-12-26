import { createRequire } from "node:module";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const require = createRequire(resolve(process.argv[2] || ".", "package.json"));
const { PGlite } = require("@electric-sql/pglite");
const db = new PGlite();
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
    create table community_projects(id uuid);
    create table trusted_repos(id uuid);
    create table user_attestations(user_id uuid);
    create table ai_copilot_usage(user_id uuid,usage_date date,message_count integer,updated_at timestamptz,primary key(user_id,usage_date));
    create table smart_match_usage(user_id uuid primary key,runs_used integer,updated_at timestamptz);
  `);
  for (const migration of ["create_supporters_table", "20260627_supporter_events_audit",
    "20260729_contribution_kit", "20261225_phase_one_reliability", "20261226_supporter_delivery",
    "20261228_contribution_kit_claim"]) {
    await db.exec(readFileSync("supabase/migrations/" + migration + ".sql", "utf8"));
  }
  await db.exec(readFileSync("scripts/phase-one-db.test.sql", "utf8"));
  const owner = crypto.randomUUID(), other = crypto.randomUUID();
  await db.query("insert into auth.users values ($1),($2)", [owner, other]);
  async function scalar(query, args = []) {
    return (await db.query("select " + query + " as result", args)).rows[0].result;
  }
  for (const role of ["anon","authenticated","service_role"]) {
    for (const rpc of ["claim_contribution_kit(uuid,text,integer,uuid)", "finish_contribution_kit(uuid,text,integer,uuid,jsonb,text)"]) {
      assert.equal(await scalar("has_function_privilege($1,$2,'execute')", [role,rpc]), role === "service_role");
    }
  }
  const first = crypto.randomUUID(), second = crypto.randomUUID();
  const claim = (id, user = owner, repo = "Org/Repo") => scalar("claim_contribution_kit($1,$2,1,$3)", [user,repo,id]);
  const finish = (id, kit = null) => scalar("finish_contribution_kit($1,'org/repo',1,$2,$3,null)", [owner,id,kit]);
  assert.deepEqual(await claim(first), {claimed:true});
  assert.deepEqual(await claim(second, owner, "org/repo"), {claimed:false});
  assert.deepEqual(await claim(crypto.randomUUID(), other), {claimed:true});
  assert.equal(await finish(second), false);
  assert.equal(await finish(first), true);
  assert.deepEqual(await claim(first), {claimed:true});
  await db.query("update contribution_kit_claims set expires_at=now()-interval '1 minute' where request_id=$1", [first]);
  assert.deepEqual(await claim(second), {claimed:true});
  assert.equal(await finish(first, {summary:"late"}), false);
  assert.equal(await finish(second, {summary:"saved"}), true);
  assert.deepEqual(await claim(first), {kit:{summary:"saved"}});
  console.log("Quota, billing, kit ownership, duplicate, expiry and cache tests passed in memory.");
} finally {
  await db.close();
}
