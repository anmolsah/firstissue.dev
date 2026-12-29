import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { transform } from 'esbuild';
import { setTimeout as tick } from 'node:timers/promises';
import { observeSession, waitForGitHubConnection } from '../src/services/sessionObserver.js';
import { checkSearchResponse, mapInBatches } from '../src/utils/searchBackoff.js';
import { buildGitHubIssueSearchQuery, filterStaleIssues } from '../src/utils/issueQualityFilter.js';
import { createSearchCache, SearchLimit } from '../supabase/functions/_shared/githubSearchCache.ts';

function fakeRedis(t) {
  const values = new Map();
  const commands = [];
  const env = key => key.endsWith('_URL') ? 'https://cache.invalid' : 'fixture';
  const apply = ([method, key, ...rest]) => {
    if (method === 'MGET') return [key, ...rest].map(k => values.get(k) ?? null);
    assert.equal(method, 'SET');
    if (rest.includes('NX') && values.has(key)) return null;
    values.set(key, rest[0]);
    return 'OK';
  };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const cmd = JSON.parse(options.body);
    commands.push(cmd);
    assert.ok(url === 'https://cache.invalid/pipeline' || url === 'https://cache.invalid');
    return Response.json(url.endsWith('/pipeline') ? cmd.map(c => ({ result: apply(c) })) : { result: apply(cmd) });
  });
  return { cache: createSearchCache(env), values, commands, env };
}

const page = { items: [{ id: 1 }], raw_count: 30, total_count: 42 };

test('warm results skip upstream, concurrent misses share work and stale pages refresh once', async t => {
  const { cache, values } = fakeRedis(t);
  let calls = 0;
  const load = async () => { calls++; await tick(5); return page; };
  const search = () => cache.search('owner', 'python', load, true);
  assert.deepEqual(await Promise.all([search(), search()]), [page, page]);
  assert.deepEqual(await search(), page);
  assert.equal(calls, 1);
  const key = [...values.keys()][0];
  assert.ok(!key.includes('python'));
  values.set(key, JSON.stringify({ page, savedAt: Date.now() - 120000 }));
  let release;
  const waiting = new Promise(resolve => { release = resolve; });
  const refresh = () => cache.search('owner', 'python', async () => {
    calls++;
    await waiting;
    return { ...page, items: [{ id: 2 }] };
  }, true);
  assert.equal((await refresh()).stale, true);
  assert.equal((await refresh()).stale, true);
  release();
  await tick(5);
  assert.equal((await search()).items[0].id, 2);
  assert.equal(calls, 2);
});

test('pagination, search filters and failures do not reuse an unrelated page', async t => {
  const { cache, values } = fakeRedis(t);
  await cache.search('owner', 'python', async () => page, true);
  assert.deepEqual(await cache.search('owner', 'go', async () => ({ ...page, items: [] }), true), { ...page, items: [] });
  await assert.rejects(cache.search('owner', 'rust', async () => { throw Error('partial'); }, true), /partial/);
  await cache.search('owner', 'rust', async () => page, false);
  await cache.search('owner', 'python-page2', async () => page, false);
  assert.equal(values.size, 1);
});

test('a per-user secondary limit protects other isolates, preserves cached pages and respects Retry-After', async t => {
  const { cache, env } = fakeRedis(t);
  await cache.search('owner', 'python', async () => page, true);
  const limit = () => Response.json({ message: 'secondary rate limit' }, {
    status: 403, headers: { 'Retry-After': '120' },
  });
  await assert.rejects(cache.checkLimit(limit(), "second"), SearchLimit);
  await cache.checkCooldown('owner');
  await cache.checkLimit(Response.json({ message: 'Forbidden' }, { status: 403 }), 'owner');
  await assert.rejects(cache.checkLimit(limit(), 'owner'), { retryAfter: 120 });
  const other = createSearchCache(env);
  const noUpstream = async () => assert.fail('unexpected GitHub request');
  assert.deepEqual(await other.search('owner', 'python', noUpstream, true), page);
  await assert.rejects(other.search('owner', 'rust', noUpstream, true), SearchLimit);
  await assert.rejects(other.checkCooldown('owner'), SearchLimit);
  await other.checkCooldown('third');
  assert.deepEqual(await other.search('third', 'rust', async () => page, true), page);
});

