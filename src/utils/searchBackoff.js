// The Edge Function returns a typed 429. A fallback to the same upstream
// during that window would spend another request and can extend the ban.
export function searchLimitError(seconds) {
  const wait = Math.ceil(Number(seconds) || 60);
  return Object.assign(
    new Error("GitHub is limiting searches. Try again in about " + Math.max(1, Math.ceil(wait / 60)) + " min."),
    { retryAt: Date.now() + Math.max(1, wait) * 1000 },
  );
}

export async function checkSearchResponse(response, { directGitHub = false } = {}) {
  if (response?.status === 409 || response?.status === 401) {
    const reconnect = directGitHub || response.status === 409;
    if (reconnect) globalThis.window?.dispatchEvent(new Event("github-reconnect-required"));
    throw Object.assign(new Error(reconnect
      ? "GitHub needs to be reconnected. Use Reconnect GitHub and retry."
      : "GitHub search requires a valid session. Please sign in again."), { authRequired: true });
  }
  if (!response || ![403, 429].includes(response.status)) return;
  const retry = response.headers?.get("retry-after");
  const delay = retry && !Number.isFinite(Number(retry))
    ? (Date.parse(retry) - Date.now()) / 1000 : Number(retry);
  const exhausted = response.headers?.get("x-ratelimit-remaining") === "0";
  const reset = exhausted ? Number(response.headers.get("x-ratelimit-reset")) - Date.now() / 1000 : 0;
  const body = response.bodyUsed ? {} : await response.clone().json().catch(() => ({}));
  if (response.status === 429 || exhausted || delay || /rate limit|abuse detection/i.test(body?.message)) {
    throw searchLimitError(Math.max(0, delay || 0, reset || 0, Number(body?.retryAfter) || 0));
  }
}

export async function mapInBatches(items, size, callback) {
  for (let i = 0; i < items.length; i += size) {
    await Promise.all(items.slice(i, i + size).map(callback));
  }
}
