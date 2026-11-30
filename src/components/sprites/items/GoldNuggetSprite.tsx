import React from 'react';
import type { SvgSpriteProps } from '../types.ts';

/**
 * Raw faceted gleaming Gold Nugget embedded ore / inventory item sprite.
 * Replaces crystal ball (`🔮`) in rock-embedded ore pools with an unmistakable metallic gold chunk.
 */
export function GoldNuggetSprite({ className = 'w-full h-full', title }: SvgSpriteProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      overflow="visible"
    >
      <defs>
        <linearGradient id="nuggetBaseGrad" x1="15%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="40%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#92400e" />
        </linearGradient>
        <linearGradient id="nuggetTopPlane" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="100%" stopColor="#fbbf24" />
        </linearGradient>
        <linearGradient id="nuggetShadowPlane" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#b45309" />
          <stop offset="100%" stopColor="#78350f" />
        </linearGradient>
      </defs>

      {/* Contact ambient drop shadow */}
      <ellipse cx="33" cy="51" rx="22" ry="6.5" fill="#1c1108" opacity="0.45" />

      {/* Outer rough raw-ore silhouette */}
      <polygon
        points="14,22 25,11 40,12 52,20 55,34 48,47 34,53 19,49 9,37"
        fill="url(#nuggetBaseGrad)"
        stroke="#451a03"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />

      {/* Undercut lower dark-amber metallic planes */}
      <polygon points="9,37 19,49 34,53 26,38" fill="url(#nuggetShadowPlane)" stroke="#451a03" strokeWidth="1.2" strokeLinejoin="round" />
      <polygon points="34,53 48,47 55,34 39,37" fill="#92400e" stroke="#451a03" strokeWidth="1.2" strokeLinejoin="round" />

      {/* Side bevels & rocky ore creases */}
      <polygon points="14,22 26,38 9,37" fill="#d97706" stroke="#451a03" strokeWidth="1.2" strokeLinejoin="round" />
      <polygon points="40,12 52,20 55,34 39,37" fill="#f59e0b" stroke="#451a03" strokeWidth="1.2" strokeLinejoin="round" />

      {/* Bright top-left sunlit chiseled crest */}
      <polygon points="14,22 25,11 40,12 37,24 23,27" fill="url(#nuggetTopPlane)" stroke="#78350f" strokeWidth="1.2" strokeLinejoin="round" />
      <polygon points="23,27 37,24 39,37 26,38" fill="#fde047" stroke="#92400e" strokeWidth="1.1" strokeLinejoin="round" />

      {/* Dark natural quartz-vein crevasse across nugget */}
      <path
        d="M 22 25 L 29 31 L 26 39 M 37 24 L 44 29 L 47 37"
        fill="none"
        stroke="#451a03"
        strokeWidth="2.0"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.72"
      />

      {/* Crisp metallic edge specular highlights & glints */}
      <path d="M 18 20 L 26 13.5 L 38 14" fill="none" stroke="#fffbeb" strokeWidth="2.1" strokeLinecap="round" opacity="0.9" />
      <polygon points="30,19 31.6,22.2 35,23.5 31.6,24.8 30,28 28.4,24.8 25,23.5 28.4,22.2" fill="#ffffff" opacity="0.95" />
      <circle cx="44" cy="21" r="1.6" fill="#fef9c3" opacity="0.9" />
    </svg>
  );
}

export default GoldNuggetSprite;
