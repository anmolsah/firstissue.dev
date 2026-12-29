import { badgeSummaryKey } from "../../services/badgeCredentials";
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import { syncGitHubContributions } from '../../services/githubSync';
import { waitForGitHubConnection } from '../../services/sessionObserver';
import { refreshContributions, syncKey, watchContributions } from '../../services/contributionRefresh';
import { supabase } from '../../lib/supabase';
import { contributionKeys } from './useContributions';

const LAST_SYNCED_KEY = 'firstissue_last_synced';

function getStoredLastSynced(userId) {
  try {
    const stored = localStorage.getItem(`${LAST_SYNCED_KEY}_${userId}`);
    return stored || null;
  } catch {
    return null;
  }
}

function setStoredLastSynced(userId, isoString) {
  try {
    localStorage.setItem(`${LAST_SYNCED_KEY}_${userId}`, isoString);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Hook to trigger a GitHub sync and automatically invalidate the contributions cache.
 * Tracks the actual last successful sync timestamp.
 */
export function useGitHubSyncMutation(userId) {
  const queryClient = useQueryClient();
  const { mutate, mutateAsync, ...mutation } = useMutation({
    mutationFn: owner => refreshContributions(queryClient, owner, async id => {
      await waitForGitHubConnection();
      const { data: { session } } = await supabase.auth.getSession();
      if (!id || session?.user?.id !== id) throw new Error('Please sign in again before syncing.');
      return syncGitHubContributions(id);
    }, (id, now) => {
      setStoredLastSynced(id, now);
      queryClient.invalidateQueries({ queryKey: contributionKeys.all(id) });
      queryClient.invalidateQueries({ queryKey: badgeSummaryKey(id) });
    }),
    retry: false,
  });
  const sync = useCallback(() => mutateAsync(userId), [mutateAsync, userId]);
  const lastSyncedAt = queryClient.getQueryData(syncKey(userId))?.completedAt || getStoredLastSynced(userId);
  return { ...mutation, mutate: () => mutate(userId), mutateAsync: sync, lastSyncedAt,
    isPending: mutation.variables === userId && mutation.isPending,
    error: mutation.variables === userId ? mutation.error : null,
  };
}

export function useAutoGitHubSync(userId, enabled = true) {
  const client = useQueryClient();
  const mutation = useGitHubSyncMutation(userId);
  const sync = mutation.mutateAsync;
  useEffect(() => {
    if (!userId || !enabled) return;
    return watchContributions(() => client.getQueryData(syncKey(userId))?.completedAt || getStoredLastSynced(userId), sync);
  }, [userId, enabled, client, sync]);
  return mutation;
}
