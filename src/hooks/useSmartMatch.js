import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { runSmartMatch } from '../services/smartMatch';
import { buildPreferencesCacheKey } from '../utils/smartMatchPreferences';

/**
 * Query key factory for smart match
 */
const smartMatchKeys = {
  forUser: (username, preferences, userId) => [
    'smartMatch',
    username,
    userId || 'anon',
    buildPreferencesCacheKey(preferences),
  ],
};

export const useSmartMatch = (username, token, { userId, preferences, isSupporter = false } = {}) => {
  const queryClient = useQueryClient();

  const queryKey = smartMatchKeys.forUser(username, preferences, userId);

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
        preferences,
        isSupporter,
        forceRefresh: false,
      }),
    enabled: false, // Manual trigger only — orchestrated by Detect -> Confirm -> Match flow
    staleTime: 10 * 60 * 1000, // 10 minutes
    gcTime: 15 * 60 * 1000,    // 15 minutes
    retry: false,
  });

  const loading = isLoading || isFetching;
  const error = queryError?.message || null;
  const quotaExceeded = Boolean(queryError?.quotaExceeded);

  const fetchMatches = useCallback(async (
    forceRefresh = false,
    { preferencesOverride = null, excludeUrls = [], prefetchedProfile = null } = {}
  ) => {
    if (!username) return;

    const targetPrefs = preferencesOverride || preferences;
    const targetKey = smartMatchKeys.forUser(username, targetPrefs, userId);

    if (forceRefresh) {
      await queryClient.invalidateQueries({ queryKey: targetKey });
    }

    try {
      await queryClient.fetchQuery({
        queryKey: targetKey,
        retry: false,
        queryFn: () =>
          runSmartMatch(username, token, import.meta.env.VITE_SUPABASE_URL, {
            userId,
            preferences: targetPrefs,
            isSupporter,
            forceRefresh,
            excludeUrls,
            prefetchedProfile,
          }),
        staleTime: forceRefresh ? 0 : 10 * 60 * 1000,
      });
    } catch {
      // Error state is automatically captured by TanStack Query's queryError
    }
  }, [username, token, userId, preferences, isSupporter, queryClient]);

  const refresh = useCallback((options = {}) => {
    return fetchMatches(true, options);
  }, [fetchMatches]);

  const isCached = !!data && dataUpdatedAt && (Date.now() - dataUpdatedAt) < 10 * 60 * 1000;

  return {
    runId: data?.runId || null,
    matches: data?.issues || null,
    userProfile: data?.userProfile || null,
    loading,
    error,
    quotaExceeded,
    quota: data?.quota || null,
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
