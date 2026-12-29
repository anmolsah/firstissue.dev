import { useQuery } from '@tanstack/react-query';
import { readHistory } from '../../services/historyPages';
import { supabase } from '../../lib/supabase';

/**
 * Query key factory for contributions
 */
export const contributionKeys = {
  all: (userId) => ['contributions', userId],
};

/**
 * Fetch contributions from Supabase
 */
async function fetchContributions(userId) {
  return readHistory(() => supabase.from('contributions').select('*').eq('user_id', userId));
}

/**
 * Hook to fetch user contributions with TanStack Query caching.
 * Replaces manual fetch + cache logic in useGitHubSync and DataContext.
 */
export function useContributions(userId) {
  return useQuery({
    queryKey: contributionKeys.all(userId),
    queryFn: () => fetchContributions(userId),
    enabled: !!userId,
    staleTime: 1 * 60 * 1000, // 1 minute — contributions change frequently
  });
}
