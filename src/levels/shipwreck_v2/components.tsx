import React, { memo, type ReactNode } from 'react';
import { SeaWitchSVG } from '../sea_shared/components.tsx';
import { ShipwreckCampIcon } from '../shipwreck/components.tsx';
import type { CSSCustomProperties } from '../../types/index.ts';
import {
  AIR_POCKET_LEFT_WORLD,
  AIR_POCKET_POLYGON_V2,
  AIR_POCKET_RIGHT_WORLD,
  AIR_POCKET_Y_V2,
  SHIPWRECK_V2_LEFT_CLIFF_WALL,
  SHIPWRECK_V2_RIGHT_CLIFF_WALL,
  SW2_CENTER,
  SW2_PNG_HEIGHT,
  SW2_PNG_WIDTH,
  SW2_TILT_DEG,
  SW2_WORLD_HEIGHT,
  SW2_WORLD_WIDTH,
  SHIPWRECK_V2_INTERIOR_CLIP_POLYGON,
  shipPctToWorld,
  type ShipwreckV2Geometry
} from './geometry.ts';

export { ShipwreckCampIcon };

const uToLocal = (uPct: number) => (uPct / 100 - 0.5) * SW2_PNG_WIDTH;
const vToLocal = (vPct: number) => (vPct / 100 - 0.5) * SW2_PNG_HEIGHT;

const HULL_POINTS_WORLD = SHIPWRECK_V2_INTERIOR_CLIP_POLYGON.map((p) => `${p.x},${p.y}`).join(' ');
const AIR_POCKET_SUBPATH_V2 = `${AIR_POCKET_POLYGON_V2.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')} Z`;
const WATER_OUTSIDE_AIR_POCKET_PATH_V2 = `M 0 0 H ${SW2_WORLD_WIDTH} V ${SW2_WORLD_HEIGHT} H 0 Z ${AIR_POCKET_SUBPATH_V2}`;
const MENISCUS_BOX_X = Math.floor(AIR_POCKET_LEFT_WORLD.x - 4);
const MENISCUS_BOX_Y = AIR_POCKET_Y_V2 - 6;
const MENISCUS_BOX_W = Math.ceil(AIR_POCKET_RIGHT_WORLD.x - AIR_POCKET_LEFT_WORLD.x + 8);
const MENISCUS_BOX_H = 12;

const LEFT_CLIFF_FILL_POINTS = [
  { x: 0, y: 0 },
  ...SHIPWRECK_V2_LEFT_CLIFF_WALL,
  { x: 98, y: SW2_WORLD_HEIGHT },
  { x: 0, y: SW2_WORLD_HEIGHT }
]
  .map((p) => `${p.x},${p.y}`)
  .join(' ');

const LEFT_CLIFF_EDGE_POINTS = SHIPWRECK_V2_LEFT_CLIFF_WALL.map((p) => `${p.x},${p.y}`).join(' ');

const RIGHT_CLIFF_FILL_POINTS = [
  { x: SW2_WORLD_WIDTH, y: 0 },
  ...SHIPWRECK_V2_RIGHT_CLIFF_WALL,
  { x: 98, y: SW2_WORLD_HEIGHT },
  { x: SW2_WORLD_WIDTH, y: SW2_WORLD_HEIGHT }
]
  .map((p) => `${p.x},${p.y}`)
  .join(' ');

const RIGHT_CLIFF_EDGE_POINTS = SHIPWRECK_V2_RIGHT_CLIFF_WALL.map((p) => `${p.x},${p.y}`).join(' ');

const extMastAnchor = shipPctToWorld(41.5, 39.2);
const extSternAnchor = shipPctToWorld(15.5, 58.0);
const extKeelAnchor = shipPctToWorld(41.5, 79.8);
const airDripSpots = [
  { ...shipPctToWorld(65.0, 43.4), delay: '0s' },
  { ...shipPctToWorld(68.8, 43.2), delay: '1.1s' },
  { ...shipPctToWorld(72.6, 44.8), delay: '2.2s' }
].map((p) => ({
  left: `${(p.x / SW2_WORLD_WIDTH) * 100}%`,
  top: `${(p.y / SW2_WORLD_HEIGHT) * 100}%`,
  delay: p.delay
}));

