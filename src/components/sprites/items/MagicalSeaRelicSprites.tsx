import React, { useId } from 'react';
import type { SvgSpriteProps } from '../types.ts';

function SparkleCluster({
  accent = '#fde68a',
  glow = '#67e8f9'
}: {
  accent?: string;
  glow?: string;
}) {
  return (
    <g className="pointer-events-none">
      <path
        d="M 11 10 L 12.6 14.4 L 17 16 L 12.6 17.6 L 11 22 L 9.4 17.6 L 5 16 L 9.4 14.4 Z"
        fill={glow}
        className="animate-witch-sparkle"
      />
      <path
        d="M 52 12 L 53.3 15.7 L 57 17 L 53.3 18.3 L 52 22 L 50.7 18.3 L 47 17 L 50.7 15.7 Z"
        fill={accent}
        className="animate-witch-sparkle"
        style={{ animationDelay: '0.8s' }}
      />
      <path
        d="M 50 47 L 51.1 50 L 54 51 L 51.1 52 L 50 55 L 48.9 52 L 46 51 L 48.9 50 Z"
        fill={glow}
        className="animate-witch-sparkle"
        style={{ animationDelay: '1.5s' }}
      />
    </g>
  );
}

/**
 * Enchanted Sea Crown — visibly magical aqua/gold tiara with animated arcane aura & sparkles.
 */
export function SeaCrownSprite({ className = 'w-full h-full', title }: SvgSpriteProps) {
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
        <radialGradient id={`crownAura_${uid}`} cx="50%" cy="54%" r="50%">
          <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.65" />
          <stop offset="55%" stopColor="#a855f7" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`crownGold_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="50%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="34" r="29" fill={`url(#crownAura_${uid})`} />
      <path
        d="M 12 46 L 10 22 L 22 33 L 32 14 L 42 33 L 54 22 L 52 46 Q 32 52 12 46 Z"
        fill={`url(#crownGold_${uid})`}
        stroke="#451a03"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path d="M 14 44 Q 32 49 50 44" fill="none" stroke="#fef9c3" strokeWidth="1.6" opacity="0.85" />
      <circle cx="32" cy="36" r="5" fill="#22d3ee" stroke="#083344" strokeWidth="1.6" />
      <circle cx="30.5" cy="34.5" r="1.6" fill="#ecfeff" />
      <circle cx="20" cy="39" r="3.2" fill="#c084fc" stroke="#3b0764" strokeWidth="1.4" />
      <circle cx="44" cy="39" r="3.2" fill="#c084fc" stroke="#3b0764" strokeWidth="1.4" />
      <circle cx="32" cy="14" r="3.2" fill="#67e8f9" stroke="#083344" strokeWidth="1.3" />
      <SparkleCluster accent="#fef08a" glow="#67e8f9" />
    </svg>
  );
}

/**
 * Arcane Trident — glowing sea-lightning trident humming with cyan runes & sparkles.
 */
export function EnchantedTridentSprite({ className = 'w-full h-full', title }: SvgSpriteProps) {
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
        <radialGradient id={`tridentAura_${uid}`} cx="50%" cy="46%" r="52%">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.68" />
          <stop offset="55%" stopColor="#2dd4bf" stopOpacity="0.26" />
          <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`tridentGold_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#cffafe" />
          <stop offset="45%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="31" r="29" fill={`url(#tridentAura_${uid})`} />
      <g transform="rotate(30 32 32)">
        <line x1="32" y1="16" x2="32" y2="57" stroke="#78350f" strokeWidth="4.4" strokeLinecap="round" />
        <line x1="32" y1="16" x2="32" y2="57" stroke="#fbbf24" strokeWidth="2.2" strokeLinecap="round" />
        <path
          d="M 20 14 L 20 26 Q 20 32 32 32 Q 44 32 44 26 L 44 14"
          fill="none"
          stroke={`url(#tridentGold_${uid})`}
          strokeWidth="4"
          strokeLinecap="round"
        />
        <polygon points="32,5 28.5,16 35.5,16" fill="#67e8f9" stroke="#083344" strokeWidth="1.5" />
        <polygon points="20,9 17,17 23,17" fill="#a5f3fc" stroke="#083344" strokeWidth="1.3" />
        <polygon points="44,9 41,17 47,17" fill="#a5f3fc" stroke="#083344" strokeWidth="1.3" />
        <circle cx="32" cy="32" r="3.6" fill="#a855f7" stroke="#fef08a" strokeWidth="1.3" />
      </g>
      <SparkleCluster accent="#a5f3fc" glow="#e879f9" />
    </svg>
  );
}

/**
 * Tidecaller Orb — swirling bioluminescent abyssal pearl orb wrapped in golden filigree & stars.
 */
export function TidecallerOrbSprite({ className = 'w-full h-full', title }: SvgSpriteProps) {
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
        <radialGradient id={`orbAura_${uid}`} cx="50%" cy="50%" r="52%">
          <stop offset="0%" stopColor="#c084fc" stopOpacity="0.72" />
          <stop offset="55%" stopColor="#22d3ee" stopOpacity="0.30" />
          <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`orbCore_${uid}`} cx="36%" cy="34%" r="65%">
          <stop offset="0%" stopColor="#ecfeff" />
          <stop offset="35%" stopColor="#67e8f9" />
          <stop offset="72%" stopColor="#9333ea" />
          <stop offset="100%" stopColor="#3b0764" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="30" fill={`url(#orbAura_${uid})`} />
      <ellipse
        cx="32"
        cy="32"
        rx="24"
        ry="10"
        transform="rotate(-22 32 32)"
        fill="none"
        stroke="#fde047"
        strokeWidth="2.2"
        opacity="0.9"
      />
      <circle cx="32" cy="32" r="17" fill={`url(#orbCore_${uid})`} stroke="#2e1065" strokeWidth="2.4" />
      <path d="M 21 31 Q 28 24 36 30 T 44 27" fill="none" stroke="#e0f2fe" strokeWidth="1.8" opacity="0.78" />
      <circle cx="26" cy="25" r="3.4" fill="#ffffff" opacity="0.85" />
      <SparkleCluster accent="#fde68a" glow="#c084fc" />
    </svg>
  );
}
