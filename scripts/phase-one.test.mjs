import { monitorEdge } from "../supabase/functions/_shared/edgeMetrics.ts";
import * as performanceHelpers from "../supabase/functions/_shared/firstMatePerformance.ts";
import { createSearchCache } from "../supabase/functions/_shared/githubSearchCache.ts";
import * as scope from "../supabase/functions/_shared/firstMateScope.ts";
import * as rag from "../supabase/functions/_shared/ragHelpers.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { transformSync } from "esbuild";
import { AIUsage } from "../supabase/functions/_shared/aiUsage.ts";
import { indexRepoBeginnerIssues } from "../supabase/functions/_shared/issueIndexer.ts";
import { loadUserDiscoverySignals } from "../supabase/functions/_shared/attribution.ts";
import { syncIndexedIssues } from "./sync-indexed-issues.mjs";

test("a partial history read reports unavailable instead of erasing evidence", async () => {
  const client = { from(table) {
    return { select(){return this;}, eq(){return this;}, order(){return this;},
      range: () => table === "bookmarks" ? {error: new Error("offline")} : {data: []} };
  }};
  await assert.rejects(loadUserDiscoverySignals(client,"user"), /offline/);
});

test("indexer keeps previous rows through a failed fallback, truncation and filtering", async t => {
  let closed = [], results = [];
  const db = {
    from(){return this;}, select(){return this;}, eq(){return this;}, update(){return this;},
    then(resolve){resolve({data:[{id:"prior",issue_number:99}]});},
    upsert(){return {};}, in(_,ids){closed=ids;return this;}, lt(){return {};},
  };
  t.mock.method(globalThis,"fetch",async () => results.shift());
  const run = () => indexRepoBeginnerIssues({adminClient:db,repoFullName:"example/repo",sourceType:"community",maxIssues:20});
  const page = (items=[],total_count=items.length) => Response.json({items,total_count});
  results = [page(),new Response("offline",{status:503})];
  assert.match((await run()).error,/503/);
  assert.deepEqual(closed,[]);
  results = [Response.json({items:[],total_count:0,incomplete_results:true})];
  assert.ok((await run()).error);
  const issue = {number:1,id:1,html_url:"https://github.com/example/repo/issues/1"};
  results = [page(),page([issue],16)];
  assert.equal((await run()).indexed,1);
  results = [page([issue,{number:2,locked:true}],21)];
  assert.equal((await run()).indexed,1);
  assert.deepEqual(closed,[]);
  results = [page(),page()];
  assert.equal((await run()).indexed,0);
  assert.deepEqual(closed,["prior"]);
});

// Real handler, in-memory dependencies. No network, credentials or Deno server.
function fixture(name, options = {}) {
  let handle;
  const calls = [];
  const admin = {
    from(){return this;},select(){return this;},eq(){return this;},
    maybeSingle: () => ({data:options.cached ? {kit:{summary:"saved"}} : null}),
    upsert: () => ({}),
    rpc(method,args) {
      if (method === "claim_contribution_kit") return {data:options.cached ? {kit:{summary:"saved"}} : {claimed:true}};
      if (method === "finish_contribution_kit") return {data:true};
      calls.push({method,args});
      if (options.rpcError) return {error:{message:"offline"}};
      if (method==="reserve_ai_usage") return {data:{allowed:!options.exhausted,used:1}};
      return {data:method==="finish_ai_usage" ? 1 : "applied"};
    },
  };
  const imports = {
    monitorEdge, createSearchCache: () => createSearchCache(() => undefined),
    ...scope, ...performanceHelpers, ...rag,
    serve: fn => {handle=fn;}, AIUsage, getCorsHeaders:()=>({}),
    indexRepoBeginnerIssues:options.index, createAdminClient:()=>options.admin || admin, createUserClient:()=>({auth:{getUser:()=>({data:{user:{id:"owner"}}})}}),
    FREE_DAILY_COPILOT_MESSAGES:10, FREE_MONTHLY_KITS:5, FREE_SMART_MATCH_RUNS:2,
    isActiveSupporter:()=>!!options.supporter,verifyStandardWebhook:()=>({valid:!options.invalid}),
  };
  const source = readFileSync("supabase/functions/"+name+"/index.ts","utf8");
  const {code} = transformSync(source,{loader:"ts",format:"cjs"});
  const fetch = async url => {
    if (options.fetch) return options.fetch(url);
    throw new Error("simulated outage");
  };
  new Function("require","Deno","fetch","setTimeout",code)(()=>imports,{env:{get:()=>"mock"}},fetch, fn => fn());
  return {calls, run: body=>handle(new Request("https://example.invalid",{
    method:"POST",headers:{Authorization:"Bearer mock","webhook-id":"event-1","webhook-timestamp":"1780000000"},body:JSON.stringify(body),
  }))};
}