test('Redis uses one pipeline and one MGET for a batch, and fails open on bad entries and outages', async t => {
  const { cache, values, commands } = fakeRedis(t);
  cache.write([['a', 1, 60], ['b', 2, 60]]);
  values.set('bad', 'partial');
  assert.deepEqual(await cache.read(['a', 'bad', 'b', 'c']), [1, null, 2, null]);
  assert.equal(commands.length, 2);
  assert.equal(commands[0].length, 2);
  assert.equal(commands[1][0], 'MGET');
  globalThis.fetch.mock.mockImplementation(async () => { throw Error('unavailable'); });
  assert.deepEqual(await cache.search('owner', 'go', async () => page, true), page);
});

test('missing retry headers use backoff and an HTTP-date cooldown is honored', async t => {
  const { cache } = fakeRedis(t);
  const limited = () => cache.checkLimit(new Response('', { status: 429 }), 'owner');
  await assert.rejects(limited(), { retryAfter: 60 });
  await assert.rejects(limited(), { retryAfter: 120 });
  const retry = new Date(Date.now() + 240_000).toUTCString();
  await assert.rejects(cache.checkLimit(new Response('', {
    status: 429, headers: { 'retry-after': retry },
  }), 'owner'), e => e.retryAfter >= 238);
});

test('browser respects typed rate limits and reset headers and allows ordinary failures through', async () => {
  const limited = new Response(JSON.stringify({ retryAfter: 75 }), { status: 429 });
  const start = Date.now();
  await assert.rejects(checkSearchResponse(limited), e => e.retryAt >= start + 75000);
  const denied = Response.json({ message: 'secondary rate limit' }, { status: 403 });
  await assert.rejects(checkSearchResponse(denied), /GitHub is limiting/);
  await assert.rejects(checkSearchResponse(new Response('', { status: 403, headers: {
    'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Math.ceil(start / 1000) + 100),
  } })), e => e.retryAt >= start + 99000);
  await checkSearchResponse(new Response('', { status: 503 }));
  await checkSearchResponse(Response.json({ message: 'Forbidden' }, { status: 403 }));
  let running = 0, peak = 0, completed = 0;
  await mapInBatches(Array.from({ length: 11 }), 4, async () => {
    peak = Math.max(peak, ++running);
    await tick(1);
    running--;
    completed++;
  });
  assert.deepEqual([peak, completed], [4, 11]);
});

test('Explore uses the direct fallback only for outages and skips trusted metadata on normal responses', async t => {
  let result;
  const supabase = {
    functions: { invoke: async () => result },
    auth: { getSession: async () => ({ data: { session: { provider_token: "oauth" } } }) },
  };
  const source = await readFile(new URL('../src/pages/ExplorePage.jsx', import.meta.url), 'utf8');
  const { code } = await transform(source, { loader: 'jsx', format: 'cjs' });
  const load = new Function('module', 'require', code + '\nreturn fetchExploreIssuesPage;')(
    { exports: {} }, () => ({
      waitForGitHubConnection: async () => {}, lazy: () => null, isGsocSectionLive: () => true, supabase,
      buildGitHubIssueSearchQuery, filterStaleIssues, mapInBatches, checkSearchResponse,
    }));
  const fallback = t.mock.method(globalThis, 'fetch', async () => Response.json({ items: [], total_count: 0 }));
  const trusted = t.mock.fn(async () => []);
  const search = () => load({ keywords: '', labels: [], language: 'go', sort: 'updated',
    minStarsInt: 0, isTrending: false, getTrustedRepos: trusted });
  result = { data: { items: [], stale: true, raw_count: 30, total_count: 1600 } };
  assert.deepEqual(await search(), { items: [], stale: true, rawCount: 30, cappedTotal: 1000, page: 1 });
  result = { error: { context: Response.json({ retryAfter: 90 }, { status: 429 }) } };
  await assert.rejects(search(), e => e.retryAt > Date.now());
  assert.equal(fallback.mock.callCount(), 0);
  assert.equal(trusted.mock.callCount(), 0);
  for (const status of [401, 409]) {
    result = { error: { context: new Response('', { status }) } };
    await assert.rejects(search(), e => e.authRequired);
  }
  assert.equal(fallback.mock.callCount(), 0);
  result = { error: { context: new Response('', { status: 503 }) } };
  assert.equal((await search()).rawCount, 0);
  assert.equal(fallback.mock.callCount(), 1);
  assert.equal(trusted.mock.callCount(), 1);
  assert.equal(fallback.mock.calls[0].arguments[1].headers.Authorization, "Bearer oauth");
  supabase.auth.getSession = async () => ({ data: { session: {} } });
  await assert.rejects(search(), /live search is unavailable/);
  assert.equal(fallback.mock.callCount(), 1);
});

