import React, { memo } from 'react';
import { SeaWitchSVG } from '../sea_shared/components.tsx';
import { ShipwreckCampIcon } from '../shipwreck/components.tsx';
import {
  AIR_POCKET_LEFT_WORLD,
  AIR_POCKET_POLYGON_V2,
  AIR_POCKET_RIGHT_WORLD,
  AIR_POCKET_Y_V2,
  SW2_CENTER,
  SW2_PNG_HEIGHT,
  SW2_PNG_WIDTH,
  SW2_TILT_DEG,
  SW2_WORLD_HEIGHT,
  SW2_WORLD_WIDTH,
  SHIPWRECK_V2_HULL_POLYGON,
  type ShipwreckV2Geometry
} from './geometry.ts';

export { ShipwreckCampIcon };

const uToLocal = (uPct: number) => (uPct / 100 - 0.5) * SW2_PNG_WIDTH;
const vToLocal = (vPct: number) => (vPct / 100 - 0.5) * SW2_PNG_HEIGHT;

const HULL_POINTS_WORLD = SHIPWRECK_V2_HULL_POLYGON.map((p) => `${p.x},${p.y}`).join(' ');
const AIR_POCKET_POINTS_WORLD = AIR_POCKET_POLYGON_V2.map((p) => `${p.x},${p.y}`).join(' ');

export interface ShipwreckV2BackgroundProps {
  geometry?: ShipwreckV2Geometry | null;
  isTransformed?: boolean;
}

/**
 * Multi-deck Ship Wreck v2 backdrop:
 * - Deep ocean trench & cliff propping up the tilted bow on the right
 * - Painterly upright Galleon Hull PNG rotated -22 deg as one rigid ship frame
 * - Dry Bow Air Pocket warm golden glow strictly above `AIR_POCKET_Y_V2`
 * - Procedural SVG bulkheads, decks, hatches, ladders & props 1:1 aligned with walls
 */
