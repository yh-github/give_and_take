import React, { memo } from 'react';
import { SpriteIcon, SvgEmbeddedSprite } from '../../components/sprites/SpriteIcon.tsx';
import {
  ENTITY_SHADOW,
  SeaWitchSVG,
  InteractiveKelpSVG,
  GiantClamSVG,
  InkCloudSVG,
  UnderwaterWaterOverlay,
  ShipwreckExteriorHullBreachSVG
} from '../sea_shared/components.tsx';
import type { SeaWitchSVGProps } from '../sea_shared/components.tsx';

export { InteractiveKelpSVG, GiantClamSVG, InkCloudSVG, UnderwaterWaterOverlay, ShipwreckExteriorHullBreachSVG };
export type { InteractiveKelpSVGProps, GiantClamSVGProps } from '../sea_shared/components.tsx';

/**
 * Sway pivot of a background kelp blade: the bottom-center (22.5, 100) of its two fronds in the 40x100
 * viewBox, expressed in its CSS box. Every blade box is width-fitted, so the art is centered vertically.
 */
const kelpBladePivot = (widthPx: string) => `56.25% calc(50% + ${Number.parseFloat(widthPx) * 1.25}px)`;

export const UnderwaterBackground = memo(() => (
  <div className="absolute inset-0 pointer-events-none z-0 overflow-hidden bg-[#050814]">
    {/* === 1. Above Water: Sunny Sky & Horizon (y: 0% - 10.4%) === */}
    <div className="absolute top-0 left-0 w-full h-[10.4%] bg-gradient-to-b from-sky-400 via-sky-200 to-cyan-100 z-10">
      <svg className="w-full h-full" viewBox="0 0 200 72" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="skySun" cx="82%" cy="30%" r="28%">
            <stop offset="0%" stopColor="#fef08a" stopOpacity="0.95" />
            <stop offset="45%" stopColor="#fde047" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#fde047" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="164" cy="20" r="30" fill="url(#skySun)" />
        <circle cx="164" cy="20" r="8.5" fill="#fef9c3" />
        <g fill="#ffffff" opacity="0.84">
          <path d="M 18 32 Q 22 22 32 24 Q 38 16 48 22 Q 56 22 58 30 Q 62 36 54 38 L 18 38 Q 12 36 18 32 Z" />
          <path d="M 105 24 Q 110 16 119 18 Q 125 12 134 17 Q 142 18 140 26 L 104 26 Z" opacity="0.72" />
        </g>
        {/* Distant horizon silhouettes resting cleanly along the sea horizon */}
        <path d="M 6 70 Q 24 58 46 70 Z" fill="#0e7490" opacity="0.38" />
        <path d="M 148 70 Q 170 60 194 70 Z" fill="#0e7490" opacity="0.32" />
      </svg>
    </div>

    {/* === 2. Slightly Isometric Ocean Surface Plane (y: 9.8% - 15.8%) === */}
    <div
      data-testid="isometric-sea-surface"
      className="absolute top-[9.8%] left-0 w-full h-[6.0%] z-15 overflow-hidden pointer-events-none"
      style={{
        background:
          'linear-gradient(180deg, #38bdf8 0%, #0ea5e9 46%, #0284c7 78%, #06b6d4 100%)'
      }}
    >
      {/* Horizon crisp highlight */}
      <div className="w-full h-[1.5px] bg-sky-100/75" />

      {/* Perspective depth-lane shimmer bands & foreshortened glints */}
      <svg className="w-full h-full" viewBox="0 0 200 60" preserveAspectRatio="none">
        {/* Far boat plane shimmer line (narrower/denser near horizon) */}
        <line x1="0" y1="15" x2="200" y2="15" stroke="#bae6fd" strokeWidth="0.9" strokeDasharray="10 14" opacity="0.55" />
        <ellipse cx="32" cy="12" rx="9" ry="1.1" fill="#e0f2fe" opacity="0.45" />
        <ellipse cx="96" cy="14" rx="11" ry="1.2" fill="#e0f2fe" opacity="0.4" />
        <ellipse cx="164" cy="11" rx="8" ry="1.0" fill="#e0f2fe" opacity="0.45" />

        {/* Mid plane shimmer (Raft anchor lane) */}
        <line x1="0" y1="30" x2="200" y2="30" stroke="#7dd3fc" strokeWidth="1.2" strokeDasharray="16 18" opacity="0.45" />
        <ellipse cx="52" cy="28" rx="14" ry="1.7" fill="#bae6fd" opacity="0.42" />
        <ellipse cx="136" cy="31" rx="16" ry="1.8" fill="#bae6fd" opacity="0.4" />

        {/* Foreground boat plane shimmer (wider near cutaway lip) */}
        <line x1="0" y1="45" x2="200" y2="45" stroke="#e0f2fe" strokeWidth="1.6" strokeDasharray="22 20" opacity="0.5" />
        <ellipse cx="26" cy="44" rx="18" ry="2.2" fill="#e0f2fe" opacity="0.48" />
        <ellipse cx="108" cy="46" rx="20" ry="2.3" fill="#e0f2fe" opacity="0.45" />
        <ellipse cx="176" cy="43" rx="15" ry="2.0" fill="#e0f2fe" opacity="0.45" />
      </svg>
    </div>

    {/* === 3. Multi-Zone Ocean Depth Gradient (y: 15.2% - 100%) === */}
    <div
      className="absolute top-[15.2%] left-0 w-full h-[84.8%] z-0"
      style={{
        background:
          'linear-gradient(180deg, #06b6d4 0%, #0284c7 17%, #0369a1 32%, #1d4ed8 47%, #1e3a8a 60%, #0f172a 72%, #070d20 84%, #030612 100%)',
      }}
    >
      {/* Sunlit Caustic Beams in Zone 1 */}
      <svg className="absolute top-0 left-0 w-full h-[45%]" viewBox="0 0 100 100" preserveAspectRatio="none">
        <defs>
          <linearGradient id="sunBeamGrad" x1="0%" y1="0%" x2="15%" y2="100%">
            <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.28" />
            <stop offset="55%" stopColor="#7dd3fc" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon points="8,0 26,0 42,100 14,100" fill="url(#sunBeamGrad)" />
        <polygon points="44,0 64,0 82,100 50,100" fill="url(#sunBeamGrad)" />
        <polygon points="76,0 92,0 104,100 84,100" fill="url(#sunBeamGrad)" />
      </svg>

      {/* Sculpted Reef Walls, Abyssal Cliffs & Swaying Kelp Forest Silhouettes (viewBox 100x300) */}
      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 300" preserveAspectRatio="none">
        <defs>
          <linearGradient id="shallowWallGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0e7490" />
            <stop offset="100%" stopColor="#155e75" />
          </linearGradient>
          <linearGradient id="twilightWallGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#1e3a8a" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
          <linearGradient id="abyssWallGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#3b4961" />
            <stop offset="48%" stopColor="#273245" />
            <stop offset="100%" stopColor="#161d2b" />
          </linearGradient>
          <linearGradient id="abyssLedgeTop" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#64748b" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>
          <linearGradient id="abyssRimHaze" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#020617" stopOpacity="0" />
            <stop offset="50%" stopColor="#020617" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#020617" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Zone 1 Shallow Coral Shelves */}
        <path
          d="M 0 18 Q 16 22 14 34 Q 12 44 20 52 Q 16 62 8 68 L 0 75 Z"
          fill="url(#shallowWallGrad)"
          opacity="0.65"
        />
        <path
          d="M 100 20 Q 84 26 86 38 Q 88 48 80 56 Q 85 65 94 72 L 100 78 Z"
          fill="url(#shallowWallGrad)"
          opacity="0.65"
        />

        {/* Zone 2 Twilight Reef Ledges */}
        <path
          d="M 0 95 Q 15 104 18 118 Q 14 132 19 148 Q 12 162 24 180 Q 28 190 20 205 L 0 212 Z"
          fill="url(#twilightWallGrad)"
          opacity="0.82"
        />
        <path
          d="M 100 98 Q 85 108 82 122 Q 86 136 80 152 Q 88 166 76 180 Q 72 190 80 205 L 100 212 Z"
          fill="url(#twilightWallGrad)"
          opacity="0.82"
        />

        {/* Natural Abyssal Trench Dropoff Haze */}
        <rect x="0" y="160" width="100" height="28" fill="url(#abyssRimHaze)" />

        {/* Zone 3 Expanded Abyssal Chasm Cliffs Framing Left & Right Walls with Distinct Rocky Ledges */}
        <path
          d="M 0 162 L 26 168 L 32 180 L 18 192 L 34 214 L 22 232 L 35 248 L 24 274 L 18 300 L 0 300 Z"
          fill="url(#abyssWallGrad)"
          opacity="0.96"
        />
        {/* Left cliff strata cracks & illuminated slate rim */}
        <path
          d="M 26 168 L 32 180 L 18 192 L 34 214 L 22 232 L 35 248 L 24 274"
          fill="none"
          stroke="#94a3b8"
          strokeWidth="0.9"
          opacity="0.45"
        />
        <path d="M 4 176 Q 16 172 28 180 Q 16 184 4 182 Z" fill="url(#abyssLedgeTop)" opacity="0.9" />
        <path d="M 6 210 Q 20 205 33 213 Q 18 219 6 218 Z" fill="url(#abyssLedgeTop)" opacity="0.9" />
        <path d="M 8 245 Q 24 240 34 248 Q 22 254 8 252 Z" fill="url(#abyssLedgeTop)" opacity="0.85" />
        <path d="M 10 198 L 16 206 M 8 228 L 19 235 M 11 262 L 21 268" stroke="#0f172a" strokeWidth="1.1" opacity="0.7" />

        {/* Right Trench Cliff Wall with Rocky Ledges & Galleon Anchor Wall */}
        <path
          d="M 100 158 L 72 166 L 66 178 L 82 194 L 65 212 L 76 232 L 62 252 L 68 278 L 76 300 L 100 300 Z"
          fill="url(#abyssWallGrad)"
          opacity="0.96"
        />
        <path
          d="M 72 166 L 66 178 L 82 194 L 65 212 L 76 232 L 62 252 L 68 278"
          fill="none"
          stroke="#94a3b8"
          strokeWidth="0.9"
          opacity="0.45"
        />
        <path d="M 100 174 Q 82 168 68 176 Q 80 182 100 181 Z" fill="url(#abyssLedgeTop)" opacity="0.9" />
        <path d="M 100 207 Q 80 202 66 211 Q 80 218 100 216 Z" fill="url(#abyssLedgeTop)" opacity="0.9" />
        <path d="M 100 248 Q 78 242 63 251 Q 78 258 100 256 Z" fill="url(#abyssLedgeTop)" opacity="0.85" />
        <path d="M 88 188 L 79 197 M 90 222 L 78 230 M 86 264 L 74 272" stroke="#0f172a" strokeWidth="1.1" opacity="0.7" />

        {/* Center-Mid Submerged Outcrop Shelf */}
        <path
          d="M 41 196 Q 52 189 63 196 L 59 208 Q 52 213 44 208 Z"
          fill="url(#abyssWallGrad)"
          opacity="0.88"
        />
        <path
          d="M 42 196 Q 52 191 62 196 Q 52 200 42 196 Z"
          fill="url(#abyssLedgeTop)"
          opacity="0.85"
        />

        {/* Swaying Algae & Seaweed Ribbons Along Reef Shelves */}
        <g fill="none" strokeLinecap="round" opacity="0.62">
          <path d="M 4 74 Q 7 58 3 44 Q 6 32 4 22" stroke="#10b981" strokeWidth="1.6" />
          <path d="M 8 76 Q 11 63 8 51 Q 10 40 9 30" stroke="#059669" strokeWidth="1.2" />
          <path d="M 96 76 Q 92 60 96 46 Q 93 34 95 24" stroke="#14b8a6" strokeWidth="1.6" />
          <path d="M 5 170 Q 9 148 5 128 Q 9 112 6 96" stroke="#0d9488" strokeWidth="1.7" />
          <path d="M 95 172 Q 91 150 95 130 Q 91 114 94 100" stroke="#0f766e" strokeWidth="1.7" />
          <path d="M 6 286 Q 9 266 5 248 Q 8 232 6 218" stroke="#1e293b" strokeWidth="1.8" />
          <path d="M 94 286 Q 90 266 95 246 Q 91 232 94 218" stroke="#1e293b" strokeWidth="1.8" />
        </g>
      </svg>

      {/* Lush Foreground Kelp Blades & Coral Fans (HTML-proportioned SVGs so they never stretch vertically) */}
      {[
        { left: '3%', top: '12%', w: '36px', h: '96px', fill: '#059669', delay: '0s' },
        { left: '91%', top: '16%', w: '34px', h: '90px', fill: '#0d9488', delay: '1.2s' },
        { left: '4%', top: '34%', w: '38px', h: '105px', fill: '#047857', delay: '0.6s' },
        { left: '90%', top: '42%', w: '36px', h: '102px', fill: '#0f766e', delay: '1.8s' },
        { left: '4%', top: '60%', w: '34px', h: '88px', fill: '#115e59', delay: '0.9s' },
        { left: '91%', top: '62%', w: '34px', h: '88px', fill: '#134e4a', delay: '2.1s' },
      ].map((k, idx) => (
        <div
          key={`kelp-bg-${idx}`}
          className="absolute pointer-events-none opacity-65 overflow-hidden"
          style={{ left: k.left, top: k.top, width: k.w, height: k.h }}
        >
          {/* The whole `<svg>` box sways (not a `<g>` inside it), so the loop runs on the compositor */}
          <div
            className="w-full h-full animate-kelp-sway"
            style={{ animationDelay: k.delay, transformOrigin: kelpBladePivot(k.w) }}
          >
            <svg viewBox="0 0 40 100" className="block w-full h-full overflow-visible">
              <path
                d="M 18 100 Q 10 76 18 54 Q 26 34 15 10 Q 22 24 26 44 Q 20 68 23 100 Z"
                fill={k.fill}
              />
              <path
                d="M 24 100 Q 32 80 26 60 Q 20 42 30 22 Q 25 46 31 66 Q 28 84 28 100 Z"
                fill={k.fill}
                opacity="0.75"
              />
            </svg>
          </div>
        </div>
      ))}

      {/* True-Circle Rising Ambient Bubbles */}
      {[12, 24, 38, 52, 67, 81, 90].map((leftPct, i) => (
        <div
          key={`amb-bub-${i}`}
          className="absolute rounded-full border border-cyan-200/40 bg-white/15 animate-bubble"
          style={{
            left: `${leftPct}%`,
            bottom: `${6 + (i * 11) % 70}%`,
            width: `${6 + (i % 3) * 4}px`,
            height: `${6 + (i % 3) * 4}px`,
            animationDelay: `${i * 1.4}s`,
            animationDuration: `${11 + (i % 4) * 3}s`,
          }}
        />
      ))}

      {/* Bioluminescent Deep-Sea Specks in Zone 2 & Zone 3 */}
      {[18, 34, 48, 63, 79, 29, 71].map((leftPct, i) => (
        <div
          key={`bio-${i}`}
          className="absolute rounded-full bg-cyan-300/30 animate-pulse"
          style={{
            left: `${leftPct}%`,
            top: `${55 + (i * 6) % 38}%`,
            width: '4px',
            height: '4px',
            boxShadow: '0 0 8px rgba(34,211,238,0.6)',
            animationDelay: `${i * 0.7}s`,
          }}
        />
      ))}
    </div>

    {/* === 4. Warm Sandy Ocean Floor, Ripples, Stones & Seabed Life (y: 82% - 100%) === */}
    <svg className="absolute bottom-0 left-0 w-full h-[18%] z-10" viewBox="0 0 200 100" preserveAspectRatio="none">
      <defs>
        <linearGradient id="deepSandBack" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#5b4e3b" />
          <stop offset="100%" stopColor="#3c3326" />
        </linearGradient>
        <linearGradient id="deepSandMid" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#726249" />
          <stop offset="50%" stopColor="#4e4231" />
          <stop offset="100%" stopColor="#332b20" />
        </linearGradient>
        <linearGradient id="deepSandFront" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#897658" />
          <stop offset="48%" stopColor="#63553f" />
          <stop offset="100%" stopColor="#3d3427" />
        </linearGradient>
      </defs>

      {/* Back sandy floor horizon clearly marking where blue water meets ocean bottom */}
      <path
        d="M -10 22 Q 35 12 84 20 Q 132 28 176 16 Q 194 12 210 18 L 210 100 L -10 100 Z"
        fill="url(#deepSandBack)"
      />
      <path
        d="M -6 22 Q 35 12 84 20 Q 132 28 176 16 Q 194 12 206 18"
        fill="none"
        stroke="#a89472"
        strokeWidth="1.1"
        opacity="0.45"
      />

      {/* Mid sandy dunes */}
      <path
        d="M -10 44 Q 32 30 78 40 Q 124 48 164 34 Q 188 26 210 38 L 210 100 L -10 100 Z"
        fill="url(#deepSandMid)"
      />

      {/* Weathered seafloor stone ledges, seagrass clumps & coral fans rooted on back dunes */}
      <g opacity="0.88">
        <ellipse cx="30" cy="41" rx="8" ry="2.8" fill="#4b4338" stroke="#645948" strokeWidth="0.6" />
        <ellipse cx="98" cy="45" rx="7" ry="2.4" fill="#4b4338" stroke="#645948" strokeWidth="0.6" />
        {/* Low seabed seagrass tufts */}
        <path d="M 14 43 Q 11 32 15 24 Q 17 34 17 43 Z" fill="#0d9488" opacity="0.85" />
        <path d="M 17 43 Q 20 33 23 26 Q 21 36 20 43 Z" fill="#0f766e" opacity="0.8" />
        <path d="M 88 47 Q 85 37 89 30 Q 91 39 91 47 Z" fill="#0f766e" opacity="0.8" />
        {/* Small coral fan & seafloor star */}
        <path d="M 60 44 Q 56 36 53 31 M 60 44 L 60 29 M 60 44 Q 64 36 67 32" fill="none" stroke="#b45309" strokeWidth="1.3" strokeLinecap="round" opacity="0.85" />
        <circle cx="112" cy="52" r="1.8" fill="#e11d48" opacity="0.75" />
      </g>

      {/* Foreground seabed sand */}
      <path
        d="M -10 64 Q 38 52 84 60 Q 132 68 172 54 Q 194 48 210 56 L 210 100 L -10 100 Z"
        fill="url(#deepSandFront)"
      />

      {/* Soft sand-ripple curves & scattered pebbles */}
      <path
        d="M 10 52 Q 44 44 82 50 Q 118 56 154 46"
        fill="none"
        stroke="#a89472"
        strokeWidth="1"
        opacity="0.48"
        strokeLinecap="round"
      />
      <path
        d="M 16 74 Q 58 66 104 72 Q 146 78 186 66"
        fill="none"
        stroke="#968364"
        strokeWidth="1.1"
        opacity="0.52"
        strokeLinecap="round"
      />
      <path
        d="M 28 88 Q 74 82 122 87"
        fill="none"
        stroke="#a89472"
        strokeWidth="0.9"
        opacity="0.4"
        strokeLinecap="round"
      />

      {/* Scattered bottom-of-the-sea stones, pebbles & small buried shell */}
      <g opacity="0.85">
        <ellipse cx="22" cy="70" rx="3.4" ry="1.6" fill="#645948" />
        <ellipse cx="27" cy="72" rx="2.1" ry="1.1" fill="#4b4338" />
        <ellipse cx="64" cy="80" rx="4.2" ry="1.9" fill="#7c6e58" />
        <ellipse cx="70" cy="82" rx="2.4" ry="1.2" fill="#4b4338" />
        <ellipse cx="94" cy="69" rx="3.2" ry="1.5" fill="#645948" />
        <ellipse cx="108" cy="86" rx="3.8" ry="1.7" fill="#4b4338" />
        <path d="M 42 78 Q 45 73 48 78 Z" fill="#cbd5e1" opacity="0.55" />
      </g>
    </svg>
  </div>
));

