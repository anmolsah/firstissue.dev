import { memo, useState } from 'react';
import { Award, Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getBadgeRarityInfo } from '../utils/badgeSystem';

const BadgeCard = ({ badge, earned, onClick }) => {
  const [failedSrc, setFailedSrc] = useState(null);
  const rarity = getBadgeRarityInfo(badge.rarity);
  const locked = earned === false;
  const showFallback = !badge.image || failedSrc === badge.image;
  const classes = `group flex flex-col items-center gap-2 px-3 py-5 rounded-2xl border cursor-pointer
    transition-colors hover:border-action focus-visible:outline-2 focus-visible:outline-action
    ${locked ? 'bg-well border-hairline' : 'bg-surface border-line'}`;
  const content = (
    <>
      <span className="relative w-full max-w-36">
        {showFallback ? (
          <span
            aria-hidden="true"
            className={`flex aspect-square w-full items-center justify-center rounded-xl bg-tint border border-hairline motion-safe:transition-transform motion-safe:group-hover:-translate-y-1
              ${locked ? 'grayscale opacity-50' : 'drop-shadow-lg'}`}
          >
            <Award className="w-10 h-10 text-muted" />
          </span>
        ) : (
          <img
            src={badge.image}
            loading="lazy"
            decoding="async"
            width="112"
            height="112"
            alt=""
            onError={() => setFailedSrc(badge.image)}
            className={`w-full h-auto motion-safe:transition-transform motion-safe:group-hover:-translate-y-1
              ${locked ? 'grayscale opacity-50' : 'drop-shadow-lg'}`}
          />
        )}
        {locked && (
          <span className="absolute right-0 bottom-1 rounded-full p-1.5 bg-tint border border-edge">
            <Lock aria-hidden="true" className="w-3.5 h-3.5 text-subtle" />
            <span className="sr-only">Locked</span>
          </span>
        )}
      </span>
      <span className="text-center text-base font-semibold leading-snug text-ink">
        {badge.name}
      </span>
      <span className={`mt-auto text-[11px] font-mono tracking-widest uppercase ${rarity.color}`}>
        {earned && <span className="text-positive">Earned · </span>}
        {rarity.label}
      </span>
    </>
  );

  return onClick ? (
    <button type="button" onClick={onClick} className={classes}>{content}</button>
  ) : (
    <Link to={`/badges/${badge.id}`} className={classes}>{content}</Link>
  );
};

export default memo(BadgeCard);
