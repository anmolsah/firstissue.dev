import React from "react";
import { useSeason } from "../hooks/useSeason";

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
  const { santaHat } = useSeason();
  return (
    <span aria-hidden="true" className={`relative inline-flex shrink-0 ${className}`}>
      <img src="/logo.svg" width={px} height={px} alt="" />
      {santaHat && (
        <svg viewBox="0 0 34 22" shapeRendering="crispEdges" fill="#112c2c"
          className="pointer-events-none absolute bottom-[70%] -left-[5%] w-[88%]">
          {/* Pixel cap, folded trim and pom-pom share the cat's outline. */}
          <path d="M3 13V8h3V5h3V2h5V0h9v2h3v3h2v4h2v4h2v8H6v-7z" />
          <path fill="#ef3242" d="M5 13V9h3V6h3V4h5V2h6v2h3v3h1v4h2v2H11V9H9v4z" />
          <path fill="#b31939" d="M11 9h3V7h2v3h-2v3h-3zm11-5h3v3h1v4h2v2h-5V8h-1z" />
          <path fill="#ff8471" d="M15 4h5v2h-5z" />
          <path fill="#fffdf4" d="M8 15h22v4H8z" />
          <path fill="#c3dee0" d="M23 17h7v2h-7z" />
          <path d="M2 11h6v2h2v6H8v2H2v-2H0v-6h2z" />
          <path fill="#fffdf4" d="M3 13h4v1h1v4H7v1H3v-1H2v-4h1z" />
        </svg>
      )}
    </span>
  );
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