export interface SeaWitchGrottoSVGProps {
  isTransformed: boolean;
  hasDeepTreasure: boolean;
  returnRelicId?: string | null;
  returnRelicEmoji?: string | null;
  emoji?: string | null;
  spriteSrc?: string | null;
  isCastingMagic?: boolean;
  carriesEntityShadow?: boolean;
}

export const SeaWitchGrottoSVG = ({
  isTransformed,
  hasDeepTreasure,
  returnRelicId = null,
  returnRelicEmoji = '🔮',
  emoji = '😈',
  spriteSrc = null,
  isCastingMagic = false,
  carriesEntityShadow = false
}: SeaWitchGrottoSVGProps) => (
  <SeaWitchSVG
    variant="underwater"
    isTransformed={isTransformed}
    hasDeepTreasure={hasDeepTreasure}
    returnRelicId={returnRelicId}
    returnRelicEmoji={returnRelicEmoji}
    emoji={emoji}
    spriteSrc={spriteSrc}
    isCastingMagic={isCastingMagic}
    carriesEntityShadow={carriesEntityShadow}
  />
);

export const SeaWitchGateSVG = SeaWitchGrottoSVG;

export interface GiantOctopusBreachSVGProps {
  isDefeated?: boolean;
  isAlerting?: boolean;
  isMurkyFar?: boolean;
  /** Draw the standard entity drop shadow (see `bodyCarriesShadow` in `GameEntity`). */
  carriesEntityShadow?: boolean;
}

