import React from 'react';

interface AquaSentinelLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  className?: string;
}

const SIZE = { sm: 24, md: 28, lg: 36, xl: 44 };

/** A drop sitting on a line: water that has reached the floor. */
export const AquaSentinelLogo: React.FC<AquaSentinelLogoProps> = ({ size = 'md', showText = false, className = '' }) => (
  <span className={`inline-flex items-center gap-2.5 ${className}`}>
    <svg width={SIZE[size]} height={SIZE[size]} viewBox="0 0 32 32" aria-hidden="true" className="flex-shrink-0">
      <rect width="32" height="32" rx="7" className="fill-ink" />
      <path d="M16 5c4.2 5.4 6.6 8.7 6.6 12a6.6 6.6 0 0 1-13.2 0C9.4 13.7 11.8 10.4 16 5Z" fill="#fff" />
      <path d="M7 26.5h18" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
    {showText && <span className="whitespace-nowrap text-[17px] font-semibold">Aqua Sentinel</span>}
  </span>
);
