import React, { memo, type ReactNode } from 'react';
import { SpriteIcon, SvgEmbeddedSprite } from '../../components/sprites/SpriteIcon.tsx';
import {
  AIR_POCKET_LEFT_X,
  AIR_POCKET_POLYGON,
  AIR_POCKET_RIGHT_X,
  AIR_POCKET_Y
} from '../shipwreck/geometry.ts';
import type { CSSCustomProperties } from '../../types/index.ts';

const AIR_POCKET_SUBPATH = `${AIR_POCKET_POLYGON.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')} Z`;
const WATER_OUTSIDE_AIR_POCKET_PATH = `M 0 0 H 100 V 100 H 0 Z ${AIR_POCKET_SUBPATH}`;

export interface SeaWitchSVGProps {
  variant?: 'underwater' | 'shipwreck';
  isTransformed: boolean;
  hasDeepTreasure?: boolean;
  returnRelicId?: string | null;
  returnRelicEmoji?: string | null;
  reqEmojis?: string[];
  emoji?: string | null;
  spriteSrc?: string | null;
  isCastingMagic?: boolean;
  /** Draw the standard entity drop shadow on the idle layers (see `bodyCarriesShadow` in `GameEntity`). */
  carriesEntityShadow?: boolean;
}

const WITCH_SPARKLES = [
  { left: '12%', top: '18%', size: 10, delay: '0s', dur: '3.1s' },
  { left: '84%', top: '20%', size: 12, delay: '0.6s', dur: '3.4s' },
  { left: '6%', top: '58%', size: 9, delay: '1.3s', dur: '2.9s' },
  { left: '90%', top: '55%', size: 10, delay: '1.9s', dur: '3.3s' },
  { left: '24%', top: '86%', size: 8, delay: '0.9s', dur: '3.6s' },
  { left: '76%', top: '84%', size: 9, delay: '2.4s', dur: '3.0s' }
] as const;

/**
 * Shared Sea Witch aura, ambient sparkles, and cast magic effects used across all Sea levels.
 * Renders the Sea Witch floating directly in the water without a cauldron or backdrop arch.
 */
export const SeaWitchSVG = ({
  variant = 'underwater',
  isTransformed,
  hasDeepTreasure = false,
  returnRelicId: _returnRelicId = null,
  returnRelicEmoji: _returnRelicEmoji = '🔮',
  reqEmojis: _reqEmojis = [],
  emoji = '😈',
  spriteSrc = null,
  isCastingMagic = false,
  carriesEntityShadow = variant === 'shipwreck'
}: SeaWitchSVGProps) => {
  const isEmeraldReady =
    variant === 'shipwreck' ? !isTransformed : Boolean(isTransformed && hasDeepTreasure);

  const sizeClass = variant === 'shipwreck' ? 'w-[30cqw] h-[30cqw]' : 'w-[34cqw] h-[34cqw]';
  const emojiSizeClass = variant === 'shipwreck' ? 'text-[11cqw]' : 'text-[12cqw]';
  const glowId = `seaWitchGlow-${variant}`;
  const sparkleFill = isEmeraldReady ? '#6ee7b7' : '#e9d5ff';
  const sparkleAccent = isEmeraldReady ? '#fde68a' : '#67e8f9';
  const shadowClass = carriesEntityShadow && !isCastingMagic ? 'drop-shadow-xl' : '';

  return (
    <div data-testid="sea-witch-grotto" className="relative flex flex-col items-center justify-center">
      {/* Soft ambient magical glow in the water (no cauldron or arch backdrop) */}
      <div
        className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 ${sizeClass} pointer-events-none -z-10 animate-witch-aura`}
      >
        <svg viewBox="0 0 120 120" aria-hidden="true" className={`w-full h-full overflow-visible ${shadowClass}`}>
          <defs>
            <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={isEmeraldReady ? '#34d399' : '#a855f7'} stopOpacity="0.62" />
              <stop offset="48%" stopColor={isEmeraldReady ? '#059669' : '#6b21a8'} stopOpacity="0.32" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
            </radialGradient>
          </defs>

          <circle cx="60" cy="60" r="56" fill={`url(#${glowId})`} />
        </svg>
      </div>

      {/* Ambient magical star sparkles drifting around the witch */}
      <div
        data-testid="sea-witch-sparkles"
        aria-hidden="true"
        className="absolute -inset-4 pointer-events-none z-20"
      >
        {WITCH_SPARKLES.map((s, idx) => (
          <svg
            key={idx}
            viewBox="0 0 24 24"
            width={s.size}
            height={s.size}
            className={`absolute animate-witch-sparkle ${shadowClass}`}
            style={{
              left: s.left,
              top: s.top,
              animationDelay: s.delay,
              animationDuration: s.dur
            }}
          >
            <path
              d="M 12 1 L 14.8 9.2 L 23 12 L 14.8 14.8 L 12 23 L 9.2 14.8 L 1 12 L 9.2 9.2 Z"
              fill={idx % 2 === 0 ? sparkleFill : sparkleAccent}
            />
          </svg>
        ))}
      </div>

      {isCastingMagic && (
        <div
          data-testid="witch-cast-fx"
          aria-hidden="true"
          className="absolute left-1/2 top-1/2 w-[18cqw] h-[18cqw] rounded-full border-2 border-emerald-300/80 shadow-[0_0_24px_rgba(52,211,153,0.95)] pointer-events-none z-20 animate-witch-cast-ring"
        >
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <span
              key={deg}
              className="absolute left-1/2 top-1/2 w-2 h-2 rounded-full bg-emerald-200 shadow-[0_0_8px_#a855f7]"
              style={{
                transform: `translate(-50%, -50%) rotate(${deg}deg) translateY(-9cqw)`
              }}
            />
          ))}
        </div>
      )}

      <div className={isCastingMagic ? 'z-10' : 'z-10 animate-witch-bob'}>
        <div className={shadowClass}>
          <SpriteIcon
            id="sea_witch"
            spriteSrc={spriteSrc}
            emoji={emoji}
            alt="Sea Witch"
            className={`${emojiSizeClass} ${
              isCastingMagic
                ? 'animate-witch-cast'
                : isEmeraldReady
                  ? 'drop-shadow-[0_0_16px_rgba(52,211,153,0.95)]'
                  : 'drop-shadow-[0_0_14px_rgba(168,85,247,0.85)]'
            }`}
          />
        </div>
      </div>
    </div>
  );
};