/**
 * Enlarged Giant Octopus guardian blocking the exterior hull breach of the huge
 * cliff-wedged galleon at the bottom-right of Under the Sea. Its lower portion stays
 * tucked and clipped inside the hull breach so bobbing never shows through the keel.
 */
export const GiantOctopusBreachSVG = ({
  isDefeated = false,
  isAlerting = false,
  isMurkyFar = false,
  carriesEntityShadow = false
}: GiantOctopusBreachSVGProps) => (
  <div
    data-testid="giant-octopus"
    className="relative flex items-center justify-center pointer-events-none"
  >
    <div className="translate-x-[17%] -translate-y-[15%] pointer-events-none">
      <ShipwreckExteriorHullBreachSVG isOpen={isDefeated} carriesEntityShadow={carriesEntityShadow}>
        <div
          data-octopus-flee={isDefeated ? 'true' : undefined}
          className={`flex items-end justify-center relative ${
            isDefeated
              ? 'pointer-events-none animate-octopus-flee'
              : `pointer-events-auto cursor-pointer hover:scale-110 translate-y-[20%] transition-all duration-700 ease-in-out ${
                  isMurkyFar ? 'opacity-80 scale-95' : 'animate-bob'
                }`
          }`}
        >
          {isDefeated && (
            <div
              aria-hidden="true"
              className="absolute -right-6 -bottom-2 text-[14cqw] opacity-80 animate-ping pointer-events-none"
            >
              💨
            </div>
          )}
          <span
            role="img"
            aria-label="Giant Octopus"
            className={`text-[42cqw] leading-none drop-shadow-[0_6px_18px_rgba(225,29,72,0.85)] select-none ${
              isAlerting ? 'animate-troll-mad' : ''
            }`}
          >
            🐙
          </span>
        </div>
      </ShipwreckExteriorHullBreachSVG>
    </div>
  </div>
);

