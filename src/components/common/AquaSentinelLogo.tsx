import React, { useId } from 'react';

interface AquaSentinelLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  className?: string;
}

const SIZE = { sm: 26, md: 30, lg: 40, xl: 48 };

/** A drop cut by the comb of tracks on a water sensor. The favicon in index.html repeats these paths. */
export const AquaSentinelLogo: React.FC<AquaSentinelLogoProps> = ({ size = 'md', showText = false, className = '' }) => {
  const tracks = useId();
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <svg width={SIZE[size]} height={SIZE[size]} viewBox="0 0 32 32" aria-hidden="true" className="flex-shrink-0">
        <mask id={tracks} maskUnits="userSpaceOnUse" x="0" y="0" width="32" height="32">
          <path fill="#fff" d="M0 0h32v32H0Z" />
          <path stroke="#000" strokeWidth="2.2" d="M0 12.5H20M12 17.5H32M0 22.5H20M12 27.5H32" />
        </mask>
        <path className="fill-water" mask={`url(#${tracks})`} d="M16 1C20.6 7.2 27.2 13.4 27.2 19.8a11.2 11.2 0 0 1-22.4 0C4.8 13.4 11.4 7.2 16 1Z" />
      </svg>
      {showText && <span className="whitespace-nowrap text-[17px] font-semibold">Aqua Sentinel</span>}
    </span>
  );
};