export interface InteractiveKelpSVGProps {
  variant?: 'harvest' | 'habitat';
  fishId?: string;
  fishEmoji?: string;
  fishSpriteSrc?: string | null;
  isRustling?: boolean;
  /** Also draw the standard entity drop shadow (see `bodyCarriesShadow` in `GameEntity`). */
  carriesEntityShadow?: boolean;
}

/** The shared entity shadow: what Tailwind's `drop-shadow-xl` resolves to. */
export const ENTITY_SHADOW = 'drop-shadow(0 9px 7px rgba(0,0,0,0.1))';
const KELP_SHADOW = 'drop-shadow(0 4px 10px rgba(0,0,0,0.6))';

/**
 * Kelp fronds sway as their own stacked `<svg>` box (instead of a `<g>`) so the animation runs on the
 * compositor. The pivot is the fronds' bottom-center (39, 88) in the 80x96 viewBox, expressed in % of
 * each variant's box after `xMidYMid meet` fitting (56x64 harvest, 64x80 habitat).
 */
const KELP_SWAY_ORIGIN = {
  harvest: `${((56 - 80 * (64 / 96)) / 2 + 39 * (64 / 96)) / 56 * 100}% ${(88 / 96) * 100}%`,
  habitat: `${(39 / 80) * 100}% ${((80 - 96 * (64 / 80)) / 2 + 88 * (64 / 80)) / 80 * 100}%`
} as const;

