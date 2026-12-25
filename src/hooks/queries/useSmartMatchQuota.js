import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { FREE_SMART_MATCH_RUNS } from '../../lib/limits';

export const smartMatchQuotaKeys = {
  usage: (userId) => ['smart-match-quota', userId],
};

/**
 * Reads the user's free Smart Match run count from `public.smart_match_usage`.
 * Read-only UI mirror — enforcement happens server-side in `smart-match` Edge Function.
 */
async function fetchSmartMatchUsage(userId) {
  try {
    const { data, error } = await supabase
      .from('smart_match_usage')
      .select('runs_used')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      // Tolerate pre-migration environments cleanly
      return {
        used: 0,
        limit: FREE_SMART_MATCH_RUNS,
        remaining: FREE_SMART_MATCH_RUNS,
      };
    }

    const used = data?.runs_used ?? 0;
    return {
      used,
      limit: FREE_SMART_MATCH_RUNS,
      remaining: Math.max(0, FREE_SMART_MATCH_RUNS - used),
    };
  } catch {
    return {
      used: 0,
      limit: FREE_SMART_MATCH_RUNS,
      remaining: FREE_SMART_MATCH_RUNS,
    };
  }
}

export function useSmartMatchQuota(userId, { enabled = true } = {}) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: smartMatchQuotaKeys.usage(userId),
    queryFn: () => fetchSmartMatchUsage(userId),
    enabled: !!userId && enabled,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: true,
  });

  const applyServerQuota = useCallback((quota) => {
    if (!userId || !quota?.limited) return;
    const limit = quota.limit ?? FREE_SMART_MATCH_RUNS;
    const used = quota.used ?? 0;
    queryClient.setQueryData(smartMatchQuotaKeys.usage(userId), {
      used,
      limit,
      remaining: quota.remaining ?? Math.max(0, limit - used),
    });
  }, [queryClient, userId]);

  const markExhausted = useCallback((limit = FREE_SMART_MATCH_RUNS) => {
    if (!userId) return;
    queryClient.setQueryData(smartMatchQuotaKeys.usage(userId), {
      used: limit,
      limit,
      remaining: 0,
    });
  }, [queryClient, userId]);

  return {
    used: query.data?.used ?? 0,
    limit: query.data?.limit ?? FREE_SMART_MATCH_RUNS,
    remaining: query.data?.remaining ?? FREE_SMART_MATCH_RUNS,
    loading: query.isLoading,
    applyServerQuota,
    markExhausted,
  };
}
