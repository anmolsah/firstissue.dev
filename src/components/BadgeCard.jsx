import { Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getBadgeRarityInfo } from '../utils/badgeSystem';

const BadgeCard = ({ badge, earned, onClick }) => {
  const rarity = getBadgeRarityInfo(badge.rarity);
  const locked = earned === false;
  const classes = `group flex flex-col items-center gap-2 p-3 rounded-lg border cursor-pointer
    transition-colors hover:border-[#DAFA9C] focus-visible:outline-2 focus-visible:outline-[#DAFA9C]
    ${locked ? 'bg-[#101114] border-[#22242A]' : 'bg-[#191B21] border-[#2B2E36]'}`;
  const content = (
    <>
      <span className="relative w-full max-w-28">
        <img
          src={badge.image}
          width="112"
          height="112"
          alt=""
          className={`w-full h-auto motion-safe:transition-transform motion-safe:group-hover:-translate-y-1
            ${locked ? 'grayscale opacity-50' : 'drop-shadow-lg'}`}
        />
        {locked && (
          <span className="absolute right-0 bottom-1 rounded-full p-1.5 bg-[#20232A] border border-[#424651]">
            <Lock aria-hidden="true" className="w-3.5 h-3.5 text-[#CFD2DD]" />
            <span className="sr-only">Locked</span>
          </span>
        )}
      </span>
      <span className="text-center text-[13px] font-semibold leading-snug text-[#ECEEF4]">
        {badge.name}
      </span>
      <span className={`mt-auto text-[10px] font-mono tracking-widest uppercase ${rarity.color}`}>
        {earned && <span className="sr-only">Earned </span>}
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

export default BadgeCard;
