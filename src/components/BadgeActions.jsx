import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { badgeSummaryKey, ownerCredential } from '../services/badgeCredentials';
import BadgeShareModal from './BadgeShareModal';

export default function BadgeActions({ badge, profile = false }) {
  const { user, loading } = useAuth();
  const actionsRef = useRef(null);
  if (loading) return null;
  if (!user) {
    return (
      <Link className="text-sm text-action hover:underline" to={`/login?next=${encodeURIComponent('/badges/' + badge.id)}`}>
        Sign in to check your badge
      </Link>
    );
  }
  return (
    <div ref={actionsRef} role="group" aria-label="Badge actions" tabIndex={-1}>
      <OwnerActions key={user.id + badge.id} userId={user.id} badge={badge} profile={profile} actionsRef={actionsRef} />
    </div>
  );
}

function OwnerActions({ badge, profile, userId, actionsRef }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    // Share concurrent status checks only. Sharing, issue, download and revoke
    // still make their own owner-authorized requests.
    queryClient.fetchQuery({
      queryKey: ['badgeStatus', userId, badge.id],
      queryFn: () => ownerCredential(badge.id),
      staleTime: 0, gcTime: 0, retry: false,
    }).then(data => {
      if (active) setStatus(data);
    }).catch(() => {
      if (active) setError('Could not confirm your badge. Check your GitHub connection and try again.');
    });
    return () => { active = false; };
  }, [badge.id, refresh, userId, queryClient]);

  const checking = !error && !status;

  useLayoutEffect(() => {
    // Only a user-requested refresh replaces a focused control. Leave initial load alone.
    if (!refresh) return;
    const actions = actionsRef.current;
    if (checking) {
      actions.focus({ preventScroll: true });
    } else if (document.activeElement === actions) {
      // Do not take focus back if the user moved on while the request was pending.
      actions.querySelector('button:enabled')?.focus({ preventScroll: true });
    }
  }, [actionsRef, checking, refresh]);

  function reload() {
    setOpen(false);
    setStatus(null);
    setError('');
    setRefresh(n => n + 1);
    queryClient.invalidateQueries({ queryKey: badgeSummaryKey(userId) });
  }

  async function startSharing() {
    setBusy(true);
    try {
      // Recheck with the active session before exposing any sharing controls.
      const current = status.verification_id
        ? await ownerCredential(badge.id, 'download', status.verification_id)
        : await ownerCredential(badge.id, 'issue');
      setStatus(current);
      setOpen(true);
    } catch {
      setError('Unable to confirm this credential. Refresh your badge and try again.');
    } finally {
      setBusy(false);
    }
  }

  if (error) return (
    <p role="alert" className="text-xs text-subtle">
      {error} <button type="button" className="text-action underline" onClick={reload}>Retry</button>
    </p>
  );
  if (!status) return <p role="status" className="text-xs text-subtle">Checking eligibility…</p>;
  if (!status.earned) return (
    <div className="text-xs leading-relaxed text-subtle">
      {profile ? 'We couldn’t confirm this milestone yet. Check that your activity has synced.' :
        'Earn this badge to download it and share a verified link.'}{' '}
      {!profile && <Link to="/profile" className="text-action">View profile</Link>}{' '}
      <button type="button" onClick={reload} className="text-action underline">Check again</button>
    </div>
  );

  return (
    <div className="w-full space-y-3 text-center">
      <p className="text-xs leading-relaxed text-subtle">
        {!status.verification_id && 'Create a link to download or share your badge. '}
        Anyone with the link can see @{status.username}, this badge and the credential issue date.
        You can revoke the link at any time.
      </p>
      <button type="button" onClick={startSharing} disabled={busy}
        className="flex items-center justify-center w-full gap-2 min-h-11 px-3 py-2 rounded bg-action hover:bg-action-hover text-on-action text-sm font-semibold disabled:opacity-60">
        <ShieldCheck className="w-4 h-4" />
        {busy ? 'Checking…' : status.verification_id ? 'Download or share badge' : 'Create verification link'}
      </button>
      {open && createPortal(<BadgeShareModal badge={badge} credential={status} onClose={reload} />, document.body)}
    </div>
  );
}
