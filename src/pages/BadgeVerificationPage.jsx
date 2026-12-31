import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { ALL_BADGES } from '../utils/badgeSystem';
import { verifyCredential } from '../services/badgeCredentials';

export default function BadgeVerificationPage() {
  const { verificationId } = useParams();
  return <Verification key={verificationId} id={verificationId} />;
}

function Verification({ id }) {
  const [state, setState] = useState({ loading: true });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let request = 0;
    async function check() {
      const current = ++request;
      setState({ loading: true });
      try {
        const result = await verifyCredential(id);
        if (current === request) setState({ result });
      } catch {
        if (current === request) setState({ error: true });
      }
    }
    check();
    window.addEventListener('focus', check);
    return () => {
      request++;
      window.removeEventListener('focus', check);
    };
  }, [id, retry]);

  const badge = ALL_BADGES.find(item => item.id === state.result?.badge_id);
  const username = state.result?.username;
  const issued = new Date(state.result?.issued_at);
  return (
    <main className="max-w-xl mx-auto px-5 pt-32 pb-20 text-center text-ink">
      <section aria-live="polite" className="border border-line bg-surface rounded-xl p-6 sm:p-10">
        {state.loading ? <p>Checking this credential…</p> : state.error ? (
          <>
            <h1 className="text-xl font-semibold">Verification temporarily unavailable</h1>
            <button type="button" className="mt-4 text-action underline" onClick={() => setRetry(n => n + 1)}>Try again</button>
          </>
        ) : !badge || !username || !Number.isFinite(issued.getTime()) ? (
          <>
            <h1 className="text-xl font-semibold">Badge could not be verified</h1>
            <p className="mt-3 text-sm text-subtle">This link is invalid or has been revoked.</p>
          </>
        ) : (
          <>
            <p className="flex justify-center items-center gap-2 text-action text-xs font-mono uppercase tracking-widest">
              <ShieldCheck size={18} /> Verified by FirstIssue.dev
            </p>
            <img src={badge.image} alt="" width="208" height="208" className="mx-auto my-5" />
            <h1 className="text-3xl font-bold tracking-tight">{badge.name}</h1>
            <p className="text-lg mt-2 break-all">Earned by <a href={`https://github.com/${encodeURIComponent(username)}`}
              rel="noreferrer" className="text-action hover:underline">@{username}</a></p>
            <p className="mt-4 text-sm text-muted">{badge.criteria.narrative}</p>
            <div className="border-t border-line mt-6 pt-5 text-xs text-subtle">
              Credential issued <time dateTime={issued.toISOString()}>{issued.toLocaleDateString('en-US', {
                year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC',
              })}</time> (UTC)
              <p className="mt-2">Credential ID <span className="font-mono break-all select-all">{id}</span></p>
            </div>
          </>
        )}
      </section>
      <Link to="/badges" className="inline-block mt-6 text-sm text-action hover:underline">
        Explore contribution badges
      </Link>
    </main>
  );
}
