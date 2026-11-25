import React from 'react';

interface BrandLogoProps {
  size?: number;
  className?: string;
}

/**
 * Original Selvix Technology emblem: layered electric-blue circuit S with radiant orange orbital swoosh.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 32, className = '' }) => {
  const uid = React.useId().replace(/:/g, '');
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Selvix Technology Logo"
    >
      <defs>
        <linearGradient id={`svx-blue-top-${uid}`} x1="20" y1="8" x2="62" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="48%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
        <linearGradient id={`svx-blue-inner-${uid}`} x1="22" y1="18" x2="54" y2="66" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
        <linearGradient id={`svx-orbit-${uid}`} x1="12" y1="62" x2="68" y2="14" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EA580C" />
          <stop offset="50%" stopColor="#F97316" />
          <stop offset="100%" stopColor="#FDE047" />
        </linearGradient>
      </defs>

      {/* Circuit leads extending left from S */}
      <path
        d="M27 25H16L12 20M26 32H11M25 39H14L10 44M27 46H17"
        stroke="#2563EB"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="11" cy="19" r="3" stroke="#38BDF8" strokeWidth="2" fill="#0B152E" />
      <circle cx="9.5" cy="32" r="3" stroke="#38BDF8" strokeWidth="2" fill="#0B152E" />
      <circle cx="9" cy="45" r="3" stroke="#2563EB" strokeWidth="2" fill="#0B152E" />
      <circle cx="15.5" cy="46" r="2.3" fill="#38BDF8" />

      {/* Main layered S ribbon */}
      <path
        d="M55 19.5C55 14.5 50.8 11 44.5 11H32.5C25.5 11 21 15.2 21 21.2C21 26.8 25.2 30.2 32.8 32L45.5 35C53 36.8 58 40.8 58 48.2C58 55.8 51.8 61.5 42.5 61.5H28.5C23 61.5 19.2 58.6 18.2 54.5"
        stroke={`url(#svx-blue-top-${uid})`}
        strokeWidth="10.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M52 20C52 16.6 49 14.5 44.2 14.5H33C28 14.5 24.8 17.4 24.8 21.2C24.8 24.8 27.8 27 33.8 28.4L46.5 31.4"
        stroke={`url(#svx-blue-inner-${uid})`}
        strokeWidth="3.2"
        strokeLinecap="round"
      />

      {/* Glowing orange orbital arc */}
      <path
        d="M15 57.5C24.5 66 43 62 56.5 47.5C68 35.2 70.5 21 63 14.5"
        stroke={`url(#svx-orbit-${uid})`}
        strokeWidth="4.4"
        strokeLinecap="round"
      />
      <circle cx="63" cy="14.5" r="3.2" fill="#FDBA74" />
    </svg>
  );
};
