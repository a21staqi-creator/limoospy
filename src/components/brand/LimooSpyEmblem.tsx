import React from 'react';

interface EmblemProps {
  size?: number;
  className?: string;
}

/**
 * Custom LIMOO SPY brand emblem.
 * Combines a sharp geometric spy eye, a minimal citrus-wedge arc,
 * and a secret-agent diamond aperture in neon lime (#C6F432).
 */
export const LimooSpyEmblem: React.FC<EmblemProps> = ({ size = 40, className = '' }) => {
  return (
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
        <linearGradient id="limooShieldGrad" x1="10" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#162133" />
          <stop offset="100%" stopColor="#080B12" />
        </linearGradient>
        <linearGradient id="limooLimeGrad" x1="14" y1="16" x2="50" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E8FF8A" />
          <stop offset="100%" stopColor="#C6F432" />
        </linearGradient>
      </defs>
      {/* Faceted stealth octagon badge */}
      <polygon
        points="20,4 44,4 60,20 60,44 44,60 20,60 4,44 4,20"
        fill="url(#limooShieldGrad)"
        stroke="rgba(198,244,50,0.45)"
        strokeWidth="1.75"
      />
      {/* Minimal lemon-segment arc framing the top-right intelligence sector */}
      <path
        d="M17 20C24 12.5 40 12.5 47 20"
        stroke="url(#limooLimeGrad)"
        strokeWidth="2.5"
        strokeLinecap="round"
        opacity="0.7"
      />
      {/* Sharp geometric spy eye outer contour */}
      <path
        d="M11 32C17.5 22.5 24.5 19.5 32 19.5C39.5 19.5 46.5 22.5 53 32C46.5 41.5 39.5 44.5 32 44.5C24.5 44.5 17.5 41.5 11 32Z"
        fill="#080B12"
        stroke="url(#limooLimeGrad)"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Citrus-slice radial hint inside iris */}
      <circle cx="32" cy="32" r="8.2" stroke="rgba(198,244,50,0.38)" strokeWidth="1.4" />
      {/* Diamond covert pupil */}
      <polygon points="32,24.5 37.5,32 32,39.5 26.5,32" fill="url(#limooLimeGrad)" />
      {/* Precision crosshair notches */}
      <line x1="32" y1="10" x2="32" y2="14.5" stroke="#C6F432" strokeWidth="1.8" strokeLinecap="round" opacity="0.65" />
      <line x1="32" y1="49.5" x2="32" y2="54" stroke="#C6F432" strokeWidth="1.8" strokeLinecap="round" opacity="0.65" />
      {/* Tiny glint */}
      <circle cx="30.2" cy="29.8" r="1.4" fill="#080B12" />
    </svg>
  );
};
