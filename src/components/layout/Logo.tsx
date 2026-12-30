import React from 'react';

interface LogoProps {
  size?: number;
  className?: string;
}

export const LogoMark: React.FC<LogoProps> = ({size = 36, className = ''}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="pdfsmartPurpleGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#7C3AED" />
        <stop offset="55%" stopColor="#5B3DF5" />
        <stop offset="100%" stopColor="#4338CA" />
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="18" fill="url(#pdfsmartPurpleGrad)" />
    <rect x="1.5" y="1.5" width="61" height="61" rx="16.5" stroke="white" strokeOpacity="0.22" strokeWidth="1.5" />
    {/* White Document Body */}
    <path
      d="M18 15C18 13.3431 19.3431 12 21 12H36.5L46 21.5V49C46 50.6569 44.6569 52 43 52H21C19.3431 52 18 50.6569 18 49V15Z"
      fill="#FFFFFF"
    />
    {/* Folded Corner */}
    <path d="M36.5 12L46 21.5H39C37.6193 21.5 36.5 20.3807 36.5 19V12Z" fill="#DDD6FE" />
    {/* Subtle text bars */}
    <rect x="22.5" y="23.5" width="11" height="2.6" rx="1.3" fill="#C4B5FD" />
    <rect x="22.5" y="28.5" width="18" height="2.6" rx="1.3" fill="#DDD6FE" />
    {/* Royal Purple PDF Pill */}
    <rect x="21.5" y="34.5" width="21" height="10.5" rx="3.2" fill="#5B3DF5" />
    <text
      x="32"
      y="42"
      textAnchor="middle"
      fill="#FFFFFF"
      fontSize="6.8"
      fontWeight="800"
      fontFamily="Inter, system-ui, sans-serif"
      letterSpacing="0.5"
    >
      PDF
    </text>
  </svg>
);

export const IndiaFlagAccent: React.FC<{className?: string}> = ({className = ''}) => (
  <span
    aria-hidden="true"
    className={`inline-flex flex-col w-4 h-3 rounded-[3px] overflow-hidden ring-1 ring-black/10 dark:ring-white/15 shrink-0 ${className}`}
  >
    <span className="flex-1 bg-[#FF9933]" />
    <span className="flex-1 bg-white flex items-center justify-center">
      <span className="w-[3px] h-[3px] rounded-full bg-[#000080]" />
    </span>
    <span className="flex-1 bg-[#138808]" />
  </span>
);
