import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { runSmartMatch } from '../services/smartMatch';

/**
 * Query key factory for smart match
 */
const smartMatchKeys = {
  forUser: (username, preferredLabels, userId) => [
    'smartMatch',
    username,
    userId || 'anon',
    [...(preferredLabels || [])].sort().join(',') || 'default',
  ],
};

export const useSmartMatch = (username, token, { userId, preferredLabels, isSupporter = false } = {}) => {
  const queryClient = useQueryClient();

  const queryKey = smartMatchKeys.forUser(username, preferredLabels, userId);

  const {
    data,
    isLoading,
    isFetching,
    error: queryError,
    dataUpdatedAt,
  } = useQuery({
    queryKey,
    queryFn: () =>
      runSmartMatch(username, token, import.meta.env.VITE_SUPABASE_URL, {
        userId,
        preferredLabels,
        isSupporter,
        forceRefresh: false,
      }),
    enabled: false, // Manual trigger only — don't auto-fetch
    staleTime: 10 * 60 * 1000, // 10 minutes
    gcTime: 15 * 60 * 1000,    // 15 minutes
    retry: false,
  });

  const loading = isLoading || isFetching;
  const error = queryError?.message || null;

  const fetchMatches = useCallback(async (forceRefresh = false, labelsOverride = null) => {
    if (!username) return;

    const targetLabels = Array.isArray(labelsOverride) && labelsOverride.length > 0
      ? labelsOverride
      : preferredLabels;
    const targetKey = smartMatchKeys.forUser(username, targetLabels, userId);

    if (forceRefresh) {
      await queryClient.invalidateQueries({ queryKey: targetKey });
    }

    try {
      await queryClient.fetchQuery({
        queryKey: targetKey,
        queryFn: () =>
          runSmartMatch(username, token, import.meta.env.VITE_SUPABASE_URL, {
            userId,
            preferredLabels: targetLabels,
            isSupporter,
            forceRefresh,
          }),
        staleTime: forceRefresh ? 0 : 10 * 60 * 1000,
      });
    } catch {
      // Error state is automatically captured by TanStack Query's queryError
    }
  }, [username, token, userId, preferredLabels, isSupporter, queryClient]);

  const refresh = useCallback((labelsOverride = null) => {
    return fetchMatches(true, labelsOverride);
  }, [fetchMatches]);

  const isCached = !!data && dataUpdatedAt && (Date.now() - dataUpdatedAt) < 10 * 60 * 1000;

  return {
    matches: data?.issues || null,
    userProfile: data?.userProfile || null,
    loading,
    error,
    fetchMatches,
    refresh,
    lastAnalyzedAt: dataUpdatedAt || null,
    isCached,
    limited: data?.limited ?? false,
    totalAvailable: data?.totalAvailable ?? null,
    fallbackUsed: data?.fallbackUsed ?? false,
    widened: data?.widened ?? false,
  };
};
