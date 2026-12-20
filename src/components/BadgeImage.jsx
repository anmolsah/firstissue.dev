import { getBadgeRarityInfo } from '../utils/badgeSystem';

const BadgeImage = ({ badge }) => {
  const rarity = getBadgeRarityInfo(badge.rarity);
  return (
    <div className="w-64 max-w-full flex flex-col items-center gap-2 text-center">
      <img src={badge.image} alt="" width="224" height="224" className="w-56 max-w-full h-auto" />
      <p className="text-xl font-semibold tracking-tight text-[#F4F4F0]">{badge.name}</p>
      <p className={`font-mono text-xs uppercase tracking-widest ${rarity.color}`}>
        {rarity.label}
      </p>
    </div>
  );
};

export default BadgeImage;