export interface SeabedSandMoundSVGProps {
  rewardId?: string | null;
  rewardEmoji?: string | null;
  rewardSpriteSrc?: string | null;
  isDefeated?: boolean;
  isMurkyFar?: boolean;
}

/**
 * Half-buried seabed sand mound mostly covering an optional sunken shortcut item
 * so only a small tilted corner peeks above the sand crest with no '?' or glowing marker.
 */
export const SeabedSandMoundSVG = ({
  rewardId = null,
  rewardEmoji = '🪙',
  rewardSpriteSrc = null,
  isDefeated = false,
  isMurkyFar = false
}: SeabedSandMoundSVGProps) => (
  <div data-testid="seabed-sand-mound" className="relative flex flex-col items-center justify-center">
    <svg viewBox="0 0 90 56" className="w-16 h-10 sm:w-20 sm:h-12 drop-shadow-[0_4px_10px_rgba(0,0,0,0.8)] overflow-visible">
      <ellipse cx="45" cy="48" rx="36" ry="7" fill="#2a2319" opacity="0.55" />
      {/* Back sand swell */}
      <path
        d="M 10 48 Q 28 30 46 31 Q 64 32 80 48 Z"
        fill="#524634"
      />

      {/* Buried salvage item tucked deep inside sand so only the top corner peeks out */}
      {!isDefeated && rewardEmoji && (
        <g transform="rotate(-22 46 35)" opacity={isMurkyFar ? 0.38 : 0.84}>
          <SvgEmbeddedSprite
            id={rewardId || 'doubloon'}
            spriteSrc={rewardSpriteSrc}
            emoji={rewardEmoji || '🪙'}
            x={46}
            y={35}
            size={21}
          />
        </g>
      )}

      {/* Foreground seabed sand crest overlapping lower ~65-70% of the buried item */}
      <path
        d="M 8 48 Q 24 31 46 33 Q 68 34 82 48 Q 46 54 8 48 Z"
        fill="#6f5f46"
        stroke="#8c7a5c"
        strokeWidth="1.5"
      />
      <path d="M 18 44 Q 44 37 70 44" fill="none" stroke="#a18d6c" strokeWidth="1" opacity="0.5" />
    </svg>
  </div>
);

