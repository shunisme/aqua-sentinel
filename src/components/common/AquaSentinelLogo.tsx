import React from 'react';

interface AquaSentinelLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  className?: string;
}

const SIZE = { sm: 26, md: 30, lg: 40, xl: 48 };

/** The A of Aqua as a bent pipe, with a drop caught under it. The favicon in index.html repeats these paths. */
export const AquaSentinelLogo: React.FC<AquaSentinelLogoProps> = ({ size = 'md', showText = false, className = '' }) => (
  <span className={`inline-flex items-center gap-2 ${className}`}>
    <svg width={SIZE[size]} height={SIZE[size]} viewBox="0 0 32 32" aria-hidden="true" className="flex-shrink-0">
      <path className="fill-ink" d="M.99 30 10.9 5.44a5.5 5.5 0 0 1 10.2 0L31.01 30H25.62L16.46 7.31a.5.5 0 0 0-.92 0L6.38 30Z" />
      <path className="fill-water" d="M16 15c2.28 3.24 5.16 6.36 5.16 9.84a5.16 5.16 0 0 1-10.32 0C10.84 21.36 13.72 18.24 16 15Z" />
    </svg>
    {showText && <span className="whitespace-nowrap text-[17px] font-semibold">Aqua Sentinel</span>}
  </span>
);
