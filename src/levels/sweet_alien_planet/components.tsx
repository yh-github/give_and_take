import React from 'react';
import { ALIEN_SPRITE_CONFIGS } from './data.ts';

export function CampIcon() {
  return (
    <span className="inline-flex items-center justify-center text-2xl leading-none select-none">
      🧁
    </span>
  );
}

export interface SweetAlienSpriteProps {
  entityId: string;
  emoji?: string;
  isGoal?: boolean;
  isDefeated?: boolean;
}

/**
 * Renders a static, generously sized alien sprite with no bobbing or movement animation
 * so the hand-drawn artwork is the star of this first pass.
 */
export function SweetAlienSprite({
  entityId,
  emoji,
  isGoal = false,
  isDefeated = false
}: SweetAlienSpriteProps) {
  const cfg = ALIEN_SPRITE_CONFIGS[entityId];
  if (!cfg) {
    return <span className="text-4xl leading-none">{emoji ?? '👽'}</span>;
  }

  return (
    <div
      data-testid={`sweet-alien-sprite-${entityId}`}
      className="relative flex items-center justify-center select-none pointer-events-none"
      style={{
        width: `${cfg.widthPx}px`,
        height: `${cfg.heightPx}px`
      }}
    >
      {/* Subtle ground shadow for land aliens; water_alien sits inside a translucent water overlay */}
      {entityId !== 'water_alien' && (
        <div
          aria-hidden="true"
          className="absolute -bottom-[2px] left-1/2 -translate-x-1/2 w-[62%] h-[12px] rounded-full"
          style={{
            background: 'radial-gradient(ellipse at center, rgba(88, 28, 135, 0.28) 0%, transparent 75%)'
          }}
        />
      )}

      {isGoal && !isDefeated && (
        <div
          aria-hidden="true"
          className="absolute inset-[-10px] rounded-full pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at center, rgba(255, 255, 255, 0.42) 0%, rgba(244, 114, 182, 0.16) 52%, transparent 75%)'
          }}
        />
      )}

      <img
        src={cfg.spriteSrc}
        alt={cfg.alt}
        draggable={false}
        decoding="async"
        className="w-full h-full object-contain drop-shadow-[0_6px_12px_rgba(76,29,149,0.22)] select-none pointer-events-none"
      />
    </div>
  );
}

/**
 * Tileable 240x240 overhead SVG pattern of rainbow candy hills & topographic contour rings.
 * Rendered via CSS `background-repeat: repeat` so it never stretches at any aspect ratio
 * and keeps a top-down / overhead view with no sky.
 */