export interface SunkenVaultSVGProps {
  reqEmojis?: string[];
  isDefeated?: boolean;
  isAlerting?: boolean;
  isMurkyFar?: boolean;
}

export const SunkenVaultSVG = ({
  reqEmojis = [],
  isDefeated = false,
  isAlerting = false,
  isMurkyFar = false
}: SunkenVaultSVGProps) => {
  const socketCount = Math.max(2, reqEmojis.length);
  const cxStart = 60 - ((socketCount - 1) * 26) / 2;

  return (
    <div
      data-testid="sunken-vault"
      className={`relative flex flex-col items-center justify-center ${isAlerting ? 'animate-troll-mad' : ''}`}
    >
      <svg viewBox="0 0 120 115" className="w-20 h-20 sm:w-24 sm:h-24 overflow-visible drop-shadow-[0_8px_14px_rgba(0,0,0,0.85)]">
        <defs>
          <radialGradient id="vaultAura" cx="50%" cy="55%" r="50%">
            <stop offset="0%" stopColor={isDefeated ? '#fde047' : '#f59e0b'} stopOpacity="0.65" />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="60" cy="62" r="54" fill="url(#vaultAura)" />

        {/* Seabed Silhouette */}
        <ellipse cx="60" cy="100" rx="48" ry="9" fill="#020617" opacity="0.65" />

        {/* Chest Base (Ironbound Wood & Gold Straps) */}
        <rect x="16" y="54" width="88" height="44" rx="7" fill="#451a03" stroke="#fbbf24" strokeWidth="2.8" />
        <rect x="28" y="54" width="10" height="44" fill="#d97706" opacity="0.85" />
        <rect x="82" y="54" width="10" height="44" fill="#d97706" opacity="0.85" />

        {isDefeated ? (
          <>
            {/* Open Lid & Glowing Crown Inside */}
            <path d="M 14 54 L 22 24 Q 60 12 98 24 L 106 54 Z" fill="#78350f" stroke="#fde047" strokeWidth="2.5" />
            <text x="60" y="50" textAnchor="middle" fontSize="30" className="drop-shadow-lg">
              👑
            </text>
          </>
        ) : (
          <>
            {/* Domed Sealed Vault Lid */}
            <path
              d="M 15 54 Q 15 24 60 24 Q 105 24 105 54 Z"
              fill="#78350f"
              stroke="#fbbf24"
              strokeWidth="2.8"
            />
            <path d="M 28 31 L 28 54 M 92 31 L 92 54" stroke="#f59e0b" strokeWidth="6" />
            {/* Glowing Center Lock */}
            <circle cx="60" cy="54" r="9" fill="#0f172a" stroke="#fde047" strokeWidth="2.5" />
            <text x="60" y="59" textAnchor="middle" fontSize="11">
              🔒
            </text>
          </>
        )}
      </svg>
    </div>
  );
};

