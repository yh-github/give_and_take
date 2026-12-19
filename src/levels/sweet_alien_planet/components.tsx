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
      {/* Subtle ground/water shadow so each alien sits naturally in the candy landscape */}
      {entityId === 'water_alien' ? (
        <div
          aria-hidden="true"
          className="absolute bottom-[6%] left-1/2 -translate-x-1/2 w-[88%] h-[16%] rounded-full"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(165, 243, 252, 0.55) 0%, rgba(56, 189, 248, 0.25) 55%, transparent 78%)',
            border: '2px solid rgba(255, 255, 255, 0.45)'
          }}
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute -bottom-[2px] left-1/2 -translate-x-1/2 w-[62%] h-[12px] rounded-full"
          style={{
            background: 'radial-gradient(ellipse at center, rgba(88, 28, 135, 0.24) 0%, transparent 75%)'
          }}
        />
      )}

      {isGoal && !isDefeated && (
        <div
          aria-hidden="true"
          className="absolute inset-[-10px] rounded-full pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at center, rgba(255, 255, 255, 0.35) 0%, rgba(244, 114, 182, 0.14) 52%, transparent 75%)'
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
 * Placeholder wacky candy-land backdrop (art TBD).
 * Uses soft pastel skies, cotton-candy clouds, frosted hills, lollipops,
 * and a sweet berry-aqua pond in the lower-left for `water_alien`.
 */
export function SweetAlienPlanetBackground() {
  return (
    <div
      data-testid="sweet-alien-planet-bg"
      className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none select-none"
    >
      <svg
        viewBox="0 0 1000 620"
        preserveAspectRatio="none"
        className="w-full h-full block"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="sap-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#c4b5fd" />
            <stop offset="38%" stopColor="#fbcfe8" />
            <stop offset="72%" stopColor="#fde68a" />
            <stop offset="100%" stopColor="#fed7aa" />
          </linearGradient>

          <linearGradient id="sap-hill-far" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f9a8d4" />
            <stop offset="100%" stopColor="#f472b6" />
          </linearGradient>

          <linearGradient id="sap-hill-mid" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="100%" stopColor="#f9a8d4" />
          </linearGradient>

          <linearGradient id="sap-ground" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#bbf7d0" />
            <stop offset="45%" stopColor="#86efac" />
            <stop offset="100%" stopColor="#6ee7b7" />
          </linearGradient>

          <radialGradient id="sap-pond" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="#a5f3fc" />
            <stop offset="65%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#0284c7" />
          </radialGradient>

          <linearGradient id="sap-swirl-pink" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f472b6" />
            <stop offset="50%" stopColor="#fff1f2" />
            <stop offset="100%" stopColor="#ec4899" />
          </linearGradient>

          <linearGradient id="sap-swirl-mint" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#67e8f9" />
            <stop offset="50%" stopColor="#ecfeff" />
            <stop offset="100%" stopColor="#2dd4bf" />
          </linearGradient>
        </defs>

        {/* Cotton-candy sky */}
        <rect x="0" y="0" width="1000" height="620" fill="url(#sap-sky)" />

        {/* Distant candy planets in the sky */}
        <circle cx="145" cy="95" r="34" fill="#fde047" opacity="0.65" />
        <ellipse
          cx="145"
          cy="95"
          rx="54"
          ry="11"
          fill="none"
          stroke="#f9a8d4"
          strokeWidth="5"
          transform="rotate(-14 145 95)"
          opacity="0.7"
        />
        <circle cx="885" cy="78" r="22" fill="#a78bfa" opacity="0.55" />

        {/* Soft twinkling sugar stars */}
        <g fill="#ffffff" opacity="0.85">
          <circle cx="75" cy="52" r="3" />
          <circle cx="290" cy="44" r="2.5" />
          <circle cx="445" cy="74" r="3" />
          <circle cx="620" cy="48" r="2.8" />
          <circle cx="760" cy="64" r="3.2" />
          <circle cx="940" cy="112" r="2.5" />
        </g>

        {/* Fluffy cotton-candy clouds */}
        <g fill="#fff1f2" opacity="0.78">
          <ellipse cx="320" cy="105" rx="52" ry="18" />
          <circle cx="292" cy="96" r="18" />
          <circle cx="324" cy="86" r="23" />
          <circle cx="354" cy="98" r="16" />

          <ellipse cx="670" cy="98" rx="60" ry="20" />
          <circle cx="635" cy="90" r="19" />
          <circle cx="672" cy="78" r="26" />
          <circle cx="706" cy="90" r="18" />
        </g>

        {/* Far strawberry-frosting hills */}
        <path
          d="M0 300 Q150 205 320 265 T660 245 T1000 280 L1000 620 L0 620 Z"
          fill="url(#sap-hill-far)"
          opacity="0.75"
        />

        {/* Mid lemon-berry hills */}
        <path
          d="M0 355 Q210 285 410 330 T830 305 T1000 340 L1000 620 L0 620 Z"
          fill="url(#sap-hill-mid)"
          opacity="0.75"
        />

        {/* Foreground mint-candy meadow */}
        <path
          d="M0 395 Q250 355 520 385 T1000 365 L1000 620 L0 620 Z"
          fill="url(#sap-ground)"
        />

        {/* Frosted winding candy path */}
        <path
          d="M500 570 C485 495 390 470 430 410 C455 372 520 350 560 360 C650 382 760 410 820 395"
          fill="none"
          stroke="#fff7ed"
          strokeWidth="34"
          strokeLinecap="round"
          opacity="0.65"
        />

        {/* Playful placeholder lollipop trees */}
        <g>
          <rect x="64" y="255" width="9" height="115" rx="4" fill="#fde68a" stroke="#f59e0b" strokeWidth="1.5" />
          <circle cx="68.5" cy="245" r="32" fill="url(#sap-swirl-pink)" stroke="#ffffff" strokeWidth="3" />
          <circle cx="68.5" cy="245" r="14" fill="none" stroke="#be185d" strokeWidth="3" opacity="0.45" />
        </g>

        <g>
          <rect x="336" y="282" width="7" height="82" rx="3" fill="#e9d5ff" stroke="#a855f7" strokeWidth="1.5" />
          <circle cx="339.5" cy="272" r="24" fill="url(#sap-swirl-mint)" stroke="#ffffff" strokeWidth="2.5" />
        </g>

        <g>
          <rect x="676" y="266" width="8" height="96" rx="4" fill="#fde68a" stroke="#f59e0b" strokeWidth="1.5" />
          <circle cx="680" cy="256" r="27" fill="url(#sap-swirl-pink)" stroke="#ffffff" strokeWidth="3" />
        </g>

        <g>
          <rect x="932" y="246" width="8" height="125" rx="4" fill="#e9d5ff" stroke="#a855f7" strokeWidth="1.5" />
          <circle cx="936" cy="236" r="30" fill="url(#sap-swirl-mint)" stroke="#ffffff" strokeWidth="3" />
        </g>

        {/* Sweet berry-aqua pond for water_alien (aligned around x=22%, y=69%) */}
        <g>
          <ellipse cx="220" cy="452" rx="142" ry="62" fill="#fbcfe8" opacity="0.7" />
          <ellipse cx="220" cy="452" rx="128" ry="52" fill="url(#sap-pond)" stroke="#e0f2fe" strokeWidth="5" />
          {/* Gentle shimmer rings */}
          <ellipse cx="205" cy="446" rx="68" ry="21" fill="none" stroke="#ffffff" strokeWidth="2.5" opacity="0.45" />
          <ellipse cx="242" cy="462" rx="42" ry="12" fill="none" stroke="#ffffff" strokeWidth="2" opacity="0.35" />
        </g>

        {/* Scattered candy sprinkles across the meadow */}
        <g opacity="0.75">
          <rect x="115" y="520" width="12" height="5" rx="2.5" fill="#f472b6" transform="rotate(18 115 520)" />
          <rect x="378" y="492" width="12" height="5" rx="2.5" fill="#a78bfa" transform="rotate(-24 378 492)" />
          <rect x="425" y="542" width="12" height="5" rx="2.5" fill="#facc15" transform="rotate(12 425 542)" />
          <rect x="645" y="518" width="12" height="5" rx="2.5" fill="#fb7185" transform="rotate(-15 645 518)" />
          <rect x="755" y="540" width="12" height="5" rx="2.5" fill="#38bdf8" transform="rotate(28 755 540)" />
          <rect x="868" y="498" width="12" height="5" rx="2.5" fill="#f472b6" transform="rotate(-32 868 498)" />
          <rect x="548" y="458" width="12" height="5" rx="2.5" fill="#fde047" transform="rotate(22 548 458)" />
        </g>

        {/* Subtle placeholder tag */}
        <text
          x="984"
          y="606"
          textAnchor="end"
          fontSize="12"
          fontFamily="sans-serif"
          fill="#6b21a8"
          opacity="0.45"
        >
          Candy Land BG (TBD)
        </text>
      </svg>
    </div>
  );
}