const match = {userProfile:{topLanguages:[]},candidateIssues:[{id:1}]};
test("Smart Match ignores unknown and duplicate IDs and releases unusable scores", async () => {
  let matches = [{issueId: 1, matchScore: "unknown"}, {issueId: 2, matchScore: 0.7}, null];
  const fetch = async () => Response.json({choices:[{message:{content:JSON.stringify({matches})}}]});
  const handler = fixture("smart-match", {fetch});
  assert.equal((await handler.run(match)).status, 500);
  assert.equal(handler.calls[1].args.p_success, false);
  matches.push({issueId: "1", matchScore: "0.8", reason: {}}, {issueId: 1, matchScore: 0.2});
  const result = await (await handler.run(match)).json();
  assert.deepEqual(result.matches, [{issueId: 1, matchScore: 0.8, reason: ""}]);
  assert.equal(result.totalAvailable, 1);
  assert.equal(handler.calls[3].args.p_success, true);
});
const kit = {repo:"org/repo",issueNumber:1,issueUrl:"https://github.com/org/repo/issues/1"};
for (const [name, body] of [["smart-match",match],["kb-query",{message:"How do I rebase a git branch?"}],["contribution-kit",kit]]) {
  test(name+" releases the same reservation once on provider failure and respects limits",async()=>{
    const failed = fixture(name);
    assert.ok((await failed.run(body)).status >= 500);
    assert.deepEqual(failed.calls.map(c=>c.method),["reserve_ai_usage","finish_ai_usage"]);
    assert.equal(failed.calls[0].args.p_request_id,failed.calls[1].args.p_request_id);
    assert.equal(failed.calls[1].args.p_success,false);
    const blocked=fixture(name,{exhausted:true});
    assert.equal((await blocked.run(body)).status,429);
    assert.equal(blocked.calls.length,1);
  });
}
test("Smart Match meters usable matches only and stops before inference on database error",async()=>{
  let invocations=0;
  const fetch=async()=>{invocations++;return Response.json({choices:[{message:{content:JSON.stringify({matches:[{issueId:1,matchScore:0.85}]})}}]});};
  const failed=fixture("smart-match",{rpcError:true,fetch});
  assert.equal((await failed.run(match)).status,500);
  assert.equal(invocations,0);
  const ok=fixture("smart-match",{fetch});
  assert.equal((await ok.run(match)).status,200);
  assert.equal(ok.calls[1].args.p_success,true);
  const paid=fixture("smart-match",{fetch,supporter:true});
  assert.equal((await paid.run(match)).status,200);
  assert.deepEqual(paid.calls,[]);
});
test("cached kits do not spend credits",async()=>{
  const cached=fixture("contribution-kit",{cached:true});
  assert.equal((await cached.run(kit)).status,200);
  assert.deepEqual(cached.calls,[]);
});
test("webhook validates before processing and never acknowledges a failed write",async()=>{
  const body={type:"subscription.updated",data:{subscription_id:"sub1",cancel_at_next_billing_date:true,next_billing_date:"2027-02-01"}};
  const rejected=fixture("dodo-webhook",{invalid:true});
  assert.equal((await rejected.run(body)).status,401);
  assert.deepEqual(rejected.calls,[]);
  const failed=fixture("dodo-webhook",{rpcError:true});
  assert.equal((await failed.run(body)).status,503);
  const ok=fixture("dodo-webhook");
  assert.equal((await ok.run(body)).status,200);
  const event=ok.calls[0].args.p_event;
  assert.equal(event.action,"cancel");
  assert.equal(event.delivery,"event-1");
  assert.equal(event.expiry,"2027-02-01T00:00:00.000Z");
});

