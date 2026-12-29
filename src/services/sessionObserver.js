// Wait only for an OAuth save already in progress. No credentials leave the
// observer, and cached/indexed content can render while live search waits.
let connectionReady = Promise.resolve();
export function waitForGitHubConnection() {
  // A stalled connection save must not block an otherwise usable cached search.
  const ready = connectionReady;
  return new Promise(resolve => {
    const timeout = setTimeout(resolve, 6000);
    ready.then(() => { clearTimeout(timeout); resolve(); });
  });
}

// Supabase sends INITIAL_SESSION on subscription and may repeat SIGNED_IN
// on tab focus. Keep connection writes outside the auth callback's lock.
export function observeSession(client, publish) {
  let active = true;
  let owner;
  let pending;
  let timer;

  const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
    if (!active) return;
    const user = session?.user ?? null;
    const token = session?.provider_token;
    if (owner !== user?.id) {
      clearTimeout(timer);
      pending?.finish();
      pending = null;
      owner = user?.id;
    }
    publish(user, Boolean(token));

    if (!user || !token || !['INITIAL_SESSION', 'SIGNED_IN'].includes(event)) return;
    const meta = user.user_metadata ?? {};
    const username = meta.user_name || meta.preferred_username;
    const avatar = meta.avatar_url;
    if (pending?.token === token && pending.username === username && pending.avatar === avatar) return;

    clearTimeout(timer);
    pending?.finish();
    const job = { token, username, avatar };
    connectionReady = new Promise(resolve => { job.finish = resolve; });
    pending = job;
    timer = setTimeout(async () => {
      try {
        const { data } = await client.auth.getSession();
        if (!active || pending !== job) return;
        if (data.session?.user?.id !== user.id || data.session.provider_token !== token) {
          pending = null;
          return;
        }
        const { error: connectionError } = await client.rpc('save_my_github_token', { p_token: token });
        job.finish();
        if (!active || pending !== job) return;
        const { error: profileError } = await client.from('profiles').upsert({
          id: user.id,
          github_username: username,
          github_avatar_url: avatar,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'id' });
        if (connectionError || profileError) throw new Error();
      } catch {
        if (pending === job) pending = null; // Retry on the next sign-in notification.
        console.warn('GitHub connection or profile could not be updated.');
      } finally {
        job.finish();
      }
    }, 0);
  });

  return () => {
    active = false;
    clearTimeout(timer);
    pending?.finish();
    pending = null;
    subscription.unsubscribe();
  };
}
