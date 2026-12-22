import React from 'react';

interface AquaSentinelLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  className?: string;
}

const SIZE = { sm: 26, md: 30, lg: 40, xl: 48 };

/** A drop with an eye in it: water, and something watching it. The favicon in index.html repeats these paths. */
export const AquaSentinelLogo: React.FC<AquaSentinelLogoProps> = ({ size = 'md', showText = false, className = '' }) => (
  <span className={`inline-flex items-center gap-2 ${className}`}>
    <svg width={SIZE[size]} height={SIZE[size]} viewBox="0 0 32 32" aria-hidden="true" className="flex-shrink-0 fill-water">
      <path
        fillRule="evenodd"
        d="M16 1C20.6 7.2 27.2 13.4 27.2 19.8a11.2 11.2 0 0 1-22.4 0C4.8 13.4 11.4 7.2 16 1ZM7.6 19.6c2.2-3.5 5-5.3 8.4-5.3s6.2 1.8 8.4 5.3c-2.2 3.5-5 5.3-8.4 5.3s-6.2-1.8-8.4-5.3Z"
      />
      <circle cx="16" cy="19.6" r="3.2" />
    </svg>
    {showText && <span className="whitespace-nowrap text-[17px] font-semibold">Aqua Sentinel</span>}
  </span>
);
