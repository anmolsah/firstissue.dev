import { supabase } from '../lib/supabase';

export const isVerificationId = (id) =>
  typeof id === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id);

export function verificationUrl(id) {
  if (!isVerificationId(id)) throw new Error('Invalid verification link.');
  return `https://firstissue.dev/verify/${id}`;
}

export async function ownerCredential(badgeId, action = 'status', verificationId = null) {
  const { data, error } = await supabase.rpc('my_badge_credential', {
    p_badge_id: badgeId, p_action: action, p_verification_id: verificationId,
  });
  if (error) throw error;
  if (action === 'revoke') return data;
  if (typeof data?.earned !== 'boolean' || !data.username || data.badge_id !== badgeId ||
      (action !== 'status' && (!data.earned || !isVerificationId(data.verification_id))) ||
      (action === 'download' && data.verification_id !== verificationId)) {
    throw new Error('Unable to confirm badge ownership.');
  }
  return data;
}

export async function verifyCredential(id) {
  if (!isVerificationId(id)) return null;
  const { data, error } = await supabase.rpc('verify_badge_credential', { p_verification_id: id });
  if (error) throw error;
  return data;
}

export const badgeSummaryKey = userId => ['badgeSummary', userId];

export async function fetchBadgeSummary(badges) {
  const { data, error } = await supabase.rpc('my_badge_summary');
  // Rolling deploys can briefly have only the existing owner-only status RPC.
  if (error?.code === 'PGRST202' || error?.code === '42883') {
    const earned = {};
    for (let i = 0; i < badges.length; i += 4) {
      const statuses = await Promise.all(badges.slice(i, i + 4).map(b => ownerCredential(b.id)));
      for (const status of statuses) {
        if (status.earned) earned[status.badge_id] = status.issued_at ?? null;
      }
    }
    return earned;
  }
  if (error) throw error;
  if (!data || typeof data !== 'object' || Array.isArray(data) ||
      Object.values(data).some(date => date !== null &&
        (typeof date !== 'string' || !Number.isFinite(Date.parse(date))))) {
    throw new Error('Badge status unavailable.');
  }
  return data;
}