const RAINBOW_HILLS_TILE_SVG = encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#fde68a"/>
      <stop offset="28%" stop-color="#fbcfe8"/>
      <stop offset="56%" stop-color="#ddd6fe"/>
      <stop offset="82%" stop-color="#bae6fd"/>
      <stop offset="100%" stop-color="#bbf7d0"/>
    </linearGradient>
    <radialGradient id="h1" cx="45%" cy="40%" r="55%">
      <stop offset="0%" stop-color="#fecaca"/>
      <stop offset="50%" stop-color="#fbcfe8"/>
      <stop offset="100%" stop-color="#f9a8d4" stop-opacity="0.0"/>
    </radialGradient>
    <radialGradient id="h2" cx="50%" cy="45%" r="55%">
      <stop offset="0%" stop-color="#fef08a"/>
      <stop offset="52%" stop-color="#bbf7d0"/>
      <stop offset="100%" stop-color="#86efac" stop-opacity="0.0"/>
    </radialGradient>
    <radialGradient id="h3" cx="50%" cy="45%" r="55%">
      <stop offset="0%" stop-color="#c4b5fd"/>
      <stop offset="55%" stop-color="#bae6fd"/>
      <stop offset="100%" stop-color="#7dd3fc" stop-opacity="0.0"/>
    </radialGradient>
  </defs>
  <rect width="240" height="240" fill="url(#bg)"/>
  <!-- Soft overhead rainbow hill mounds (wrapped across tile edges) -->
  <circle cx="58" cy="64" r="68" fill="url(#h1)"/>
  <circle cx="182" cy="58" r="64" fill="url(#h2)"/>
  <circle cx="122" cy="182" r="76" fill="url(#h3)"/>
  <circle cx="0" cy="182" r="46" fill="url(#h2)"/>
  <circle cx="240" cy="182" r="46" fill="url(#h2)"/>
  <!-- Gentle top-down contour bands suggesting rolling candy hills -->
  <g fill="none" stroke-width="4" opacity="0.34">
    <ellipse cx="58" cy="64" rx="46" ry="38" stroke="#f472b6"/>
    <ellipse cx="58" cy="64" rx="28" ry="22" stroke="#fb923c"/>
    <ellipse cx="58" cy="64" rx="12" ry="9" stroke="#facc15"/>
    <ellipse cx="182" cy="58" rx="44" ry="34" stroke="#34d399"/>
    <ellipse cx="182" cy="58" rx="26" ry="20" stroke="#38bdf8"/>
    <ellipse cx="182" cy="58" rx="11" ry="8" stroke="#a78bfa"/>
    <ellipse cx="122" cy="182" rx="54" ry="40" stroke="#a78bfa"/>
    <ellipse cx="122" cy="182" rx="34" ry="25" stroke="#f472b6"/>
    <ellipse cx="122" cy="182" rx="16" ry="12" stroke="#fde047"/>
  </g>
  <!-- Subtle rainbow sprinkles -->
  <g opacity="0.55">
    <rect x="114" y="34" width="10" height="4" rx="2" fill="#f43f5e" transform="rotate(24 114 34)"/>
    <rect x="20" y="132" width="10" height="4" rx="2" fill="#f59e0b" transform="rotate(-18 20 132)"/>
    <rect x="212" y="138" width="10" height="4" rx="2" fill="#8b5cf6" transform="rotate(32 212 138)"/>
    <rect x="86" y="118" width="9" height="4" rx="2" fill="#06b6d4" transform="rotate(-26 86 118)"/>
    <rect x="164" y="124" width="9" height="4" rx="2" fill="#10b981" transform="rotate(14 164 124)"/>
    <rect x="36" y="216" width="10" height="4" rx="2" fill="#ec4899" transform="rotate(-12 36 216)"/>
    <rect x="196" y="212" width="10" height="4" rx="2" fill="#eab308" transform="rotate(22 196 212)"/>
  </g>
</svg>
`);

/**
 * Overhead, non-stretched repeating rainbow hilly candy-land background (TBD).
 * Also places an aspect-locked sweet berry-aqua pond under `water_alien`.
 */
export function SweetAlienPlanetBackground() {
  return (
    <div
      data-testid="sweet-alien-planet-bg"
      className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none select-none"
      style={{
        backgroundImage: `url("data:image/svg+xml,${RAINBOW_HILLS_TILE_SVG}")`,
        backgroundRepeat: 'repeat',
        backgroundSize: '240px 240px',
        backgroundPosition: '0 0'
      }}
    >
      {/* Overhead sweet berry-aqua pond centered under water_alien (x=22%, y=69%) */}
      <div
        aria-hidden="true"
        className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          left: '22%',
          top: '69%',
          width: '210px',
          height: '132px',
          background:
            'radial-gradient(ellipse at 50% 48%, #a5f3fc 0%, #38bdf8 58%, #0284c7 88%, rgba(251, 207, 232, 0.78) 100%)',
          border: '6px solid rgba(255, 241, 242, 0.65)',
          boxShadow:
            'inset 0 6px 18px rgba(12, 74, 110, 0.28), 0 4px 16px rgba(14, 165, 233, 0.22)'
        }}
      >
        <div
          className="absolute left-1/2 top-[44%] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            width: '72%',
            height: '58%',
            border: '2px solid rgba(255, 255, 255, 0.4)'
          }}
        />
      </div>

      {/* Subtle placeholder tag */}
      <div className="absolute bottom-2 right-3 text-[11px] font-sans font-semibold text-purple-900/50">
        Rainbow Hills BG (TBD)
      </div>
    </div>
  );
}
