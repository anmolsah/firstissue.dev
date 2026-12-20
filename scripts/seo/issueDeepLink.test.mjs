import assert from "node:assert/strict";
import test from "node:test";
import { fetchExactIssue, issuePath, parseIssueTarget } from "../../src/utils/issueDeepLink.js";
import { savePostLoginRedirect, consumePostLoginRedirect, resolveExploreReturn } from "../../src/utils/postLoginRedirect.js";
import { exploreLinkFilters } from "../../src/utils/exploreLinkFilters.js";
import { LANGUAGES } from "./languages.mjs";

const issue = { repo: "example/a.b-c", number: 42, id: 12345678 };
const path = issuePath(issue);
const target = parseIssueTarget(new URL(path, "https://firstissue.dev").search);

test("the login return preserves the repository and local number, not the global ID", () => {
  const login = new URL("/login?next=" + encodeURIComponent(path), "https://firstissue.dev");
  const storage = () => {
    const data = new Map();
    return {
      setItem: (key, value) => data.set(key, value),
      getItem: key => data.get(key),
      removeItem: key => data.delete(key),
    };
  };
  globalThis.window = {};
  globalThis.sessionStorage = storage();
  globalThis.localStorage = storage();
  savePostLoginRedirect(login.searchParams.get("next"));
  assert.equal(resolveExploreReturn("").destination, path);
  assert.equal(resolveExploreReturn("?language=go").destination, null);
  assert.deepEqual(resolveExploreReturn("?code=temporary&state=nonce"), { cleanSearch: "", destination: path });
  assert.equal(consumePostLoginRedirect(), path);
  assert.equal(consumePostLoginRedirect(), null);
  assert.deepEqual(resolveExploreReturn("?code=temporary&language=go"), { cleanSearch: "?language=go", destination: null });
  assert.equal(target.url, "https://github.com/example/a.b-c/issues/42");
});

test("other Explore links and invalid targets do not open SEO issue details", () => {
  for (const search of [
    "?repo=owner/repo&issue=42", "?from=seo&issue=42", "?from=seo&repo=a/..&issue=1",
    "?from=seo&repo=a/b&issue=0", "?from=seo&repo=a/b&issue=42x",
  ]) assert.equal(parseIssueTarget(search), null);
});

test("look up the exact issue even when absent from Explore search results", async t => {
  const result = { number: 42, html_url: target.url, title: "Sample issue" };
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json(result));
  const { signal } = new AbortController();
  assert.deepEqual(await fetchExactIssue(target, signal, "fixture-token"), result);
  assert.equal(fetch.mock.calls[0].arguments[0], "https://api.github.com/repos/example/a.b-c/issues/42");
  const options = fetch.mock.calls[0].arguments[1];
  assert.equal(options.signal, signal);
  assert.equal(options.headers.Authorization, "Bearer fixture-token");
  assert.equal(options.headers.Accept, "application/vnd.github+json");
});

test("do not attribute an unavailable issue, a PR, or the same number in another repository", async t => {
  const fetch = t.mock.method(globalThis, "fetch");
  await assert.rejects(fetchExactIssue(target), { reconnect: true });
  assert.equal(fetch.mock.callCount(), 0);
  for (const [response, expected] of [
    [new Response(null, { status: 401 }), { reconnect: true }],
    [new Response(null, { status: 404 }), /no longer publicly available/],
    [new Response(null, { status: 403 }), /denied access/],
    [new Response(null, { status: 403, headers: { "x-ratelimit-remaining": "0" } }), /rate limit/],
    [Response.json({ message: "Secondary rate limit" }, { status: 403 }), /rate limit/],
    [new Response(null, { status: 429, headers: { "retry-after": "90" } }), e => e.retryAt > Date.now() + 89000],
    [Response.json({ number: 42, html_url: target.url, pull_request: {} }), /pull request/],
    [Response.json({ number: 42, html_url: "https://github.com/another/repo/issues/42" }), /moved/],
  ]) {
    fetch.mock.mockImplementation(async () => response);
    await assert.rejects(fetchExactIssue(target, undefined, "fixture-token"), expected);
  }
});

test("all directory links replace cached filters and keep language out of search text", () => {
  const defaults = { language: "", labels: ["good first issue"], keywords: "", minStars: "0" };
  const cached = { language: "typescript", labels: ["bug"], keywords: "old", minStars: "500" };
  const resolve = input => exploreLinkFilters(new URLSearchParams(input), "", defaults, cached);
  for (const { gh } of LANGUAGES) {
    const expected = { ...defaults, language: gh };
    assert.deepEqual(resolve({ language: gh }), expected);
    assert.deepEqual(resolve({ q: "language:" + gh }), expected);
  }
  assert.deepEqual(resolve({ q: "fix language:Python typing" }), {
    ...defaults, language: "python", keywords: "fix typing",
  });
  assert.deepEqual(resolve({ q: "ordinary" }), { ...cached, keywords: "ordinary" });
  assert.equal(resolve({}), null);
});
