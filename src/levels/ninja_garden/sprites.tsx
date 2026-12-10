import type { MouseEvent } from 'react';
import { SpriteIcon } from '../../components/sprites/SpriteIcon.tsx';
import { resolveSpriteAsset } from '../../components/sprites/registry.ts';
import type { PortalSectionSpec } from '../../types/index.ts';
import type { GardenPropSpec, WindFoliageSpec } from './data.ts';
import { computeGardenWindDelaySec, type ReflectionLightTint } from './logic.ts';

export function NinjaGardenCampIcon() {
  return (
    <div className="relative flex flex-col items-center pointer-events-none select-none">
      <img
        src="./sprites/tea_pavilion.png"
        alt="Tea Pavilion Camp"
        className="w-[12.2cqw] h-[10.8cqw] object-contain select-none drop-shadow-lg"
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
            mysticalAwakening ? 'inset-[-32%]' : 'inset-[-14%]'
          }`}
          style={{
            background: mysticalAwakening
              ? 'radial-gradient(circle, rgba(103,232,249,0.88) 0%, rgba(45,212,191,0.48) 46%, rgba(253,224,71,0.22) 68%, transparent 80%)'
              : 'radial-gradient(circle, rgba(34,211,238,0.52) 0%, rgba(99,102,241,0.24) 52%, transparent 74%)'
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

/**
 * Calm Meditating Ninja Trader sitting cross-legged on a woven mat with a warm ember light
 * (and a serene cyan enso ring once their trade is complete).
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
        draggable={false}
      />
      <div
        className="absolute right-[4%] bottom-[13%] w-[1.2cqw] h-[1.2cqw] rounded-full pointer-events-none"
        style={{
          backgroundColor: hasPendingTrade ? '#fbbf24' : '#67e8f9',
          boxShadow: hasPendingTrade ? '0 0 8px #fbbf24' : '0 0 7px #67e8f9'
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
    <img
      src="./sprites/water_buffalo.png"
      alt="Resting Water Buffalo"
      className="w-[12.2cqw] h-[9.2cqw] object-contain select-none drop-shadow-md"
      style={{ filter, transform: `scaleX(${scaleX})` }}
      draggable={false}
    />
  );
}

/**
 * Shared eye-slit glint used identically by hidden ninjas, water buffalo, and critters.
 */
export function SharedEyeSlitsSVG({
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
      <div
        className="animate-garden-wind-sway"
        style={{ animationDelay: `${waveDelaySec}s` }}
      >
        <img
          src="./sprites/pond_reeds.png"
          alt="Pond Reeds"
          className="w-[12.2cqw] h-[11.2cqw] object-contain select-none"
          draggable={false}
        />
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

export function WindFoliageSVG({ foliage }: { foliage: WindFoliageSpec }) {
  const scale = foliage.scale ?? 1;
  const swayClass = foliage.gusty ? 'animate-garden-gust-rustle' : 'animate-garden-wind-sway';
  const waveDelaySec = computeGardenWindDelaySec(foliage.x, foliage.y);

  return (
    <div style={{ transform: `scale(${scale})` }}>
      <div className={swayClass} style={{ animationDelay: `${waveDelaySec}s` }}>
        <img
          src="./sprites/pampas_tuft.png"
          alt="Pampas Grass"
          className="w-[9.2cqw] h-[10.2cqw] object-contain select-none"
          draggable={false}
        />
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
    return (
      <div
        className="relative animate-garden-tree-sway"
        style={{ width: `${prop.widthCqw}cqw`, height: `${prop.heightCqw}cqw`, animationDelay: `${swayDelaySec}s` }}
      >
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