export const InteractiveKelpSVG = ({
  variant = 'habitat',
  fishId = 'fish',
  fishEmoji = '🐟',
  fishSpriteSrc = null,
  isRustling = false,
  carriesEntityShadow = false
}: InteractiveKelpSVGProps) => {
  const isHarvest = variant === 'harvest';
  // Shadows are drawn per layer: a `filter` around the whole plant would pull the sway onto the main thread.
  const layerStyle = { filter: carriesEntityShadow ? `${KELP_SHADOW} ${ENTITY_SHADOW}` : KELP_SHADOW };
  return (
    <div
      className={`relative flex flex-col items-center justify-center ${
        isRustling ? 'animate-kelp-rustle' : ''
      }`}
    >
      {/* z-[1] keeps the plant in front of its item badge */}
      <div className={`relative z-[1] ${isHarvest ? 'w-14 h-16' : 'w-16 h-20'}`}>
        <svg viewBox="0 0 80 96" className="absolute inset-0 w-full h-full overflow-visible" style={layerStyle}>
          <defs>
            <radialGradient id={isHarvest ? 'kelpHarvestGlow' : 'kelpHabGlow'} cx="50%" cy="65%" r="48%">
              <stop offset="0%" stopColor={isHarvest ? '#4ade80' : '#2dd4bf'} stopOpacity="0.55" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
            </radialGradient>
          </defs>

          <circle cx="40" cy="60" r="34" fill={`url(#${isHarvest ? 'kelpHarvestGlow' : 'kelpHabGlow'})`} />
        </svg>

        <div
          className="absolute inset-0 animate-kelp-sway"
          style={{ transformOrigin: KELP_SWAY_ORIGIN[variant] }}
        >
          <svg viewBox="0 0 80 96" className="absolute inset-0 w-full h-full overflow-visible" style={layerStyle}>
            <path
              d="M 32 88 Q 20 64 28 42 Q 36 22 24 8 Q 34 20 38 40 Q 32 62 36 88 Z"
              fill={isHarvest ? '#22c55e' : '#10b981'}
              stroke="#a7f3d0"
              strokeWidth="1.2"
            />
            <path
              d="M 44 88 Q 56 64 48 40 Q 40 22 52 10 Q 46 28 54 48 Q 50 68 48 88 Z"
              fill={isHarvest ? '#16a34a' : '#059669'}
              stroke="#6ee7b7"
              strokeWidth="1.2"
            />
            <path
              d="M 38 88 Q 34 60 40 34 Q 44 18 40 6 Q 48 22 44 46 Q 42 68 42 88 Z"
              fill="#34d399"
              opacity="0.85"
            />
          </svg>
        </div>

        <svg viewBox="0 0 80 96" className="absolute inset-0 w-full h-full overflow-visible" style={layerStyle}>
          <ellipse cx="40" cy="88" rx="18" ry="5" fill="#1e293b" stroke="#0f172a" strokeWidth="1.2" />
        </svg>
      </div>

      {variant === 'habitat' ? (
        <div className=" -mt-6 bg-sky-950/85 border border-emerald-400/70 rounded-full px-1.5 py-0.5 text-sm shadow-md flex items-center gap-0.5">
          <SpriteIcon id={fishId} spriteSrc={fishSpriteSrc} emoji={fishEmoji} />
        </div>
      ) : (
        <div className={`${carriesEntityShadow ? 'drop-shadow-xl' : ''} -mt-5 bg-emerald-950/90 border border-emerald-300 rounded-full px-1.5 py-0.5 text-base shadow-[0_0_8px_rgba(52,211,153,0.7)]`}>
          <SpriteIcon id="sea_kelp" emoji="🌿" />
        </div>
      )}
    </div>
  );
};

export interface GiantClamSVGProps {
  isDefeated?: boolean;
  isBuried?: boolean;
  isDigger?: boolean;
  isGoal?: boolean;
  isAlerting?: boolean;
  rewardId?: string | null;
  rewardEmoji?: string | null;
  rewardSpriteSrc?: string | null;
  rewardCount?: number;
  isMurkyFar?: boolean;
}