function authFixture() {
  const writes = [], notifications = [];
  let session, receive, unsubscribed = false;
  const client = {
    auth: {
      onAuthStateChange(cb) {
        receive = cb;
        return { data: { subscription: { unsubscribe() { unsubscribed = true; } } } };
      },
      getSession: async () => ({ data: { session } }),
    },
    async rpc(name, { p_token }) { writes.push([name, p_token]); return {}; },
    from(table) { return { upsert: async ({ id }) => { writes.push([table, id]); return {}; } }; },
  };
  const stop = observeSession(client, (u, connected) => notifications.push([u?.id, connected]));
  return { stop, writes, notifications, client, stopped: () => unsubscribed,
    emit(event, id, token) {
      session = id ? { user: { id }, provider_token: token } : null;
      receive(event, session);
    },
  };
}

test('INITIAL_SESSION, SIGNED_IN and tab focus share one save, changed credentials save again', async () => {
  const f = authFixture();
  f.emit('INITIAL_SESSION', 'a', 't1');
  f.emit('SIGNED_IN', 'a', 't1');
  assert.equal(f.writes.length, 0);
  assert.deepEqual(f.notifications[0], ['a', true]);
  await waitForGitHubConnection();
  assert.deepEqual(f.writes[0], ['save_my_github_token', 't1']);
  f.emit('SIGNED_IN', 'a', 't1');
  await tick(5);
  assert.deepEqual(f.writes, [['save_my_github_token', 't1'], ['profiles', 'a']]);
  f.emit('SIGNED_IN', 'a', 't2');
  await tick(5);
  assert.equal(f.writes.length, 4);
  f.stop();
  assert.ok(f.stopped());
});

test('sign-out, account changes and Strict Mode cleanup cancel old connection jobs', async () => {
  const f = authFixture();
  f.emit('INITIAL_SESSION', 'a', 'old');
  f.emit('SIGNED_OUT');
  await tick(5);
  assert.deepEqual(f.writes, []);
  f.emit('SIGNED_IN', 'a', 'old');
  f.emit('SIGNED_IN', 'b', 'new');
  await tick(5);
  f.emit('SIGNED_IN', 'c', 'cancelled');
  f.stop();
  await tick(5);
  assert.deepEqual(f.writes, [['save_my_github_token', 'new'], ['profiles', 'b']]);
});

test('signing out during a save prevents the previous profile write', async () => {
  const f = authFixture();
  let release;
  const inFlight = new Promise(resolve => { release = resolve; });
  let started;
  const saving = new Promise(resolve => { started = resolve; });
  f.client.rpc = () => { started(); return inFlight; };
  f.emit('SIGNED_IN', 'a', 'old');
  await saving;
  f.emit('SIGNED_OUT');
  release({});
  await tick(1);
  assert.deepEqual(f.writes, []);
  assert.deepEqual(f.notifications.at(-1), [undefined, false]);
  f.stop();
});

test('supporter lookup handles missing, active, cancelled, expired and duplicate subscriptions', async () => {
  const file = new URL('../src/hooks/queries/useSupporterStatus.js', import.meta.url);
  const { code } = await transform(await readFile(file, 'utf8'), { format: 'cjs' });
  let response;
  const query = {
    select(fields) { assert.equal(fields, 'status, expires_at'); return this; },
    eq(key, owner) { assert.deepEqual([key, owner], ['user_id', 'a']); return this; },
    in(key, statuses) { assert.deepEqual([key, statuses], ['status', ['active', 'cancelled']]); return this; },
    maybeSingle: async () => response,
  };
  const mod = { exports: {} };
  const get = new Function('module', 'require', code + '\nreturn fetchSupporterStatus;')(
    mod, () => ({ supabase: { from: () => query } }));
  response = { data: null };
  assert.equal((await get('a')).isSupporter, false);
  for (const status of ['active', 'cancelled']) {
    response = { data: { status, expires_at: '2099-01-01' } };
    assert.equal((await get('a')).isSupporter, true);
  }
  response = { data: { status: 'cancelled', expires_at: '2001-01-01' } };
  assert.equal((await get('a')).isSupporter, false);
  response = { error: { code: 'PGRST116' } };
  await assert.rejects(get('a'), { code: 'PGRST116' });
});