export const BoatSVG = () => (
  <svg
    viewBox="0 0 110 92"
    className="w-20 h-18 sm:w-24 sm:h-20 animate-bob overflow-visible"
    style={{ filter: `${ENTITY_SHADOW} ${ENTITY_SHADOW}` }}
  >
    <rect x="51" y="10" width="4" height="50" fill="#78350f" rx="1.5" />
    <polygon points="55,10 70,14 55,19" fill="#ef4444" />
    <path d="M 56 16 Q 88 32 86 54 L 56 54 Z" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5" />
    <path d="M 49 20 Q 24 36 26 54 L 49 54 Z" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />
    {/* Clean Wooden Boat Hull (no baked-in water line) */}
    <path
      d="M 12 58 L 98 58 L 84 80 Q 55 86 26 80 Z"
      fill="#92400e"
      stroke="#451a03"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    <path d="M 16 63 L 94 63" stroke="#fcd34d" strokeWidth="2" opacity="0.82" />
    <path d="M 24 73 Q 55 78 86 73" stroke="#78350f" strokeWidth="1.5" fill="none" opacity="0.65" />
  </svg>
);

export interface BoatWakeEffectProps {
  isRight?: boolean;
  lane?: 'far' | 'near';
}

export const BoatWakeEffect = ({ isRight = false, lane = 'near' }: BoatWakeEffectProps) => (
  <div
    data-testid="boat-wake-effect"
    className={`relative w-28 sm:w-32 h-8 pointer-events-none ${
      lane === 'far' ? 'opacity-65' : 'opacity-90'
    } ${isRight ? 'scale-x-[-1]' : ''}`}
  >
    {/* Waterline hull contact ripple */}
    <svg viewBox="0 0 140 34" className="absolute inset-0 w-full h-full overflow-visible drop-shadow-xl">
      <ellipse cx="60" cy="17" rx="34" ry="6.5" fill="#0284c7" fillOpacity="0.28" stroke="#e0f2fe" strokeWidth="1.2" strokeOpacity="0.6" />
    </svg>
    {/* Trailing animated V-wake foam behind stern, pulsing around the hull's waterline center (60, 17) */}
    <svg
      viewBox="0 0 140 34"
      className="absolute inset-0 w-full h-full overflow-visible drop-shadow-xl animate-boat-wake"
      style={{ transformOrigin: `${(60 / 140) * 100}% 50%` }}
    >
      <path
        d="M 88 15 Q 112 9 136 5"
        fill="none"
        stroke="#e0f2fe"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeDasharray="10 5"
      />
      <path
        d="M 88 19 Q 114 25 138 29"
        fill="none"
        stroke="#bae6fd"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeDasharray="8 6"
      />
      <path
        d="M 90 17 L 130 17"
        fill="none"
        stroke="#ffffff"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeDasharray="6 6"
        opacity="0.75"
      />
    </svg>
  </div>
);