test("a failed settlement retries the same ID without a second charge", async()=>{
  const usage = new AIUsage();
  const attempts = [];
  await usage.reserve({rpc(method,args) {
    if (method === "reserve_ai_usage") return {data:{allowed:true}};
    attempts.push(args);
    return attempts.length === 1 ? {error:{message:"timeout"}} : {data:1};
  }}, "owner","chat",10);
  await usage.finish(true);
  await usage.finish(false);
  assert.equal(attempts.length,2);
  assert.deepEqual(attempts[0],attempts[1]);
});

function indexingQueue(rows, trusted) {
  return {from(table){
    const list=table==="trusted_repos"?trusted:rows;
    return {
      select(){return this;},order(){return this;},eq(_,value){if(this.change)Object.assign(list.find(r=>r.id===value),this.change);return this;},
      limit(n){return {data:[...list].sort((a,b)=>(a.issue_index_attempted_at||"").localeCompare(b.issue_index_attempted_at||"")).slice(0,n)};},
      then(resolve){resolve({data:list});},update(change){this.change=change;return this;},in(){return {};},
    };
  }};
}

test("scheduled batches use the real handler to rotate 20 community and 5 trusted repos", async () => {
  const rows = Array.from({length:30}, (_, i) => ({id:i, repo_full_name:"example/r"+i}));
  const trusted = Array.from({length:8}, (_, i) => ({id:i, github_url:"example/t"+i}));
  const seen = [];
  const {run} = fixture("sync-indexed-issues", {
    admin: indexingQueue(rows, trusted),
    index: async ({repoFullName, sourceType}) => {
      seen.push({repoFullName, sourceType});
      return {indexed: 2};
    },
  });
  const totals = await syncIndexedIssues({
    baseUrl:"https://example.invalid", key:"mock",
    projects:Array.from({length:15}, () => ({repo:"invalid"})),
    request: (_, init) => run(JSON.parse(init.body)),
    wait: () => assert.fail("Unexpected retry"),
  });
  assert.equal(new Set(seen.map(row => row.repoFullName)).size, 25);
  assert.equal(seen.filter(row => row.sourceType === "trusted").length, 5);
  assert.equal(totals.issuesIndexed, 50);
});

test("scheduled indexing rotates all 60 projects, excludes duplicates and reports complete failure", async()=>{
  const rows = Array.from({length:60},(_,i)=>({id:i,repo_full_name:"example/r"+i}));
  const trusted = [{id:101,github_url:"example/r59"},{id:102,github_url:"example/trusted"}];
  const seen = new Set();
  let fail=false;
  const admin=indexingQueue(rows, trusted);
  const {run}=fixture("sync-indexed-issues",{admin,index:async({repoFullName,sourceType})=>{
    if(sourceType==="trusted") assert.equal(repoFullName,"example/trusted");
    seen.add(repoFullName);
    return fail?{error:"unavailable"}:{indexed:3};
  }});
  const body={limit:25,prCommunityRepos:[{repo:"invalid"}]};
  for(let i=0;i<3;i++)assert.equal((await run(body)).status,200);
  assert.equal(seen.size,61);
  fail=true;
  assert.equal((await run(body)).status,503);
  assert.ok(rows.every(row=>row.good_first_issue_count===3));
});