export const ShipwreckV2Background = memo(({
  geometry,
  isTransformed = true
}: ShipwreckV2BackgroundProps) => {
  const interiorWalls = geometry?.interiorWallsPct || [];
  const decorItems = geometry?.decorItemsPct || [];

  return (
    <div
      data-testid="shipwreck-v2-background"
      className="absolute inset-0 pointer-events-none z-0 overflow-hidden bg-[#020817]"
    >
      <svg
        className="absolute inset-0 w-full h-full"
        viewBox={`0 0 ${SW2_WORLD_WIDTH} ${SW2_WORLD_HEIGHT}`}
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="sw2OceanBg" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0c5472" />
            <stop offset="32%" stopColor="#0b3e63" />
            <stop offset="68%" stopColor="#09294c" />
            <stop offset="100%" stopColor="#071630" />
          </linearGradient>

          <linearGradient id="sw2SunBeam" x1="15%" y1="0%" x2="45%" y2="100%">
            <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.28" />
            <stop offset="55%" stopColor="#38bdf8" stopOpacity="0.09" />
            <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="sw2CliffGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#293548" />
            <stop offset="55%" stopColor="#162033" />
            <stop offset="100%" stopColor="#09101f" />
          </linearGradient>

          <linearGradient id="sw2SandGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#4b4233" />
            <stop offset="48%" stopColor="#312b22" />
            <stop offset="100%" stopColor="#141824" />
          </linearGradient>

          <radialGradient id="sw2DryAirGlow" cx="56%" cy="52%" r="60%">
            <stop offset="0%" stopColor="#fef3c7" stopOpacity="0.96" />
            <stop offset="45%" stopColor="#f59e0b" stopOpacity="0.58" />
            <stop offset="82%" stopColor="#92400e" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#451a03" stopOpacity="0.9" />
          </radialGradient>

          <clipPath id="sw2HullClip">
            <polygon points={HULL_POINTS_WORLD} />
          </clipPath>
        </defs>

        {/* 1. Open Deep Ocean Gradient & Sunlit Rays */}
        <rect x="0" y="0" width={SW2_WORLD_WIDTH} height={SW2_WORLD_HEIGHT} fill="url(#sw2OceanBg)" />
        <polygon points="18,0 76,0 132,330 56,330" fill="url(#sw2SunBeam)" />
        <polygon points="116,0 184,0 228,280 144,280" fill="url(#sw2SunBeam)" />

        {/* Distant Reef Ridge */}
        <path
          d={`M 0 285 Q 52 248 112 276 Q 170 296 226 228 L ${SW2_WORLD_WIDTH} 178 L ${SW2_WORLD_WIDTH} ${SW2_WORLD_HEIGHT} L 0 ${SW2_WORLD_HEIGHT} Z`}
          fill="#0a203b"
          opacity="0.75"
        />

        {/* 2. Steep Right Canyon Spire Supporting the Vertical Bow */}
        <path
          d={`M 176 ${SW2_WORLD_HEIGHT} L 184 316 L 194 252 L 204 198 L 214 148 L ${SW2_WORLD_WIDTH} 122 L ${SW2_WORLD_WIDTH} ${SW2_WORLD_HEIGHT} Z`}
          fill="url(#sw2CliffGrad)"
          stroke="#475569"
          strokeWidth="1.4"
        />

        {/* 3. Sandy Seabed Trench Under the Stern & Witch */}
        <path
          d={`M -4 374 Q 54 352 114 382 Q 168 402 228 380 L ${SW2_WORLD_WIDTH + 4} 390 L ${SW2_WORLD_WIDTH + 4} ${SW2_WORLD_HEIGHT + 4} L -4 ${SW2_WORLD_HEIGHT + 4} Z`}
          fill="url(#sw2SandGrad)"
        />

        {/* Exterior Barnacles & Seabed Reef Clusters near stern/keel */}
        <g opacity="0.88">
          <ellipse cx="42" cy="368" rx="9" ry="5" fill="#475569" stroke="#94a3b8" strokeWidth="0.9" />
          <path d="M 38 367 L 40 361 L 43 367 Z M 43 367 L 46 360 L 49 367 Z" fill="#cbd5e1" />
          <ellipse cx="182" cy="322" rx="10" ry="6" fill="#475569" stroke="#94a3b8" strokeWidth="0.9" />
          <path d="M 177 321 L 180 314 L 183 321 Z M 183 321 L 186 315 L 189 321 Z" fill="#e2e8f0" />
          <path d="M 148 395 Q 144 385 147 377 Q 150 385 151 395 Z" fill="#0d9488" />
          <path d="M 62 394 Q 58 384 61 376 Q 64 384 65 394 Z" fill="#14b8a6" />
        </g>

        {/* 4. Rotated Galleon Outer Hull PNG */}
        <g transform={`translate(${SW2_CENTER.x} ${SW2_CENTER.y}) rotate(${SW2_TILT_DEG})`}>
          <image
            href="./sprites/shipwreck_v2_hull.png"
            x={-SW2_PNG_WIDTH / 2}
            y={-SW2_PNG_HEIGHT / 2}
            width={SW2_PNG_WIDTH}
            height={SW2_PNG_HEIGHT}
            preserveAspectRatio="none"
            style={{
              imageRendering: 'auto',
              filter: 'drop-shadow(0 0 1.4px rgba(2, 8, 23, 0.72))'
            }}
          />
        </g>

        {/* 5. Dry Bow Air Pocket Warm Golden Glow (World-Space Horizontal Waterline) */}
        <g clipPath="url(#sw2HullClip)">
          <polygon points={AIR_POCKET_POINTS_WORLD} fill="url(#sw2DryAirGlow)" />
        </g>

        {/* 6. Procedural Interior Rooms, Bulkheads, Hatches & Props (Upright -> Rotated 1:1) */}
        <g transform={`translate(${SW2_CENTER.x} ${SW2_CENTER.y}) rotate(${SW2_TILT_DEG})`}>
          {/* Room Decor Layer (behind walls) */}
          {decorItems.map((d) => {
            const lx = uToLocal(d.uPct);
            const ly = vToLocal(d.vPct);
            if (d.kind === 'porthole') {
              return (
                <g key={d.id} opacity="0.72">
                  <circle cx={lx} cy={ly} r="4.2" fill="#075985" stroke="#92400e" strokeWidth="1.2" />
                  <circle cx={lx - 1.1} cy={ly - 1.1} r="1.2" fill="#bae6fd" opacity="0.6" />
                </g>
              );
            }
            if (d.kind === 'doorframe') {
              return (
                <g key={d.id}>
                  {/* Soft doorway passage threshold glow so open doors read clearly against solid walls */}
                  <rect x={lx - 4.2} y={ly - 9.2} width="8.4" height="18.4" rx="2" fill="#38bdf8" opacity="0.16" />
                  <line x1={lx} y1={ly - 8.5} x2={lx} y2={ly + 8.5} stroke="#7dd3fc" strokeWidth="1.5" strokeDasharray="2.5 2.5" opacity="0.65" />
                  {/* Top & bottom carved wooden lintel caps */}
                  <rect x={lx - 3.6} y={ly - 10.6} width="7.2" height="2.6" rx="0.8" fill="#d97706" stroke="#2a1205" strokeWidth="1" />
                  <rect x={lx - 3.6} y={ly + 8.0} width="7.2" height="2.6" rx="0.8" fill="#d97706" stroke="#2a1205" strokeWidth="1" />
                </g>
              );
            }
            if (d.kind === 'ladder') {
              return (
                <g key={d.id}>
                  {/* Subtle hatch opening glow + brass coaming caps */}
                  <rect x={lx - 9.5} y={ly - 4} width="19" height="8" rx="2" fill="#38bdf8" opacity="0.15" />
                  <rect x={lx - 11} y={ly - 3} width="2.6" height="6" rx="0.8" fill="#d97706" stroke="#2a1205" strokeWidth="1" />
                  <rect x={lx + 8.4} y={ly - 3} width="2.6" height="6" rx="0.8" fill="#d97706" stroke="#2a1205" strokeWidth="1" />
                  <line x1={lx - 4.4} y1={ly - 10} x2={lx - 4.4} y2={ly + 14} stroke="#92400e" strokeWidth="1.8" strokeLinecap="round" />
                  <line x1={lx + 4.4} y1={ly - 10} x2={lx + 4.4} y2={ly + 14} stroke="#92400e" strokeWidth="1.8" strokeLinecap="round" />
                  {[-6, -1, 4, 9].map((dy, rIdx) => (
                    <line
                      key={rIdx}
                      x1={lx - 4.4}
                      y1={ly + dy}
                      x2={lx + 4.4}
                      y2={ly + dy}
                      stroke="#fbbf24"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                    />
                  ))}
                </g>
              );
            }
            if (d.kind === 'barrel') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly}) rotate(${d.rot || 0})`} opacity="0.82">
                  <rect x="-4" y="-5" width="8" height="10" rx="2" fill="#5c2808" stroke="#92400e" strokeWidth="1" />
                  <line x1="-4" y1="-2" x2="4" y2="-2" stroke="#334155" strokeWidth="0.9" />
                  <line x1="-4" y1="2" x2="4" y2="2" stroke="#334155" strokeWidth="0.9" />
                </g>
              );
            }
            if (d.kind === 'crate') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly}) rotate(${d.rot || 0})`} opacity="0.8">
                  <rect x="-4.5" y="-4.5" width="9" height="9" rx="1" fill="#451a03" stroke="#92400e" strokeWidth="1" />
                  <line x1="-4" y1="-4" x2="4" y2="4" stroke="#78350f" strokeWidth="0.9" />
                </g>
              );
            }
            if (d.kind === 'cannon') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly})`} opacity="0.82">
                  <rect x="-6.5" y="-3" width="13" height="4.8" rx="1.6" fill="#334155" stroke="#64748b" strokeWidth="0.9" />
                  <circle cx="-2" cy="2.6" r="2.2" fill="#451a03" stroke="#92400e" strokeWidth="0.9" />
                </g>
              );
            }
            if (d.kind === 'chain') {
              return (
                <line
                  key={d.id}
                  x1={lx}
                  y1={ly}
                  x2={lx + 2}
                  y2={ly + 11}
                  stroke="#64748b"
                  strokeWidth="1.1"
                  strokeDasharray="2 1.4"
                  opacity="0.72"
                />
              );
            }
            // kelp tuft
            return (
              <path
                key={d.id}
                d={`M ${lx} ${ly + 3} Q ${lx - 2} ${ly - 3} ${lx} ${ly - 9} Q ${lx + 2} ${ly - 3} ${lx + 1} ${ly + 3} Z`}
                fill="#0d9488"
                opacity="0.75"
              />
            );
          })}

          {/* Solid & Doorway/Hatch Timber Segments */}
          {interiorWalls.map((seg, idx) => {
            const x1 = uToLocal(seg.a.x);
            const y1 = vToLocal(seg.a.y);
            const x2 = uToLocal(seg.b.x);
            const y2 = vToLocal(seg.b.y);
            const isWatertight = seg.kind === 'watertight';
            const isDeck = seg.kind === 'deck';
            return (
              <g key={`sw2-wall-${idx}`} strokeLinecap="round">
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={isWatertight ? '#1c1917' : '#2a1205'}
                  strokeWidth={isDeck ? '5.2' : isWatertight ? '5.6' : '4.8'}
                />
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={isWatertight ? '#f59e0b' : '#b45309'}
                  strokeWidth={isDeck ? '2.4' : '2.1'}
                />
              </g>
            );
          })}
        </g>
      </svg>

      {/* Water-Air Boundary Hint Pill */}
      <div
        style={{
          left: `${((AIR_POCKET_LEFT_WORLD.x + AIR_POCKET_RIGHT_WORLD.x) / 2 / SW2_WORLD_WIDTH) * 100}%`,
          top: `${(AIR_POCKET_Y_V2 / SW2_WORLD_HEIGHT) * 100}%`
        }}
        className={`absolute -translate-x-1/2 -translate-y-1/2 px-2 py-0.5 rounded-full text-[2.1cqw] font-black border shadow-lg transition-all z-10 ${
          isTransformed
            ? 'bg-sky-950/90 border-cyan-300/90 text-cyan-100'
            : 'bg-amber-950/90 border-amber-300 text-amber-200 animate-pulse'
        }`}
      >
        {isTransformed ? '💦 🤠' : '🫧 ⬆️'}
      </div>
    </div>
  );
});

/**
 * Foreground translucent water sheet, caustic light rays, rising bubbles,
 * and animated bow-pocket waterline meniscus (`z-[112]`) masking out the dry Air Pocket.
 */
export const ShipwreckV2WaterOverlay = ({ isTransformed = true }: { isTransformed?: boolean }) => {
  const waterTopPct = (AIR_POCKET_Y_V2 / SW2_WORLD_HEIGHT) * 100;
  return (
    <div
      data-testid="shipwreck-v2-water-overlay"
      className="absolute inset-0 pointer-events-none z-[112] overflow-hidden"
    >
      <svg
        className="absolute inset-0 w-full h-full"
        viewBox={`0 0 ${SW2_WORLD_WIDTH} ${SW2_WORLD_HEIGHT}`}
        preserveAspectRatio="none"
      >
        <defs>
          <mask id="sw2WaterOnlyMask">
            <rect x="0" y="0" width={SW2_WORLD_WIDTH} height={SW2_WORLD_HEIGHT} fill="white" />
            <polygon points={AIR_POCKET_POINTS_WORLD} fill="black" />
          </mask>
          <linearGradient id="sw2WaterSheet" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.06" />
            <stop offset="50%" stopColor="#0e7490" stopOpacity="0.10" />
            <stop offset="100%" stopColor="#075985" stopOpacity="0.14" />
          </linearGradient>
        </defs>

        <g mask="url(#sw2WaterOnlyMask)">
          <rect
            x="0"
            y="0"
            width={SW2_WORLD_WIDTH}
            height={SW2_WORLD_HEIGHT}
            fill="url(#sw2WaterSheet)"
          />
        </g>

        {/* Living Air Pocket Waterline Meniscus */}
        <g data-testid="air-pocket-meniscus">
          <path
            d={`M ${AIR_POCKET_LEFT_WORLD.x} ${AIR_POCKET_Y_V2} Q ${(AIR_POCKET_LEFT_WORLD.x + AIR_POCKET_RIGHT_WORLD.x) / 2} ${AIR_POCKET_Y_V2 - 2.2} ${AIR_POCKET_RIGHT_WORLD.x} ${AIR_POCKET_Y_V2}`}
            fill="none"
            stroke={isTransformed ? '#38bdf8' : '#7dd3fc'}
            strokeWidth="2.4"
            strokeLinecap="round"
            className="animate-waterline-slosh"
          />
          <path
            d={`M ${AIR_POCKET_LEFT_WORLD.x} ${AIR_POCKET_Y_V2} Q ${(AIR_POCKET_LEFT_WORLD.x + AIR_POCKET_RIGHT_WORLD.x) / 2} ${AIR_POCKET_Y_V2 - 2.2} ${AIR_POCKET_RIGHT_WORLD.x} ${AIR_POCKET_Y_V2}`}
            fill="none"
            stroke={isTransformed ? '#e0f2fe' : '#fef08a'}
            strokeWidth="1.0"
            strokeLinecap="round"
            className="animate-waterline-slosh"
          />
        </g>
      </svg>

      {/* Ambient Bubbles Strictly Below Waterline */}
      <div
        className="absolute inset-x-0 bottom-0 overflow-hidden pointer-events-none"
        style={{ top: `${waterTopPct + 1}%` }}
      >
        {[22, 34, 46, 58, 69, 78].map((leftPct, i) => (
          <div
            key={`sw2-bub-${i}`}
            className="absolute rounded-full border border-cyan-200/40 bg-white/15 animate-bubble"
            style={{
              left: `${leftPct}%`,
              top: `${14 + ((i * 19) % 70)}%`,
              width: `${5 + (i % 3) * 3}px`,
              height: `${5 + (i % 3) * 3}px`,
              animationDelay: `${i * 1.2}s`,
              animationDuration: `${8 + (i % 3) * 2.5}s`
            }}
          />
        ))}
      </div>
    </div>
  );
};

export const ShipwreckV2WitchSVG = ({
  isTransformed,
  reqEmojis = [],
  emoji = '😈',
  spriteSrc = null,
  isCastingMagic = false
}: {
  isTransformed: boolean;
  reqEmojis?: string[];
  emoji?: string | null;
  spriteSrc?: string | null;
  isCastingMagic?: boolean;
}) => (
  <SeaWitchSVG
    variant="shipwreck"
    isTransformed={isTransformed}
    reqEmojis={reqEmojis}
    emoji={emoji}
    spriteSrc={spriteSrc}
    isCastingMagic={isCastingMagic}
  />
);
