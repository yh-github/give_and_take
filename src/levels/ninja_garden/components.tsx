import React, { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { SpriteIcon } from '../../components/sprites/SpriteIcon.tsx';
import type { Point2D, PuzzleEntity, TranslationDictionary } from '../../types/index.ts';
import { isPointInVisibilityPolygon } from '../../logic/visibility.ts';
import {
  CRITTER_PERCHES,
  GARDEN_BRAZIERS,
  GARDEN_PROPS,
  GARDEN_SCREENS,
  HIDING_SPOTS,
  HONOR_LINE_POSITIONS,
  LOW_COVER_PROPS,
  WATER_BUFFALO_HERD,
  WIND_FOLIAGE,
  getNinjaGardenObstacleSegments,
  type GardenBrazierSpec,
  type GardenPropSpec,
  type HidingSpotSpec,
  type WindFoliageSpec
} from './data.ts';
import {
  SWEEP_RADIUS,
  computeBrazierLightPolygons,
  computeMoonlightPolygon,
  computeSweepLightPolygon,
  getNinjaEyeGlintStrength,
  getNinjaPeekPhase,
  getPointReflectionState,
  isPointIlluminatedForSparkle,
  isPointInBrazierLight,
  type NinjaCritterState,
  type NinjaVanishGhost,
  type ReflectionLightTint
} from './logic.ts';
import type { NinjaGardenSettings } from './presets.ts';

export const SHADOW_FILL_HEX = '#0d1322';
const VANISH_GHOST_MS = 1150;

export function NinjaGardenCampIcon() {
  return (
    <div className="relative flex flex-col items-center pointer-events-none select-none">
      <svg viewBox="0 0 64 54" className="w-[10.5cqw] h-[9cqw] drop-shadow-md">
        <path d="M8 22 Q32 8 56 22 L52 26 L12 26 Z" fill="#334155" stroke="#0f172a" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M14 21 Q32 11 50 21" fill="none" stroke="#94a3b8" strokeWidth="1.4" opacity="0.6" />
        <rect x="15" y="26" width="5" height="18" fill="#5c3a21" stroke="#1e1b18" strokeWidth="2" />
        <rect x="44" y="26" width="5" height="18" fill="#5c3a21" stroke="#1e1b18" strokeWidth="2" />
        <rect x="10" y="42" width="44" height="7" rx="2" fill="#78350f" stroke="#1e1b18" strokeWidth="2" />
        <circle cx="32" cy="31" r="4" fill="#fbbf24" opacity="0.85" />
      </svg>
    </div>
  );
}

const CAIRN_STONE_LAYERS: ReadonlyArray<{
  rx: number;
  ry: number;
  tilt: number;
  fill: string;
  stroke: string;
  hi: string;
}> = [
  { rx: 28, ry: 9.5, tilt: -2, fill: '#64748b', stroke: '#0f172a', hi: '#94a3b8' },
  { rx: 24, ry: 8.5, tilt: 3, fill: '#57534e', stroke: '#1c1917', hi: '#a8a29e' },
  { rx: 21, ry: 8.0, tilt: -3, fill: '#4b6b68', stroke: '#0f2926', hi: '#81a6a1' },
  { rx: 18, ry: 7.2, tilt: 2, fill: '#78716c', stroke: '#1c1917', hi: '#d6d3d1' },
  { rx: 15, ry: 6.5, tilt: -2, fill: '#475569', stroke: '#0f172a', hi: '#cbd5e1' },
  { rx: 12.5, ry: 5.8, tilt: 2, fill: '#5c7c77', stroke: '#0f2926', hi: '#99f6e4' },
  { rx: 10.5, ry: 5.2, tilt: -1, fill: '#94a3b8', stroke: '#0f172a', hi: '#e2e8f0' }
];

/**
 * Progressive Zen Balance Cairn (`0/N` empty mossy stone plinth → stacked river stones →
 * completed Moonstone spire on `N/N`).
 */
export function ZenCairnSVG({
  maxPhases,
  phaseProgress,
  isDefeated,
  hasToken = false
}: {
  maxPhases: number;
  phaseProgress: number;
  isDefeated: boolean;
  hasToken?: boolean;
}) {
  const isComplete = isDefeated || (maxPhases > 0 && phaseProgress >= maxPhases);
  if (isComplete) {
    return (
      <div
        data-testid="zen-cairn-complete"
        data-cairn-stones={maxPhases}
        className="relative w-[16cqw] h-[16cqw] flex items-center justify-center pointer-events-none"
      >
        <div
          className="absolute inset-[-12%] rounded-full pointer-events-none animate-pulse"
          style={{ background: 'radial-gradient(circle, rgba(34,211,238,0.42) 0%, rgba(16,185,129,0.12) 55%, transparent 74%)' }}
        />
        <img
          src="./sprites/zen_cairn.png"
          alt="Balanced Zen Cairn"
          className="w-full h-full object-contain select-none drop-shadow-[0_0_12px_rgba(34,211,238,0.65)]"
          draggable={false}
        />
      </div>
    );
  }

  const placedCount = Math.max(0, Math.min(maxPhases, phaseProgress));
  // Stack stones upward from plinth surface y=98
  let curY = 95;
  const stacked = Array.from({ length: placedCount }).map((_, idx) => {
    const spec = CAIRN_STONE_LAYERS[idx % CAIRN_STONE_LAYERS.length];
    const shrink = maxPhases <= 3 ? idx * 2.2 : idx * 1.1;
    const rx = Math.max(9, spec.rx - shrink);
    const ry = Math.max(4.6, spec.ry - shrink * 0.25);
    const y = curY - ry * 0.85;
    curY = y - ry * 0.72;
    return { ...spec, idx, x: 60 + (idx % 2 === 0 ? -1 : 1), y, rx, ry };
  });

  const nextSlotY = curY - 5;

  return (
    <div
      data-testid="zen-cairn-progressive"
      data-cairn-stones={placedCount}
      className="relative w-[15.5cqw] h-[16cqw] flex items-center justify-center pointer-events-none"
    >
      <svg viewBox="0 0 120 130" className="w-full h-full overflow-visible drop-shadow-lg">
        {/* Serene raked sand bed */}
        <ellipse cx="60" cy="112" rx="48" ry="12" fill="#334155" stroke="#0f172a" strokeWidth="2.2" opacity="0.88" />
        <ellipse cx="60" cy="112" rx="41" ry="8.5" fill="none" stroke="#94a3b8" strokeWidth="1" strokeDasharray="5 3" opacity="0.45" />

        {/* Empty carved mossy plinth */}
        <path
          d="M22 104 Q24 94 60 93 Q96 94 98 104 L93 111 Q60 116 27 111 Z"
          fill="#475569"
          stroke="#0f172a"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <ellipse cx="60" cy="97" rx="31" ry="6.5" fill="#64748b" stroke="#1e293b" strokeWidth="1.8" />
        {/* Moss accents on plinth */}
        <path d="M27 104 Q32 97 41 103 Q33 107 27 104 Z" fill="#4d7c0f" stroke="#1a2e05" strokeWidth="1.2" />
        <path d="M79 102 Q88 97 93 104 Q85 107 79 102 Z" fill="#4d7c0f" stroke="#1a2e05" strokeWidth="1.2" />

        {placedCount === 0 && (
          <ellipse
            cx="60"
            cy="97"
            rx="16"
            ry="3.6"
            fill="#1e293b"
            stroke="#38bdf8"
            strokeWidth="1.2"
            strokeDasharray="3 2"
            opacity="0.7"
          />
        )}

        {/* Balanced stacked river stones (1 per deposited stone_token) */}
        {stacked.map(stone => (
          <g key={stone.idx} transform={`rotate(${stone.tilt} ${stone.x} ${stone.y})`}>
            <ellipse
              cx={stone.x}
              cy={stone.y}
              rx={stone.rx}
              ry={stone.ry}
              fill={stone.fill}
              stroke={stone.stroke}
              strokeWidth="2.2"
            />
            <ellipse
              cx={stone.x - stone.rx * 0.16}
              cy={stone.y - stone.ry * 0.25}
              rx={stone.rx * 0.56}
              ry={stone.ry * 0.34}
              fill={stone.hi}
              opacity="0.48"
            />
          </g>
        ))}

        {/* Inviting ghost guide when carrying a Balancing Stone */}
        {hasToken && (
          <g>
            <ellipse
              cx="60"
              cy={nextSlotY}
              rx="14"
              ry="5.5"
              fill="rgba(34,211,238,0.18)"
              stroke="#22d3ee"
              strokeWidth="1.8"
              strokeDasharray="4 3"
            />
          </g>
        )}
      </svg>
    </div>
  );
}

/**
 * Calm Meditating Ninja Trader sitting cross-legged on a woven mat with a small warm ember light
 * so players can always spot unmasked traders across the dark garden.
 */
export function MeditatingNinjaSVG({
  isDefeated,
  hasPendingTrade
}: {
  isDefeated: boolean;
  hasPendingTrade: boolean;
}) {
  return (
    <div
      data-testid="ninja-meditating-trader"
      data-trade-done={isDefeated ? 'true' : 'false'}
      className="relative w-[10.8cqw] h-[10.8cqw] flex items-center justify-center"
    >
      {/* Small warm incense ember light (always enough to spot caught ninjas without ruining darkness) */}
      <div
        className="absolute inset-[-32%] rounded-full pointer-events-none"
        style={{
          background: isDefeated
            ? 'radial-gradient(circle, rgba(103,232,249,0.28) 0%, transparent 72%)'
            : 'radial-gradient(circle, rgba(251,191,36,0.44) 0%, rgba(245,158,11,0.12) 55%, transparent 74%)'
        }}
      />
      <svg viewBox="0 0 84 78" className="w-full h-full drop-shadow-lg">
        {/* Woven reed cushion */}
        <ellipse cx="42" cy="64" rx="28" ry="8" fill="#78350f" stroke="#1c110a" strokeWidth="2.5" />
        <ellipse cx="42" cy="63" rx="23" ry="5.5" fill="#92400e" />
        {/* Cross-legged dark shinobi robes */}
        <path
          d="M22 61 Q20 50 32 45 L52 45 Q64 50 62 61 Q42 66 22 61 Z"
          fill="#1e293b"
          stroke="#090d16"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path d="M29 44 Q42 35 55 44 L52 57 L32 57 Z" fill="#0f172a" stroke="#090d16" strokeWidth="2.2" />
        {/* Folded hands in calm mudra */}
        <circle cx="42" cy="52" r="4.5" fill="#fde68a" stroke="#1c110a" strokeWidth="1.6" opacity="0.85" />
        {/* Head + Crimson Headband */}
        <circle cx="42" cy="27" r="14.5" fill="#1e293b" stroke="#090d16" strokeWidth="2.8" />
        <path d="M28 24 Q42 20 56 24 L56 29 Q42 25 28 29 Z" fill="#991b1b" stroke="#1c110a" strokeWidth="1.8" />
        <path d="M55 26 L65 23 L62 29 Z" fill="#991b1b" stroke="#1c110a" strokeWidth="1.5" />
        {/* Calm serene eyes (closed lines) */}
        <rect x="33" y="29" width="18" height="6" rx="3" fill="#fed7aa" stroke="#0f172a" strokeWidth="1.4" />
        <path d="M36 32 Q38.5 33.5 41 32 M43 32 Q45.5 33.5 48 32" stroke="#1e293b" strokeWidth="1.5" strokeLinecap="round" fill="none" />
        {/* Tiny glowing incense bowl beside cushion */}
        <circle cx="67" cy="61" r="4.5" fill="#475569" stroke="#0f172a" strokeWidth="1.6" />
        <circle cx="67" cy="58" r="2" fill={hasPendingTrade ? '#fbbf24' : '#67e8f9'} />
      </svg>
    </div>
  );
}

/**
 * Interactive 2.5D Garden Sanctuaries (`shrine_koi_basin`, `shrine_sakura`, `shrine_komainu`, `shrine_lantern_altar`)
 * transforming visibly when restored through Give & Take trades.
 */
export function GardenSanctuarySVG({
  shrineId,
  isDefeated,
  isAlerting
}: {
  shrineId: string;
  isDefeated: boolean;
  isAlerting?: boolean;
}) {
  const glowStyle = isDefeated
    ? { filter: 'drop-shadow(0 0 12px rgba(103,232,249,0.55))' }
    : isAlerting
      ? { filter: 'drop-shadow(0 0 10px rgba(248,113,113,0.75))' }
      : undefined;

  if (shrineId === 'shrine_koi_basin') {
    return (
      <div data-testid="sanctuary-shrine_koi_basin" data-restored={isDefeated ? 'true' : 'false'} className="w-[14cqw] h-[12cqw]" style={glowStyle}>
        <svg viewBox="0 0 120 96" className="w-full h-full drop-shadow-lg">
          {/* Carved stone basin & bridge step */}
          <ellipse cx="60" cy="66" rx="44" ry="20" fill="#475569" stroke="#0f172a" strokeWidth="3" />
          <ellipse cx="60" cy="63" rx="34" ry="13" fill={isDefeated ? '#0891b2' : '#1e293b'} stroke="#0f172a" strokeWidth="2" />
          {/* Bamboo shishi-odoshi spout */}
          <path d="M18 52 L54 34" stroke={isDefeated ? '#15803d' : '#57534e'} strokeWidth="8" strokeLinecap="round" />
          <path d="M18 52 L54 34" stroke="#052e16" strokeWidth="8" strokeLinecap="round" fill="none" opacity="0.25" />
          {isDefeated ? (
            <>
              <path d="M54 35 Q62 46 60 62" stroke="#67e8f9" strokeWidth="3.5" fill="none" strokeLinecap="round" />
              <ellipse cx="60" cy="63" rx="18" ry="6" fill="none" stroke="#a5f3fc" strokeWidth="1.5" opacity="0.8" />
              <circle cx="48" cy="62" r="5" fill="#f472b6" stroke="#831843" strokeWidth="1.4" />
            </>
          ) : (
            <path d="M35 62 L52 66 L68 58" stroke="#0f172a" strokeWidth="2" fill="none" opacity="0.6" />
          )}
        </svg>
      </div>
    );
  }

  if (shrineId === 'shrine_sakura') {
    return (
      <div data-testid="sanctuary-shrine_sakura" data-restored={isDefeated ? 'true' : 'false'} className="w-[12.5cqw] h-[12.5cqw]" style={glowStyle}>
        <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-lg">
          <rect x="24" y="64" width="52" height="20" rx="5" fill="#475569" stroke="#0f172a" strokeWidth="2.8" />
          <rect x="34" y="42" width="32" height="24" rx="4" fill="#64748b" stroke="#0f172a" strokeWidth="2.5" />
          <path d="M26 42 Q50 26 74 42 Z" fill={isDefeated ? '#be123c' : '#334155'} stroke="#0f172a" strokeWidth="2.5" />
          {/* Incense urn & blossoms */}
          <ellipse cx="50" cy="57" rx="10" ry="6" fill="#78350f" stroke="#1c110a" strokeWidth="2" />
          {isDefeated && (
            <>
              <circle cx="34" cy="36" r="6" fill="#fbcfe8" stroke="#be185d" strokeWidth="1.5" />
              <circle cx="66" cy="36" r="6" fill="#fbcfe8" stroke="#be185d" strokeWidth="1.5" />
              <circle cx="50" cy="28" r="7" fill="#f9a8d4" stroke="#be185d" strokeWidth="1.5" />
              <path d="M47 52 Q44 42 50 36 M53 52 Q56 44 51 38" stroke="#fde68a" strokeWidth="2" fill="none" opacity="0.85" />
            </>
          )}
        </svg>
      </div>
    );
  }

  if (shrineId === 'shrine_komainu') {
    return (
      <div data-testid="sanctuary-shrine_komainu" data-restored={isDefeated ? 'true' : 'false'} className="w-[14cqw] h-[12.5cqw]" style={glowStyle}>
        <svg viewBox="0 0 110 98" className="w-full h-full drop-shadow-lg">
          {/* Stone gate plinth */}
          <rect x="18" y="70" width="74" height="18" rx="5" fill="#334155" stroke="#0f172a" strokeWidth="3" />
          {/* Stylized Seated Lion-Dog Silhouette */}
          <path
            d="M34 70 L32 42 Q30 22 50 18 Q72 18 74 38 L78 70 Z"
            fill={isDefeated ? '#64748b' : '#475569'}
            stroke="#0f172a"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <circle cx="44" cy="35" r="3.8" fill={isDefeated ? '#22d3ee' : '#0f172a'} />
          <circle cx="62" cy="35" r="3.8" fill={isDefeated ? '#22d3ee' : '#0f172a'} />
          <path d="M46 47 Q54 52 62 47" stroke="#0f172a" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          {isDefeated && (
            <ellipse cx="54" cy="14" rx="14" ry="5" fill="#67e8f9" opacity="0.55" />
          )}
        </svg>
      </div>
    );
  }

  // `shrine_lantern_altar`
  return (
    <div data-testid="sanctuary-shrine_lantern_altar" data-restored={isDefeated ? 'true' : 'false'} className="w-[11.5cqw] h-[12cqw]" style={glowStyle}>
      <svg viewBox="0 0 90 98" className="w-full h-full drop-shadow-lg">
        <rect x="24" y="72" width="42" height="14" rx="4" fill="#475569" stroke="#0f172a" strokeWidth="2.5" />
        <rect x="36" y="42" width="18" height="32" fill="#64748b" stroke="#0f172a" strokeWidth="2.5" />
        <rect x="28" y="28" width="34" height="20" rx="3" fill={isDefeated ? '#fbbf24' : '#1e293b'} stroke="#0f172a" strokeWidth="2.5" />
        <path d="M20 28 L45 10 L70 28 Z" fill="#334155" stroke="#0f172a" strokeWidth="2.8" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

const REFLECTION_TINT_STYLES: Record<
  ReflectionLightTint,
  { glow: string; dropShadow: string; starColor: string; starText: string; tintWash: string }
> = {
  amber: {
    glow: 'radial-gradient(circle, rgba(253,224,71,0.72) 0%, rgba(245,158,11,0.22) 55%, transparent 74%)',
    dropShadow: 'drop-shadow(0 0 11px rgba(251,191,36,0.95)) sepia(0.38) hue-rotate(-10deg) saturate(1.35)',
    starColor: 'text-amber-200',
    starText: '✦',
    tintWash: 'rgba(251,191,36,0.28)'
  },
  moon: {
    glow: 'radial-gradient(circle, rgba(224,242,254,0.68) 0%, rgba(125,211,252,0.24) 55%, transparent 74%)',
    dropShadow: 'drop-shadow(0 0 11px rgba(186,230,253,0.92)) hue-rotate(8deg) saturate(0.85)',
    starColor: 'text-sky-100',
    starText: '✦',
    tintWash: 'rgba(186,230,253,0.26)'
  },
  lightning: {
    glow: 'radial-gradient(circle, rgba(255,255,255,0.88) 0%, rgba(56,189,248,0.34) 55%, transparent 74%)',
    dropShadow: 'drop-shadow(0 0 14px rgba(224,242,254,1)) saturate(0.75)',
    starColor: 'text-white',
    starText: '✦',
    tintWash: 'rgba(224,242,254,0.36)'
  },
  sweep: {
    glow: 'radial-gradient(circle, rgba(254,249,195,0.75) 0%, rgba(103,232,249,0.25) 55%, transparent 74%)',
    dropShadow: 'drop-shadow(0 0 12px rgba(254,240,138,0.95))',
    starColor: 'text-cyan-100',
    starText: '✦',
    tintWash: 'rgba(165,243,252,0.24)'
  }
};

/**
 * Shiny vs. Matte Floor Collectible:
 * - Shiny pickups reflect any unobstructed ray across the whole garden (no range cap!),
 *   tinted by the light source color (`amber`, `moon`, `lightning`, `sweep`).
 * - Matte pickups never glare from afar and resolve softly in muddled/gray tones under night vision.
 */
export function FloorPickupSVG({
  emoji,
  isShiny,
  isIlluminated,
  reflectionTint = null,
  reflectionIntensity = 1,
  adaptRatio
}: {
  itemId: string;
  emoji: string;
  isShiny: boolean;
  isIlluminated: boolean;
  reflectionTint?: ReflectionLightTint | null;
  reflectionIntensity?: number;
  adaptRatio: number;
}) {
  const effectiveTint: ReflectionLightTint | null = isShiny && isIlluminated ? (reflectionTint || 'amber') : null;
  const tintStyle = effectiveTint ? REFLECTION_TINT_STYLES[effectiveTint] : null;
  const isWarmDirect = reflectionTint === 'amber' && reflectionIntensity >= 0.95;

  const opacity = isShiny
    ? (isIlluminated ? Math.max(0.76, Math.min(1, reflectionIntensity + 0.18)) : 0.2)
    : Math.max(0.36, 0.44 + adaptRatio * 0.52);

  const filter = isShiny
    ? (tintStyle
        ? `brightness(1.22) ${tintStyle.dropShadow}`
        : 'brightness(0.28) saturate(0.2) blur(0.8px)')
    : isWarmDirect
      ? 'brightness(1.06) saturate(1.05)'
      : `brightness(${(0.42 + adaptRatio * 0.44).toFixed(2)}) saturate(${(0.22 + (isIlluminated ? 0.16 : 0.12)).toFixed(2)}) blur(${(1.15 - adaptRatio * 0.7).toFixed(2)}px)`;

  return (
    <div
      data-testid="garden-floor-pickup"
      data-shiny={isShiny ? 'true' : 'false'}
      data-shiny-sparkle={isShiny && isIlluminated ? 'true' : 'false'}
      data-reflection-tint={effectiveTint || 'none'}
      className="relative w-[7.2cqw] h-[7.2cqw] flex items-center justify-center transition-all duration-300"
      style={{ opacity, filter }}
    >
      {tintStyle && (
        <>
          <div
            className="absolute inset-[-38%] rounded-full pointer-events-none animate-ping"
            style={{ background: tintStyle.glow }}
          />
          <div
            className="absolute inset-0 rounded-full pointer-events-none"
            style={{ backgroundColor: tintStyle.tintWash, mixBlendMode: 'color' }}
          />
          <span className={`absolute -top-2 -right-2 text-[2.1cqw] ${tintStyle.starColor} animate-pulse pointer-events-none`}>
            {tintStyle.starText}
          </span>
        </>
      )}
      <span className="text-[4.6cqw] leading-none select-none drop-shadow-md">{emoji}</span>
    </div>
  );
}

function WaterBuffaloSVG({ scaleX, isLit, adaptRatio = 0 }: { scaleX: number; isLit: boolean; adaptRatio?: number }) {
  const blurPx = isLit ? 0 : Number((1.35 - adaptRatio * 0.85).toFixed(2));
  const filter = isLit
    ? 'brightness(1.05) saturate(1.05) drop-shadow(0 2px 5px rgba(251,191,36,0.3))'
    : `brightness(0.26) saturate(0.28) blur(${blurPx}px)`;
  return (
    <svg
      viewBox="0 0 88 60"
      className="w-[11.2cqw] h-[7.6cqw] transition-all duration-300"
      style={{ filter, transform: `scaleX(${scaleX})` }}
    >
      {/* Muddy shallow water ripple */}
      <ellipse cx="44" cy="50" rx="34" ry="7" fill="#1e293b" opacity="0.65" />
      {/* Broad dark slate-charcoal buffalo body */}
      <path
        d="M16 48 Q12 30 28 24 Q48 20 64 26 Q76 32 72 48 Z"
        fill="#334155"
        stroke="#0f172a"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      {/* Head tucked calmly */}
      <ellipse cx="66" cy="37" rx="11" ry="9" fill="#1e293b" stroke="#0f172a" strokeWidth="2.5" />
      {/* Sweeping crescent water-buffalo horns */}
      <path d="M60 30 Q52 16 42 20 Q50 24 58 31 Z" fill="#cbd5e1" stroke="#0f172a" strokeWidth="2" />
      <path d="M68 29 Q78 16 86 21 Q78 25 70 31 Z" fill="#cbd5e1" stroke="#0f172a" strokeWidth="2" />
      {/* Snout */}
      <ellipse cx="68" cy="43" rx="5.5" ry="3.5" fill="#475569" stroke="#0f172a" strokeWidth="1.5" />
    </svg>
  );
}

/**
 * Shared eye-slit glint used identically by hidden ninjas, water buffalo, and critters.
 * Reflects hitting light tint (warm amber from Tōrō rays, cool silver-cyan from Moonlight/Lightning).
 */
function SharedEyeSlitsSVG({
  opacity,
  tint = null
}: {
  opacity: number;
  tint?: ReflectionLightTint | null;
}) {
  if (opacity <= 0.02) return null;
  const fillHex = tint === 'amber' ? '#fef08a' : tint === 'moon' || tint === 'lightning' ? '#e0f2fe' : '#ffffff';
  const glowCss = tint === 'amber'
    ? 'drop-shadow(0 0 6px rgba(251, 191, 36, 0.95))'
    : 'drop-shadow(0 0 5px rgba(224, 242, 254, 0.95))';
  return (
    <svg
      viewBox="0 0 28 10"
      className="w-[3.4cqw] h-[1.2cqw] pointer-events-none"
      style={{
        opacity,
        filter: glowCss
      }}
      aria-hidden="true"
    >
      <path d="M2 5 Q6.5 1 11.5 5 Q6.5 8.5 2 5 Z" fill={fillHex} />
      <path d="M16.5 5 Q21.5 1 26 5 Q21.5 8.5 16.5 5 Z" fill={fillHex} />
    </svg>
  );
}

/**
 * Full-color bold-ink cel-shaded nocturnal critters (eyes shadowed so SharedEyeSlitsSVG aligns cleanly).
 * Rendered dark in shadow and illuminated to vivid full color when hit by real Tōrō raycast light!
 */
function CritterSpriteSVG({ kind, isLit }: { kind: 'frog' | 'owl'; isLit: boolean }) {
  const lightFilter = isLit
    ? 'brightness(1.06) saturate(1.12) drop-shadow(0 2px 6px rgba(251,191,36,0.45))'
    : 'brightness(0.24) saturate(0.25) contrast(1.05)';

  if (kind === 'owl') {
    return (
      <svg
        viewBox="0 0 52 56"
        className="w-[8.2cqw] h-[8.8cqw] transition-all duration-300"
        style={{ filter: lightFilter }}
      >
        <path
          d="M14 14 L10 5 L20 10 Q26 8 32 10 L42 5 L38 14 Q44 23 41 38 Q38 48 26 49 Q14 48 11 38 Q8 23 14 14 Z"
          fill="#7c5238"
          stroke="#1a110b"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <ellipse cx="26" cy="34" rx="9" ry="11" fill="#e7d3b3" stroke="#3b2618" strokeWidth="1.6" />
        <path d="M22 31 Q24 33 26 31 M26 36 Q28 38 30 36" fill="none" stroke="#85583a" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M12 24 Q7 33 13 42 M40 24 Q45 33 39 42" fill="none" stroke="#422a1b" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="20" cy="21" r="5" fill="#543725" />
        <circle cx="32" cy="21" r="5" fill="#543725" />
        <path d="M23 23 L29 23 L26 28 Z" fill="#f59e0b" stroke="#1a110b" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M20 48 L18 52 M22 48 L22 52 M30 48 L30 52 M32 48 L34 52" stroke="#d97706" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 56 44"
      className="w-[8.4cqw] h-[6.6cqw] transition-all duration-300"
      style={{ filter: lightFilter }}
    >
      <path
        d="M12 31 Q6 23 14 17 Q17 9 23 12 Q28 11 33 12 Q39 9 42 17 Q50 23 44 31 Q46 37 36 38 L20 38 Q10 37 12 31 Z"
        fill="#4d8b31"
        stroke="#13260c"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <ellipse cx="28" cy="31" rx="11" ry="6" fill="#d9f99d" stroke="#365314" strokeWidth="1.4" />
      <circle cx="17" cy="24" r="2.2" fill="#365314" opacity="0.65" />
      <circle cx="39" cy="23" r="2.5" fill="#365314" opacity="0.65" />
      <circle cx="21" cy="14" r="3.6" fill="#2f571d" />
      <circle cx="35" cy="14" r="3.6" fill="#2f571d" />
      <path d="M22 23 Q28 26 34 23" fill="none" stroke="#1a2e05" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function LowCoverPropSVG({ kind, phaseSec = 0 }: { kind: 'boulder' | 'reeds'; phaseSec?: number }) {
  if (kind === 'reeds') {
    return (
      <div
        className="animate-garden-wind-sway"
        style={{ animationDelay: `${-phaseSec}s` }}
      >
        <svg viewBox="0 0 80 76" className="w-[12.5cqw] h-[11.5cqw] drop-shadow-md">
          <path d="M18 70 Q14 40 10 14" stroke="#1e4620" strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M28 72 Q26 42 25 8" stroke="#2d6a30" strokeWidth="4.5" strokeLinecap="round" fill="none" />
          <path d="M40 72 Q42 40 44 10" stroke="#1e4620" strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M52 72 Q56 44 62 16" stroke="#2d6a30" strokeWidth="4.2" strokeLinecap="round" fill="none" />
          <path d="M64 70 Q68 46 72 24" stroke="#1e4620" strokeWidth="3.8" strokeLinecap="round" fill="none" />
          <ellipse cx="25" cy="18" rx="3.8" ry="8.5" fill="#5c3a21" stroke="#1c110a" strokeWidth="1.8" />
          <ellipse cx="44" cy="20" rx="3.8" ry="8.5" fill="#5c3a21" stroke="#1c110a" strokeWidth="1.8" />
        </svg>
      </div>
    );
  }
  return (
    <svg viewBox="0 0 110 74" className="w-[15.5cqw] h-[10.5cqw] drop-shadow-lg">
      <path
        d="M10 58 Q8 34 26 22 Q48 8 78 18 Q100 28 98 58 Q74 68 38 66 Q16 64 10 58 Z"
        fill="#64748b"
        stroke="#0f172a"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <path d="M24 28 Q48 16 74 23" fill="none" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
      <path d="M18 48 Q26 38 36 46 Q28 54 18 48 Z" fill="#4d7c0f" stroke="#1a2e05" strokeWidth="1.8" />
      <path d="M72 34 Q82 28 90 38 Q80 44 72 34 Z" fill="#4d7c0f" stroke="#1a2e05" strokeWidth="1.8" />
    </svg>
  );
}

/** Wind-swaying plants, shrubs, ferns & pampas plumes creating organic breeze & misdirection. */
function WindFoliageSVG({ foliage }: { foliage: WindFoliageSpec }) {
  const scale = foliage.scale ?? 1;
  const swayClass = foliage.gusty ? 'animate-garden-gust-rustle' : 'animate-garden-wind-sway';
  const delayStyle = { animationDelay: `${-foliage.phaseSec}s` };

  if (foliage.kind === 'pampas') {
    return (
      <div className={swayClass} style={{ ...delayStyle, transform: `scale(${scale})` }}>
        <svg viewBox="0 0 70 78" className="w-[8.8cqw] h-[9.8cqw] drop-shadow-md">
          <path d="M32 74 Q22 46 14 22" stroke="#3f6212" strokeWidth="2.8" strokeLinecap="round" fill="none" />
          <path d="M35 74 Q34 42 32 14" stroke="#4d7c0f" strokeWidth="3" strokeLinecap="round" fill="none" />
          <path d="M38 74 Q46 46 56 22" stroke="#3f6212" strokeWidth="2.8" strokeLinecap="round" fill="none" />
          <ellipse cx="14" cy="20" rx="4.2" ry="9" transform="rotate(-18 14 20)" fill="#cbd5e1" stroke="#334155" strokeWidth="1.4" opacity="0.92" />
          <ellipse cx="32" cy="13" rx="4.5" ry="10" transform="rotate(-4 32 13)" fill="#e2e8f0" stroke="#334155" strokeWidth="1.4" opacity="0.95" />
          <ellipse cx="56" cy="20" rx="4.2" ry="9" transform="rotate(18 56 20)" fill="#cbd5e1" stroke="#334155" strokeWidth="1.4" opacity="0.9" />
        </svg>
      </div>
    );
  }

  if (foliage.kind === 'bamboo') {
    return (
      <div className={swayClass} style={{ ...delayStyle, transform: `scale(${scale})` }}>
        <svg viewBox="0 0 64 90" className="w-[7.5cqw] h-[11.2cqw] drop-shadow-md">
          <path d="M22 86 Q20 50 18 10" stroke="#166534" strokeWidth="4.2" strokeLinecap="round" fill="none" />
          <path d="M34 86 Q36 52 40 16" stroke="#15803d" strokeWidth="3.8" strokeLinecap="round" fill="none" />
          <path d="M46 86 Q49 56 54 28" stroke="#14532d" strokeWidth="3.2" strokeLinecap="round" fill="none" />
          <path d="M18 28 Q8 22 4 28 Q12 33 18 28 Z" fill="#22c55e" stroke="#052e16" strokeWidth="1.2" opacity="0.85" />
          <path d="M40 24 Q52 18 56 25 Q46 29 40 24 Z" fill="#4ade80" stroke="#052e16" strokeWidth="1.2" opacity="0.82" />
          <path d="M20 48 Q30 40 35 47 Q26 52 20 48 Z" fill="#22c55e" stroke="#052e16" strokeWidth="1.2" opacity="0.85" />
        </svg>
      </div>
    );
  }

  if (foliage.kind === 'fern') {
    return (
      <div className="animate-garden-wind-sway" style={{ ...delayStyle, transform: `scale(${scale})` }}>
        <svg viewBox="0 0 74 52" className="w-[8.6cqw] h-[6.2cqw] drop-shadow-sm">
          <path d="M37 46 Q20 34 8 20 Q24 22 37 46 Z" fill="#15803d" stroke="#052e16" strokeWidth="1.6" />
          <path d="M37 46 Q35 24 37 6 Q46 24 37 46 Z" fill="#16a34a" stroke="#052e16" strokeWidth="1.6" />
          <path d="M37 46 Q54 34 66 20 Q50 22 37 46 Z" fill="#15803d" stroke="#052e16" strokeWidth="1.6" />
        </svg>
      </div>
    );
  }

  return (
    <div className={swayClass} style={{ ...delayStyle, transform: `scale(${scale})` }}>
      <svg viewBox="0 0 80 60" className="w-[9.5cqw] h-[7.2cqw] drop-shadow-md">
        <path
          d="M12 46 Q10 26 26 20 Q36 8 52 16 Q68 18 70 40 Q60 52 38 52 Q18 52 12 46 Z"
          fill="#1e4620"
          stroke="#052e16"
          strokeWidth="2.4"
        />
        <path d="M22 32 Q32 22 44 30 Q34 38 22 32 Z" fill="#2d6a30" opacity="0.85" />
        <path d="M44 26 Q54 20 62 30 Q52 36 44 26 Z" fill="#3f7d20" opacity="0.8" />
      </svg>
    </div>
  );
}

function KawarimiLogSVG() {
  return (
    <svg viewBox="0 0 48 42" className="w-[7.6cqw] h-[6.8cqw] drop-shadow-lg">
      <rect x="10" y="13" width="28" height="22" rx="6" fill="#78492a" stroke="#1c110a" strokeWidth="2.5" />
      <ellipse cx="24" cy="14" rx="14" ry="5" fill="#b07d52" stroke="#1c110a" strokeWidth="2.2" />
      <ellipse cx="24" cy="14" rx="8" ry="2.5" fill="none" stroke="#6b3e1f" strokeWidth="1.2" />
      <rect x="9" y="21" width="30" height="4.5" rx="1.5" fill="#991b1b" stroke="#1c110a" strokeWidth="1.8" />
      <path d="M38 22 L45 19 L42 25 Z" fill="#991b1b" stroke="#1c110a" strokeWidth="1.5" />
      <path d="M24 11 Q29 4 36 8 Q30 13 24 11 Z" fill="#4d7c0f" stroke="#1a2e05" strokeWidth="1.6" />
    </svg>
  );
}

function PropImage({
  prop,
  restorationProgress
}: {
  prop: GardenPropSpec;
  restorationProgress: number;
}) {
  if (prop.kind === 'sakura') {
    const bloomOpacity = Math.max(0, Math.min(1, restorationProgress * 1.15));
    const swayDelay = `${-((prop.x % 5) * 0.7).toFixed(1)}s`;
    return (
      <div
        className="relative animate-garden-tree-sway"
        style={{ width: `${prop.widthCqw}cqw`, height: `${prop.heightCqw}cqw`, animationDelay: swayDelay }}
      >
        <img
          src="./sprites/sakura_dormant.png"
          alt="Dormant Sakura"
          className="w-full h-full object-contain select-none pointer-events-none drop-shadow-lg"
          style={{ opacity: 1 - bloomOpacity * 0.85 }}
          draggable={false}
        />
        {bloomOpacity > 0.02 && (
          <img
            src="./sprites/sakura_blooming.png"
            alt="Blooming Sakura"
            className="absolute inset-0 w-full h-full object-contain select-none pointer-events-none drop-shadow-lg transition-opacity duration-700"
            style={{ opacity: bloomOpacity }}
            draggable={false}
          />
        )}
        {/* Fluttering wind-rustled leaf/blossom canopy tufts */}
        {[
          { left: '22%', top: '16%', delay: swayDelay },
          { left: '66%', top: '22%', delay: '-1.3s' },
          { left: '44%', top: '10%', delay: '-2.1s' }
        ].map((tuft, idx) => (
          <div
            key={idx}
            className="absolute w-[3.6cqw] h-[2.4cqw] pointer-events-none animate-garden-leaf-flutter"
            style={{ left: tuft.left, top: tuft.top, animationDelay: tuft.delay, opacity: 0.72 }}
          >
            <svg viewBox="0 0 36 24" className="w-full h-full">
              <ellipse
                cx="12"
                cy="12"
                rx="9"
                ry="5"
                transform="rotate(-18 12 12)"
                fill={bloomOpacity > 0.4 ? '#f9a8d4' : '#1e4620'}
                stroke="#0f172a"
                strokeWidth="1.2"
              />
              <ellipse
                cx="24"
                cy="11"
                rx="8"
                ry="4.5"
                transform="rotate(20 24 11)"
                fill={bloomOpacity > 0.4 ? '#fbcfe8' : '#2d6a30'}
                stroke="#0f172a"
                strokeWidth="1.2"
              />
            </svg>
          </div>
        ))}
      </div>
    );
  }

  const src = prop.kind === 'obelisk' ? './sprites/obelisk_stone.png' : './sprites/terracotta_warrior.png';
  const alt = prop.kind === 'obelisk' ? 'Stone Obelisk' : 'Terracotta Guardian';
  return (
    <div className="relative" style={{ width: `${prop.widthCqw}cqw`, height: `${prop.heightCqw}cqw` }}>
      <img
        src={src}
        alt={alt}
        className="w-full h-full object-contain select-none pointer-events-none drop-shadow-lg"
        draggable={false}
      />
      {prop.kind === 'obelisk' && restorationProgress > 0.2 && (
        <div
          className="absolute inset-x-[32%] top-[24%] bottom-[26%] rounded-full pointer-events-none blur-[6px] transition-opacity duration-700"
          style={{
            background: 'radial-gradient(circle, rgba(94,234,212,0.55) 0%, transparent 72%)',
            opacity: Math.min(0.85, restorationProgress)
          }}
        />
      )}
    </div>
  );
}

/**
 * 2.5-Screen Moonlit Zen Garden Terraces Background (`zIndex: 0`):
 * - Terrace 3 (Summit, y: 0..35%): Moonlit Shrine Peaks & Zen Cairn Dais
 * - Terrace 2 (Middle, y: 36..67%): Raked Sand Courtyard, Koi Pond & Terracotta Gallery
 * - Terrace 1 (Lower, y: 68..100%): Tea Pavilion Entry, Honor Walkway & Ascending Stone Steps
 */
export function NinjaGardenBackground() {
  return (
    <div
      className="absolute inset-0 pointer-events-none overflow-hidden select-none"
      style={{ background: 'linear-gradient(180deg, #091020 0%, #132038 42%, #172740 100%)' }}
    >
      <svg viewBox="0 0 1000 2500" preserveAspectRatio="none" className="absolute inset-0 w-full h-full opacity-92">
        <defs>
          <radialGradient id="ng-moon-glow" cx="50%" cy="6%" r="32%">
            <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.28" />
            <stop offset="55%" stopColor="#7dd3fc" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#091020" stopOpacity="0" />
          </radialGradient>
          <pattern id="ng-sand-ripples" width="54" height="28" patternUnits="userSpaceOnUse">
            <path d="M0 14 Q13.5 7 27 14 T54 14" fill="none" stroke="#94a3b8" strokeWidth="1.3" opacity="0.16" />
          </pattern>
        </defs>

        <rect width="1000" height="2500" fill="url(#ng-moon-glow)" />

        {/* Distant Misty Mountain Silhouette & Moon */}
        <path d="M0 240 Q180 95 360 185 Q520 45 690 165 Q850 85 1000 215 L1000 0 L0 0 Z" fill="#070c17" opacity="0.88" />
        <circle cx="835" cy="96" r="40" fill="#e2e8f0" opacity="0.9" />
        <circle cx="822" cy="88" r="33" fill="#cbd5e1" opacity="0.25" />

        {/* Terrace 3 — Summit Moonstone Courtyard */}
        <rect x="115" y="140" width="810" height="720" rx="44" fill="#1e293b" stroke="#334155" strokeWidth="4" opacity="0.62" />
        <rect x="132" y="158" width="776" height="684" rx="36" fill="url(#ng-sand-ripples)" />
        <ellipse cx="500" cy="275" rx="145" ry="72" fill="#25334b" stroke="#475569" strokeWidth="3.5" opacity="0.8" />

        {/* Terrace 3 → 2 Retaining Wall & Central Stone Steps */}
        <path d="M90 878 L935 878" stroke="#0f172a" strokeWidth="16" strokeLinecap="round" opacity="0.85" />
        <path d="M90 874 L935 874" stroke="#475569" strokeWidth="4" strokeLinecap="round" opacity="0.6" />
        {[835, 868, 901].map((sy, idx) => (
          <rect key={idx} x="430" y={sy} width="140" height="22" rx="6" fill="#334155" stroke="#0f172a" strokeWidth="2.5" />
        ))}

        {/* Terrace 2 — Middle Koi Pond & Terracotta Gallery */}
        <rect x="115" y="920" width="820" height="740" rx="44" fill="#1b2638" stroke="#334155" strokeWidth="4" opacity="0.6" />
        <rect x="132" y="938" width="786" height="704" rx="36" fill="url(#ng-sand-ripples)" />
        <ellipse cx="500" cy="1285" rx="155" ry="88" fill="none" stroke="#cbd5e1" strokeWidth="2.2" strokeDasharray="9 7" opacity="0.16" />

        {/* Terrace 2 → 1 Retaining Wall & Central Stone Steps */}
        <path d="M90 1678 L935 1678" stroke="#0f172a" strokeWidth="16" strokeLinecap="round" opacity="0.85" />
        <path d="M90 1674 L935 1674" stroke="#475569" strokeWidth="4" strokeLinecap="round" opacity="0.6" />
        {[1635, 1668, 1701].map((sy, idx) => (
          <rect key={idx} x="415" y={sy} width="150" height="22" rx="6" fill="#334155" stroke="#0f172a" strokeWidth="2.5" />
        ))}

        {/* Terrace 1 — Lower Bamboo Gate & Tea Pavilion */}
        <rect x="165" y="1720" width="770" height="690" rx="44" fill="#1e293b" stroke="#334155" strokeWidth="4" opacity="0.62" />
        <rect x="182" y="1738" width="736" height="654" rx="36" fill="url(#ng-sand-ripples)" />

        {/* Winding Ascending Zen Stepping Stones (Terrace 1 → 2 → 3) */}
        {[
          [200, 2290], [285, 2210], [375, 2110], [450, 1980], [485, 1840],
          [490, 1520], [510, 1380], [500, 1140], [500, 990],
          [500, 740], [500, 560], [500, 410]
        ].map(([sx, sy], i) => (
          <ellipse key={i} cx={sx} cy={sy} rx="26" ry="15" fill="#334155" stroke="#0f172a" strokeWidth="3" opacity="0.78" />
        ))}

        {/* Tea Pavilion Left Honor Walkway */}
        <rect x="30" y="1780" width="108" height="640" rx="22" fill="#231c1a" stroke="#44362f" strokeWidth="3.5" opacity="0.9" />
        <line x1="50" y1="1800" x2="50" y2="2395" stroke="#78350f" strokeWidth="2.4" opacity="0.45" />
        <line x1="118" y1="1800" x2="118" y2="2395" stroke="#78350f" strokeWidth="2.4" opacity="0.45" />

        {/* Framing Bamboo Groves */}
        {[18, 42, 956, 980].map((bx, i) => (
          <g key={i} opacity="0.5">
            <line x1={bx} y1="140" x2={bx + (i % 2 === 0 ? 12 : -10)} y2="2440" stroke="#0f2922" strokeWidth="11" />
            <line x1={bx} y1="140" x2={bx + (i % 2 === 0 ? 12 : -10)} y2="2440" stroke="#1e463a" strokeWidth="4.5" />
          </g>
        ))}
      </svg>
    </div>
  );
}

export interface NinjaSurrenderOfferState {
  ninjaId: string;
  x: number;
  y: number;
  stage: 'stepping_out' | 'bowing_offer';
}

export interface NinjaWalkOffState {
  ninjaId: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  startedAt: number;
}

export interface NinjaGardenOverlayProps {
  puzzleEntities: readonly PuzzleEntity[];
  defeated: readonly string[];
  foundNinjaIds: readonly string[];
  heroPos: Point2D;
  litBraziers: readonly string[];
  adaptationMoves: number;
  settings: NinjaGardenSettings;
  hidingSlots: Record<string, string>;
  critters: readonly NinjaCritterState[];
  vanishGhosts: readonly NinjaVanishGhost[];
  hideUntilMap: Record<string, number>;
  decoyLogs: ReadonlyArray<{ id: string; x: number; y: number }>;
  surrenderOffer: NinjaSurrenderOfferState | null;
  walkOffs: readonly NinjaWalkOffState[];
  sweepActive: boolean;
  lightningActive: boolean;
  spookedSpotId: string | null;
  spookReason: 'bright' | 'adapting' | 'hidden' | null;
  tappedPropId: string | null;
  gameTime: number;
  hintedEntityId: string | null;
  onCatchNinja: (ninja: PuzzleEntity, spot: HidingSpotSpec, e: MouseEvent) => void;
  onAcceptSurrender: (e: MouseEvent) => void;
  onClickCritter: (critter: NinjaCritterState, e: MouseEvent) => void;
  onToggleBrazier: (brazier: GardenBrazierSpec, e: MouseEvent) => void;
  onTapProp: (prop: GardenPropSpec, e: MouseEvent) => void;
}

/**
 * Computes visual styling for each ninja pose based on `hidingMethod` & live hide/peek state:
 * - Cover hiders peek out only during `peeking` (using rotated `ninja_peek_over.png` for `edge_peek`
 *   and upright `ninja_peek_over.png` for `top_peek` / `pond_reed`), and vanish behind cover when `ducked`/`hidden`.
 * - Shadow hiders flush out into full-color exposed crouch (`! ☀️`) when hit by real raycast light.
 */
function resolveNinjaVisualPose(
  spot: HidingSpotSpec,
  peekState: 'ducked' | 'hidden' | 'peeking' | 'exposed_light',
  peekProgress: number,
  isRevealing: boolean
): {
  spriteSrc: string;
  bodyOpacity: number;
  imgFilter: string;
  rotationDeg: number;
  slideXPct: number;
  slideYPct: number;
  spriteSize: string;
  eyeLeftPct: number;
  eyeTopPct: number;
} {
  if (isRevealing) {
    return {
      spriteSrc: './sprites/ninja_revealed.png',
      bodyOpacity: 1,
      imgFilter: 'drop-shadow(0 0 12px rgba(251,191,36,0.7))',
      rotationDeg: 0,
      slideXPct: 0,
      slideYPct: -8,
      spriteSize: '11.2cqw',
      eyeLeftPct: 49.5,
      eyeTopPct: 33.0
    };
  }

  if (peekState === 'exposed_light') {
    return {
      spriteSrc: './sprites/ninja_scatter.png',
      bodyOpacity: 1,
      imgFilter: 'brightness(1.08) drop-shadow(0 0 10px rgba(251,191,36,0.8))',
      rotationDeg: 0,
      slideXPct: 0,
      slideYPct: -4,
      spriteSize: '10.6cqw',
      eyeLeftPct: 50,
      eyeTopPct: 32
    };
  }

  if (peekState === 'ducked' || peekState === 'hidden') {
    return {
      spriteSrc: './sprites/ninja_peek_over.png',
      bodyOpacity: 0,
      imgFilter: 'none',
      rotationDeg: 0,
      slideXPct: 0,
      slideYPct: 0,
      spriteSize: '9.4cqw',
      eyeLeftPct: 49.9,
      eyeTopPct: 61.2
    };
  }

  // `peeking` state: slide into frame smoothly based on `peekProgress`
  const slideOut = 0.35 + 0.65 * peekProgress;

  if (spot.method === 'edge_peek') {
    // Rotate flat bottom of `ninja_peek_over.png` flush against the prop's vertical edge!
    const rot = spot.peekSide === 'left' ? -90 : 90;
    const dirX = spot.peekSide === 'left' ? -1 : 1;
    return {
      spriteSrc: './sprites/ninja_peek_over.png',
      bodyOpacity: 0.96,
      imgFilter: 'brightness(0.62) contrast(1.06)',
      rotationDeg: rot,
      slideXPct: dirX * (28 * slideOut),
      slideYPct: 0,
      spriteSize: '8.8cqw',
      eyeLeftPct: 49.9,
      eyeTopPct: 61.2
    };
  }

  if (spot.method === 'top_peek' || spot.method === 'pond_reed') {
    return {
      spriteSrc: './sprites/ninja_peek_over.png',
      bodyOpacity: 0.96,
      imgFilter: spot.method === 'pond_reed' ? 'brightness(0.55) saturate(0.8)' : 'brightness(0.65) contrast(1.06)',
      rotationDeg: 0,
      slideXPct: 0,
      slideYPct: -28 * slideOut,
      spriteSize: spot.method === 'top_peek' ? '9.2cqw' : '8.4cqw',
      eyeLeftPct: 49.9,
      eyeTopPct: 61.2
    };
  }

  if (spot.method === 'canopy_perch') {
    const rot = spot.peekSide === 'left' ? -135 : 135;
    return {
      spriteSrc: './sprites/ninja_peek_over.png',
      bodyOpacity: 0.88,
      imgFilter: 'brightness(0.42) contrast(1.08)',
      rotationDeg: rot,
      slideXPct: 0,
      slideYPct: 14 * slideOut,
      spriteSize: '8.0cqw',
      eyeLeftPct: 49.9,
      eyeTopPct: 61.2
    };
  }

  if (spot.method === 'buffalo_herd') {
    const rot = spot.peekSide === 'left' ? -38 : 38;
    return {
      spriteSrc: './sprites/ninja_peek_over.png',
      bodyOpacity: 0.92,
      imgFilter: 'brightness(0.48) contrast(1.1)',
      rotationDeg: rot,
      slideXPct: spot.peekSide === 'left' ? -10 * slideOut : 10 * slideOut,
      slideYPct: -14 * slideOut,
      spriteSize: '8.4cqw',
      eyeLeftPct: 49.9,
      eyeTopPct: 61.2
    };
  }

  if (spot.method === 'statue_mimic') {
    return {
      spriteSrc: './sprites/ninja_revealed.png',
      bodyOpacity: 0.95,
      imgFilter: 'sepia(0.88) hue-rotate(-14deg) saturate(0.72) brightness(0.68) contrast(1.08)',
      rotationDeg: Math.round((peekProgress - 0.5) * 4),
      slideXPct: 0,
      slideYPct: 0,
      spriteSize: '11.0cqw',
      eyeLeftPct: 49.2,
      eyeTopPct: 32.6
    };
  }

  // `ground_shadow` peeking subtly while still inside real shadow
  return {
    spriteSrc: './sprites/ninja_scatter_shadow.png',
    bodyOpacity: 0.82,
    imgFilter: 'none',
    rotationDeg: -10,
    slideXPct: 0,
    slideYPct: -4 * slideOut,
    spriteSize: '9.8cqw',
    eyeLeftPct: 68,
    eyeTopPct: 30
  };
}

/**
 * Interactive 2.5D Vertical Ninja Stone Garden Overlay (V2):
 * - True 2D raycast shadows computed from `ObstacleSegment` hulls around props, Moonlight, and lit Tōrōs.
 * - Fixed clickable Tōrō stone lanterns replacing handheld lantern:
 *   light flushes `ground_shadow` ninjas wide open (`! ☀️`), whereas `behind` ninjas duck away from light!
 * - True Hide ↔ Peek rhythms using rotated & upright `ninja_peek_over.png`.
 * - Sleight-of-hand vanishes (`vanishGhosts`) revealing ONLY where ninjas WERE (zero trajectory trails).
 */
export function NinjaGardenOverlay({
  puzzleEntities,
  defeated,
  foundNinjaIds,
  heroPos,
  litBraziers,
  adaptationMoves,
  settings,
  hidingSlots,
  critters,
  vanishGhosts,
  hideUntilMap,
  decoyLogs,
  surrenderOffer,
  walkOffs,
  sweepActive,
  lightningActive,
  spookedSpotId,
  spookReason,
  tappedPropId,
  gameTime,
  hintedEntityId,
  onCatchNinja,
  onAcceptSurrender,
  onClickCritter,
  onToggleBrazier
}: NinjaGardenOverlayProps) {
  const [localTime, setLocalTime] = useState(0);
  const [animNow, setAnimNow] = useState(() => Date.now());

  const hasMovingCritter = critters.some(
    c => Boolean(c.prevPerchId && c.moveStartedAt && (animNow - c.moveStartedAt) < (c.moveDurationMs || 2400))
  );

  useEffect(() => {
    if (gameTime > 0 || typeof window === 'undefined') return;
    const start = Date.now();
    const intervalMs = (hasMovingCritter || walkOffs.length > 0) ? 55 : 110;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setLocalTime(now - start);
      setAnimNow(now);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [gameTime, hasMovingCritter, walkOffs.length]);

  const effectiveTime = gameTime > 0 ? gameTime : localTime;
  const cycleNow = animNow;

  const ninjaEntities = useMemo(
    () => puzzleEntities.filter(e => e.id.startsWith('ninja_')),
    [puzzleEntities]
  );
  const goalEntity = useMemo(
    () => puzzleEntities.find(e => e.isGoal),
    [puzzleEntities]
  );

  const sanctuaryEntities = useMemo(
    () => puzzleEntities.filter(e => e.id.startsWith('shrine_')),
    [puzzleEntities]
  );
  const restoredShrineCount = sanctuaryEntities.filter(s => defeated.includes(s.id)).length;
  const sakuraLit = defeated.includes('shrine_sakura');
  const koiRestored = defeated.includes('shrine_koi_basin');
  const isRaining = restoredShrineCount < Math.min(2, Math.max(1, sanctuaryEntities.length));

  const totalNinjas = Math.max(1, ninjaEntities.length);
  const totalCairnPhases = Math.max(1, goalEntity?.maxPhases || totalNinjas);
  let cairnCompletedPhases = 0;
  if (goalEntity) {
    if (defeated.includes(goalEntity.id)) {
      cairnCompletedPhases = totalCairnPhases;
    } else {
      for (let k = 1; k < totalCairnPhases; k++) {
        if (defeated.includes(`${goalEntity.id}#p${k}`)) cairnCompletedPhases = k;
        else break;
      }
    }
  }
  const foundNinjaCount = ninjaEntities.filter(n => foundNinjaIds.includes(n.id) || defeated.includes(n.id)).length;
  const restorationProgress = Math.min(
    1,
    (cairnCompletedPhases / totalCairnPhases) * 0.45 +
      (restoredShrineCount / Math.max(1, sanctuaryEntities.length)) * 0.35 +
      (foundNinjaCount / totalNinjas) * 0.2
  );
  const sakuraProgress = sakuraLit ? 1 : restorationProgress;

  // Real 2D Raycast Polygons (Moonlight + lit Tōrōs + Hero Quick Light Sweep)
  const obstacleSegments = useMemo(() => getNinjaGardenObstacleSegments(GARDEN_SCREENS), []);
  const moonlightPoly = useMemo(
    () => computeMoonlightPolygon(obstacleSegments, GARDEN_SCREENS),
    [obstacleSegments]
  );
  const brazierPolygons = useMemo(
    () => computeBrazierLightPolygons(litBraziers, obstacleSegments, GARDEN_SCREENS),
    [litBraziers, obstacleSegments]
  );
  const sweepPolygon = useMemo(
    () => (sweepActive ? computeSweepLightPolygon(heroPos, obstacleSegments, GARDEN_SCREENS) : null),
    [sweepActive, heroPos, obstacleSegments]
  );

  const moonlightPointsStr = useMemo(
    () => moonlightPoly.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' '),
    [moonlightPoly]
  );
  const sweepPointsStr = useMemo(
    () => (sweepPolygon ? sweepPolygon.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ') : ''),
    [sweepPolygon]
  );

  const heroInLight = isPointInBrazierLight(heroPos, brazierPolygons, GARDEN_SCREENS);
  const adaptRatio = heroInLight
    ? 0
    : settings.adaptMoves <= 0
      ? 1
      : Math.min(1, adaptationMoves / settings.adaptMoves);
  const isDarkAdapted = !heroInLight && adaptRatio >= 1;
  const leafCount = Math.round(8 + settings.windIntensity * 11);
  const hintedSpotId = hintedEntityId ? hidingSlots[hintedEntityId] : null;
  const activeOccupiedSpotIds = new Set(
    ninjaEntities
      .filter(n => !foundNinjaIds.includes(n.id) && !defeated.includes(n.id))
      .map(n => hidingSlots[n.id] || (n.hidingSpotId as string))
  );

  // Fleeting pareidolia dark mirage (~580ms shimmer in an empty unlit spot every ~4.6s)
  let activeMirageSpot: HidingSpotSpec | null = null;
  let mirageOpacity = 0;
  if (!lightningActive && adaptRatio < 1 && effectiveTime > 600) {
    const mirageWindowMs = 4600;
    const phaseMs = effectiveTime % mirageWindowMs;
    if (phaseMs < 580) {
      const candidateSpots = HIDING_SPOTS.filter(
        s => !activeOccupiedSpotIds.has(s.id) && !isPointInBrazierLight(s, brazierPolygons, GARDEN_SCREENS)
      );
      if (candidateSpots.length > 0) {
        const slotIndex = Math.floor(effectiveTime / mirageWindowMs) % candidateSpots.length;
        activeMirageSpot = candidateSpots[slotIndex];
        mirageOpacity = Number((Math.sin((phaseMs / 580) * Math.PI) * 0.28).toFixed(2));
      }
    }
  }

  return (
    <>
      {/* Progressive Koi Pond in Terrace 2 */}
      <div
        data-testid="ninja-koi-pond"
        className="absolute transform -translate-x-1/2 -translate-y-1/2 pointer-events-none"
        style={{ left: '28%', top: '54%', width: '25cqw', height: '19cqw', zIndex: 5 }}
      >
        <svg viewBox="0 0 240 170" className="w-full h-full">
          <defs>
            <radialGradient id="ng-pond-grad" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor={koiRestored || restorationProgress > 0.35 ? '#0e7490' : '#0f172a'} />
              <stop offset="75%" stopColor={koiRestored || restorationProgress > 0.35 ? '#155e75' : '#09111e'} />
              <stop offset="100%" stopColor="#1e293b" />
            </radialGradient>
          </defs>
          <path
            d="M25 82 Q28 24 112 20 Q206 18 218 80 Q222 146 122 150 Q26 148 25 82 Z"
            fill="url(#ng-pond-grad)"
            stroke="#475569"
            strokeWidth="5"
          />
          <g style={{ opacity: koiRestored ? 1 : 0.3 + restorationProgress * 0.7 }}>
            <circle cx="72" cy="64" r="13" fill="#166534" stroke="#052e16" strokeWidth="2" />
            <circle cx="165" cy="108" r="15" fill="#15803d" stroke="#052e16" strokeWidth="2" />
            {(koiRestored || restorationProgress > 0.25) && (
              <>
                <circle cx="72" cy="64" r="5" fill="#f9a8d4" />
                <circle cx="165" cy="108" r="6" fill="#fbcfe8" />
                <ellipse
                  cx={110 + Math.sin(effectiveTime * 0.0012) * 28}
                  cy={86 + Math.cos(effectiveTime * 0.0012) * 14}
                  rx="11"
                  ry="5"
                  fill="#fb923c"
                  opacity="0.88"
                />
                <ellipse
                  cx={140 + Math.cos(effectiveTime * 0.0009) * 22}
                  cy={68 + Math.sin(effectiveTime * 0.0009) * 10}
                  rx="9"
                  ry="4"
                  fill="#fde047"
                  opacity="0.82"
                />
              </>
            )}
          </g>
          <ellipse
            cx="120"
            cy="88"
            rx={32 + (effectiveTime * 0.01) % 24}
            ry={14 + ((effectiveTime * 0.005) % 10)}
            fill="none"
            stroke="#67e8f9"
            strokeWidth="1.5"
            opacity={Math.max(0.08, restorationProgress * 0.45)}
          />
        </svg>
      </div>

      {/* Plane 1: Ground-Plane Cast Raycast Shadows + Prop Contact Anchors (`zIndex: 12`, below all props & characters) */}
      <div
        data-testid="ninja-ground-shadows-layer"
        className="absolute inset-0 pointer-events-none"
        style={{ zIndex: 12 }}
      >
        <svg viewBox="0 0 100 250" preserveAspectRatio="none" className="w-full h-full pointer-events-none">
          <defs>
            <filter id="ng-penumbra-blur" x="-8%" y="-8%" width="116%" height="116%">
              <feGaussianBlur stdDeviation="0.48" />
            </filter>
            <radialGradient id="ng-ground-brazier-cut" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#000000" />
              <stop offset="72%" stopColor="#262626" />
              <stop offset="100%" stopColor="#999999" />
            </radialGradient>
            {brazierPolygons.map(poly => (
              <clipPath key={`gclip-${poly.id}`} id={`ng-g-brazier-clip-${poly.id}`}>
                <polygon points={poly.points.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')} />
              </clipPath>
            ))}
            <mask id="ng-ground-shadow-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="250">
              {/* Angled diagonal moonlight cast shadows remain dark wherever rays cannot reach */}
              <g filter="url(#ng-penumbra-blur)">
                <rect x="0" y="0" width="100" height="250" fill="#ffffff" />
                {moonlightPointsStr && (
                  <polygon points={moonlightPointsStr} fill={lightningActive ? '#000000' : '#141414'} />
                )}
                {sweepPointsStr && (
                  <clipPath id="ng-g-sweep-clip">
                    <polygon points={sweepPointsStr} />
                  </clipPath>
                )}
                {sweepPointsStr && (
                  <circle
                    cx={heroPos.x}
                    cy={heroPos.y * GARDEN_SCREENS}
                    r={SWEEP_RADIUS}
                    fill="#000000"
                    clipPath="url(#ng-g-sweep-clip)"
                  />
                )}
                {brazierPolygons.map(poly => (
                  <circle
                    key={`gmask-${poly.id}`}
                    cx={poly.x}
                    cy={poly.y * GARDEN_SCREENS}
                    r={poly.radius}
                    fill="url(#ng-ground-brazier-cut)"
                    clipPath={`url(#ng-g-brazier-clip-${poly.id})`}
                  />
                ))}
              </g>
            </mask>
          </defs>

          {/* Diagonal Cast Shadow Cones Across Sand & Pathways */}
          <rect
            x="0"
            y="0"
            width="100"
            height="250"
            fill="#040814"
            fillOpacity={lightningActive ? 0.12 : 0.78}
            mask="url(#ng-ground-shadow-mask)"
          />

          {/* Soft 2.5D Grounding Base Contact Shadows Under Every Prop */}
          {GARDEN_PROPS.map(prop => (
            <ellipse
              key={`base-shadow-${prop.id}`}
              cx={prop.x + 0.6}
              cy={prop.y * GARDEN_SCREENS + (prop.blocker.offsetYCqw ?? 0) + prop.blocker.hCqw * 0.34}
              rx={prop.blocker.wCqw * 0.85}
              ry={2.6}
              fill="#040814"
              opacity="0.48"
            />
          ))}
          {LOW_COVER_PROPS.map(cover => (
            <ellipse
              key={`base-low-shadow-${cover.id}`}
              cx={cover.x + 0.5}
              cy={cover.y * GARDEN_SCREENS + 1.4}
              rx={cover.kind === 'boulder' ? 6.2 : 4.8}
              ry={2.1}
              fill="#040814"
              opacity="0.42"
            />
          ))}
        </svg>
      </div>

      {/* 2.5D Props (Sakura, Obelisks, Terracotta Warriors) */}
      {GARDEN_PROPS.map(prop => {
        const zIdx = Math.round(prop.y * 2.5);
        const isTapped = tappedPropId === prop.id;
        return (
          <div
            key={prop.id}
            data-testid={`garden-prop-${prop.id}`}
            className={`absolute transform -translate-x-1/2 -translate-y-[78%] pointer-events-none transition-transform duration-150 ${
              isTapped ? 'scale-[0.97]' : ''
            }`}
            style={{ left: `${prop.x}%`, top: `${prop.y}%`, zIndex: zIdx }}
          >
            <PropImage prop={prop} restorationProgress={sakuraProgress} />
          </div>
        );
      })}

      {/* Low Cover Props (Mossy Zen Boulders for top_peek & Swaying Pond Reeds for pond_reed) */}
      {LOW_COVER_PROPS.map((cover, idx) => (
        <div
          key={cover.id}
          data-testid={`low-cover-${cover.id}`}
          className="absolute transform -translate-x-1/2 -translate-y-[68%] pointer-events-none"
          style={{ left: `${cover.x}%`, top: `${cover.y}%`, zIndex: Math.round(cover.y * 2.5) }}
        >
          <LowCoverPropSVG kind={cover.kind} phaseSec={(idx * 0.85) % 4} />
        </div>
      ))}

      {/* Wind-Reactive Plants, Bamboo & Bushes for Atmosphere and Natural Misdirection */}
      {WIND_FOLIAGE.map(fol => (
        <div
          key={fol.id}
          data-testid={`wind-foliage-${fol.id}`}
          className="absolute transform -translate-x-1/2 -translate-y-[76%] pointer-events-none"
          style={{ left: `${fol.x}%`, top: `${fol.y}%`, zIndex: Math.round(fol.y * 2.5) }}
        >
          <WindFoliageSVG foliage={fol} />
        </div>
      ))}

      {/* Fixed Clickable Tōrō Stone Lanterns */}
      {GARDEN_BRAZIERS.map(brazier => {
        const isLit = litBraziers.includes(brazier.id);
        const zIdx = Math.round(brazier.y * 2.5);
        const spookedSpotObj = spookedSpotId && spookReason === 'bright'
          ? HIDING_SPOTS.find(s => s.id === spookedSpotId)
          : null;
        const poly = brazierPolygons.find(p => p.id === brazier.id);
        const isBlockingSpooked = Boolean(
          isLit &&
          spookedSpotObj &&
          poly &&
          isPointInVisibilityPolygon({ x: spookedSpotObj.x, y: spookedSpotObj.y * GARDEN_SCREENS }, poly.points)
        );
        return (
          <button
            key={brazier.id}
            type="button"
            data-testid={`garden-brazier-${brazier.id}`}
            data-lit={isLit ? 'true' : 'false'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleBrazier(brazier, e);
            }}
            className="absolute transform -translate-x-1/2 -translate-y-[74%] cursor-pointer hover:scale-105 bg-transparent border-0 p-0 focus:outline-none transition-transform"
            style={{ left: `${brazier.x}%`, top: `${brazier.y}%`, zIndex: Math.max(zIdx, 192) }}
          >
            {isBlockingSpooked && (
              <div className="absolute inset-[-45%] rounded-full border-4 border-amber-300 pointer-events-none animate-ping" />
            )}
            {isLit && (
              <div
                className="absolute inset-[-70%] rounded-full pointer-events-none animate-pulse"
                style={{
                  background: 'radial-gradient(circle, rgba(251,191,36,0.44) 0%, rgba(245,158,11,0.14) 55%, transparent 78%)'
                }}
              />
            )}
            <img
              src={isLit ? './sprites/stone_lantern_lit.png' : './sprites/stone_lantern_unlit.png'}
              alt="Tōrō Lantern"
              className="w-[10.8cqw] h-[12.2cqw] object-contain select-none drop-shadow-lg"
              draggable={false}
            />
          </button>
        );
      })}

      {/* Bunched Water Buffalo Herd in Terrace 2 Meadow (blinking eye cluster + ninja camouflage!) */}
      {WATER_BUFFALO_HERD.map((buf, bIdx) => {
        const refl = getPointReflectionState(
          buf,
          brazierPolygons,
          sweepPolygon,
          lightningActive,
          obstacleSegments,
          GARDEN_SCREENS,
          heroPos
        );
        const isLit = isPointInBrazierLight(buf, brazierPolygons, GARDEN_SCREENS) || lightningActive;
        const eyeCycleMs = settings.glintIntervalMs + bIdx * 480;
        const eyePhaseMs = (effectiveTime + buf.phaseOffsetMs) % eyeCycleMs;
        const blinkOn = eyePhaseMs < settings.glintDurationMs * 1.15;
        const eyeOpacity = blinkOn ? (refl.lit ? Math.max(0.75, refl.intensity) : isDarkAdapted ? 0.68 : 0.36) : 0;
        return (
          <React.Fragment key={buf.id}>
            <div
              data-testid={`garden-buffalo-${buf.id}`}
              className="absolute transform -translate-x-1/2 -translate-y-1/2 pointer-events-none"
              style={{ left: `${buf.x}%`, top: `${buf.y}%`, zIndex: Math.round(buf.y * 2.5) }}
            >
              <WaterBuffaloSVG scaleX={buf.scaleX} isLit={isLit} adaptRatio={adaptRatio} />
            </div>
            <div
              className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
              style={{
                left: `${buf.x + buf.scaleX * 2.1}%`,
                top: `${buf.y - 0.3}%`,
                zIndex: 204
              }}
            >
              <SharedEyeSlitsSVG opacity={eyeOpacity} tint={refl.tint} />
            </div>
          </React.Fragment>
        );
      })}

      {/* Hidden Ninjas across 7 Methods (Hide <-> Peek Cycle + Buffalo Herd + Light Sweep) */}
      {ninjaEntities.map((ninja, idx) => {
        if (foundNinjaIds.includes(ninja.id) || defeated.includes(ninja.id)) return null;
        if (surrenderOffer && surrenderOffer.ninjaId === ninja.id) return null;

        const spotId = hidingSlots[ninja.id] || (ninja.hidingSpotId as string);
        const spot = HIDING_SPOTS.find(s => s.id === spotId) || HIDING_SPOTS[idx % HIDING_SPOTS.length];
        const parentProp = GARDEN_PROPS.find(p => p.id === spot.propId);
        const parentLowCover = LOW_COVER_PROPS.find(p => p.id === spot.propId);

        let zIdx = Math.round(spot.y * 2.5) - 1;
        if (parentProp) {
          zIdx = spot.method === 'canopy_perch'
            ? Math.round(parentProp.y * 2.5) + 1
            : Math.round(parentProp.y * 2.5) - 1;
        } else if (parentLowCover) {
          zIdx = Math.round(parentLowCover.y * 2.5) - 1;
        }

        const isSpooked = spookedSpotId === spot.id;
        const isHinted = hintedSpotId === spot.id;
        const inBrazierLight = isPointInBrazierLight(spot, brazierPolygons, GARDEN_SCREENS);
        const inSweepLight = Boolean(
          sweepPolygon && isPointInVisibilityPolygon({ x: spot.x, y: spot.y * GARDEN_SCREENS }, sweepPolygon)
        );

        const peekPhase = getNinjaPeekPhase(
          ninja.id,
          spot,
          cycleNow,
          hideUntilMap[ninja.id] || 0,
          inBrazierLight,
          settings.glintDurationMs + 1450,
          settings.glintIntervalMs,
          inSweepLight
        );

        const pose = resolveNinjaVisualPose(
          spot,
          peekPhase.state,
          peekPhase.progress,
          false
        );

        const eyeRefl = getPointReflectionState(
          spot,
          brazierPolygons,
          sweepPolygon,
          lightningActive,
          obstacleSegments,
          GARDEN_SCREENS,
          heroPos
        );
        const eyeCycleMs = settings.glintIntervalMs + idx * 310;
        const eyePhaseMs = (effectiveTime + idx * 670) % eyeCycleMs;
        const inBlinkWindow =
          lightningActive ||
          inSweepLight ||
          (eyeRefl.lit && peekPhase.state === 'peeking') ||
          eyePhaseMs < settings.glintDurationMs ||
          peekPhase.state === 'peeking';

        const rawGlint = isSpooked
          ? 0
          : getNinjaEyeGlintStrength(
              spot,
              brazierPolygons,
              adaptationMoves,
              settings.adaptMoves,
              peekPhase.state,
              GARDEN_SCREENS,
              inSweepLight || lightningActive,
              eyeRefl
            );
        const glintStrength = inBlinkWindow ? rawGlint : 0;

        const boxTransform =
          `translate(-50%, -68%) translate(${pose.slideXPct}%, ${pose.slideYPct}%) rotate(${pose.rotationDeg}deg)`;
        const isNinjaClickable = peekPhase.state === 'peeking' || peekPhase.state === 'exposed_light';

        const detailBlurCss =
          lightningActive || inBrazierLight || inSweepLight || peekPhase.state === 'exposed_light'
            ? ''
            : ` blur(${(1.35 - adaptRatio * 0.85).toFixed(2)}px)`;
        const combinedNinjaFilter =
          pose.imgFilter === 'none'
            ? (detailBlurCss.trim() || 'none')
            : `${pose.imgFilter}${detailBlurCss}`;

        return (
          <React.Fragment key={ninja.id}>
            {/* Body sprite (Y-sorted behind cover unless peeking/exposed) */}
            <div
              data-testid={`hidden-ninja-visual-${ninja.id}`}
              data-ninja-state={peekPhase.state}
              className={`absolute pointer-events-none transition-all duration-200 ${
                isHinted ? 'ring-2 ring-amber-400 rounded-full animate-pulse' : ''
              } ${
                peekPhase.state === 'exposed_light'
                  ? 'ring-2 ring-amber-300/90 rounded-full'
                  : ''
              }`}
              style={{
                left: `${spot.x}%`,
                top: `${spot.y}%`,
                width: pose.spriteSize,
                height: pose.spriteSize,
                opacity: pose.bodyOpacity,
                transform: boxTransform,
                zIndex: peekPhase.state === 'exposed_light' ? Math.max(zIdx, 190) : zIdx
              }}
            >
              {peekPhase.state === 'exposed_light' && (
                <div className="absolute -top-5 left-1/2 -translate-x-1/2 bg-amber-400 text-stone-950 rounded-full px-1.5 py-0.2 text-[1.05cqw] font-black whitespace-nowrap shadow-md animate-bounce">
                  ! ☀️
                </div>
              )}
              <img
                src={pose.spriteSrc}
                alt="Hidden Ninja"
                className="w-full h-full object-contain select-none"
                style={{ filter: combinedNinjaFilter }}
                draggable={false}
              />
            </div>

            {/* Eye-slit glint layer ABOVE atmospheric veil so uncovered reflective eyes pierce the dark */}
            <div
              className="absolute pointer-events-none"
              style={{
                left: `${spot.x}%`,
                top: `${spot.y}%`,
                width: pose.spriteSize,
                height: pose.spriteSize,
                transform: boxTransform,
                zIndex: 204
              }}
            >
              <div
                className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                style={{ left: `${pose.eyeLeftPct}%`, top: `${pose.eyeTopPct}%` }}
              >
                <SharedEyeSlitsSVG opacity={glintStrength} tint={eyeRefl.tint} />
              </div>
              {isSpooked && spookReason === 'adapting' && (
                <div
                  className="absolute -top-6 left-1/2 bg-slate-950/95 border border-amber-400 text-amber-100 rounded-full px-2 py-0.5 text-sm font-bold whitespace-nowrap shadow-lg"
                  style={{ transform: `translateX(-50%) rotate(${-pose.rotationDeg}deg)` }}
                >
                  🌒
                </div>
              )}
            </div>

            {/* Interactive Hitbox — active ONLY when ninja is actually visible (peeking or light-exposed) */}
            <button
              type="button"
              data-testid={`hidden-ninja-${ninja.id}`}
              data-hiding-kind={spot.kind}
              data-hiding-method={spot.method}
              data-peek-state={peekPhase.state}
              disabled={!isNinjaClickable}
              onClick={isNinjaClickable ? (e) => {
                e.stopPropagation();
                onCatchNinja(ninja, spot, e);
              } : undefined}
              aria-label="Suspicious Spot"
              className={`absolute bg-transparent border-0 p-0 focus:outline-none ${
                isNinjaClickable ? 'cursor-pointer pointer-events-auto' : 'pointer-events-none'
              }`}
              style={{
                left: `${spot.x}%`,
                top: `${spot.y}%`,
                width: pose.spriteSize,
                height: pose.spriteSize,
                transform: boxTransform,
                zIndex: 205
              }}
            />
          </React.Fragment>
        );
      })}

      {/* Dramatic Zoomed Surrender Cutscene: Step Out -> Bow & Offer Stone Orb (Player Clicks to Accept) */}
      {surrenderOffer && (
        <div
          data-testid={`ninja-surrender-${surrenderOffer.ninjaId}`}
          data-surrender-stage={surrenderOffer.stage}
          className="absolute transform -translate-x-1/2 -translate-y-[65%]"
          style={{
            left: `${surrenderOffer.x}%`,
            top: `${surrenderOffer.y}%`,
            zIndex: 218
          }}
        >
          {surrenderOffer.stage === 'stepping_out' ? (
            <div className="relative w-[13cqw] h-[13cqw] flex items-center justify-center pointer-events-none">
              <div className="absolute inset-[-30%] flex items-center justify-center text-4xl animate-ping pointer-events-none">
                💨
              </div>
              <img
                src="./sprites/ninja_scatter.png"
                alt="Stepping Out Ninja"
                className="w-full h-full object-contain select-none drop-shadow-[0_0_14px_rgba(251,191,36,0.75)] transition-transform duration-300"
                draggable={false}
              />
            </div>
          ) : (
            <button
              type="button"
              data-testid={`ninja-offer-accept-${surrenderOffer.ninjaId}`}
              onClick={(e) => {
                e.stopPropagation();
                onAcceptSurrender(e);
              }}
              className="relative w-[14cqw] h-[14cqw] bg-transparent border-0 p-0 cursor-pointer focus:outline-none group flex items-center justify-center"
              aria-label="Accept Stone"
            >
              {/* Serene Cyan-Gold Spotlight Aura */}
              <div
                className="absolute inset-[-35%] rounded-full pointer-events-none animate-pulse"
                style={{ background: 'radial-gradient(circle, rgba(34,211,238,0.34) 0%, rgba(251,191,36,0.18) 52%, transparent 74%)' }}
              />
              {/* Graceful Bowing Ninja */}
              <img
                src="./sprites/ninja_revealed.png"
                alt="Bowing Ninja"
                className="w-full h-full object-contain select-none drop-shadow-[0_4px_14px_rgba(34,211,238,0.55)] transition-transform duration-300 group-hover:scale-105"
                style={{ transform: 'translateY(8%) scaleY(0.86) rotate(-10deg)' }}
                draggable={false}
              />
              {/* Glowing Clickable Balancing Stone Gift Orb */}
              <div className="absolute -top-[34%] left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-none">
                <div className="relative flex items-center justify-center w-[5.8cqw] h-[5.8cqw] rounded-full bg-slate-950/90 border-2 border-cyan-300 shadow-[0_0_16px_rgba(34,211,238,0.9)] animate-bounce">
                  <div className="absolute inset-[-35%] rounded-full border-2 border-cyan-300/75 animate-ping" />
                  <SpriteIcon id="stone_token" emoji="🪨" className="w-[3.6cqw] h-[3.6cqw]" />
                </div>
              </div>
            </button>
          )}
        </div>
      )}

      {/* Caught Ninjas Walking Calmly to Their Meditation Mat (GameEntity renders resting meditation traders!) */}
      {walkOffs.map(activeWalk => {
        const WALK_MS = 850;
        const elapsed = Math.max(0, animNow - activeWalk.startedAt);
        const rawT = Math.min(1, elapsed / WALK_MS);
        const easeT = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
        const drawX = activeWalk.fromX + (activeWalk.toX - activeWalk.fromX) * easeT;
        const drawY = activeWalk.fromY + (activeWalk.toY - activeWalk.fromY) * easeT;
        const walkingFlip = activeWalk.toX < activeWalk.fromX ? -1 : 1;
        const walkBob = rawT < 1 ? -Math.abs(Math.sin(elapsed * 0.022)) * 10 : 0;

        return (
          <div
            key={`walk-${activeWalk.ninjaId}`}
            data-testid={`revealed-ninja-${activeWalk.ninjaId}`}
            data-walking-off="true"
            className="absolute transform -translate-x-1/2 -translate-y-[74%] pointer-events-none"
            style={{
              left: `${drawX}%`,
              top: `${drawY}%`,
              zIndex: 210
            }}
          >
            <img
              src="./sprites/ninja_revealed.png"
              alt="Walking Ninja"
              className="w-[10cqw] h-[10cqw] object-contain select-none drop-shadow-md"
              style={{ transform: `translateY(${walkBob}%) scaleX(${walkingFlip})` }}
              draggable={false}
            />
          </div>
        );
      })}

      {/* Nocturnal Critters (Startled vertical leap -> natural multi-hop / owl glide + autonomous wandering) */}
      {critters.map((critter, idx) => {
        const perch = CRITTER_PERCHES.find(p => p.id === critter.perchId) || CRITTER_PERCHES[0];
        const fromPerch = critter.prevPerchId ? CRITTER_PERCHES.find(p => p.id === critter.prevPerchId) : null;
        const moveDur = critter.moveDurationMs || 2200;
        const moveElapsed = critter.moveStartedAt ? Math.max(0, animNow - critter.moveStartedAt) : moveDur;
        const isMoving = Boolean(fromPerch && critter.moveStartedAt && moveElapsed < moveDur);

        let drawX = perch.x;
        let drawY = perch.y;
        let facing = 1;
        let hopTilt = 0;
        let hopScale = 1;
        let showStartlePop = false;

        if (isMoving && fromPerch) {
          const rawT = Math.min(1, moveElapsed / moveDur);
          const startleSplit = critter.isStartled ? 0.18 : 0;
          facing = perch.x < fromPerch.x ? -1 : 1;

          if (rawT < startleSplit) {
            const st = rawT / startleSplit;
            drawX = fromPerch.x;
            drawY = fromPerch.y - Math.sin(st * Math.PI) * 2.4;
            hopScale = 1.1;
            showStartlePop = true;
          } else {
            const tMove = (rawT - startleSplit) / (1 - startleSplit);
            const ease = tMove < 0.5 ? 2 * tMove * tMove : 1 - Math.pow(-2 * tMove + 2, 2) / 2;
            drawX = fromPerch.x + (perch.x - fromPerch.x) * ease;
            const linearY = fromPerch.y + (perch.y - fromPerch.y) * ease;
            if (critter.kind === 'frog') {
              // 3 organic rhythmic frog hops along path
              const arc = Math.abs(Math.sin(tMove * Math.PI * 3)) * 2.1;
              drawY = linearY - arc;
              hopTilt = Math.cos(tMove * Math.PI * 3) * 8 * facing;
            } else {
              // Smooth owl flight swoop
              const arc = Math.sin(tMove * Math.PI) * 4.8;
              drawY = linearY - arc;
              hopScale = 1 + Math.sin(tMove * Math.PI * 5) * 0.08;
              hopTilt = (perch.y - fromPerch.y) * 0.4 * facing;
            }
          }
        }

        const critterRefl = getPointReflectionState(
          { x: drawX, y: drawY },
          brazierPolygons,
          sweepPolygon,
          lightningActive,
          obstacleSegments,
          GARDEN_SCREENS,
          heroPos
        );
        const isLit = isPointInBrazierLight({ x: drawX, y: drawY }, brazierPolygons, GARDEN_SCREENS) || lightningActive;
        const cycleMs = settings.glintIntervalMs + 420 * (idx + 1);
        const phaseMs = (effectiveTime + 450 * (idx + 1)) % cycleMs;
        const blinkOn = !isMoving && phaseMs < settings.glintDurationMs * 1.15;
        const eyeOpacity = blinkOn ? (critterRefl.lit ? Math.max(0.75, critterRefl.intensity) : isDarkAdapted ? 0.65 : 0.34) : 0;
        const critterEyeTop = critter.kind === 'owl' ? '37%' : '32%';

        return (
          <React.Fragment key={critter.id}>
            <div
              data-testid={`garden-critter-${critter.id}`}
              data-critter-moving={isMoving ? 'true' : 'false'}
              onClick={(e) => {
                e.stopPropagation();
                onClickCritter(critter, e);
              }}
              className="absolute transform -translate-x-1/2 -translate-y-1/2 cursor-pointer"
              style={{
                left: `${drawX}%`,
                top: `${drawY}%`,
                zIndex: isMoving ? Math.round(drawY * 2.5) + 6 : Math.round(drawY * 2.5),
                transform: `translate(-50%, -50%) scaleX(${facing}) scale(${hopScale}) rotate(${hopTilt}deg)`
              }}
            >
              {showStartlePop && (
                <div
                  className="absolute -top-4 left-1/2 -translate-x-1/2 text-amber-300 font-black text-xs pointer-events-none"
                  style={{ transform: `translateX(-50%) scaleX(${facing})` }}
                >
                  !
                </div>
              )}
              <CritterSpriteSVG kind={critter.kind} isLit={isLit} />
            </div>

            <div
              className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
              style={{
                left: `${drawX}%`,
                top: `${drawY}%`,
                width: '8.4cqw',
                height: '8.4cqw',
                zIndex: 204
              }}
            >
              <div
                className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2"
                style={{ top: critterEyeTop }}
              >
                <SharedEyeSlitsSVG opacity={eyeOpacity} tint={critterRefl.tint} />
              </div>
            </div>
          </React.Fragment>
        );
      })}

      {/* Sleight-of-Hand Vanish Ghosts — Shows ONLY Where Unfound Ninjas WERE (No Destination Trails!) */}
      {vanishGhosts.map(ghost => {
        const elapsed = Math.max(0, animNow - (ghost.startedAt || animNow));
        const fade = Math.max(0, 1 - elapsed / VANISH_GHOST_MS);
        const ghostRot =
          ghost.method === 'edge_peek'
            ? (ghost.peekSide === 'left' ? -90 : 90)
            : 0;
        return (
          <div
            key={`vanish-ghost-${ghost.id}`}
            data-testid={`vanish-ghost-${ghost.id}`}
            className="absolute transform -translate-x-1/2 -translate-y-[68%] pointer-events-none"
            style={{
              left: `${ghost.x}%`,
              top: `${ghost.y}%`,
              opacity: fade,
              zIndex: 203
            }}
          >
            <div className="relative w-[10cqw] h-[10cqw] flex items-center justify-center">
              <img
                src={ghost.isShadow ? './sprites/ninja_scatter_shadow.png' : './sprites/ninja_scatter.png'}
                alt="Vanishing Ninja Afterimage"
                className="w-full h-full object-contain select-none opacity-80"
                style={{ transform: `rotate(${ghostRot}deg) scale(${0.92 + (1 - fade) * 0.16})` }}
                draggable={false}
              />
              <span className="absolute -top-2 text-2xl">💨</span>
            </div>
          </div>
        );
      })}

      {decoyLogs.map(log => (
        <div
          key={log.id}
          data-testid={`kawarimi-log-${log.id}`}
          className="absolute transform -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          style={{ left: `${log.x}%`, top: `${log.y}%`, zIndex: Math.round(log.y * 2.5) - 1 }}
        >
          <KawarimiLogSVG />
        </div>
      ))}

      {/* Fleeting Dark Pareidolia Mirage (~0.58s phantom shadow in unlit empty cover) */}
      {activeMirageSpot && mirageOpacity > 0.02 && (
        <div
          data-testid="ninja-dark-mirage"
          className="absolute transform -translate-x-1/2 -translate-y-[68%] pointer-events-none"
          style={{
            left: `${activeMirageSpot.x}%`,
            top: `${activeMirageSpot.y}%`,
            width: '9cqw',
            height: '9cqw',
            opacity: mirageOpacity,
            filter: 'blur(1.8px) brightness(0.28)',
            zIndex: 184
          }}
        >
          <img
            src="./sprites/ninja_scatter_shadow.png"
            alt=""
            className="w-full h-full object-contain select-none"
            draggable={false}
          />
        </div>
      )}

      {/* Plane 2: Atmospheric Eigengrau (#121318), Phosphene/CEV Waves, Scotopic Gray Night Vision, Rain & Lightning (`zIndex: 185`) */}
      <div
        data-testid="ninja-raycast-shadow-layer"
        data-adapt-level={adaptRatio.toFixed(2)}
        data-night-vision={isDarkAdapted ? 'scotopic' : adaptRatio > 0 ? 'adapting' : 'dazzled'}
        data-sweep-active={sweepActive ? 'true' : 'false'}
        data-lightning={lightningActive ? 'true' : 'false'}
        className="absolute inset-0 pointer-events-none overflow-hidden"
        style={{ zIndex: 185 }}
      >
        <svg
          viewBox="0 0 100 250"
          preserveAspectRatio="none"
          className="w-full h-full pointer-events-none"
        >
          <defs>
            <filter id="ng-nocturnal-noise" x="0%" y="0%" width="100%" height="100%">
              <feTurbulence type="fractalNoise" baseFrequency="0.72" numOctaves="2" stitchTiles="stitch" result="turb" />
              <feColorMatrix
                type="matrix"
                in="turb"
                values="0 0 0 0 0.14   0 0 0 0 0.18   0 0 0 0 0.32   0 0 0 0.42 0"
              />
            </filter>

            <pattern id="ng-phosphene-cev" width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="8" cy="9" r="6" fill="none" stroke="#312e81" strokeWidth="0.6" opacity="0.28" />
              <circle cx="17" cy="18" r="5" fill="none" stroke="#134e4a" strokeWidth="0.55" opacity="0.24" />
              <path d="M2 20 Q12 13 22 20" fill="none" stroke="#475569" strokeWidth="0.45" opacity="0.2" />
            </pattern>

            <radialGradient id="ng-cutout-black" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#000000" />
              <stop offset="68%" stopColor="#262626" />
              <stop offset="100%" stopColor="#6a6a6a" />
            </radialGradient>

            <radialGradient id="ng-warm-amber" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fde68a" stopOpacity="0.34" />
              <stop offset="55%" stopColor="#f59e0b" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
            </radialGradient>

            <radialGradient id="ng-sweep-beam" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.46" />
              <stop offset="55%" stopColor="#7dd3fc" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
            </radialGradient>

            <radialGradient id="ng-night-vision-halo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0a0a0e" />
              <stop offset="55%" stopColor="#282830" />
              <stop offset="100%" stopColor="#888890" stopOpacity="0" />
            </radialGradient>

            {brazierPolygons.map(poly => (
              <clipPath key={`clip-${poly.id}`} id={`ng-brazier-clip-${poly.id}`}>
                <polygon points={poly.points.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')} />
              </clipPath>
            ))}

            {sweepPointsStr && (
              <clipPath id="ng-sweep-clip">
                <polygon points={sweepPointsStr} />
              </clipPath>
            )}

            <mask id="ng-shadow-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="250">
              {/* Unadapted dazzled state keeps periphery dense indigo; Night Vision clears moonlight sharpness */}
              <rect x="0" y="0" width="100" height="250" fill={adaptRatio > 0.5 ? '#c2c2cc' : '#ececf2'} />
              {moonlightPointsStr && (
                <polygon
                  points={moonlightPointsStr}
                  fill={adaptRatio >= 1 ? '#222230' : adaptRatio > 0 ? '#50505c' : '#80808c'}
                  style={{ transition: 'fill 900ms ease-out' }}
                />
              )}
              {adaptRatio > 0.15 && (
                <circle
                  cx={heroPos.x}
                  cy={heroPos.y * GARDEN_SCREENS}
                  r={24 + adaptRatio * 22}
                  fill="url(#ng-night-vision-halo)"
                />
              )}
              {sweepPointsStr && (
                <circle
                  cx={heroPos.x}
                  cy={heroPos.y * GARDEN_SCREENS}
                  r={SWEEP_RADIUS}
                  fill="url(#ng-cutout-black)"
                  clipPath="url(#ng-sweep-clip)"
                />
              )}
              {brazierPolygons.map(poly => (
                <circle
                  key={`mask-circle-${poly.id}`}
                  cx={poly.x}
                  cy={poly.y * GARDEN_SCREENS}
                  r={poly.radius}
                  fill="url(#ng-cutout-black)"
                  clipPath={`url(#ng-brazier-clip-${poly.id})`}
                />
              ))}
            </mask>
          </defs>

          {/* Eigengrau (#121318) Nocturnal Atmospheric Overlay — lifts softly when eyes adjust to scotopic gray vision */}
          <rect
            x="0"
            y="0"
            width="100"
            height="250"
            fill="#121318"
            fillOpacity={
              lightningActive
                ? 0.08
                : Math.max(0.52, 0.91 - adaptRatio * 0.34 - restorationProgress * 0.06)
            }
            style={{ transition: lightningActive ? 'fill-opacity 60ms linear' : 'fill-opacity 900ms ease-out' }}
            mask="url(#ng-shadow-mask)"
          />

          {/* Undulating Phosphene / Closed-Eye Visuals (CEV) Field in Unlit Darkness */}
          <rect
            data-testid="ninja-phosphene-layer"
            className="animate-garden-phosphene"
            x="0"
            y="0"
            width="100"
            height="250"
            fill="url(#ng-phosphene-cev)"
            fillOpacity={lightningActive ? 0.04 : Math.max(0.24, 0.68 - adaptRatio * 0.36)}
            mask="url(#ng-shadow-mask)"
          />

          {/* Scotopic Grayscale / Muddled-Color Desaturation Outside Lit Tōrō Cones When Eyes Adapt */}
          {adaptRatio > 0 && !lightningActive && (
            <rect
              data-testid="ninja-scotopic-desaturate"
              x="0"
              y="0"
              width="100"
              height="250"
              fill="#788296"
              fillOpacity={Number((adaptRatio * 0.88).toFixed(2))}
              style={{ mixBlendMode: 'color', transition: 'fill-opacity 900ms ease-out' }}
              mask="url(#ng-shadow-mask)"
            />
          )}

          {/* True Noisy Darkness Grain (breaks up flat shadow contrast; dims softly when adapted) */}
          <rect
            x="0"
            y="0"
            width="100"
            height="250"
            filter="url(#ng-nocturnal-noise)"
            opacity={lightningActive ? 0.05 : Math.max(0.18, 0.72 - adaptRatio * 0.45)}
            mask="url(#ng-shadow-mask)"
          />

          {/* Silvery-cyan Night Vision clarity ring around Hero when adapted */}
          {adaptRatio >= 1 && (
            <circle
              cx={heroPos.x}
              cy={heroPos.y * GARDEN_SCREENS}
              r={28}
              fill="none"
              stroke="#7dd3fc"
              strokeWidth="0.28"
              strokeDasharray="1.8 1.6"
              opacity="0.32"
            />
          )}

          {/* Quick Light Sweep Raycast Beam */}
          {sweepPointsStr && (
            <circle
              cx={heroPos.x}
              cy={heroPos.y * GARDEN_SCREENS}
              r={SWEEP_RADIUS}
              fill="url(#ng-sweep-beam)"
              clipPath="url(#ng-sweep-clip)"
            />
          )}

          {/* Warm Amber Raycast Light Cones from Lit Tōrō Lanterns */}
          {brazierPolygons.map(poly => (
            <circle
              key={`warm-cone-${poly.id}`}
              cx={poly.x}
              cy={poly.y * GARDEN_SCREENS}
              r={poly.radius}
              fill="url(#ng-warm-amber)"
              clipPath={`url(#ng-brazier-clip-${poly.id})`}
            />
          ))}
        </svg>

        {/* Lightning Sky Flash */}
        {lightningActive && (
          <div
            data-testid="ninja-lightning-flash"
            className="absolute inset-0 bg-sky-100/25 pointer-events-none"
          />
        )}

        {/* Mountain Drizzle / Rain (clears into serene starlight once >= 2 sanctuaries are restored!) */}
        {isRaining && (
          <div
            data-testid="ninja-rain-layer"
            className="absolute inset-0 pointer-events-none overflow-hidden opacity-45"
          >
            <svg viewBox="0 0 100 250" preserveAspectRatio="none" className="w-[115%] h-[115%] animate-garden-rain">
              {Array.from({ length: 34 }).map((_, i) => {
                const rx = (i * 19 + (i % 3) * 7) % 100;
                const ry = (i * 29 + (i % 5) * 11) % 245;
                return (
                  <line
                    key={i}
                    x1={rx}
                    y1={ry}
                    x2={rx - 1.4}
                    y2={ry + 6.5}
                    stroke="#bae6fd"
                    strokeWidth="0.24"
                    strokeLinecap="round"
                    opacity={0.35 + (i % 4) * 0.14}
                  />
                );
              })}
            </svg>
          </div>
        )}

        {Array.from({ length: leafCount }).map((_, idx) => {
          const speed = 0.004 + (idx % 3) * 0.002 * settings.windIntensity;
          const lx = ((idx * 17 + effectiveTime * speed) % 108) - 4;
          const ly = (4 + idx * 8.5 + Math.sin(effectiveTime * 0.0018 + idx) * 4) % 94;
          const rot = Math.round((effectiveTime * 0.05 + idx * 45) % 360);
          const isPetal = sakuraProgress >= 0.55 && idx % 2 === 0;
          return (
            <div
              key={`wind-leaf-${idx}`}
              className="absolute pointer-events-none"
              style={{
                left: `${lx}%`,
                top: `${ly}%`,
                transform: `rotate(${rot}deg)`,
                opacity: 0.55
              }}
            >
              <span className="text-xs select-none">{isPetal ? '🌸' : '🍂'}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}

export interface NinjaGardenHudProps {
  adaptationMoves: number;
  requiredAdaptMoves: number;
  foundCount: number;
  totalNinjas: number;
  restoredShrines: number;
  totalShrines: number;
  cairnPhases: number;
  maxCairnPhases: number;
  heroInLight: boolean;
  sweepActive: boolean;
  sweepCoolingDown: boolean;
  debugMode?: boolean;
  onTriggerSweep: () => void;
  onRingGong: () => void;
  dict: TranslationDictionary;
}

export function NinjaGardenHud({
  adaptationMoves,
  requiredAdaptMoves,
  foundCount,
  totalNinjas,
  restoredShrines,
  totalShrines,
  cairnPhases,
  maxCairnPhases,
  heroInLight,
  sweepActive,
  sweepCoolingDown,
  debugMode = false,
  onTriggerSweep,
  onRingGong
}: NinjaGardenHudProps) {
  const isAdapted = !heroInLight && adaptationMoves >= requiredAdaptMoves;
  return (
    <div
      data-testid="ninja-garden-hud"
      onClick={(e) => e.stopPropagation()}
      className="absolute top-3 left-3 z-[150] flex flex-wrap items-center gap-1.5 sm:gap-2 pointer-events-auto"
    >
      <div
        data-testid="ninja-adaptation-badge"
        className={`px-2.5 py-1.5 rounded-full border text-xs font-bold shadow-md flex items-center gap-1 ${
          heroInLight
            ? 'bg-amber-950/85 border-amber-500/50 text-amber-200'
            : isAdapted
              ? 'bg-emerald-950/85 border-emerald-400/60 text-emerald-200'
              : 'bg-slate-900/85 border-slate-500/60 text-slate-300'
        }`}
      >
        <span>{heroInLight ? '🔥' : isAdapted ? '👁️' : '🌒'}</span>
        <span>
          {heroInLight
            ? ''
            : isAdapted
              ? '✓'
              : `${adaptationMoves}/${requiredAdaptMoves}`}
        </span>
      </div>

      {/* Debug Flashlight / Quick Light Sweep Trigger (visible only in Debug Mode) */}
      {debugMode && (
        <button
          type="button"
          data-testid="ninja-sweep-button"
          disabled={sweepActive || sweepCoolingDown}
          onClick={onTriggerSweep}
          className={`px-2.5 py-1.5 rounded-full border text-xs font-bold shadow-md flex items-center gap-1 transition-all ${
            sweepActive
              ? 'bg-amber-400 border-amber-100 text-stone-950 scale-105 shadow-amber-400/50'
              : sweepCoolingDown
                ? 'bg-slate-900/60 border-slate-700 text-slate-500 cursor-not-allowed opacity-60'
                : 'bg-slate-900/90 hover:bg-amber-950/90 border-amber-400/70 text-amber-200 cursor-pointer'
          }`}
        >
          <span>🔦</span>
        </button>
      )}

      <div
        data-testid="ninja-progress-badge"
        className="px-2.5 py-1.5 rounded-full bg-slate-900/85 border border-slate-600 text-slate-100 text-xs font-bold shadow-md flex items-center gap-2"
      >
        <span>🥷 {foundCount}/{totalNinjas}</span>
        {totalShrines > 0 && (
          <>
            <span className="text-slate-500">|</span>
            <span>🌸 {restoredShrines}/{totalShrines}</span>
          </>
        )}
        <span className="text-slate-500">|</span>
        <span className="inline-flex items-center gap-1">
          <SpriteIcon id="stone_token" emoji="🪨" /> {cairnPhases}/{maxCairnPhases}
        </span>
      </div>

      {foundCount < totalNinjas && (
        <button
          type="button"
          data-testid="ninja-gong-button"
          onClick={onRingGong}
          className="px-2.5 py-1.5 rounded-full bg-stone-900/85 hover:bg-stone-800 border border-amber-500/60 text-amber-200 text-xs font-bold shadow-md flex items-center gap-1 transition-colors"
        >
          <span>🔔</span>
        </button>
      )}
    </div>
  );
}