// Bottom corner puddle triangle inside the ship-square Bow Strongroom (below y = 171 waterline)
const strongroomCorner = shipPctToWorld(67.2, 60.0);
const strongroomWallAtWater = shipPctToWorld(67.2, 52.8);
const strongroomFloorAtWater = shipPctToWorld(69.3, 60.0);
const STRONGROOM_CORNER_WATER_POINTS = [
  strongroomWallAtWater,
  strongroomCorner,
  strongroomFloorAtWater
]
  .map((p) => `${p.x},${p.y}`)
  .join(' ');

interface SailPanelProps {
  /** Geometry bounds `[x, y, width, height]` of the panel paths in ship-local units (the CSS pivot box). */
  bounds: readonly [number, number, number, number];
  billowClass: string;
  children: ReactNode;
}

const SailPanel = ({ bounds: [x, y, w, h], billowClass, children }: SailPanelProps) => (
  <svg
    className={`absolute overflow-visible ${billowClass}`}
    viewBox={`${x} ${y} ${w} ${h}`}
    preserveAspectRatio="none"
    strokeLinejoin="round"
    strokeLinecap="round"
    style={{
      left: `${((x + SW2_PNG_WIDTH / 2) / SW2_PNG_WIDTH) * 100}%`,
      top: `${((y + SW2_PNG_HEIGHT / 2) / SW2_PNG_HEIGHT) * 100}%`,
      width: `${(w / SW2_PNG_WIDTH) * 100}%`,
      height: `${(h / SW2_PNG_HEIGHT) * 100}%`
    }}
  >
    {children}
  </svg>
);

/**
 * Tattered sails billowing in the underwater current, in the same tilted frame as the hull PNG.
 *
 * Each panel is its own small `<svg>` box rather than a `<g>` in the world-sized backdrop SVG:
 * browsers can only run transform animations on the compositor for CSS boxes, so animating SVG
 * children re-laid-out and repainted the entire ship backdrop on every frame (even off-screen).
 */
