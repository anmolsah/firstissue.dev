import { test } from "node:test";
import assert from "node:assert/strict";
import { monitorEdge } from "../supabase/functions/_shared/edgeMetrics.ts";
import { installPerformanceMonitor } from "../src/utils/performanceMonitoring.js";

const request = new Request("https://fixture.invalid/private?name=private", {
  headers: { Authorization: "Bearer private" },
});

test("metrics never consume streams or log request data or arbitrary actions", async t => {
  const log = t.mock.method(console, "info", () => {});
  const response = new Response("private");
  const wrapped = monitorEdge("github-data", async (_, metrics) => {
    metrics.action = "private";
    return response;
  }, 1);
  assert.equal(await wrapped(request), response);
  assert.equal(response.bodyUsed, false);
  assert.equal(await response.text(), "private");
  const line = log.mock.calls[0].arguments[0];
  assert.doesNotMatch(line, /private/);
  assert.equal(JSON.parse(line).operation, "github-data");
  assert.equal(JSON.parse(line).sampled, true);
});

test("preflight and unsampled successes stay quiet while failures and degraded responses are recorded", async t => {
  const lines = [];
  t.mock.method(console, "info", line => lines.push(JSON.parse(line)));
  const ok = async () => new Response();
  await monitorEdge("github-data", ok, 1)(new Request(request.url, { method: "OPTIONS" }));
  await monitorEdge("github-data", ok, 0)(request);
  assert.deepEqual(lines, []);
  await monitorEdge("github-data", async (_, metrics) => {
    metrics.action = "trending";
    metrics.cache = "stale";
    metrics.fallback = true;
    return ok();
  }, 0)(request);
  await monitorEdge("kb-query", async (_, metrics) => {
    metrics.upstreamStatus = 503;
    return ok();
  }, 0)(request);
  await monitorEdge("smart-match", async () => new Response(null, { status: 429 }), 0)(request);
  await assert.rejects(monitorEdge("github-sync", async () => { throw Error("private"); }, 0)(request), /private/);
  assert.deepEqual(lines.map(e => e.status), [200, 200, 429, 500]);
  assert.equal(lines[0].cache, "stale");
  assert.equal(lines[0].operation, "trending");
  assert.equal(lines[1].upstreamStatus, 503);
  assert.doesNotMatch(JSON.stringify(lines), /private/);
});

test("slow unsampled requests are visible and a logging failure cannot mask the result", async t => {
  const log = t.mock.method(console, "info", () => {});
  let time = 0;
  t.mock.method(performance, "now", () => time += 2000);
  const run = monitorEdge("github-data", async () => new Response(), 0);
  await run(request);
  assert.equal(JSON.parse(log.mock.calls[0].arguments[0]).slow, true);
  log.mock.mockImplementation(() => { throw Error("unavailable"); });
  assert.equal((await run(request)).status, 200);
});

function browser(consent = "accepted") {
  const doc = new EventTarget();
  const events = [];
  const win = Object.assign(new EventTarget(), {
    localStorage: { getItem: key => key === "performance-consent" ? "v1" : consent },
    navigator: {},
    location: { hostname: "fixture.invalid", pathname: "/profile/private" },
    umami: { track: fn => events.push(fn({ website: "site", url: "?private", title: "private", referrer: "private" })) },
    performance: { getEntriesByType: () => [{ responseStart: 12.5, domContentLoadedEventEnd: 77 }] },
    setTimeout(fn) { win.timer = fn; },
    clearTimeout() { delete win.timer; },
  });
  return { doc, win, events };
}

test("no diagnostics with declined, inaccessible or restricted consent", () => {
  for (const mode of ["declined", "legacy", "storage", "dnt", "gpc"]) {
    const { win, doc, events } = browser(mode === "declined" ? mode : "accepted");
    if (mode === "legacy") win.localStorage.getItem = () => "accepted";
    if (mode === "storage") win.localStorage.getItem = () => { throw Error(); };
    if (mode === "dnt") win.navigator.doNotTrack = "1";
    if (mode === "gpc") win.navigator.globalPrivacyControl = true;
    installPerformanceMonitor(win, doc, () => 0);
    win.dispatchEvent(new Event("error"));
    assert.equal(win.timer, undefined);
    assert.deepEqual(events, []);
  }
});

test("opt-in captures coarse routes once per category and stops on hide", () => {
  const { win, doc, events } = browser(null);
  installPerformanceMonitor(win, doc, () => 0);
  win.location.pathname = "/docs";
  win.localStorage.getItem = key => key === "performance-consent" ? "v1" : "accepted";
  win.dispatchEvent(new Event("firstissue:metrics-opt-in"));
  win.location.pathname = "/private";
  for (let i = 0; i < 2; i++) win.dispatchEvent(Object.assign(new Event("error"), { message: "private" }));
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(win.timer, undefined);
  assert.deepEqual(events.map(e => e.url), ["/other", "/profile"]);
  assert.deepEqual(events[1].data, { responseMs: 13, domReadyMs: 77 });
  assert.doesNotMatch(JSON.stringify(events), /private/);
});

test("timings are sampled, and a missing tracker or withdrawn permission is safe", () => {
  const { win, doc, events } = browser();
  installPerformanceMonitor(win, doc, () => 0.5);
  assert.equal(win.timer, undefined);
  win.localStorage.getItem = () => "declined";
  win.dispatchEvent(new Event("error"));
  win.localStorage.getItem = () => "accepted";
  delete win.umami;
  win.dispatchEvent(new Event("unhandledrejection"));
  assert.deepEqual(events, []);
});