export const GiantClamSVG = ({
  isDefeated = false,
  isBuried = false,
  isDigger = false,
  isGoal = false,
  isAlerting = false,
  rewardId = null,
  rewardEmoji,
  rewardSpriteSrc = null,
  rewardCount = 1,
  isMurkyFar = false
}: GiantClamSVGProps) => {
  const isOpen = isDefeated || !isBuried;
  const topShellFill = isGoal ? '#f59e0b' : isDigger ? '#9333ea' : '#e11d48';
  const botShellFill = isGoal ? '#d97706' : isDigger ? '#7e22ce' : '#be123c';
  const strokeColor = isGoal ? '#fef08a' : isDigger ? '#d8b4fe' : '#fda4af';
  const innerFill = isGoal ? '#fef3c7' : isDigger ? '#f3e8ff' : '#ffe4e6';

  return (
    <svg
      viewBox="0 0 110 105"
      className={`w-16 h-16 sm:w-20 sm:h-20 drop-shadow-[0_6px_10px_rgba(0,0,0,0.7)] overflow-visible ${
        isAlerting ? 'animate-troll-mad' : ''
      }`}
    >
      <ellipse cx="55" cy="90" rx="44" ry="10" fill="#090d16" opacity="0.55" />
      <path d="M 14 88 Q 55 78 96 88 Q 78 96 55 96 Q 32 96 14 88 Z" fill="#78350f" opacity="0.75" />

      {isOpen ? (
        <>
          <path
            d="M 16 68 C 12 36 28 14 38 18 C 44 10 55 8 55 8 C 55 8 66 10 72 18 C 82 14 98 36 94 68 Z"
            fill={topShellFill}
            stroke={strokeColor}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <ellipse cx="55" cy="64" rx="34" ry="15" fill={innerFill} stroke={strokeColor} strokeWidth="1.5" />
          {[32, 43, 55, 67, 78].map((x, idx) => (
            <line
              key={idx}
              x1={x}
              y1={16 + Math.abs(idx - 2) * 3}
              x2={55 + (x - 55) * 0.65}
              y2="56"
              stroke={strokeColor}
              strokeWidth="1.4"
              opacity="0.55"
              strokeLinecap="round"
            />
          ))}

          {!isDefeated && rewardEmoji && (
            <g>
              {isMurkyFar && !isGoal ? (
                <>
                  <circle
                    cx="55"
                    cy="52"
                    r="16"
                    fill="#0f172a"
                    fillOpacity="0.88"
                    stroke="#38bdf8"
                    strokeWidth="2.2"
                  />
                  <text x="55" y="59" textAnchor="middle" fontSize="20" fill="#7dd3fc" fontWeight="bold">
                    ❓
                  </text>
                </>
              ) : (
                <>
                  <circle
                    cx="55"
                    cy="54"
                    r="16"
                    fill={isGoal ? '#fde047' : '#ffffff'}
                    opacity="0.5"
                  />
                  <SvgEmbeddedSprite
                    id={rewardId}
                    spriteSrc={rewardSpriteSrc}
                    emoji={rewardEmoji}
                    x={55}
                    y={52}
                    size={28}
                    className="drop-shadow-md"
                  />
                  {rewardCount > 1 && (
                    <g data-testid="clam-reward-count-badge">
                      <rect
                        x="63"
                        y="56"
                        width="23"
                        height="15"
                        rx="7.5"
                        fill="#f59e0b"
                        stroke="#1c1917"
                        strokeWidth="1.6"
                      />
                      <text
                        x="74.5"
                        y="67"
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight="900"
                        fill="#0c0a09"
                      >
                        x{rewardCount}
                      </text>
                    </g>
                  )}
                </>
              )}
            </g>
          )}
        </>
      ) : (
        <>
          <path
            d="M 14 70 C 16 42 32 34 55 34 C 78 34 94 42 96 70 Z"
            fill={topShellFill}
            stroke={strokeColor}
            strokeWidth="2.5"
          />
          {[30, 42, 55, 68, 80].map((x, idx) => (
            <path
              key={idx}
              d={`M ${x} 38 Q 55 52 ${x} 68`}
              stroke={strokeColor}
              strokeWidth="1.5"
              fill="none"
              opacity="0.6"
            />
          ))}
          <path
            d="M 16 70 L 26 66 L 36 71 L 46 66 L 55 71 L 64 66 L 74 71 L 84 66 L 94 70"
            fill="none"
            stroke="#fef08a"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </>
      )}

      <path
        d="M 14 68 C 18 86 35 92 55 92 C 75 92 92 86 96 68 Q 75 76 55 76 Q 35 76 14 68 Z"
        fill={botShellFill}
        stroke={strokeColor}
        strokeWidth="2.5"
      />
    </svg>
  );
};

export const InkCloudSVG = () => (
  <svg viewBox="0 0 100 100" className="w-20 h-20 sm:w-24 sm:h-24 animate-pulse drop-shadow-[0_0_14px_rgba(15,23,42,0.95)]">
    <circle cx="50" cy="52" r="28" fill="#0f172a" opacity="0.92" />
    <circle cx="32" cy="48" r="20" fill="#1e1b4b" opacity="0.9" />
    <circle cx="68" cy="46" r="22" fill="#1e1b4b" opacity="0.9" />
    <circle cx="44" cy="34" r="18" fill="#311042" opacity="0.85" />
    <circle cx="60" cy="66" r="18" fill="#090d16" opacity="0.9" />
    <text x="50" y="58" textAnchor="middle" fontSize="22">
      🦑
    </text>
  </svg>
);

const SW_WATERLINE_PATH = `M ${AIR_POCKET_LEFT_X} ${AIR_POCKET_Y} Q 68.5 ${AIR_POCKET_Y - 1.0} 72 ${AIR_POCKET_Y} T 79 ${AIR_POCKET_Y} T 86 ${AIR_POCKET_Y} T ${AIR_POCKET_RIGHT_X} ${AIR_POCKET_Y}`;

const SW_AMBIENT_FISH = [
  { x: 37, y: 63, dur: '13s', delay: '0s', scale: 1 },
  { x: 58, y: 49, dur: '16s', delay: '-4s', scale: 0.9 },
  { x: 74, y: 48, dur: '14s', delay: '-7s', scale: 0.95 },
  { x: 24, y: 85, dur: '17s', delay: '-2s', scale: 1.1 },
  { x: 64, y: 74, dur: '15s', delay: '-9s', scale: 0.85 }
] as const;

