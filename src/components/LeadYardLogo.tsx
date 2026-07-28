import React from 'react';

interface LogoProps {
  variant?: 'lockup' | 'icon' | 'square';
  darkMode?: boolean;
  className?: string;
  size?: number;
}

export const LeadYardLogo: React.FC<LogoProps> = ({
  variant = 'lockup',
  darkMode = true,
  className = '',
  size = 32
}) => {
  const gradientId = darkMode ? 'ly-gradient-dark' : 'ly-gradient-light';
  const startColor = darkMode ? '#FFFFFF' : '#3D1E6D';
  const endColor = darkMode ? '#C9B6F5' : '#906BE3';

  // SVG Monogram Path for "L" and "Y" standing side-by-side
  const monogramMark = (
    <g>
      <defs>
        <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={startColor} />
          <stop offset="100%" stopColor={endColor} />
        </linearGradient>
      </defs>

      {/* Letter 'L': stem + foot */}
      <path
        d="M 4 4 L 4 28 L 14 28 L 14 24 L 8 24 L 8 4 Z"
        fill={`url(#${gradientId})`}
      />

      {/* Letter 'Y': stem + arms with tapered acceleration top arm */}
      <path
        d="M 16 4 L 20 14 L 20 28 L 24 28 L 24 14 L 28 4 L 24 4 L 22 10 L 20 4 Z"
        fill={`url(#${gradientId})`}
      />

      {/* Tapered Acceleration Tip */}
      <path
        d="M 28 4 Q 31 2 33 1 L 28 6 Z"
        fill={endColor}
        className="animate-pulse"
      />
    </g>
  );

  if (variant === 'square') {
    return (
      <svg width={size} height={size} viewBox="0 0 36 36" fill="none" className={className}>
        <rect width="36" height="36" rx="8" fill={darkMode ? '#3D1E6D' : '#F7F5FA'} />
        <g transform="translate(1, 4)">
          {monogramMark}
        </g>
      </svg>
    );
  }

  if (variant === 'icon') {
    return (
      <svg width={size} height={size} viewBox="0 0 36 32" fill="none" className={className}>
        {monogramMark}
      </svg>
    );
  }

  // Full Lockup (Monogram + Wordmark)
  return (
    <div className={`flex items-center space-x-3 select-none ${className}`}>
      <svg width={size} height={size} viewBox="0 0 36 32" fill="none" className="shrink-0">
        {monogramMark}
      </svg>
      <div className="flex flex-col">
        <span className={`font-serif font-bold text-xl leading-none tracking-tight ${darkMode ? 'text-white' : 'text-[#1F1533]'}`}>
          LeadYard
        </span>
        <span className="text-[9px] font-mono font-semibold uppercase tracking-widest text-[#906BE3] mt-0.5">
          by Ramansh Ventures
        </span>
      </div>
    </div>
  );
};
