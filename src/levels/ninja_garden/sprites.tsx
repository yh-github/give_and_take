import type { MouseEvent } from 'react';
import { SpriteIcon } from '../../components/sprites/SpriteIcon.tsx';
import { resolveSpriteAsset } from '../../components/sprites/registry.ts';
import type { PortalSectionSpec } from '../../types/index.ts';
import type { GardenPropSpec, WindFoliageSpec } from './data.ts';
import { computeGardenWindDelaySec, type ReflectionLightTint } from './logic.ts';
import type { EyePerspectiveProfile } from './pose.ts';

export function NinjaGardenCampIcon() {
  return (
    <div className="relative flex flex-col items-center pointer-events-none select-none -translate-y-[26%]">
      <img
        src="./sprites/tea_pavilion.png"
        alt="Tea Pavilion Camp"
        className="w-[15.4cqw] h-[13.6cqw] object-contain select-none drop-shadow-lg"
        draggable={false}
      />
    </div>
  );
}

const PORTAL_SOCKET_LAYOUTS: Record<number, ReadonlyArray<{ left: string; top: string }>> = {
  2: [
    { left: '19%', top: '48%' },
    { left: '81%', top: '48%' }
  ],
  3: [
    { left: '20%', top: '50%' },
    { left: '50%', top: '14%' },
    { left: '80%', top: '50%' }
  ],
  4: [
    { left: '19%', top: '56%' },
    { left: '30%', top: '21%' },
    { left: '70%', top: '21%' },
    { left: '81%', top: '56%' }
  ],
  5: [
    { left: '19%', top: '57%' },
    { left: '27%', top: '25%' },
    { left: '50%', top: '13%' },
    { left: '73%', top: '25%' },
    { left: '81%', top: '57%' }
  ]
};

function SilhouetteItemImg({ itemId, className }: { itemId: string; className: string }) {
  const asset = resolveSpriteAsset(itemId);
  if (asset?.kind === 'image') {
    return (
      <img
        src={asset.src}
        alt=""
        className={`${className} object-contain select-none pointer-events-none`}
        style={{
          filter: 'brightness(0.06) contrast(1.5) drop-shadow(0 1px 0 rgba(255,255,255,0.45))',
          opacity: 0.96
        }}
        draggable={false}
      />
    );
  }
  return <SpriteIcon id={itemId} sizeClassName={className} />;
}

/**
 * Straight-on Front-Facing Stone Moon-Gate Portal (`moon_gate_base.png` -> `moon_gate_open_front.png`)
 * with `2..5` shape-matched carved stone indentation sockets around the arch.
 */
