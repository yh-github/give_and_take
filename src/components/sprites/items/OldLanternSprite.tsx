import React, { useId } from 'react';
import type { SvgSpriteProps } from '../types.ts';

/**
 * Old-fashioned brass & glass oil mining lantern with a warm glowing flame.
 * Replaces the paper lantern emoji (`🏮`) across cave, rapids, and village levels.
 */
export function OldLanternSprite({ className = 'w-full h-full', title }: SvgSpriteProps) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      overflow="visible"
    >
      <defs>
        <radialGradient id={`lanternGlow_${uid}`} cx="50%" cy="55%" r="50%">
          <stop offset="0%" stopColor="#fef08a" stopOpacity="0.85" />
          <stop offset="45%" stopColor="#f59e0b" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`lanternBrass_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="45%" stopColor="#d97706" />
          <stop offset="100%" stopColor="#78350f" />
        </linearGradient>
        <radialGradient id={`lanternGlass_${uid}`} cx="50%" cy="55%" r="54%">
          <stop offset="0%" stopColor="#fffbeb" />
          <stop offset="52%" stopColor="#fde047" />
          <stop offset="100%" stopColor="#ea580c" stopOpacity="0.9" />
        </radialGradient>
      </defs>

      {/* Soft ambient warm halo */}
      <circle cx="32" cy="36" r="28" fill={`url(#lanternGlow_${uid})`} />

      {/* Contact ground shadow */}
      <ellipse cx="32" cy="57" rx="16" ry="4" fill="#1c1108" opacity="0.45" />

      {/* Top wire bail handle */}
      <path
        d="M 20 22 C 18 7, 46 7, 44 22"
        fill="none"
        stroke="#292524"
        strokeWidth="4.4"
        strokeLinecap="round"
      />
      <path
        d="M 20 22 C 18 7, 46 7, 44 22"
        fill="none"
        stroke="#d97706"
        strokeWidth="2.1"
        strokeLinecap="round"
      />

      {/* Top ring & chimney vent cap */}
      <circle cx="32" cy="11" r="2.8" fill={`url(#lanternBrass_${uid})`} stroke="#292524" strokeWidth="1.8" />
      <path
        d="M 24 17 Q 32 12 40 17 L 42 22 L 22 22 Z"
        fill={`url(#lanternBrass_${uid})`}
        stroke="#292524"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <rect
        x="19"
        y="21"
        width="26"
        height="4.5"
        rx="2"
        fill={`url(#lanternBrass_${uid})`}
        stroke="#292524"
        strokeWidth="2"
      />

      {/* Glowing glass globe */}
      <path
        d="M 21 25.5 C 17.5 33, 17.5 41, 21 47.5 L 43 47.5 C 46.5 41, 46.5 33, 43 25.5 Z"
        fill={`url(#lanternGlass_${uid})`}
        stroke="#292524"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />

      {/* Inner bright oil flame */}
      <path
        d="M 32 29.5 C 35.5 34, 36.5 39, 32 43.5 C 27.5 39, 28.5 34, 32 29.5 Z"
        fill="#f97316"
        stroke="#9a3412"
        strokeWidth="0.9"
      />
      <path
        d="M 32 33 C 34 36, 34.4 39.5, 32 42.5 C 29.6 39.5, 30 36, 32 33 Z"
        fill="#fef9c3"
      />

      {/* Protective vertical wire guards */}
      <path
        d="M 22.5 25.5 C 19.5 33, 19.5 41, 22.5 47.5 M 41.5 25.5 C 44.5 33, 44.5 41, 41.5 47.5 M 32 25.5 L 32 47.5"
        fill="none"
        stroke="#451a03"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.72"
      />

      {/* Glass specular highlight */}
      <path
        d="M 24.5 28.5 C 22.8 33.5, 22.8 39, 24.5 43.5"
        fill="none"
        stroke="#ffffff"
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity="0.82"
      />

      {/* Heavy brass oil reservoir base */}
      <rect
        x="18"
        y="47"
        width="28"
        height="5"
        rx="2"
        fill={`url(#lanternBrass_${uid})`}
        stroke="#292524"
        strokeWidth="2"
      />
      <path
        d="M 19.5 52 L 44.5 52 L 46.5 56.5 Q 32 58.5 17.5 56.5 Z"
        fill={`url(#lanternBrass_${uid})`}
        stroke="#292524"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default OldLanternSprite;