const RaftArt = () => (
  <svg viewBox="0 0 140 96" className="w-28 h-20 sm:w-32 sm:h-24 drop-shadow-xl overflow-visible">
    {/* Waterline underside shadow */}
    <ellipse cx="70" cy="81" rx="56" ry="8" fill="#0c4a6e" opacity="0.45" />

    {/* Skewed Isometric Log Base */}
    <g>
      <rect x="12" y="68" width="114" height="10" rx="5" fill="#78350f" stroke="#451a03" strokeWidth="1.8" />
      <rect x="16" y="61" width="110" height="10" rx="5" fill="#92400e" stroke="#451a03" strokeWidth="1.8" />
      <rect x="20" y="54" width="106" height="9.5" rx="4.5" fill="#b45309" stroke="#451a03" strokeWidth="1.8" />
      {/* Log end rings */}
      <circle cx="17" cy="73" r="4" fill="#d97706" stroke="#451a03" strokeWidth="1.2" />
      <circle cx="21" cy="66" r="4" fill="#f59e0b" stroke="#451a03" strokeWidth="1.2" />
      <circle cx="25" cy="59" r="3.6" fill="#fbbf24" stroke="#451a03" strokeWidth="1.2" />
      {/* Rope lashings holding logs together */}
      <rect x="34" y="53" width="4.5" height="26" rx="2" fill="#fcd34d" stroke="#78350f" strokeWidth="1.1" />
      <rect x="102" y="53" width="4.5" height="26" rx="2" fill="#fcd34d" stroke="#78350f" strokeWidth="1.1" />
    </g>

    {/* Wooden Oar resting on the front-left deck */}
    <line x1="22" y1="73" x2="62" y2="69" stroke="#d97706" strokeWidth="2.8" strokeLinecap="round" />
    <ellipse cx="66" cy="69" rx="7" ry="3" fill="#b45309" stroke="#451a03" strokeWidth="1.2" />

    {/* Cozy A-Frame Tent pitched on the right half of the Raft */}
    {/* Right side canvas wall */}
    <polygon points="82,16 122,53 108,58 72,58" fill="#f59e0b" stroke="#78350f" strokeWidth="1.8" strokeLinejoin="round" />
    {/* Roof awning stripe highlight */}
    <polygon points="82,16 101,53 88,56 78,22" fill="#fef3c7" opacity="0.82" />
    {/* Front A-frame gable */}
    <polygon points="82,16 66,57 98,57" fill="#fef3c7" stroke="#78350f" strokeWidth="2" strokeLinejoin="round" />
    {/* Terracotta ridge trim */}
    <line x1="82" y1="16" x2="122" y2="53" stroke="#9a3412" strokeWidth="2.4" strokeLinecap="round" />
    {/* Dark interior & warm lantern glow */}
    <polygon points="82,28 73,57 91,57" fill="#451a03" />
    <circle cx="82" cy="48" r="5" fill="#fde047" opacity="0.92" />
    <circle cx="82" cy="48" r="9" fill="#fef08a" opacity="0.35" />
    {/* Small triangular flag on tent peak */}
    <line x1="82" y1="8" x2="82" y2="17" stroke="#78350f" strokeWidth="2" strokeLinecap="round" />
    <polygon points="82,8 93,11.5 82,15" fill="#ef4444" />
  </svg>
);

