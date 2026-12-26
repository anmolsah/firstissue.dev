import { useState, useEffect, useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ALL_BADGES } from '../utils/badgeSystem';
import { badgeSummaryKey, fetchBadgeSummary } from '../services/badgeCredentials';

export function useBadgeSummary(userId) {
  const query = useQuery({
    queryKey: badgeSummaryKey(userId),
    queryFn: () => fetchBadgeSummary(ALL_BADGES),
    enabled: Boolean(userId),
    staleTime: 30_000,
    retry: 1,
  });
  const earnedBadges = useMemo(() => {
    if (!query.data || query.isError) return null;
    return ALL_BADGES.filter(badge => Object.hasOwn(query.data, badge.id))
      .map(badge => ({ ...badge, issuedAt: query.data[badge.id] }));
  }, [query.data, query.isError]);
  return { earnedBadges, error: query.error, retry: query.refetch };
}

export function useBadges(userId) {
  const summary = useBadgeSummary(userId);
  const { earnedBadges } = summary;
  const [notification, setNotification] = useState(null);
  const dismissNotification = useCallback(() => setNotification(null), []);

  useEffect(() => {
    if (!userId || !earnedBadges?.length) return;
    const key = 'firstissue_acknowledged_badges:' + userId;
    const seen = new Set();
    try {
      const stored = JSON.parse(localStorage.getItem(key) || '[]');
      if (Array.isArray(stored)) stored.forEach(id => seen.add(id));
    } catch { /* Storage may be disabled. */ }
    const unseen = earnedBadges.filter(b => !seen.has(b.id));
    if (!unseen.length) return;
    setNotification({ userId, badge: unseen.at(-1) });
    try {
      unseen.forEach(b => seen.add(b.id));
      localStorage.setItem(key, JSON.stringify([...seen]));
    } catch { /* A notification must never block the gallery. */ }
  }, [userId, earnedBadges]);

  const newlyUnlockedBadge = notification?.userId === userId &&
    earnedBadges?.some(b => b.id === notification?.badge.id) ? notification.badge : null;
  return { ...summary, newlyUnlockedBadge, dismissNotification };
}
