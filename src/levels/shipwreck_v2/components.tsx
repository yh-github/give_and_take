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
  const roomThemes = geometry?.roomThemes || [];

  const getRoomThemeFill = (theme: string): { fill: string; opacity: number } => {
    switch (theme) {
      case 'captains_chartroom':
        return { fill: '#450a0a', opacity: 0.42 };
      case 'stern_bilge':
        return { fill: '#082f49', opacity: 0.32 };
      case 'gun_deck':
        return { fill: '#1e293b', opacity: 0.4 };
      case 'cargo_rum_hold':
        return { fill: '#451a03', opacity: 0.36 };
      case 'galley_mess':
        return { fill: '#431407', opacity: 0.38 };
      case 'coral_armory':
        return { fill: '#064e3b', opacity: 0.38 };
      case 'forepeak_brig':
        return { fill: '#172554', opacity: 0.42 };
      default:
        return { fill: '#1c1917', opacity: 0.25 };
    }
  };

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

        {/* 2. Right Canyon Spire Supporting the Vertical Bow (carved shelf below for Keel Cargo Spill) */}
        <path
          d={`M 196 ${SW2_WORLD_HEIGHT} L 201 356 L 205 292 L 208 232 L 213 166 L ${SW2_WORLD_WIDTH} 126 L ${SW2_WORLD_WIDTH} ${SW2_WORLD_HEIGHT} Z`}
          fill="url(#sw2CliffGrad)"
          stroke="#475569"
          strokeWidth="1.4"
        />

        {/* 3. Sandy Seabed Trench Under the Stern, Witch & Keel Shelf */}
        <path
          d={`M -4 374 Q 54 352 114 382 Q 164 402 206 368 L ${SW2_WORLD_WIDTH + 4} 378 L ${SW2_WORLD_WIDTH + 4} ${SW2_WORLD_HEIGHT + 4} L -4 ${SW2_WORLD_HEIGHT + 4} Z`}
          fill="url(#sw2SandGrad)"
        />

        {/* 3b. Exterior Left Mast Reef & Right Keel Cargo Spill: Corals, Kelp, Junk & Barnacles */}
        <g data-testid="sw2-exterior-reefs" opacity="0.92">
          {/* Left Mast-Side Reef & Wreckage (around x=34..68, y=215..290) */}
          <ellipse cx="47" cy="257" rx="14" ry="5.5" fill="#1e293b" stroke="#475569" strokeWidth="0.9" />
          <path d="M 38 256 Q 34 242 38 230 Q 42 242 41 256 Z" fill="#0d9488" />
          <path d="M 44 256 Q 42 238 46 225 Q 49 239 48 256 Z" fill="#14b8a6" />
          <path d="M 55 256 C 51 247 54 241 58 245 C 61 239 65 245 61 256 Z" fill="#f43f5e" stroke="#fda4af" strokeWidth="0.6" />
          <path d="M 31 289 C 28 282 32 276 36 280 C 39 275 43 281 40 289 Z" fill="#fb923c" stroke="#fed7aa" strokeWidth="0.6" />
          {/* Broken mast spar & spilled bottle on left reef */}
          <line x1="28" y1="264" x2="60" y2="251" stroke="#5c2808" strokeWidth="3.2" strokeLinecap="round" />
          <rect x="33" y="253" width="6" height="3" rx="1.2" transform="rotate(-18 36 254)" fill="#22d3ee" opacity="0.7" stroke="#bae6fd" strokeWidth="0.6" />

          {/* Left Stern Trench Kelp & Barnacles */}
          <ellipse cx="42" cy="368" rx="9" ry="5" fill="#475569" stroke="#94a3b8" strokeWidth="0.9" />
          <path d="M 38 367 L 40 361 L 43 367 Z M 43 367 L 46 360 L 49 367 Z" fill="#cbd5e1" />
          <path d="M 24 388 Q 20 374 23 362 Q 26 374 27 388 Z" fill="#0d9488" />
          <path d="M 62 394 Q 58 384 61 376 Q 64 384 65 394 Z" fill="#14b8a6" />

          {/* Right Keel Cargo Spill & Coral Ledge (around x=174..202, y=285..345) */}
          <ellipse cx="186" cy="324" rx="14" ry="6" fill="#334155" stroke="#64748b" strokeWidth="0.9" />
          <path d="M 176 323 L 179 316 L 182 323 Z M 183 323 L 186 315 L 189 323 Z" fill="#e2e8f0" />
          {/* Spilled oak barrel & broken crate outside Lower Keel Breach */}
          <rect x="190" y="313" width="8" height="10" rx="2" transform="rotate(24 194 318)" fill="#5c2808" stroke="#92400e" strokeWidth="0.9" />
          <rect x="171" y="321" width="7" height="7" rx="1" transform="rotate(-14 174 324)" fill="#451a03" stroke="#92400e" strokeWidth="0.9" />
          {/* Coral fan & sea anemone on right shelf */}
          <path d="M 193 301 C 189 294 193 288 197 293 C 200 288 203 294 199 301 Z" fill="#a855f7" stroke="#e9d5ff" strokeWidth="0.6" />
          <path d="M 178 338 C 174 332 178 327 182 332 C 185 327 188 333 184 338 Z" fill="#fb7185" stroke="#fecdd3" strokeWidth="0.6" />
          <path d="M 148 395 Q 144 385 147 377 Q 150 385 151 395 Z" fill="#0d9488" />
          {/* Sunken rusted anchor in right trench */}
          <g transform="translate(166 364) rotate(22)" opacity="0.82">
            <line x1="0" y1="-7" x2="0" y2="7" stroke="#64748b" strokeWidth="1.8" strokeLinecap="round" />
            <line x1="-4" y1="-4" x2="4" y2="-4" stroke="#64748b" strokeWidth="1.4" strokeLinecap="round" />
            <path d="M -6 3 Q 0 9 6 3" fill="none" stroke="#64748b" strokeWidth="1.8" strokeLinecap="round" />
          </g>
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

        {/* 5. Dry Bow Air Pocket: Warm Glow, Jammed Horizontal Oak Shelf & Lashed Rigging (World-Space Gravity!) */}
        <g clipPath="url(#sw2HullClip)">
          <polygon points={AIR_POCKET_POINTS_WORLD} fill="url(#sw2DryAirGlow)" />

          {/* Diagonal timber struts wedged below shelf into bow walls */}
          <line x1="126" y1="166" x2="115" y2="173" stroke="#5c2808" strokeWidth="3.2" strokeLinecap="round" />
          <line x1="184" y1="166" x2="196" y2="173" stroke="#5c2808" strokeWidth="3.2" strokeLinecap="round" />

          {/* Jammed horizontal oak beam shelf holding the Captain's Chest upright & dry */}
          <g data-testid="air-pocket-chest-shelf">
            <rect
              x="114"
              y="164.5"
              width="82"
              height="4.4"
              rx="1.2"
              fill="#78350f"
              stroke="#2a1205"
              strokeWidth="1.2"
            />
            <line x1="116" y1="166" x2="194" y2="166" stroke="#d97706" strokeWidth="0.9" opacity="0.7" />
            {/* Lashed rigging ropes & iron chains from forecastle peak anchoring the shelf/chest */}
            <line x1="144" y1="139" x2="137" y2="165" stroke="#92400e" strokeWidth="1.2" strokeDasharray="2 1" />
            <line x1="154" y1="141" x2="163" y2="165" stroke="#92400e" strokeWidth="1.2" strokeDasharray="2 1" />
            <line x1="138" y1="142" x2="128" y2="165" stroke="#64748b" strokeWidth="1.1" strokeDasharray="2 1.4" />
            {/* Coiled dry rope & rolled captain's chart resting on the shelf edge */}
            <ellipse cx="174" cy="163" rx="5.5" ry="2.2" fill="#b45309" stroke="#451a03" strokeWidth="0.8" />
            <rect x="123" y="161.8" width="8" height="2.6" rx="1" fill="#fde68a" stroke="#92400e" strokeWidth="0.6" />
          </g>

          {/* Hanging Dry Brass Ship's Lantern illuminating the Air Pocket */}
          <g data-testid="air-pocket-dry-lantern">
            <line x1="147" y1="138.5" x2="147" y2="144" stroke="#475569" strokeWidth="0.9" />
            <rect x="144.8" y="144" width="4.4" height="5.5" rx="1" fill="#fef08a" stroke="#92400e" strokeWidth="0.9" />
            <circle cx="147" cy="146.8" r="2.2" fill="#ffffff" opacity="0.8" />
          </g>
        </g>

        {/* 6. Procedural Interior Room Themes, Corals, Wreckage Junk, Bulkheads & Hull Breaches (Upright -> Rotated 1:1) */}
        <g transform={`translate(${SW2_CENTER.x} ${SW2_CENTER.y}) rotate(${SW2_TILT_DEG})`}>
          {/* Room Theme Backdrop Washes */}
          {roomThemes.map((rt) => {
            const x = uToLocal(rt.uLeft);
            const y = vToLocal(rt.vTop);
            const w = uToLocal(rt.uRight) - x;
            const h = vToLocal(rt.vBot) - y;
            const style = getRoomThemeFill(rt.theme);
            return (
              <rect
                key={`room-theme-${rt.roomKey}`}
                data-testid={`room-theme-${rt.theme}`}
                x={x + 1}
                y={y + 1}
                width={Math.max(1, w - 2)}
                height={Math.max(1, h - 2)}
                rx="2"
                fill={style.fill}
                opacity={style.opacity}
              />
            );
          })}

          {/* Room Decor Layer (behind walls) */}
          {decorItems.map((d) => {
            const lx = uToLocal(d.uPct);
            const ly = vToLocal(d.vPct);
            if (d.kind === 'breach_upper' || d.kind === 'breach_lower') {
              return (
                <g key={d.id} data-testid={`hull-${d.kind}`}>
                  {/* Soft cyan ocean passage glow + jagged splintered hull planks */}
                  <rect x={lx - 13} y={ly - 4.5} width="26" height="9" rx="2.5" fill="#38bdf8" opacity="0.24" />
                  <line x1={lx - 11} y1={ly} x2={lx + 11} y2={ly} stroke="#bae6fd" strokeWidth="1.5" strokeDasharray="3 2.5" opacity="0.8" />
                  <polygon points={`${lx - 14},${ly - 2.5} ${lx - 9},${ly} ${lx - 14},${ly + 2.5}`} fill="#78350f" stroke="#d97706" strokeWidth="0.7" />
                  <polygon points={`${lx + 14},${ly - 2.5} ${lx + 9},${ly} ${lx + 14},${ly + 2.5}`} fill="#78350f" stroke="#d97706" strokeWidth="0.7" />
                </g>
              );
            }
            if (d.kind === 'porthole') {
              return (
                <g key={d.id} opacity="0.78">
                  <circle cx={lx} cy={ly} r="4.2" fill="#075985" stroke="#92400e" strokeWidth="1.2" />
                  <circle cx={lx - 1.1} cy={ly - 1.1} r="1.2" fill="#bae6fd" opacity="0.65" />
                </g>
              );
            }
            if (d.kind === 'doorframe') {
              return (
                <g key={d.id}>
                  <rect x={lx - 4.2} y={ly - 9.2} width="8.4" height="18.4" rx="2" fill="#38bdf8" opacity="0.16" />
                  <line x1={lx} y1={ly - 8.5} x2={lx} y2={ly + 8.5} stroke="#7dd3fc" strokeWidth="1.5" strokeDasharray="2.5 2.5" opacity="0.65" />
                  <rect x={lx - 3.6} y={ly - 10.6} width="7.2" height="2.6" rx="0.8" fill="#d97706" stroke="#2a1205" strokeWidth="1" />
                  <rect x={lx - 3.6} y={ly + 8.0} width="7.2" height="2.6" rx="0.8" fill="#d97706" stroke="#2a1205" strokeWidth="1" />
                </g>
              );
            }
            if (d.kind === 'ladder') {
              return (
                <g key={d.id}>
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
            if (d.kind === 'rug') {
              return (
                <rect
                  key={d.id}
                  x={lx - 12}
                  y={ly - 3}
                  width="24"
                  height="6"
                  rx="1.5"
                  fill="#991b1b"
                  stroke="#fbbf24"
                  strokeWidth="0.7"
                  opacity="0.6"
                />
              );
            }
            if (d.kind === 'chart_table') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly})`} opacity="0.88">
                  <rect x="-8" y="-3.5" width="16" height="7" rx="1" fill="#5c2808" stroke="#92400e" strokeWidth="0.9" />
                  <rect x="-5" y="-2.2" width="10" height="4.4" rx="0.6" fill="#fde68a" stroke="#b45309" strokeWidth="0.6" />
                  <path d="M -3 0 L 2 -1 L 3 1" fill="none" stroke="#991b1b" strokeWidth="0.6" />
                </g>
              );
            }
            if (d.kind === 'barrel') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly}) rotate(${d.rot || 0})`} opacity="0.85">
                  <rect x="-4" y="-5" width="8" height="10" rx="2" fill="#5c2808" stroke="#92400e" strokeWidth="1" />
                  <line x1="-4" y1="-2" x2="4" y2="-2" stroke="#334155" strokeWidth="0.9" />
                  <line x1="-4" y1="2" x2="4" y2="2" stroke="#334155" strokeWidth="0.9" />
                </g>
              );
            }
            if (d.kind === 'crate') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly}) rotate(${d.rot || 0})`} opacity="0.84">
                  <rect x="-4.5" y="-4.5" width="9" height="9" rx="1" fill="#451a03" stroke="#92400e" strokeWidth="1" />
                  <line x1="-4" y1="-4" x2="4" y2="4" stroke="#78350f" strokeWidth="0.9" />
                </g>
              );
            }
            if (d.kind === 'cannon') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly}) rotate(${d.rot || 0})`} opacity="0.88">
                  <rect x="-6.5" y="-3" width="13" height="4.8" rx="1.6" fill="#334155" stroke="#64748b" strokeWidth="0.9" />
                  <circle cx="-2" cy="2.6" r="2.2" fill="#451a03" stroke="#92400e" strokeWidth="0.9" />
                </g>
              );
            }
            if (d.kind === 'cannonballs') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly})`} opacity="0.88">
                  <circle cx="-2.4" cy="1.8" r="1.9" fill="#1e293b" stroke="#64748b" strokeWidth="0.6" />
                  <circle cx="1.8" cy="1.8" r="1.9" fill="#1e293b" stroke="#64748b" strokeWidth="0.6" />
                  <circle cx="-0.3" cy="-1.2" r="1.9" fill="#334155" stroke="#94a3b8" strokeWidth="0.6" />
                </g>
              );
            }
            if (d.kind === 'galley_pot') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly})`} opacity="0.88">
                  <ellipse cx="0" cy="1" rx="5.2" ry="4" fill="#1e293b" stroke="#b45309" strokeWidth="1" />
                  <ellipse cx="0" cy="-2.4" rx="4.6" ry="1.3" fill="#b45309" />
                  <path d="M -5 0 Q -6 -4 0 -4 Q 6 -4 5 0" fill="none" stroke="#64748b" strokeWidth="0.9" />
                </g>
              );
            }
            if (d.kind === 'cutlass_shield') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly})`} opacity="0.86">
                  <line x1="-6" y1="-5" x2="6" y2="5" stroke="#cbd5e1" strokeWidth="1.4" strokeLinecap="round" />
                  <line x1="6" y1="-5" x2="-6" y2="5" stroke="#cbd5e1" strokeWidth="1.4" strokeLinecap="round" />
                  <circle cx="0" cy="0" r="3.8" fill="#92400e" stroke="#fbbf24" strokeWidth="1" />
                </g>
              );
            }
            if (d.kind === 'brig_bars') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly})`} opacity="0.72">
                  <rect x="-10" y="-6" width="20" height="12" fill="none" stroke="#475569" strokeWidth="1.2" />
                  {[-6, -2, 2, 6].map((bx) => (
                    <line key={bx} x1={bx} y1="-6" x2={bx} y2="6" stroke="#64748b" strokeWidth="1.1" />
                  ))}
                </g>
              );
            }
            if (d.kind === 'bottle') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly}) rotate(${d.rot || 0})`} opacity="0.84">
                  <rect x="-3" y="-1.6" width="5.5" height="3.2" rx="1" fill="#10b981" stroke="#a7f3d0" strokeWidth="0.6" />
                  <rect x="2.5" y="-0.9" width="2.2" height="1.8" fill="#059669" />
                </g>
              );
            }
            if (d.kind === 'boot') {
              return (
                <path
                  key={d.id}
                  transform={`translate(${lx} ${ly}) rotate(${d.rot || 0})`}
                  d="M -2.5 -4 L 0.5 -4 L 0.5 1 L 4 1 L 4 3.5 L -2.5 3.5 Z"
                  fill="#451a03"
                  stroke="#92400e"
                  strokeWidth="0.8"
                  opacity="0.84"
                />
              );
            }
            if (d.kind === 'net') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly})`} opacity="0.68">
                  <path d="M -7 -3 Q 0 2 7 -2 Q 3 5 -5 4 Z" fill="none" stroke="#d97706" strokeWidth="0.8" strokeDasharray="1.8 1.2" />
                  <line x1="-5" y1="-2" x2="4" y2="3" stroke="#b45309" strokeWidth="0.7" />
                  <line x1="5" y1="-2" x2="-4" y2="3" stroke="#b45309" strokeWidth="0.7" />
                </g>
              );
            }
            if (d.kind === 'rope_coil') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly})`} opacity="0.85">
                  <ellipse cx="0" cy="0" rx="4.5" ry="2.6" fill="#b45309" stroke="#78350f" strokeWidth="0.9" />
                  <ellipse cx="0" cy="-0.4" rx="2.4" ry="1.2" fill="none" stroke="#fde68a" strokeWidth="0.6" opacity="0.6" />
                </g>
              );
            }
            if (d.kind === 'plank_debris') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly}) rotate(${d.rot || 0})`} opacity="0.82">
                  <rect x="-6" y="-1.4" width="12" height="2.4" rx="0.6" fill="#78350f" stroke="#2a1205" strokeWidth="0.7" />
                  <rect x="-4" y="1.6" width="9" height="2" rx="0.5" transform="rotate(16)" fill="#5c2808" stroke="#2a1205" strokeWidth="0.7" />
                </g>
              );
            }
            if (d.kind === 'coral_pink' || d.kind === 'coral_orange' || d.kind === 'coral_purple') {
              const fill = d.kind === 'coral_pink' ? '#f43f5e' : d.kind === 'coral_orange' ? '#fb923c' : '#a855f7';
              const stroke = d.kind === 'coral_pink' ? '#fda4af' : d.kind === 'coral_orange' ? '#fed7aa' : '#e9d5ff';
              return (
                <path
                  key={d.id}
                  transform={`translate(${lx} ${ly})`}
                  d="M -4.5 3 C -6 -2 -3 -6 -1 -2 C 0 -7 3 -7 2 -1 C 5 -5 7 -1 4.5 3 Z"
                  fill={fill}
                  stroke={stroke}
                  strokeWidth="0.6"
                  opacity="0.88"
                />
              );
            }
            if (d.kind === 'anemone') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly})`} opacity="0.88">
                  <ellipse cx="0" cy="2" rx="4.2" ry="2" fill="#0f766e" />
                  <path d="M -3 1 Q -4 -4 -2 -5 M 0 1 Q 0 -5 1 -6 M 3 1 Q 4 -4 3 -5" fill="none" stroke="#2dd4bf" strokeWidth="1.1" strokeLinecap="round" />
                </g>
              );
            }
            if (d.kind === 'barnacles') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly})`} opacity="0.82">
                  <path d="M -3 2 L -1.5 -2 L 0 2 Z M 0 2 L 2 -2.5 L 4 2 Z" fill="#cbd5e1" stroke="#475569" strokeWidth="0.6" />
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
                opacity="0.82"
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

      {/* Animated Ceiling Water Droplets Inside Dry Bow Air Pocket */}
      {[
        { left: '61%', top: '31.5%', delay: '0s' },
        { left: '66%', top: '31%', delay: '1.1s' },
        { left: '72%', top: '33%', delay: '2.2s' }
      ].map((drip, idx) => (
        <div
          key={`sw2-drip-${idx}`}
          className="absolute w-1.5 h-2 rounded-full bg-cyan-200/90 shadow-[0_0_6px_rgba(125,211,252,0.85)] animate-ceiling-drip"
          style={{ left: drip.left, top: drip.top, animationDelay: drip.delay }}
        />
      ))}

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