const TatteredSails = () => (
  <div
    data-testid="sw2-animated-sails"
    className="absolute"
    style={{
      left: `${((SW2_CENTER.x - SW2_PNG_WIDTH / 2) / SW2_WORLD_WIDTH) * 100}%`,
      top: `${((SW2_CENTER.y - SW2_PNG_HEIGHT / 2) / SW2_WORLD_HEIGHT) * 100}%`,
      width: `${(SW2_PNG_WIDTH / SW2_WORLD_WIDTH) * 100}%`,
      height: `${(SW2_PNG_HEIGHT / SW2_WORLD_HEIGHT) * 100}%`,
      transform: `rotate(${SW2_TILT_DEG}deg)`
    }}
  >
    <svg className="absolute w-0 h-0" aria-hidden="true">
      <defs>
        <linearGradient id="sw2SailGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#7b939d" />
          <stop offset="55%" stopColor="#566c76" />
          <stop offset="100%" stopColor="#354650" />
        </linearGradient>
        <linearGradient id="sw2SailShade" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#657c86" />
          <stop offset="100%" stopColor="#2e3d47" />
        </linearGradient>
      </defs>
    </svg>

    {/* Main Mast Yardarm: Left Panel */}
    <SailPanel bounds={[-73.2725, -114, 30.2725, 52]} billowClass="animate-sail-billow-a">
      <path
        d="M -73 -114 L -43 -101 C -44 -88 -45 -74 -48 -64 L -54 -75 L -60 -62 L -65 -76 L -71 -68 C -72 -84 -74 -99 -73 -114 Z"
        fill="url(#sw2SailGrad)"
        stroke="#0f172a"
        strokeWidth="1.3"
        opacity="0.93"
      />
      <path d="M -64 -109 Q -61 -90 -62 -76" fill="none" stroke="#1e293b" strokeWidth="0.7" opacity="0.6" />
      <path d="M -53 -105 Q -51 -86 -53 -74" fill="none" stroke="#94a3b8" strokeWidth="0.65" opacity="0.45" />
    </SailPanel>

    {/* Main Mast Yardarm: Right Panel */}
    <SailPanel bounds={[-37, -99, 31, 50]} billowClass="animate-sail-billow-b">
      <path
        d="M -37 -99 L -6 -86 C -7 -74 -8 -61 -12 -52 L -18 -64 L -24 -54 L -29 -67 L -35 -60 C -36 -74 -37 -86 -37 -99 Z"
        fill="url(#sw2SailShade)"
        stroke="#0f172a"
        strokeWidth="1.25"
        opacity="0.9"
      />
      <path d="M -27 -94 Q -24 -79 -26 -66" fill="none" stroke="#1e293b" strokeWidth="0.65" opacity="0.55" />
      {/* Torn tattered strip trailing from outer yardarm tip */}
      <path
        d="M -11 -88 C -7 -76 -5 -63 -9 -49 L -13 -61 Z"
        fill="#475569"
        stroke="#0f172a"
        strokeWidth="0.9"
        opacity="0.85"
      />
    </SailPanel>

    {/* Fore Mast Yardarm: Left Panel */}
    <SailPanel bounds={[22.5858, -104, 29.4142, 48]} billowClass="animate-sail-billow-b">
      <path
        d="M 23 -104 L 52 -92 C 51 -79 50 -67 47 -57 L 41 -68 L 35 -56 L 30 -70 L 24 -62 C 23 -76 22 -90 23 -104 Z"
        fill="url(#sw2SailGrad)"
        stroke="#0f172a"
        strokeWidth="1.3"
        opacity="0.93"
      />
      <path d="M 33 -99 Q 36 -82 34 -68" fill="none" stroke="#1e293b" strokeWidth="0.7" opacity="0.6" />
      <path d="M 43 -95 Q 45 -79 42 -66" fill="none" stroke="#94a3b8" strokeWidth="0.65" opacity="0.45" />
    </SailPanel>

    {/* Fore Mast Yardarm: Right Panel */}
    <SailPanel bounds={[58, -90, 31, 40]} billowClass="animate-sail-billow-a">
      <path
        d="M 58 -90 L 89 -79 C 88 -68 87 -58 83 -50 L 78 -60 L 72 -52 L 67 -63 L 61 -56 C 59 -68 58 -79 58 -90 Z"
        fill="url(#sw2SailShade)"
        stroke="#0f172a"
        strokeWidth="1.25"
        opacity="0.9"
      />
      <path d="M 69 -86 Q 71 -72 68 -61" fill="none" stroke="#1e293b" strokeWidth="0.65" opacity="0.55" />
    </SailPanel>
  </div>
);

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

          <linearGradient id="sw2SandDriftGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#5c5240" />
            <stop offset="55%" stopColor="#3b3428" />
            <stop offset="100%" stopColor="#1e222e" />
          </linearGradient>

          <clipPath id="sw2HullClip">
            <polygon points={HULL_POINTS_WORLD} />
          </clipPath>
        </defs>

        {/* 1. Open Deep Ocean Gradient & Sunlit Rays */}
        <rect x="0" y="0" width={SW2_WORLD_WIDTH} height={SW2_WORLD_HEIGHT} fill="url(#sw2OceanBg)" />
        <polygon points="46,0 108,0 164,330 88,330" fill="url(#sw2SunBeam)" />
        <polygon points="146,0 218,0 258,280 174,280" fill="url(#sw2SunBeam)" />

        {/* Distant Reef Ridge */}
        <path
          d={`M 0 285 Q 72 248 140 276 Q 204 296 ${SW2_WORLD_WIDTH} 224 L ${SW2_WORLD_WIDTH} ${SW2_WORLD_HEIGHT} L 0 ${SW2_WORLD_HEIGHT} Z`}
          fill="#0a203b"
          opacity="0.75"
        />

        {/* 2. Left & Right Underwater Canyon Cliff Walls framing the Abyssal Trench (1:1 collision aligned) */}
        <g data-testid="sw2-canyon-cliffs">
          <polygon points={LEFT_CLIFF_FILL_POINTS} fill="url(#sw2CliffGrad)" />
          <polyline
            points={LEFT_CLIFF_EDGE_POINTS}
            fill="none"
            stroke="#475569"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <polyline
            points="10,40 21,95 14,175 19,265 13,345 36,412"
            fill="none"
            stroke="#334155"
            strokeWidth="1.0"
            opacity="0.55"
          />

          <polygon points={RIGHT_CLIFF_FILL_POINTS} fill="url(#sw2CliffGrad)" />
          <polyline
            points={RIGHT_CLIFF_EDGE_POINTS}
            fill="none"
            stroke="#475569"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <polyline
            points="266,52 259,130 264,215 259,296 252,374 224,420"
            fill="none"
            stroke="#334155"
            strokeWidth="1.0"
            opacity="0.55"
          />
        </g>

        {/* 3. Raised Sandy Seabed & Bow Canyon Cradle Grounding the Wreck and Starting Anchor */}
        <path
          d={`M 0 378 Q 52 380 96 400 Q 132 409 174 396 Q 214 366 ${SW2_WORLD_WIDTH} 348 L ${SW2_WORLD_WIDTH} ${SW2_WORLD_HEIGHT + 4} L 0 ${SW2_WORLD_HEIGHT + 4} Z`}
          fill="url(#sw2SandGrad)"
        />
        {/* Soft seabed depression & contact shadow cradling the wreck base */}
        <path
          d="M 42 392 Q 95 408 142 406 Q 186 404 226 374 L 240 398 L 40 404 Z"
          fill="#090d16"
          opacity="0.45"
        />
        {/* Right canyon rock shelf wedging against the tilted starboard hull & bow */}
        <path
          d="M 244 102 L 260 116 L 256 148 L 266 178 L 252 212 L 276 218 L 276 102 Z"
          fill="#1b2638"
          stroke="#0f172a"
          strokeWidth="1.2"
          opacity="0.88"
        />

        {/* 3b. Subtle Muted Exterior Reef & Wreckage Silhouettes (strictly non-interactive background) */}
        <g data-testid="sw2-exterior-reefs" opacity="0.58">
          {/* Left Mast-Side Dark Reef & Kelp Silhouettes */}
          <ellipse cx={extMastAnchor.x - 14} cy={extMastAnchor.y + 12} rx="14" ry="5" fill="#0f172a" />
          <path d={`M ${extMastAnchor.x - 22} ${extMastAnchor.y + 12} Q ${extMastAnchor.x - 25} ${extMastAnchor.y - 1} ${extMastAnchor.x - 21} ${extMastAnchor.y - 13} Q ${extMastAnchor.x - 18} ${extMastAnchor.y - 1} ${extMastAnchor.x - 19} ${extMastAnchor.y + 12} Z`} fill="#0d4a4c" />
          <path d={`M ${extMastAnchor.x - 16} ${extMastAnchor.y + 12} Q ${extMastAnchor.x - 18} ${extMastAnchor.y - 5} ${extMastAnchor.x - 14} ${extMastAnchor.y - 17} Q ${extMastAnchor.x - 11} ${extMastAnchor.y - 4} ${extMastAnchor.x - 12} ${extMastAnchor.y + 12} Z`} fill="#115e59" />

          {/* Left Stern Trench Dark Kelp & Barnacles */}
          <ellipse cx={extSternAnchor.x - 14} cy={extSternAnchor.y + 14} rx="9" ry="4.5" fill="#1e293b" />
          <path d={`M ${extSternAnchor.x - 18} ${extSternAnchor.y + 13} L ${extSternAnchor.x - 16} ${extSternAnchor.y + 8} L ${extSternAnchor.x - 13} ${extSternAnchor.y + 13} Z`} fill="#475569" />
          <path d="M 54 420 Q 50 404 53 390 Q 56 404 57 420 Z" fill="#0d4a4c" />
          <path d="M 92 426 Q 88 414 91 404 Q 94 414 95 426 Z" fill="#115e59" />

          {/* Right Keel Shelf Dark Rocks & Kelp */}
          <ellipse cx={extKeelAnchor.x + 16} cy={extKeelAnchor.y + 18} rx="13" ry="5.5" fill="#1e293b" />
          <path d={`M ${extKeelAnchor.x + 10} ${extKeelAnchor.y + 17} L ${extKeelAnchor.x + 13} ${extKeelAnchor.y + 11} L ${extKeelAnchor.x + 16} ${extKeelAnchor.y + 17} Z`} fill="#475569" />
          <path d={`M ${extKeelAnchor.x + 22} ${extKeelAnchor.y + 28} Q ${extKeelAnchor.x + 19} ${extKeelAnchor.y + 17} ${extKeelAnchor.x + 22} ${extKeelAnchor.y + 7} Q ${extKeelAnchor.x + 25} ${extKeelAnchor.y + 17} ${extKeelAnchor.x + 25} ${extKeelAnchor.y + 28} Z`} fill="#0d4a4c" />
          <path d="M 192 424 Q 188 412 191 402 Q 194 412 195 424 Z" fill="#0d4a4c" />
        </g>

        {/* 4. Rotated Galleon Outer Hull PNG (its animated sails are separate layers, see `TatteredSails`) */}
        <g transform={`translate(${SW2_CENTER.x} ${SW2_CENTER.y}) rotate(${SW2_TILT_DEG})`}>
          <image
            href="./sprites/shipwreck_v2_hull.png"
            x={-SW2_PNG_WIDTH / 2}
            y={-SW2_PNG_HEIGHT / 2}
            width={SW2_PNG_WIDTH}
            height={SW2_PNG_HEIGHT}
            preserveAspectRatio="none"
            style={{ imageRendering: 'auto' }}
          />
        </g>

        {/* 5. Shallow Corner Puddle in the Dry Bow Strongroom (lit naturally by the Marooned Spirit) */}
        <g clipPath="url(#sw2HullClip)">
          {/* Shallow corner puddle trapped in the bottom V-corner (67.2, 60.0) below y = 171 */}
          <g data-testid="strongroom-corner-water">
            <polygon points={STRONGROOM_CORNER_WATER_POINTS} fill="#0e7490" opacity="0.58" />
            <line
              x1={strongroomWallAtWater.x}
              y1={AIR_POCKET_Y_V2}
              x2={strongroomFloorAtWater.x}
              y2={AIR_POCKET_Y_V2}
              stroke="#7dd3fc"
              strokeWidth="1.2"
              opacity="0.7"
            />
          </g>
        </g>

        {/* 6. Procedural Interior Room Themes, Muted Architectural Silhouettes, Bulkheads & Hull Breaches */}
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

          {/* Muted Low-Contrast Background Decor (blends into ship timber & murk) */}
          {decorItems.map((d) => {
            const lx = uToLocal(d.uPct);
            const ly = vToLocal(d.vPct);
            if (d.kind === 'breach_upper' || d.kind === 'breach_lower') {
              return (
                <g key={d.id} data-testid={`hull-${d.kind}`} opacity="0.55">
                  <path
                    d={`M ${lx - 11} ${ly - 1.2} Q ${lx} ${ly + 1.4} ${lx + 11} ${ly - 0.8}`}
                    fill="none"
                    stroke="#7dd3fc"
                    strokeWidth="0.9"
                    strokeLinecap="round"
                    opacity="0.5"
                  />
                  <polygon points={`${lx - 13},${ly - 2.2} ${lx - 8.5},${ly - 0.3} ${lx - 13},${ly + 2.2}`} fill="#451a03" stroke="#1c1917" strokeWidth="0.7" />
                  <polygon points={`${lx + 13},${ly - 2.2} ${lx + 8.5},${ly - 0.3} ${lx + 13},${ly + 2.2}`} fill="#451a03" stroke="#1c1917" strokeWidth="0.7" />
                </g>
              );
            }
            if (d.kind === 'porthole') {
              return (
                <g key={d.id} opacity="0.5">
                  <circle cx={lx} cy={ly} r="4.0" fill="#082f49" stroke="#5c2808" strokeWidth="1.1" />
                  <circle cx={lx - 1.0} cy={ly - 1.0} r="1.1" fill="#38bdf8" opacity="0.32" />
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
            if (d.kind === 'stern_panel') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly})`} opacity="0.34">
                  <rect x="-13" y="-6" width="26" height="12" rx="1.2" fill="none" stroke="#7f1d1d" strokeWidth="1.1" />
                  <line x1="-6" y1="-6" x2="-6" y2="6" stroke="#7f1d1d" strokeWidth="0.9" />
                  <line x1="6" y1="-6" x2="6" y2="6" stroke="#7f1d1d" strokeWidth="0.9" />
                </g>
              );
            }
            if (d.kind === 'wood_ribs') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly})`} opacity="0.34">
                  {[-9, -3, 3, 9].map((rx) => (
                    <line key={rx} x1={rx} y1="-5" x2={rx} y2="5" stroke="#451a03" strokeWidth="1.4" strokeLinecap="round" />
                  ))}
                </g>
              );
            }
            if (d.kind === 'stove_alcove') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly})`} opacity="0.4">
                  <rect x="-6" y="-5" width="12" height="10" rx="1.5" fill="#1c1917" stroke="#44403c" strokeWidth="0.9" />
                  <line x1="-6" y1="-1" x2="6" y2="-1" stroke="#292524" strokeWidth="0.9" />
                </g>
              );
            }
            if (d.kind === 'net_shadow') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly})`} opacity="0.32">
                  <path d="M -8 -3 Q 0 2 8 -2 Q 4 5 -6 4 Z" fill="none" stroke="#78350f" strokeWidth="0.8" strokeDasharray="2 1.4" />
                </g>
              );
            }
            if (d.kind === 'barrel') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly}) rotate(${d.rot || 0})`} opacity="0.42">
                  <rect x="-4" y="-5" width="8" height="10" rx="2" fill="#2c1608" stroke="#5c2808" strokeWidth="0.9" />
                  <line x1="-4" y1="-2" x2="4" y2="-2" stroke="#1e293b" strokeWidth="0.8" />
                  <line x1="-4" y1="2" x2="4" y2="2" stroke="#1e293b" strokeWidth="0.8" />
                </g>
              );
            }
            if (d.kind === 'crate') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly}) rotate(${d.rot || 0})`} opacity="0.4">
                  <rect x="-4.5" y="-4.5" width="9" height="9" rx="1" fill="#261205" stroke="#5c2808" strokeWidth="0.9" />
                  <line x1="-4" y1="-4" x2="4" y2="4" stroke="#451a03" strokeWidth="0.8" />
                </g>
              );
            }
            if (d.kind === 'cannon') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly}) rotate(${d.rot || 0})`} opacity="0.45">
                  <rect x="-6.5" y="-3" width="13" height="4.8" rx="1.6" fill="#1e293b" stroke="#334155" strokeWidth="0.8" />
                  <circle cx="-2" cy="2.6" r="2.1" fill="#291509" stroke="#5c2808" strokeWidth="0.8" />
                </g>
              );
            }
            if (d.kind === 'brig_bars') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly})`} opacity="0.38">
                  <rect x="-10" y="-6" width="20" height="12" fill="none" stroke="#334155" strokeWidth="1" />
                  {[-6, -2, 2, 6].map((bx) => (
                    <line key={bx} x1={bx} y1="-6" x2={bx} y2="6" stroke="#475569" strokeWidth="1" />
                  ))}
                </g>
              );
            }
            if (d.kind === 'barnacles') {
              return (
                <g key={d.id} transform={`translate(${lx} ${ly})`} opacity="0.45">
                  <path d="M -3 2 L -1.5 -2 L 0 2 Z M 0 2 L 2 -2.5 L 4 2 Z" fill="#475569" stroke="#1e293b" strokeWidth="0.6" />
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
                  stroke="#334155"
                  strokeWidth="1.1"
                  strokeDasharray="2 1.4"
                  opacity="0.45"
                />
              );
            }
            // muted kelp silhouette
            return (
              <path
                key={d.id}
                d={`M ${lx} ${ly + 3} Q ${lx - 2} ${ly - 3} ${lx} ${ly - 9} Q ${lx + 2} ${ly - 3} ${lx + 1} ${ly + 3} Z`}
                fill="#0d4a4c"
                opacity="0.48"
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

        {/* 7. Foreground Seabed Sandbank Drifts & Bow Canyon Rock Wedges (Visibly Grounds & Buries Hull) */}
        <g data-testid="sw2-seabed-grounding">
          {/* Left stern gallery embedded in sandy cliff ridge */}
          <path
            d="M 0 374 Q 36 378 62 390 Q 82 399 102 414 L 106 452 L 0 452 Z"
            fill="url(#sw2SandDriftGrad)"
          />
          <path
            d="M 0 374 Q 36 378 62 390 Q 82 399 102 414"
            fill="none"
            stroke="#786b54"
            strokeWidth="1.2"
            opacity="0.55"
          />
          <ellipse cx="48" cy="390" rx="10" ry="4.5" fill="#1e293b" stroke="#0f172a" strokeWidth="0.9" />
          <ellipse cx="64" cy="396" rx="7.5" ry="3.6" fill="#334155" stroke="#0f172a" strokeWidth="0.8" />

          {/* Right aft keel & rudder buried deep in displaced sandbank berm */}
          <path
            d={`M 164 416 Q 192 384 218 372 Q 248 360 ${SW2_WORLD_WIDTH} 348 L ${SW2_WORLD_WIDTH} ${SW2_WORLD_HEIGHT + 4} L 154 ${SW2_WORLD_HEIGHT + 4} Z`}
            fill="url(#sw2SandDriftGrad)"
          />
          <path
            d={`M 164 416 Q 192 384 218 372 Q 248 360 ${SW2_WORLD_WIDTH} 348`}
            fill="none"
            stroke="#786b54"
            strokeWidth="1.2"
            opacity="0.6"
          />
          {/* Sediment shadow & pebbles piled against the rudder & aft keel */}
          <ellipse cx="195" cy="398" rx="13" ry="5" fill="#0f172a" opacity="0.45" />
          <ellipse cx="212" cy="382" rx="10" ry="4.2" fill="#334155" stroke="#0f172a" strokeWidth="0.8" />
          <ellipse cx="228" cy="376" rx="6.5" ry="3.2" fill="#475569" stroke="#0f172a" strokeWidth="0.8" />
          <ellipse cx="182" cy="408" rx="6" ry="2.8" fill="#475569" stroke="#0f172a" strokeWidth="0.7" />

          {/* Right cliff ledge wedged firmly over the buried upper starboard keel (safe from nav channel x=238,y=290) */}
          <path
            d="M 276 112 L 254 132 L 260 162 L 250 188 L 262 214 L 254 236 L 276 246 Z"
            fill="#1e293b"
            stroke="#0f172a"
            strokeWidth="1.2"
          />
          <path
            d="M 254 132 L 260 162 L 250 188 L 262 214 L 254 236"
            fill="none"
            stroke="#475569"
            strokeWidth="1.1"
            opacity="0.7"
          />
        </g>
      </svg>

      <TatteredSails />

      {/* Animated Ceiling Water Droplets Inside Dry Bow Air Pocket */}
      {airDripSpots.map((drip, idx) => (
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
export const ShipwreckV2WaterOverlay = memo(({ isTransformed = true }: { isTransformed?: boolean }) => {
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
          <linearGradient id="sw2WaterSheet" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.06" />
            <stop offset="50%" stopColor="#0e7490" stopOpacity="0.10" />
            <stop offset="100%" stopColor="#075985" stopOpacity="0.14" />
          </linearGradient>
        </defs>

        <path
          fillRule="evenodd"
          d={WATER_OUTSIDE_AIR_POCKET_PATH_V2}
          fill="url(#sw2WaterSheet)"
        />
      </svg>

      {/* Living Air Pocket Waterline Meniscus (animates the tight SVG box itself so it stays on the compositor) */}
      <svg
        className="absolute overflow-visible pointer-events-none animate-waterline-slosh"
        style={{
          '--slosh-x': `${(-3 / MENISCUS_BOX_W) * 100}%`,
          left: `${(MENISCUS_BOX_X / SW2_WORLD_WIDTH) * 100}%`,
          top: `${(MENISCUS_BOX_Y / SW2_WORLD_HEIGHT) * 100}%`,
          width: `${(MENISCUS_BOX_W / SW2_WORLD_WIDTH) * 100}%`,
          height: `${(MENISCUS_BOX_H / SW2_WORLD_HEIGHT) * 100}%`
        } as CSSCustomProperties}
        viewBox={`${MENISCUS_BOX_X} ${MENISCUS_BOX_Y} ${MENISCUS_BOX_W} ${MENISCUS_BOX_H}`}
        preserveAspectRatio="none"
      >
        <g data-testid="air-pocket-meniscus">
          <path
            d={`M ${AIR_POCKET_LEFT_WORLD.x} ${AIR_POCKET_Y_V2} Q ${(AIR_POCKET_LEFT_WORLD.x + AIR_POCKET_RIGHT_WORLD.x) / 2} ${AIR_POCKET_Y_V2 - 2.2} ${AIR_POCKET_RIGHT_WORLD.x} ${AIR_POCKET_Y_V2}`}
            fill="none"
            stroke={isTransformed ? '#38bdf8' : '#7dd3fc'}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d={`M ${AIR_POCKET_LEFT_WORLD.x} ${AIR_POCKET_Y_V2} Q ${(AIR_POCKET_LEFT_WORLD.x + AIR_POCKET_RIGHT_WORLD.x) / 2} ${AIR_POCKET_Y_V2 - 2.2} ${AIR_POCKET_RIGHT_WORLD.x} ${AIR_POCKET_Y_V2}`}
            fill="none"
            stroke={isTransformed ? '#e0f2fe' : '#fef08a'}
            strokeWidth="1.0"
            strokeLinecap="round"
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
});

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
