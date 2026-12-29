// Use the same query client as Profile and Status. Changing pages while a
// sync is running joins the existing job. Explicit refresh always skips age checks.
export const intervalMs = 120_000;
export const syncKey = owner => ['githubSync', owner];

export function refreshContributions(client, owner, load, committed) {
  return client.fetchQuery({
    queryKey: syncKey(owner),
    staleTime: 0,
    retry: false,
    queryFn: async () => {
      const result = await load(owner);
      if (!result.success) throw new Error(result.error || 'GitHub sync failed');
      const completedAt = new Date().toISOString();
      committed(owner, completedAt);
      return { ...result, completedAt };
    },
  });
}

// Schedule from the last successful refresh, including manual syncs. A failure
// must not create a rapid retry loop or advance the displayed sync time.
export function watchContributions(lastSuccess, refresh) {
  let stopped = false;
  let running = false;
  let timer;
  let retryAfter = 0;
  function schedule() {
    clearTimeout(timer);
    if (stopped || running || document.hidden || navigator.onLine === false) return;
    const now = Date.now();
    const last = Date.parse(lastSuccess());
    const due = Number.isFinite(last) && last <= now ? last + intervalMs : 0;
    const delay = Math.max(due, retryAfter) - now;
    if (delay > 0) {
      timer = setTimeout(schedule, delay);
      return;
    }
    running = true;
    refresh().catch(() => { /* The mutation exposes the failure and manual retry. */ }).finally(() => {
      retryAfter = Date.now() + intervalMs;
      running = false;
      schedule();
    });
  }
  document.addEventListener('visibilitychange', schedule);
  window.addEventListener('online', schedule);
  window.addEventListener('offline', schedule);
  schedule();
  return () => {
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', schedule);
    window.removeEventListener('online', schedule);
    window.removeEventListener('offline', schedule);
  };
}