/** A small `<svg>` covering just the `[x, y, w, h]` slice (in map %) of the Ship Wreck map. */
const SwMapSlice = ({
  x,
  y,
  w,
  h,
  className = '',
  style,
  testId,
  children
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  className?: string;
  style?: CSSCustomProperties;
  testId?: string;
  children: ReactNode;
}) => (
  <svg
    data-testid={testId}
    className={`absolute overflow-visible ${className}`}
    viewBox={`${x} ${y} ${w} ${h}`}
    preserveAspectRatio="none"
    style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%`, ...style }}
  >
    {children}
  </svg>
);

export interface SeaWaterOverlayProps {
  variant: 'underwater' | 'shipwreck';
  isTransformed?: boolean;
}

/**
 * Shared foreground translucent water sheet, caustic light shafts, rising bubbles,
 * and animated waterline meniscus rendered IN FRONT of submerged entities (`z-[112]`).
 */
export const SeaWaterOverlay = memo(({
  variant,
  isTransformed = true
}: SeaWaterOverlayProps) => {
  if (variant === 'underwater') {
    return (
      <div
        data-testid="underwater-water-overlay"
        className="absolute top-[13.8%] left-0 w-full h-[86.2%] pointer-events-none z-[112] overflow-hidden"
      >
        {/* Foreground Animated Cutaway Waterline Meniscus */}
        <div className="absolute top-0 left-0 w-full h-[2.6%] overflow-hidden pointer-events-none">
          <svg
            className="absolute inset-0 w-[200%] h-full animate-surface-wave-slow"
            viewBox="0 0 400 32"
            preserveAspectRatio="none"
          >
            <path
              d="M 0 13 Q 25 4 50 13 T 100 13 T 150 13 T 200 13 T 250 13 T 300 13 T 350 13 T 400 13 L 400 32 L 0 32 Z"
              fill="#0284c7"
              opacity="0.65"
            />
          </svg>
          <svg
            className="absolute inset-0 w-[200%] h-full animate-surface-wave-fast"
            viewBox="0 0 400 32"
            preserveAspectRatio="none"
          >
            <path
              d="M 0 16 Q 25 8 50 16 T 100 16 T 150 16 T 200 16 T 250 16 T 300 16 T 350 16 T 400 16 L 400 32 L 0 32 Z"
              fill="#06b6d4"
              opacity="0.72"
            />
            <path
              d="M 0 16 Q 25 8 50 16 T 100 16 T 150 16 T 200 16 T 250 16 T 300 16 T 350 16 T 400 16"
              fill="none"
              stroke="#e0f2fe"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* Foreground Translucent Water Tint & Sunlit Caustic Beams */}
        <svg
          className="absolute top-[1.8%] left-0 w-full h-[98.2%]"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="uwFgWaterSheet" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.14" />
              <stop offset="45%" stopColor="#0284c7" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#030712" stopOpacity="0.24" />
            </linearGradient>
            <linearGradient id="uwFgCausticBand" x1="0%" y1="0%" x2="18%" y2="100%">
              <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.2" />
              <stop offset="55%" stopColor="#38bdf8" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect x="0" y="0" width="100" height="100" fill="url(#uwFgWaterSheet)" />
          <polygon points="8,0 26,0 44,52 16,52" fill="url(#uwFgCausticBand)" />
          <polygon points="44,0 64,0 82,50 52,50" fill="url(#uwFgCausticBand)" />
          <polygon points="78,0 94,0 104,48 86,48" fill="url(#uwFgCausticBand)" />
        </svg>

        {/* Foreground Rising Ambient Bubbles Below Waterline */}
        <div className="absolute inset-x-0 top-[2.5%] bottom-0 overflow-hidden pointer-events-none">
          {[15, 31, 47, 64, 79, 89].map((leftPct, i) => (
            <div
              key={`uw-fg-bub-${i}`}
              className="absolute rounded-full border border-cyan-100/45 bg-white/15 animate-bubble"
              style={{
                left: `${leftPct}%`,
                top: `${12 + ((i * 15) % 72)}%`,
                width: `${5 + (i % 3) * 3}px`,
                height: `${5 + (i % 3) * 3}px`,
                animationDelay: `${i * 1.3}s`,
                animationDuration: `${9 + (i % 3) * 2.5}s`
              }}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="shipwreck-water-overlay"
      className="absolute inset-0 pointer-events-none z-[112] overflow-hidden"
    >
      <svg
        className="absolute inset-0 w-full h-full"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        <defs>
          <clipPath id="swWaterOnlyClip" clipRule="evenodd">
            <path d={WATER_OUTSIDE_AIR_POCKET_PATH} />
          </clipPath>

          <linearGradient id="swWaterSheet" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.14" />
            <stop offset="45%" stopColor="#0e7490" stopOpacity="0.21" />
            <stop offset="100%" stopColor="#075985" stopOpacity="0.30" />
          </linearGradient>

          <linearGradient id="swCausticBand" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.10" />
            <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Water Tint & Ambient Life Clipped Strictly Outside Air Pocket */}
        <path fillRule="evenodd" d={WATER_OUTSIDE_AIR_POCKET_PATH} fill="url(#swWaterSheet)" />
        <g clipPath="url(#swWaterOnlyClip)">
          <polygon points="15,0 32,0 56,95 28,95" fill="url(#swCausticBand)" />
          <polygon points="52,0 64,0 82,90 60,90" fill="url(#swCausticBand)" />
        </g>

        {/* Living Multi-Wave Meniscus Across the Air Pocket Waterline */}
        <g data-testid="air-pocket-meniscus">
          <rect
            x={AIR_POCKET_LEFT_X}
            y={AIR_POCKET_Y}
            width={AIR_POCKET_RIGHT_X - AIR_POCKET_LEFT_X}
            height="2.1"
            fill="#06b6d4"
            opacity="0.34"
          />
        </g>
      </svg>

      {/* Animated waterline & ambient fish live in their own small boxes: animating them inside the
          map-sized SVG above would repaint all of it every frame. */}
      <SwMapSlice x={62} y={AIR_POCKET_Y - 4} w={36} h={8} className="animate-waterline-slosh" style={{ '--slosh-x': `${(-3 / 36) * 100}%` } as CSSCustomProperties}>
        <path
          d={SW_WATERLINE_PATH}
          fill="none"
          stroke={isTransformed ? '#38bdf8' : '#7dd3fc'}
          strokeWidth="1.25"
          strokeLinecap="round"
        />
        <path
          d={SW_WATERLINE_PATH}
          fill="none"
          stroke={isTransformed ? '#e0f2fe' : '#fef08a'}
          strokeWidth="0.55"
          strokeLinecap="round"
        />
      </SwMapSlice>
      <SwMapSlice x={70} y={AIR_POCKET_Y - 1} w={21} h={2}>
        {[73, 81, 88].map((rx, idx) => (
          <ellipse
            key={`drip-ring-${idx}`}
            cx={rx}
            cy={AIR_POCKET_Y + 0.2}
            rx="1.6"
            ry="0.35"
            fill="none"
            stroke="#e0f2fe"
            strokeWidth="0.25"
            opacity="0.55"
          />
        ))}
      </SwMapSlice>
      {SW_AMBIENT_FISH.map((f, idx) => (
        <SwMapSlice
          key={`amb-fish-${idx}`}
          testId="shipwreck-ambient-fish"
          x={f.x - 2}
          y={f.y - 2}
          w={6}
          h={4}
          className="animate-ambient-fish"
          style={{
            animationDuration: f.dur,
            animationDelay: f.delay,
            transformOrigin: `${((2 + 0.8 * f.scale) / 6) * 100}% 50%`
          }}
        >
          <path
            d={`M ${f.x} ${f.y} q ${1.3 * f.scale} ${-0.7 * f.scale} ${2.4 * f.scale} 0 q ${-1.1 * f.scale} ${0.7 * f.scale} ${-2.4 * f.scale} 0 l ${-0.8 * f.scale} ${-0.55 * f.scale} l 0 ${1.1 * f.scale} z`}
            fill="#67e8f9"
            opacity="0.45"
          />
        </SwMapSlice>
      ))}

      {/* True-Circle Rising Bubbles Clipped Strictly Below the Waterline */}
      <div
        className="absolute inset-x-0 bottom-0 overflow-hidden pointer-events-none"
        style={{ top: `${AIR_POCKET_Y + 0.5}%` }}
      >
        {[14, 34, 48, 61, 71, 79, 86].map((leftPct, i) => (
          <div
            key={`sw-water-bub-${i}`}
            className="absolute rounded-full border border-cyan-200/45 bg-white/15 animate-bubble"
            style={{
              left: `${leftPct}%`,
              top: `${16 + ((i * 17) % 68)}%`,
              width: `${5 + (i % 3) * 3}px`,
              height: `${5 + (i % 3) * 3}px`,
              animationDelay: `${i * 1.15}s`,
              animationDuration: `${8 + (i % 3) * 2.5}s`
            }}
          />
        ))}
      </div>
    </div>
  );
});

export const UnderwaterWaterOverlay = () => <SeaWaterOverlay variant="underwater" />;

export const ShipwreckWaterOverlay = ({ isTransformed = true }: { isTransformed?: boolean }) => (
  <SeaWaterOverlay variant="shipwreck" isTransformed={isTransformed} />
);

const HULL_SHADOW = 'drop-shadow(0 12px 26px rgba(2,6,23,0.92))';

export interface ShipwreckExteriorHullBreachSVGProps {
  isOpen?: boolean;
  className?: string;
  /** Draw the standard entity drop shadow on the hull (see `bodyCarriesShadow` in `GameEntity`). */
  carriesEntityShadow?: boolean;
  children?: ReactNode;
}

/**
 * Shared massive exterior Shipwreck hull & jagged breach silhouette matching Ship Wreck's
 * weathered wood palette and bow-up-right cliff-wedged profile (exterior only).
 * Layers:
 *   z-0 : seabed shadow, snapped mast, right canyon cliff wedge, outer hull & dark breach cavity
 *   z-10: strictly clipped breach cavity occupant (`children`, bottom clipped above ship keel)
 *   z-20: overlapping lower keel planks, splintered breach frame & right-cliff boulders
 */
export const ShipwreckExteriorHullBreachSVG = ({
  isOpen = false,
  className = 'w-[96cqw] h-[64cqw]',
  carriesEntityShadow = false,
  children
}: ShipwreckExteriorHullBreachSVGProps) => (
  <div className={`relative ${className} select-none pointer-events-none`}>
    <svg
      viewBox="0 0 260 170"
      className="w-full h-full overflow-visible pointer-events-none"
      style={{ filter: carriesEntityShadow ? `${HULL_SHADOW} ${ENTITY_SHADOW}` : HULL_SHADOW }}
    >
      <defs>
        <linearGradient id="extHullTimber" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#6b3416" />
          <stop offset="52%" stopColor="#431d0c" />
          <stop offset="100%" stopColor="#1b0b04" />
        </linearGradient>
        <linearGradient id="extHullForeLip" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#7c3b19" />
          <stop offset="55%" stopColor="#4a200d" />
          <stop offset="100%" stopColor="#1e0d06" />
        </linearGradient>
        <linearGradient id="extCliffWedge" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1e293b" />
          <stop offset="55%" stopColor="#0f172a" />
          <stop offset="100%" stopColor="#020617" />
        </linearGradient>
        <radialGradient id="extBreachGlow" cx="50%" cy="55%" r="58%">
          <stop offset="0%" stopColor={isOpen ? '#22d3ee' : '#020617'} stopOpacity={isOpen ? '0.92' : '0.98'} />
          <stop offset="60%" stopColor={isOpen ? '#0284c7' : '#020617'} stopOpacity={isOpen ? '0.55' : '0.99'} />
          <stop offset="100%" stopColor="#020617" stopOpacity="1" />
        </radialGradient>
      </defs>

      {/* Broad Seabed Shadow */}
      <ellipse cx="144" cy="152" rx="108" ry="14" fill="#020617" opacity="0.72" />

      {/* Snapped Mainmast Leaning Up-Left & Ragged Ghostly Sailcloth (matches Ship Wreck) */}
      <g opacity="0.94">
        <path d="M 146 84 L 112 20 L 118 18 L 154 80 Z" fill="#451a03" stroke="#78350f" strokeWidth="1.4" />
        <polygon points="112,20 110,13 114.5,17.5 118,12 118,18" fill="#78350f" />
        <line x1="92" y1="43" x2="146" y2="31" stroke="#5c2d14" strokeWidth="3.2" strokeLinecap="round" />
        <path
          d="M 96 43 L 143 32 L 136 59 L 122 50 L 111 63 L 99 54 Z"
          fill="#475569"
          opacity="0.56"
        />
        {/* Broken Foremast & Rigging Stump Toward Tilted Bow */}
        <path d="M 198 54 L 178 24 L 182 22 L 204 51 Z" fill="#451a03" stroke="#78350f" strokeWidth="1.1" />
        <line x1="168" y1="36" x2="205" y2="27" stroke="#5c2d14" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="120" y1="24" x2="149" y2="76" stroke="#475569" strokeWidth="0.9" strokeDasharray="3 3" opacity="0.5" />
      </g>

      {/* Right Canyon Cliff Face Where the Sunken Bow Crashed & Wedged */}
      <path
        d="M 192 162 L 206 112 L 222 88 L 236 58 L 246 26 L 266 10 L 266 168 Z"
        fill="url(#extCliffWedge)"
        stroke="#334155"
        strokeWidth="1.6"
        opacity="0.96"
      />

      {/* Massive Tilted Galleon Outer Hull Backplate (cracked stern -> high bow wedged right) */}
      <path
        d="M 46 110 L 66 90 L 94 74 L 148 74 L 196 48 L 226 24 L 248 34 L 252 60 L 236 86 L 194 120 L 144 144 L 60 148 L 44 132 Z"
        fill="url(#extHullTimber)"
        stroke="#78350f"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      {/* Upper deck plank seams */}
      <path d="M 60 108 Q 145 90 242 46" fill="none" stroke="#92400e" strokeWidth="1.5" opacity="0.65" />

      {/* Deep Dark Exterior Breach Cavity (behind recessed Guardian) */}
      <path
        d="M 48 142 L 45 96 L 64 70 L 95 62 L 126 74 L 136 104 L 126 132 L 128 142 Z"
        fill="url(#extBreachGlow)"
        stroke={isOpen ? '#67e8f9' : '#78350f'}
        strokeWidth={isOpen ? '2.6' : '2'}
        strokeLinejoin="round"
      />
    </svg>

    {/* Clipped Breach Interior Layer: keeps bobbing Giant Octopus strictly above the ship's bottom keel without clipping top or sides */}
    {children && (
      <div
        data-testid="shipwreck-breach-clip"
        className={`absolute left-[-16%] top-[-25%] bottom-[16%] w-[100%] flex items-end justify-center z-10 ${
          isOpen ? 'overflow-visible' : 'overflow-hidden'
        }`}
      >
        {children}
      </div>
    )}

    {/* Foreground Hull Timbers, Lower Breach Keel Lip & Cliff Wedge Rocks */}
    <svg
      viewBox="0 0 260 170"
      className="absolute inset-0 w-full h-full pointer-events-none z-20 overflow-visible"
    >
      {/* Left shattered stern frame, overlapping lower keel & unbroken right hull wall */}
      <path
        d="M 46 110 L 62 96 L 54 102 L 62 119 L 57 135 L 92 138 L 123 132 L 119 116 L 130 98 L 121 76 L 148 74 L 196 48 L 226 24 L 248 34 L 252 60 L 236 86 L 194 120 L 144 144 L 60 148 L 44 132 Z"
        fill="url(#extHullForeLip)"
        stroke="#78350f"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Horizontal plank grain lines */}
      <path d="M 122 104 Q 186 82 246 49" fill="none" stroke="#271004" strokeWidth="1.6" opacity="0.72" />
      <path d="M 124 122 Q 184 98 238 69" fill="none" stroke="#92400e" strokeWidth="1.4" opacity="0.6" />
      <path d="M 58 142 Q 124 146 186 118" fill="none" stroke="#271004" strokeWidth="1.8" opacity="0.75" />

      {/* Iron-Rimmed Galleon Portholes Scaling the Hull (sets human-to-ship size contrast!) */}
      {[
        { cx: 146, cy: 96, r: 4.5 },
        { cx: 174, cy: 84, r: 4.5 },
        { cx: 202, cy: 69, r: 4.5 }
      ].map((p, idx) => (
        <circle key={`porthole-${idx}`} cx={p.cx} cy={p.cy} r={p.r} fill="#0c1527" stroke="#b45309" strokeWidth="1.6" />
      ))}

      {/* Jagged Splintered Breach Timbers */}
      <path
        d="M 57 104 L 70 109 M 128 102 L 113 107 M 60 126 L 72 124 M 124 125 L 111 122 M 88 139 L 91 129"
        stroke="#b45309"
        strokeWidth="2.2"
        strokeLinecap="round"
      />

      {/* Rock & Rubble Wedge Pinning the Right Bow Tightly Against the Cliff */}
      <path
        d="M 218 140 L 234 96 L 246 72 L 258 40 L 270 30 L 270 166 L 204 166 Z"
        fill="url(#extCliffWedge)"
        stroke="#334155"
        strokeWidth="1.5"
      />
      <ellipse cx="222" cy="146" rx="14" ry="8" fill="#1e293b" stroke="#475569" strokeWidth="1.2" />
      <ellipse cx="204" cy="150" rx="10" ry="6" fill="#0f172a" stroke="#334155" strokeWidth="1.1" />
    </svg>
  </div>
);
