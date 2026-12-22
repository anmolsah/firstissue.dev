import React from "react";

const SIZE_MAP = {
  xs: 18,
  sm: 22,
  md: 24,
  lg: 30,
};

const TEXT_SIZE_MAP = {
  xs: "text-sm",
  sm: "text-[15px]",
  md: "text-base",
  lg: "text-xl",
};

const resolveSize = (size) => {
  if (typeof size === "number") return size;
  return SIZE_MAP[size] || 24;
};

const BrandMark = ({ size = 24, className = "" }) => {
  const px = resolveSize(size);
  return <img src="/logo.svg" width={px} height={px} alt="" aria-hidden="true" className={`shrink-0 ${className}`} />;
};

export const BrandLogo = ({ size = 24, showWordmark = true, className = "" }) => {
  const textSize =
    typeof size === "string" && TEXT_SIZE_MAP[size]
      ? TEXT_SIZE_MAP[size]
      : "text-base";

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <BrandMark size={size} />
      {showWordmark && (
        <span className={`wordmark text-ink ${textSize}`}>
          FirstIssue<span className="text-action">.dev</span>
        </span>
      )}
    </span>
  );
};

export default BrandMark;
