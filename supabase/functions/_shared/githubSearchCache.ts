// Redis is optional. Only complete, public Explore responses are shared.
type Command = (string | number)[];
type Entry = [string, unknown, number];
type Page = { items: unknown[]; raw_count: number; total_count: number };
type CachedPage = { savedAt: number; page: Page };
// Call only with IDs verified by Supabase Auth. No credential in keys or values.
const cooldownKey = (owner: string) => "github:search:cooldown:v2:" + owner;
const freshMs = 90_000;
const staleMs = 600_000;

export class GitHubReconnect extends Error {
  constructor() { super("Reconnect GitHub to continue searching."); }
}

export class SearchLimit extends Error {
  readonly retryAfter: number;
  constructor(retryAfter: number) {
    super("GitHub search is temporarily rate limited.");
    this.retryAfter = retryAfter;
  }
}

export function background(task: Promise<unknown>) {
  const safe = task.catch(() => console.warn("Search cache refresh unavailable"));
  (globalThis as any).EdgeRuntime?.waitUntil(safe);
}

export function createSearchCache(env: (name: string) => string | undefined) {
  const pending = new Map<string, Promise<Page>>();
  const cooldowns = new Map<string, { until: number; failures: number }>();

  async function send(command: Command | Command[], pipeline = false) {
    const url = env("UPSTASH_REDIS_REST_URL");
    const token = env("UPSTASH_REDIS_REST_TOKEN");
    if (!url || !token) return null;
    try {
      const response = await fetch(url.replace(/\/$/, "") + (pipeline ? "/pipeline" : ""), {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify(command),
        signal: AbortSignal.timeout(1200),
      });
      if (!response.ok) return null;
      const data = await response.json();
      return pipeline ? data : data.result;
    } catch {
      return null;
    }
  }

  async function read(keys: string[]) {
    if (!keys.length) return [];
    const values = await send(["MGET", ...keys]);
    return keys.map((_, i) => {
      try { return Array.isArray(values) ? JSON.parse(values[i]) : null; }
      catch { return null; }
    });
  }

  function write(entries: Entry[]) {
    if (!entries.length) return;
    const commands = entries.map(([key, value, ttl]) => ["SET", key, JSON.stringify(value), "EX", ttl]);
    background(send(commands, true));
  }

  async function checkLimit(response: Response, owner: string) {
    if (response.status === 401) throw new GitHubReconnect();
    if (response.status !== 403 && response.status !== 429) return;
    const retry = response.headers.get("retry-after");
    const exhausted = response.headers.get("x-ratelimit-remaining") === "0";
    if (response.status === 403 && !retry && !exhausted &&
        !/rate limit|abuse detection/i.test(await response.clone().text())) return;
    const now = Date.now();
    for (const [id, state] of cooldowns) {
      if (now > state.until + 600_000) cooldowns.delete(id);
    }
    const previous = cooldowns.get(owner);
    const failures = previous?.failures ?? 0;
    const fallback = 60 * 2 ** Math.min(failures, 4);
    const retrySeconds = retry && !Number.isFinite(Number(retry))
      ? (Date.parse(retry) - now) / 1000 : Number(retry);
    const reset = exhausted ? Number(response.headers.get("x-ratelimit-reset")) - now / 1000 : 0;
    const delay = Math.ceil(Math.max(0, retrySeconds || 0, reset || 0)) || fallback;
    const until = Math.max(previous?.until ?? 0, now + delay * 1000);
    cooldowns.set(owner, { until, failures: failures + 1 });
    const ttl = Math.ceil((until - now) / 1000);
    await send(["SET", cooldownKey(owner), String(until), "EX", ttl]);
    throw new SearchLimit(ttl);
  }

  function remaining(owner: string, until: unknown) {
    return Math.ceil((Math.max(cooldowns.get(owner)?.until ?? 0, Number(until) || 0) - Date.now()) / 1000);
  }

  async function checkCooldown(owner: string) {
    const delay = remaining(owner, (await read([cooldownKey(owner)]))[0]);
    if (delay > 0) throw new SearchLimit(delay);
  }

  function once(key: string, load: () => Promise<Page>) {
    const existing = pending.get(key);
    if (existing) return existing;
    const job = load().finally(() => pending.delete(key));
    pending.set(key, job);
    return job;
  }

  async function search(owner: string, params: string, load: () => Promise<Page>, cacheable: boolean,
    record?: (state: "hit" | "stale" | "joined" | "miss" | "bypass") => void) {
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(params));
    const key = "explore:public:v1:" + Array.from(
      new Uint8Array(hash), b => b.toString(16).padStart(2, "0"),
    ).join("");
    const [until, cached] = await read(cacheable ? [cooldownKey(owner), key] : [cooldownKey(owner)]);
    const wait = remaining(owner, until);
    // Share completed public pages, never in-flight results or errors between accounts.
    const requestKey = owner + ":" + key;
    const hit = cached as CachedPage | null;
    const age = Date.now() - (hit?.savedAt ?? 0);
    const refresh = async () => {
      const page = await load();
      if (cacheable && page.items.length) {
        const value = JSON.stringify({ savedAt: Date.now(), page });
        if (value.length < 500_000) background(send(["SET", key, value, "EX", staleMs / 1000]));
      }
      return page;
    };

    if (hit && age >= 0 && age < staleMs && Array.isArray(hit.page?.items) &&
        hit.page.items.length && Number.isInteger(hit.page.raw_count) && Number.isInteger(hit.page.total_count)) {
      record?.(age < freshMs ? "hit" : "stale");
      if (age < freshMs) return hit.page;
      if (wait <= 0) {
        background(once(requestKey, async () => {
          // Multiple edge isolates can see the same stale page.
          const lock = await send(["SET", key + ":refresh", "1", "NX", "EX", 20]);
          return lock === "OK" ? refresh() : hit.page;
        }));
      }
      return { ...hit.page, stale: true, retryAfter: Math.max(0, wait) };
    }
    if (wait > 0) throw new SearchLimit(wait);
    record?.(pending.has(requestKey) ? "joined" : cacheable ? "miss" : "bypass");
    return once(requestKey, refresh);
  }

  return { read, write, checkLimit, checkCooldown, search };
}