/** White halo around the camp, the same `drop-shadow` the map puts around every other clickable camp. */
const CAMP_HALO = 'drop-shadow-[0_0_15px_rgba(255,255,255,0.8)]';

/**
 * The raft carries its own halo: a `filter` around the whole camp would force the bob and the waterline
 * ring to be redrawn on the main thread on every frame. The raft's halo belongs behind the translucent
 * ring while the raft itself sits in front of it, so a halo-only copy bobs in step at the back.
 */
export const RaftCampSVG = () => (
  <div data-testid="player-raft-camp" className="relative flex flex-col items-center justify-center">
    <svg width="0" height="0" className="absolute" aria-hidden="true">
      <filter id="raftCampHalo" x="-50%" y="-70%" width="200%" height="240%" colorInterpolationFilters="sRGB">
        <feGaussianBlur in="SourceAlpha" stdDeviation="15" result="blur" />
        <feFlood floodColor="#ffffff" floodOpacity="0.8" />
        <feComposite in2="blur" operator="in" />
      </filter>
    </svg>
    <div aria-hidden="true" className="absolute inset-0 -z-20 animate-bob pointer-events-none">
      <div style={{ filter: 'url(#raftCampHalo)' }}>
        <RaftArt />
      </div>
    </div>

    {/* Stationary waterline contact ring under raft */}
    <div className="w-28 sm:w-32 h-7 absolute -bottom-1 left-1/2 -translate-x-1/2 -z-10 pointer-events-none opacity-85">
      <svg
        viewBox="0 0 140 34"
        className={`w-full h-full overflow-visible animate-boat-wake ${CAMP_HALO}`}
        style={{ transformOrigin: '50% 55.8%' }}
      >
        <ellipse
          cx="70"
          cy="19"
          rx="60"
          ry="10"
          fill="#0369a1"
          fillOpacity="0.24"
          stroke="#e0f2fe"
          strokeWidth="1.5"
          strokeDasharray="9 5"
        />
      </svg>
    </div>

    {/* Gently bobbing Log Raft with Cozy Tent pitched on right deck (Hero stands cleanly on left deck) */}
    <div className="animate-bob">
      <RaftArt />
    </div>
  </div>
);

export const CampIcon = () => (
  <div className="-translate-y-4">
    <RaftCampSVG />
  </div>
);