export function ZenCairnSVG({
  maxPhases,
  phaseProgress,
  isDefeated,
  portalSections = [],
  placedItems = {},
  inspectedSectionIndex = null,
  sputteringIndices = [],
  hasSelectedItem = false,
  mysticalAwakening = false,
  onClickSection
}: {
  maxPhases: number;
  phaseProgress: number;
  isDefeated: boolean;
  portalSections?: readonly PortalSectionSpec[];
  placedItems?: Record<number, string>;
  inspectedSectionIndex?: number | null;
  sputteringIndices?: readonly number[];
  hasSelectedItem?: boolean;
  mysticalAwakening?: boolean;
  onClickSection?: (sectionIndex: number, e: MouseEvent) => void;
}) {
  const sections = portalSections.length > 0 ? portalSections : [];
  const totalSections = sections.length > 0 ? sections.length : Math.max(1, maxPhases);
  const matchedCount = sections.length > 0
    ? sections.filter(sec => isDefeated || placedItems[sec.index] === sec.requiredItem).length
    : Math.max(0, Math.min(totalSections, phaseProgress));
  const isComplete = isDefeated || matchedCount >= totalSections;
  const layout = PORTAL_SOCKET_LAYOUTS[sections.length] || PORTAL_SOCKET_LAYOUTS[3];
  const inspectedSection = inspectedSectionIndex !== null
    ? sections.find(s => s.index === inspectedSectionIndex && !placedItems[s.index])
    : null;

  return (
    <div
      data-testid={isComplete ? 'zen-cairn-complete' : 'zen-cairn-progressive'}
      data-cairn-stones={matchedCount}
      className="relative w-[20cqw] h-[20cqw] flex items-center justify-center"
    >
      {isComplete && (
        <div
          className={`absolute rounded-full pointer-events-none animate-garden-portal-swirl ${
            mysticalAwakening ? 'inset-[-32%]' : 'inset-[-16%]'
          }`}
          style={{
            background: mysticalAwakening
              ? 'conic-gradient(from 0deg, rgba(103,232,249,0.75), rgba(45,212,191,0.18), rgba(253,224,71,0.45), rgba(56,189,248,0.18), rgba(103,232,249,0.75)), radial-gradient(circle, rgba(103,232,249,0.92) 0%, rgba(45,212,191,0.52) 48%, transparent 78%)'
              : 'conic-gradient(from 0deg, rgba(34,211,238,0.55), rgba(99,102,241,0.12), rgba(56,189,248,0.42), rgba(99,102,241,0.12), rgba(34,211,238,0.55)), radial-gradient(circle, rgba(34,211,238,0.56) 0%, rgba(99,102,241,0.24) 52%, transparent 74%)',
            WebkitMaskImage: 'radial-gradient(circle, black 34%, transparent 76%)',
            maskImage: 'radial-gradient(circle, black 34%, transparent 76%)'
          }}
        />
      )}

      <img
        src={isComplete ? './sprites/moon_gate_open_front.png' : './sprites/moon_gate_base.png'}
        alt={isComplete ? 'Opened Moon-Gate Portal' : 'Dormant Moon-Gate Portal'}
        className={`relative w-full h-full object-contain select-none pointer-events-none transition-all duration-1000 ${
          mysticalAwakening
            ? 'drop-shadow-[0_0_28px_rgba(103,232,249,0.95)] brightness-125'
            : isComplete
              ? 'drop-shadow-[0_0_16px_rgba(34,211,238,0.72)]'
              : 'drop-shadow-lg'
        }`}
        draggable={false}
      />

      {isComplete && (
        <div
          data-testid="moon-gate-swirl-vortex"
          aria-hidden="true"
          className="absolute -translate-x-1/2 -translate-y-1/2 w-[54%] h-[53%] rounded-full overflow-hidden pointer-events-none mix-blend-screen"
          style={{
            left: '49.8%',
            top: '46.9%',
            zIndex: 18,
            WebkitMaskImage: 'radial-gradient(circle, rgba(0,0,0,1) 42%, rgba(0,0,0,0.65) 62%, transparent 74%)',
            maskImage: 'radial-gradient(circle, rgba(0,0,0,1) 42%, rgba(0,0,0,0.65) 62%, transparent 74%)'
          }}
        >
          {/* Layer 1: rotating conic spirit mist */}
          <div
            className="absolute inset-[-12%] animate-garden-portal-vortex-ccw"
            style={{
              background: mysticalAwakening
                ? 'conic-gradient(from 30deg, rgba(165,243,252,0.68), transparent 22%, rgba(253,224,71,0.42) 48%, transparent 74%, rgba(165,243,252,0.68))'
                : 'conic-gradient(from 30deg, rgba(103,232,249,0.58), transparent 22%, rgba(129,140,248,0.42) 48%, transparent 74%, rgba(103,232,249,0.58))'
            }}
          />

          {/* Layer 2: soft Gaussian-feathered clockwise spiral energy tendrils */}
          <svg
            viewBox="0 0 100 100"
            className="absolute inset-0 w-full h-full animate-garden-portal-vortex-cw"
            fill="none"
          >
            <defs>
              <filter id="ng-portal-wisp-blur" x="-25%" y="-25%" width="150%" height="150%">
                <feGaussianBlur stdDeviation="2.5" />
              </filter>
              <linearGradient id="ng-portal-arm-a" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#ecfeff" stopOpacity="0.82" />
                <stop offset="55%" stopColor="#67e8f9" stopOpacity="0.48" />
                <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="ng-portal-arm-b" x1="100%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#cffafe" stopOpacity="0.76" />
                <stop offset="60%" stopColor="#22d3ee" stopOpacity="0.44" />
                <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
              </linearGradient>
            </defs>
            <g filter="url(#ng-portal-wisp-blur)">
              <path
                d="M50,50 C54,40 66,38 72,48 C78,60 66,78 48,78 C28,78 18,58 24,38 C29,22 45,14 62,16"
                stroke="url(#ng-portal-arm-a)"
                strokeWidth="3.6"
                strokeLinecap="round"
              />
              <path
                d="M50,50 C46,60 34,62 28,52 C22,40 34,22 52,22 C72,22 82,42 76,62 C71,78 55,86 38,84"
                stroke="url(#ng-portal-arm-b)"
                strokeWidth="3.6"
                strokeLinecap="round"
              />
              <path
                d="M50,50 C60,52 64,62 56,69 C46,76 31,69 30,54"
                stroke="rgba(224,242,254,0.62)"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </g>
          </svg>

          {/* Layer 3: counter-rotating starlight motes */}
          <svg
            viewBox="0 0 100 100"
            className="absolute inset-0 w-full h-full animate-garden-portal-vortex-ccw"
          >
            <circle cx="32" cy="36" r="1.7" fill="#ecfeff" opacity="0.85" />
            <circle cx="69" cy="33" r="1.4" fill="#67e8f9" opacity="0.78" />
            <circle cx="67" cy="68" r="1.8" fill="#a5f3fc" opacity="0.85" />
            <circle cx="34" cy="66" r="1.3" fill="#bae6fd" opacity="0.72" />
            <circle cx="50" cy="23" r="1.2" fill="#e0f2fe" opacity="0.75" />
            <circle cx="51" cy="77" r="1.2" fill="#7dd3fc" opacity="0.75" />
          </svg>

          {/* Layer 4: pulsing portal singularity core */}
          <div
            className="absolute inset-[28%] rounded-full animate-garden-portal-core"
            style={{
              background: mysticalAwakening
                ? 'radial-gradient(circle, rgba(255,255,255,0.92) 0%, rgba(165,243,252,0.72) 40%, transparent 74%)'
                : 'radial-gradient(circle, rgba(236,254,255,0.82) 0%, rgba(103,232,249,0.52) 44%, transparent 74%)'
            }}
          />
        </div>
      )}

      {inspectedSection && !isComplete && (
        <div
          data-testid={`portal-section-inspect-${inspectedSection.index}`}
          onClick={(e) => e.stopPropagation()}
          className="absolute top-[96%] left-1/2 -translate-x-1/2 z-50 pointer-events-none flex flex-col items-center animate-bounce"
        >
          <div className="w-3 h-3 bg-stone-300 border-t-2 border-l-2 border-amber-300 rotate-45 -mb-1.5 z-10" />
          <div className="w-[16cqw] h-[16cqw] rounded-2xl bg-stone-300/95 border-2 border-amber-300 shadow-[0_8px_22px_rgba(0,0,0,0.9),inset_0_2px_7px_rgba(0,0,0,0.55)] flex items-center justify-center p-1.5">
            <SilhouetteItemImg itemId={inspectedSection.requiredItem} className="w-[12.2cqw] h-[12.2cqw]" />
          </div>
        </div>
      )}

      {sections.map((sec, i) => {
        const pos = layout[i % layout.length];
        const placed = placedItems[sec.index];
        const isMatched = isComplete || placed === sec.requiredItem;
        const isWrong = Boolean(placed && placed !== sec.requiredItem && !isComplete);
        const isSputtering = sputteringIndices.includes(sec.index);
        const isInspected = inspectedSectionIndex === sec.index && !placed && !isComplete;

        return (
          <button
            key={sec.index}
            type="button"
            data-testid={`portal-section-${sec.index}`}
            data-section-state={isMatched ? 'matched' : isWrong ? 'wrong' : 'empty'}
            data-required-item={sec.requiredItem}
            data-placed-item={placed || ''}
            aria-label={`Portal Socket ${sec.index + 1}`}
            onClick={(e) => {
              e.stopPropagation();
              onClickSection?.(sec.index, e);
            }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 w-[4.5cqw] h-[4.5cqw] rounded-full flex items-center justify-center p-0.5 transition-transform focus:outline-none ${
              isMatched
                ? `bg-cyan-950/95 border-2 border-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.9)] ${
                    isComplete ? 'cursor-default' : 'cursor-pointer hover:scale-110'
                  }`
                : isWrong
                  ? `bg-stone-800/95 border-2 border-rose-400/90 shadow-[0_0_8px_rgba(244,63,94,0.6)] cursor-pointer hover:scale-110 ${
                      isSputtering ? 'animate-garden-portal-sputter' : ''
                    }`
                  : `bg-stone-400/95 border-2 ${
                      isInspected
                        ? 'border-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.85)] scale-110'
                        : hasSelectedItem
                          ? 'border-cyan-300 hover:scale-115 shadow-[inset_0_2px_5px_rgba(0,0,0,0.65)]'
                          : 'border-stone-200/80 hover:border-amber-300 hover:scale-110 shadow-[inset_0_2px_5px_rgba(0,0,0,0.65)]'
                    } cursor-pointer`
            }`}
            style={{ left: pos.left, top: pos.top, zIndex: 24 }}
          >
            {/* Carved stone silhouette indentation underneath */}
            <SilhouetteItemImg itemId={sec.requiredItem} className="w-[3.1cqw] h-[3.1cqw]" />

            {/* Matched stone snaps flush inside */}
            {isMatched && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <SpriteIcon id={sec.requiredItem} sizeClassName="w-[3.3cqw] h-[3.3cqw] drop-shadow-[0_0_6px_rgba(103,232,249,0.9)]" />
              </div>
            )}

            {/* Mismatched item sits visibly crooked/unseated on top of the carved socket */}
            {isWrong && placed && (
              <div
                className="absolute inset-0 flex items-center justify-center pointer-events-none"
                style={{ transform: 'rotate(18deg) translate(8%, -8%) scale(0.95)', filter: 'brightness(0.84) saturate(0.85)' }}
              >
                <SpriteIcon id={placed} sizeClassName="w-[3.2cqw] h-[3.2cqw] drop-shadow-md" />
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
}

const NINJA_CLAN_ACCENTS = [
  '#fbbf24',
  '#2dd4bf',
  '#fb7185',
  '#a78bfa',
  '#38bdf8',
  '#4ade80',
  '#f97316'
] as const;

/**
 * Calm Meditating Ninja Trader sitting cross-legged on a woven mat with a warm ember light
 * (and a serene cyan enso ring once their trade is complete).
 */
export function MeditatingNinjaSVG({
  isDefeated,
  hasPendingTrade,
  ninjaIndex = 0
}: {
  isDefeated: boolean;
  hasPendingTrade: boolean;
  ninjaIndex?: number;
}) {
  const accentHex = NINJA_CLAN_ACCENTS[ninjaIndex % NINJA_CLAN_ACCENTS.length];
  const facing = ninjaIndex % 2 === 1 ? -1 : 1;
  return (
    <div
      data-testid="ninja-meditating-trader"
      data-trade-done={isDefeated ? 'true' : 'false'}
      className="relative w-[10.8cqw] h-[10.8cqw] flex items-center justify-center"
    >
      <div
        className="absolute inset-[-32%] rounded-full pointer-events-none"
        style={{
          background: isDefeated
            ? 'radial-gradient(circle, rgba(103,232,249,0.32) 0%, transparent 72%)'
            : 'radial-gradient(circle, rgba(251,191,36,0.44) 0%, rgba(245,158,11,0.12) 55%, transparent 74%)'
        }}
      />
      {isDefeated && (
        <div
          className="absolute -bottom-[4%] inset-x-[6%] h-[28%] rounded-full border-2 border-cyan-300/80 shadow-[0_0_8px_rgba(103,232,249,0.55)] pointer-events-none"
          aria-hidden="true"
        />
      )}
      <img
        src="./sprites/ninja_meditating.png"
        alt="Meditating Ninja"
        className="w-full h-full object-contain select-none drop-shadow-lg"
        style={{ transform: facing === -1 ? 'scaleX(-1)' : undefined }}
        draggable={false}
      />
      <div
        className="absolute right-[4%] bottom-[13%] w-[1.2cqw] h-[1.2cqw] rounded-full pointer-events-none"
        style={{
          backgroundColor: hasPendingTrade ? accentHex : '#67e8f9',
          boxShadow: hasPendingTrade ? `0 0 8px ${accentHex}` : '0 0 7px #67e8f9'
        }}
      />
    </div>
  );
}

const SHRINE_CREATURE_SPRITE_BASE: Record<string, string> = {
  shrine_monolith: 'shrine_kitsune',
  shrine_koi_basin: 'shrine_turtle',
  shrine_lantern_altar: 'shrine_golem',
  shrine_komainu: 'shrine_komainu'
};

/**
 * Interactive 2.5D Stone Creature Guardians switching visibly from dormant weathered stonework
 * to awakened luminous mystical creatures (100% painted PNGs, zero SVG polygons).
 */
export function GardenSanctuarySVG({
  shrineId,
  isDefeated,
  isAlerting,
  mysticalAwakening = false
}: {
  shrineId: string;
  isDefeated: boolean;
  isAlerting?: boolean;
  mysticalAwakening?: boolean;
}) {
  const glowStyle = mysticalAwakening
    ? { filter: 'drop-shadow(0 0 20px rgba(103,232,249,0.9)) brightness(1.18)' }
    : isDefeated
      ? { filter: 'drop-shadow(0 0 12px rgba(103,232,249,0.58))' }
      : isAlerting
        ? { filter: 'drop-shadow(0 0 10px rgba(248,113,113,0.75))' }
        : undefined;

  const sizeClass =
    shrineId === 'shrine_koi_basin'
      ? 'w-[14.5cqw] h-[13.5cqw]'
      : shrineId === 'shrine_lantern_altar'
        ? 'w-[14cqw] h-[14.5cqw]'
        : 'w-[13.5cqw] h-[14cqw]';
  const spriteBase = SHRINE_CREATURE_SPRITE_BASE[shrineId] || shrineId;
  const spriteSrc = `./sprites/${spriteBase}_${isDefeated || mysticalAwakening ? 'restored' : 'dormant'}.png`;

  return (
    <div
      data-testid={`sanctuary-${shrineId}`}
      data-restored={isDefeated || mysticalAwakening ? 'true' : 'false'}
      className={`relative flex items-center justify-center transition-all duration-1000 ${sizeClass}`}
      style={glowStyle}
    >
      {(isDefeated || mysticalAwakening) && (
        <div
          className="absolute inset-[-18%] rounded-full pointer-events-none animate-pulse"
          style={{
            background: mysticalAwakening
              ? 'radial-gradient(circle, rgba(103,232,249,0.52) 0%, rgba(253,224,71,0.18) 56%, transparent 76%)'
              : 'radial-gradient(circle, rgba(103,232,249,0.28) 0%, transparent 72%)'
          }}
        />
      )}
      <img
        src={spriteSrc}
        alt={shrineId}
        className="w-full h-full object-contain select-none drop-shadow-lg"
        draggable={false}
      />
    </div>
  );
}

/**
 * Shiny vs. Matte Floor Collectible rendered with raycast reflection tinting,
 * close-proximity clarity (`isNearHero`), and dark-adaptation clarity.
 */
export function FloorPickupSVG({
  itemId,
  emoji,
  isShiny,
  isDirectLit = false,
  isIlluminated,
  isNearHero = false,
  reflectionTint = null,
  reflectionIntensity = 1,
  adaptRatio
}: {
  itemId: string;
  emoji: string;
  isShiny: boolean;
  isDirectLit?: boolean;
  isIlluminated: boolean;
  isNearHero?: boolean;
  reflectionTint?: ReflectionLightTint | null;
  reflectionIntensity?: number;
  adaptRatio: number;
}) {
  const effectiveTint: ReflectionLightTint | null = isShiny && isIlluminated ? (reflectionTint || 'amber') : null;
  const subtleRim =
    effectiveTint === 'amber'
      ? 'drop-shadow(0 0 5px rgba(251,191,36,0.72)) sepia(0.24) hue-rotate(-8deg)'
      : effectiveTint === 'moon'
        ? 'drop-shadow(0 0 5px rgba(186,230,253,0.72))'
        : effectiveTint === 'lightning'
          ? 'drop-shadow(0 0 7px rgba(224,242,254,0.9))'
          : effectiveTint === 'sweep'
            ? 'drop-shadow(0 0 6px rgba(165,243,252,0.8))'
            : '';

  const opacity = isDirectLit
    ? 1
    : isNearHero
      ? Math.max(0.9, isShiny && isIlluminated ? 1 : 0.9)
      : isShiny
        ? (isIlluminated ? Math.max(0.84, Math.min(1, reflectionIntensity + 0.14)) : 0.28)
        : Math.max(0.26, 0.26 + adaptRatio * 0.68);

  const filter = isDirectLit
    ? 'brightness(1.1) saturate(1.06) drop-shadow(0 2px 6px rgba(251,191,36,0.38))'
    : isNearHero
      ? `brightness(0.92) saturate(${isShiny ? 0.92 : 0.72}) blur(0.15px) ${subtleRim}`.trim()
      : isShiny
        ? (effectiveTint
            ? `brightness(1.12) ${subtleRim}`
            : 'brightness(0.38) saturate(0.28) blur(0.6px)')
        : `brightness(${(0.34 + adaptRatio * 0.56).toFixed(2)}) saturate(${(0.24 + adaptRatio * 0.18).toFixed(2)}) blur(${Math.max(0.25, 0.95 - adaptRatio * 0.7).toFixed(2)}px)`;

  return (
    <div
      data-testid="garden-floor-pickup"
      data-shiny={isShiny ? 'true' : 'false'}
      data-direct-lit={isDirectLit ? 'true' : 'false'}
      data-near-hero={isNearHero ? 'true' : 'false'}
      data-shiny-sparkle={isShiny && isIlluminated ? 'true' : 'false'}
      data-reflection-tint={effectiveTint || 'none'}
      className="relative w-[7.8cqw] h-[7.8cqw] flex items-center justify-center transition-opacity duration-300"
      style={{ opacity, filter }}
    >
      {effectiveTint && !isDirectLit && (
        <span
          className={`absolute -top-1 -right-1 text-[1.45cqw] opacity-85 pointer-events-none ${
            effectiveTint === 'amber' ? 'text-amber-200' : 'text-sky-100'
          }`}
        >
          ✦
        </span>
      )}
      <SpriteIcon
        id={itemId}
        emoji={emoji}
        sizeClassName="w-[6.2cqw] h-[6.2cqw] drop-shadow-md"
      />
    </div>
  );
}

export function WaterBuffaloSVG({
  scaleX,
  isLit,
  adaptRatio = 0,
  isNearHero = false
}: {
  scaleX: number;
  isLit: boolean;
  adaptRatio?: number;
  isNearHero?: boolean;
}) {
  const blurPx = isLit || isNearHero ? 0 : Number((1.35 - adaptRatio * 0.85).toFixed(2));
  const filter = isLit
    ? 'brightness(1.05) saturate(1.05) drop-shadow(0 2px 5px rgba(251,191,36,0.3))'
    : isNearHero
      ? 'brightness(0.76) saturate(0.68)'
      : `brightness(0.26) saturate(0.28) blur(${blurPx}px)`;
  return (
    <div className="relative w-[12.2cqw] h-[9.2cqw] flex items-center justify-center">
      <div
        className="absolute left-1/2 bottom-[7%] -translate-x-1/2 w-[84%] h-[24%] rounded-full pointer-events-none"
        style={{
          background: 'radial-gradient(ellipse at center, rgba(6,18,28,0.68) 0%, rgba(14,38,52,0.34) 55%, rgba(14,38,52,0) 78%)',
          borderBottom: '1px solid rgba(165,243,252,0.20)'
        }}
      />
      <img
        src="./sprites/water_buffalo.png"
        alt="Resting Water Buffalo"
        className="relative w-full h-full object-contain select-none drop-shadow-md"
        style={{ filter, transform: `scaleX(${scaleX})` }}
        draggable={false}
      />
    </div>
  );
}

/**
 * Shared reflective eye-shine used by hidden ninjas, water buffalo, and critters,
 * supporting front, 3/4, and side-profile perspectives with soft tapetum glow + catchlight.
 */
export function SharedEyeSlitsSVG({
  opacity,
  tint = null,
  profile = 'front',
  widthCqw = 2.6,
  angleDeg = 0
}: {
  opacity: number;
  tint?: ReflectionLightTint | null;
  profile?: EyePerspectiveProfile;
  widthCqw?: number;
  angleDeg?: number;
}) {
  if (opacity <= 0.02) return null;
  const coreHex = tint === 'amber' ? '#fef9c3' : tint === 'moon' || tint === 'lightning' ? '#f0f9ff' : '#ffffff';
  const auraRgba = tint === 'amber'
    ? 'rgba(251, 191, 36, 0.72)'
    : 'rgba(125, 211, 252, 0.68)';
  const glowCss = tint === 'amber'
    ? 'drop-shadow(0 0 4px rgba(251, 191, 36, 0.92))'
    : 'drop-shadow(0 0 4px rgba(186, 230, 253, 0.92))';
  const heightCqw = Number((widthCqw * (profile === 'side_single' ? 0.56 : 0.38)).toFixed(2));

  if (profile === 'side_single') {
    return (
      <svg
        viewBox="0 0 16 10"
        className="pointer-events-none overflow-visible"
        style={{
          width: `${widthCqw}cqw`,
          height: `${heightCqw}cqw`,
          opacity,
          transform: angleDeg ? `rotate(${angleDeg}deg)` : undefined,
          filter: glowCss
        }}
        aria-hidden="true"
      >
        <ellipse cx="8" cy="5" rx="6.2" ry="3.2" fill={auraRgba} opacity="0.55" />
        <path d="M3.2 5.2 Q8 2.2 12.8 5.0 Q8 7.4 3.2 5.2 Z" fill={coreHex} />
        <circle cx="9.2" cy="4.5" r="0.9" fill="#ffffff" />
      </svg>
    );
  }

  if (profile === 'three_quarter') {
    return (
      <svg
        viewBox="0 0 28 11"
        className="pointer-events-none overflow-visible"
        style={{
          width: `${widthCqw}cqw`,
          height: `${heightCqw}cqw`,
          opacity,
          transform: angleDeg ? `rotate(${angleDeg}deg)` : undefined,
          filter: glowCss
        }}
        aria-hidden="true"
      >
        {/* Near (left) eye: fuller almond */}
        <ellipse cx="7.4" cy="5.8" rx="5.2" ry="2.8" fill={auraRgba} opacity="0.5" />
        <path d="M2.8 5.8 Q7.4 2.8 11.8 5.8 Q7.4 8.2 2.8 5.8 Z" fill={coreHex} />
        <circle cx="8.4" cy="5.1" r="0.85" fill="#ffffff" />
        {/* Far (right) eye: slightly foreshortened */}
        <ellipse cx="21.4" cy="5.2" rx="4.2" ry="2.5" fill={auraRgba} opacity="0.5" />
        <path d="M17.6 5.2 Q21.4 2.5 25.0 5.2 Q21.4 7.5 17.6 5.2 Z" fill={coreHex} />
        <circle cx="22.1" cy="4.6" r="0.75" fill="#ffffff" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 28 11"
      className="pointer-events-none overflow-visible"
      style={{
        width: `${widthCqw}cqw`,
        height: `${heightCqw}cqw`,
        opacity,
        transform: angleDeg ? `rotate(${angleDeg}deg)` : undefined,
        filter: glowCss
      }}
      aria-hidden="true"
    >
      <ellipse cx="6.8" cy="5.5" rx="4.9" ry="2.7" fill={auraRgba} opacity="0.5" />
      <path d="M2.4 5.5 Q6.8 2.5 11.2 5.5 Q6.8 8.1 2.4 5.5 Z" fill={coreHex} />
      <circle cx="7.8" cy="4.8" r="0.85" fill="#ffffff" />
      <ellipse cx="21.2" cy="5.5" rx="4.9" ry="2.7" fill={auraRgba} opacity="0.5" />
      <path d="M16.8 5.5 Q21.2 2.5 25.6 5.5 Q21.2 8.1 16.8 5.5 Z" fill={coreHex} />
      <circle cx="22.2" cy="4.8" r="0.85" fill="#ffffff" />
    </svg>
  );
}

const OWL_FLIGHT_FRAMES = ['owl_flap_up', 'owl_flap_mid', 'owl_glide', 'owl_flap_mid'] as const;

/**
 * Multi-frame sprite-sheet animated nocturnal critters (owl flight / frog leap).
 */
export function CritterSpriteSVG({
  kind,
  isLit,
  isNearHero = false,
  isMoving = false,
  hopArcHeight = 0,
  frameTick = 0
}: {
  kind: 'frog' | 'owl';
  isLit: boolean;
  isNearHero?: boolean;
  isMoving?: boolean;
  hopArcHeight?: number;
  frameTick?: number;
}) {
  const lightFilter = isLit
    ? 'brightness(1.06) saturate(1.12) drop-shadow(0 2px 6px rgba(251,191,36,0.45))'
    : isNearHero
      ? 'brightness(0.78) saturate(0.72)'
      : 'brightness(0.28) saturate(0.28) contrast(1.05)';

  if (kind === 'owl') {
    const frameKey = isMoving ? OWL_FLIGHT_FRAMES[frameTick % OWL_FLIGHT_FRAMES.length] : 'owl_perch';
    const sizeCls = isMoving ? 'w-[10.4cqw] h-[9.2cqw]' : 'w-[7.2cqw] h-[8.4cqw]';
    return (
      <img
        src={`./sprites/${frameKey}.png`}
        alt="Garden Owl"
        data-critter-frame={frameKey}
        className={`${sizeCls} object-contain select-none`}
        style={{ filter: lightFilter }}
        draggable={false}
      />
    );
  }

  const frogFrame = !isMoving ? 'frog_idle' : hopArcHeight > 0.3 ? 'frog_leap' : 'frog_land';
  const frogSizeCls = frogFrame === 'frog_leap' ? 'w-[9.8cqw] h-[8.2cqw]' : 'w-[7.6cqw] h-[6.4cqw]';
  return (
    <img
      src={`./sprites/${frogFrame}.png`}
      alt="Garden Frog"
      data-critter-frame={frogFrame}
      className={`${frogSizeCls} object-contain select-none`}
      style={{ filter: lightFilter }}
      draggable={false}
    />
  );
}

export function LowCoverPropSVG({
  kind,
  x = 50,
  y = 50,
  mysticalAwakening = false
}: {
  kind: 'boulder' | 'reeds' | 'iwakura';
  x?: number;
  y?: number;
  phaseSec?: number;
  restorationProgress?: number;
  mysticalAwakening?: boolean;
}) {
  if (kind === 'iwakura') {
    return (
      <div className="relative">
        {mysticalAwakening && (
          <div
            className="absolute inset-[-18%] rounded-full pointer-events-none blur-[8px] animate-pulse"
            style={{ background: 'radial-gradient(circle, rgba(94,234,212,0.58) 0%, transparent 72%)' }}
          />
        )}
        <img
          src="./sprites/iwakura_stones.png"
          alt="Sacred Iwakura Monolith"
          className="relative w-[14.2cqw] h-[14.2cqw] object-contain select-none drop-shadow-lg transition-all duration-1000"
          style={mysticalAwakening ? { filter: 'drop-shadow(0 0 16px rgba(103,232,249,0.85)) brightness(1.18)' } : undefined}
          draggable={false}
        />
      </div>
    );
  }
  if (kind === 'reeds') {
    const waveDelaySec = computeGardenWindDelaySec(x, y);
    return (
      <div className="relative w-[12.2cqw] h-[11.2cqw]">
        <img
          src="./sprites/pond_reeds.png"
          alt=""
          className="absolute inset-0 w-full h-full object-contain select-none"
          style={{ clipPath: 'inset(84% 0 0 0)' }}
          draggable={false}
        />
        <div className="absolute inset-0" style={{ clipPath: 'inset(-35% -35% 14% -35%)' }}>
          <div className="w-full h-full animate-garden-wind-sway" style={{ animationDelay: `${waveDelaySec}s` }}>
            <img
              src="./sprites/pond_reeds.png"
              alt="Pond Reeds"
              className="w-full h-full object-contain select-none"
              draggable={false}
            />
          </div>
        </div>
      </div>
    );
  }
  return (
    <img
      src="./sprites/garden_boulder.png"
      alt="Mossy Zen Boulder"
      className="w-[14.8cqw] h-[11.2cqw] object-contain select-none drop-shadow-lg"
      draggable={false}
    />
  );
}

const WIND_FOLIAGE_ASSETS: Record<
  WindFoliageSpec['kind'],
  { src: string; alt: string; boxCls: string; isBush?: boolean; baseSplitPct?: number }
> = {
  pampas: { src: './sprites/pampas_tuft.png', alt: 'Pampas Grass', boxCls: 'w-[9.2cqw] h-[10.2cqw]', baseSplitPct: 84 },
  bamboo: { src: './sprites/foliage_bamboo.png', alt: 'Bamboo Cluster', boxCls: 'w-[10.8cqw] h-[15.2cqw]', baseSplitPct: 86 },
  fern: { src: './sprites/foliage_fern.png', alt: 'Woodland Fern', boxCls: 'w-[10.0cqw] h-[9.4cqw]', baseSplitPct: 84 },
  bush: { src: './sprites/foliage_bush.png', alt: 'Garden Shrub', boxCls: 'w-[10.8cqw] h-[8.6cqw]', isBush: true }
};

export function WindFoliageSVG({ foliage }: { foliage: WindFoliageSpec }) {
  const scale = foliage.scale ?? 1;
  const asset = WIND_FOLIAGE_ASSETS[foliage.kind] || WIND_FOLIAGE_ASSETS.pampas;
  const waveDelaySec = computeGardenWindDelaySec(foliage.x, foliage.y);
  // Per-plant slight organic phase stagger so nearby plants feel alive rather than robotic
  const organicDelaySec = Number((waveDelaySec - (foliage.phaseSec % 1.4)).toFixed(2));

  if (asset.isBush) {
    return (
      <div style={{ transform: `scale(${scale})` }}>
        <div className="animate-garden-bush-rustle" style={{ animationDelay: `${organicDelaySec}s` }}>
          <img
            src={asset.src}
            alt={asset.alt}
            className={`${asset.boxCls} object-contain select-none`}
            draggable={false}
          />
        </div>
      </div>
    );
  }

  const swayClass = foliage.gusty ? 'animate-garden-gust-rustle' : 'animate-garden-wind-sway';
  const split = asset.baseSplitPct ?? 84;
  return (
    <div style={{ transform: `scale(${scale})` }}>
      <div className={`relative ${asset.boxCls}`}>
        {/* Static anchored ground mound/stones */}
        <img
          src={asset.src}
          alt=""
          className="absolute inset-0 w-full h-full object-contain select-none"
          style={{ clipPath: `inset(${split}% 0 0 0)` }}
          draggable={false}
        />
        {/* Swaying upper stems/plumes flexing from ground line */}
        <div className="absolute inset-0" style={{ clipPath: `inset(-35% -35% ${100 - split - 2}% -35%)` }}>
          <div className={`w-full h-full ${swayClass}`} style={{ animationDelay: `${organicDelaySec}s` }}>
            <img
              src={asset.src}
              alt={asset.alt}
              className="w-full h-full object-contain select-none"
              draggable={false}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export function PropImage({
  prop,
  restorationProgress,
  mysticalAwakening = false
}: {
  prop: GardenPropSpec;
  restorationProgress: number;
  mysticalAwakening?: boolean;
}) {
  if (prop.kind === 'sakura') {
    const bloomOpacity = mysticalAwakening ? 1 : Math.max(0, Math.min(1, restorationProgress * 1.15));
    const swayDelaySec = computeGardenWindDelaySec(prop.x, prop.y);
    const renderTreeImages = () => (
      <>
        <img
          src="./sprites/sakura_dormant.png"
          alt="Dormant Sakura"
          className="w-full h-full object-contain select-none pointer-events-none"
          style={{ opacity: 1 - bloomOpacity * 0.85 }}
          draggable={false}
        />
        {bloomOpacity > 0.02 && (
          <img
            src="./sprites/sakura_blooming.png"
            alt="Blooming Sakura"
            className="absolute inset-0 w-full h-full object-contain select-none pointer-events-none transition-opacity duration-700"
            style={{
              opacity: bloomOpacity,
              filter: mysticalAwakening ? 'drop-shadow(0 0 18px rgba(244,114,182,0.55))' : undefined
            }}
            draggable={false}
          />
        )}
      </>
    );

    return (
      <div
        className="relative"
        style={{ width: `${prop.widthCqw}cqw`, height: `${prop.heightCqw}cqw` }}
      >
        {/* Anchored lower trunk & roots stay rooted on the ground */}
        <div className="absolute inset-0" style={{ clipPath: 'inset(56% 0 0 0)' }}>
          {renderTreeImages()}
        </div>
        {/* Upper branches & blossom canopy flex organically in the wind */}
        <div className="absolute inset-0" style={{ clipPath: 'inset(-28% -28% 40% -28%)' }}>
          <div className="w-full h-full animate-garden-tree-sway" style={{ animationDelay: `${swayDelaySec}s` }}>
            {renderTreeImages()}
          </div>
        </div>
      </div>
    );
  }

  const src =
    prop.kind === 'obelisk'
      ? './sprites/obelisk_stone.png'
      : prop.kind === 'stone_jizo'
        ? './sprites/stone_jizo.png'
        : './sprites/terracotta_warrior.png';
  const alt =
    prop.kind === 'obelisk'
      ? 'Stone Obelisk'
      : prop.kind === 'stone_jizo'
        ? 'Stone Jizō Statue'
        : 'Terracotta Guardian';
  const statueAwakened = mysticalAwakening || (prop.kind === 'obelisk' && restorationProgress > 0.2);
  return (
    <div className="relative" style={{ width: `${prop.widthCqw}cqw`, height: `${prop.heightCqw}cqw` }}>
      {mysticalAwakening && (
        <div
          className="absolute inset-[-14%] rounded-full pointer-events-none blur-[7px] animate-pulse"
          style={{ background: 'radial-gradient(circle, rgba(103,232,249,0.52) 0%, rgba(253,224,71,0.16) 62%, transparent 76%)' }}
        />
      )}
      <img
        src={src}
        alt={alt}
        className="relative w-full h-full object-contain select-none pointer-events-none drop-shadow-lg transition-all duration-1000"
        style={mysticalAwakening ? { filter: 'drop-shadow(0 0 16px rgba(103,232,249,0.85)) brightness(1.16)' } : undefined}
        draggable={false}
      />
      {statueAwakened && (
        <div
          className="absolute inset-x-[28%] top-[20%] bottom-[22%] rounded-full pointer-events-none blur-[6px] transition-opacity duration-700"
          style={{
            background: 'radial-gradient(circle, rgba(94,234,212,0.68) 0%, transparent 72%)',
            opacity: mysticalAwakening ? 0.92 : Math.min(0.85, restorationProgress)
          }}
        />
      )}
    </div>
  );
}
