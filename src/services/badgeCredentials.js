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
  if (!data?.username || data.badge_id !== badgeId ||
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
