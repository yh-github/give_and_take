import { SpriteIcon } from '../../components/sprites/SpriteIcon.tsx';
import type { GardenPropSpec, WindFoliageSpec } from './data.ts';
import type { ReflectionLightTint } from './logic.ts';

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

const CROWN_KEYSTONE_SLOTS: ReadonlyArray<{ left: string; top: string; rot: number; delay: string }> = [
  { left: '43%', top: '12%', rot: -14, delay: '0s' },
  { left: '57%', top: '12%', rot: 14, delay: '-1.1s' },
  { left: '50%', top: '7%', rot: 0, delay: '-0.5s' },
  { left: '36%', top: '20%', rot: -26, delay: '-1.7s' },
  { left: '64%', top: '20%', rot: 26, delay: '-2.2s' }
];

/**
 * Summit Broken Stone Moon-Gate Portal (`0/N` fractured arch -> levitating Rune Keystones mending the crown ->
 * `N/N` swirling cyan-indigo starlit EXIT portal).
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
        className="relative w-[18.5cqw] h-[18.5cqw] flex items-center justify-center pointer-events-none"
      >
        <div
          className="absolute inset-[-14%] rounded-full pointer-events-none animate-garden-portal-swirl"
          style={{
            background:
              'radial-gradient(circle, rgba(34,211,238,0.48) 0%, rgba(99,102,241,0.22) 52%, transparent 74%)'
          }}
        />
        <img
          src="./sprites/moon_gate_open.png"
          alt="Opened Moon-Gate Portal"
          className="relative w-full h-full object-contain select-none drop-shadow-[0_0_16px_rgba(34,211,238,0.72)]"
          draggable={false}
        />
      </div>
    );
  }

  const placedCount = Math.max(0, Math.min(maxPhases, phaseProgress));

  return (
    <div
      data-testid="zen-cairn-progressive"
      data-cairn-stones={placedCount}
      className="relative w-[18.5cqw] h-[18.5cqw] flex items-center justify-center pointer-events-none"
    >
      {hasToken && (
        <div
          className="absolute inset-x-[22%] top-[4%] h-[36%] rounded-full pointer-events-none animate-pulse"
          style={{ background: 'radial-gradient(circle, rgba(34,211,238,0.34) 0%, transparent 72%)' }}
        />
      )}
      <img
        src="./sprites/moon_gate_broken.png"
        alt="Broken Stone Moon-Gate"
        className="w-full h-full object-contain select-none drop-shadow-lg"
        draggable={false}
      />
      {Array.from({ length: placedCount }).map((_, idx) => {
        const slot = CROWN_KEYSTONE_SLOTS[idx % CROWN_KEYSTONE_SLOTS.length];
        return (
          <div
            key={idx}
            className="absolute -translate-x-1/2 -translate-y-1/2 w-[3.8cqw] h-[4.6cqw] pointer-events-none animate-garden-float-stone"
            style={{ left: slot.left, top: slot.top, animationDelay: slot.delay }}
          >
            <img
              src="./sprites/stone_token.png"
              alt="Mending Keystone"
              className="w-full h-full object-contain select-none drop-shadow-[0_0_8px_rgba(34,211,238,0.88)]"
              style={{ transform: `rotate(${slot.rot}deg)` }}
              draggable={false}
            />
          </div>
        );
      })}
    </div>
  );
}

/**
 * Calm Meditating Ninja Trader sitting cross-legged on a woven mat with a small warm ember light
 * (and a serene cyan enso meditation ring once their trade is complete).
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
        <svg
          viewBox="0 0 100 44"
          className="absolute -bottom-[8%] inset-x-[4%] w-[92%] h-auto pointer-events-none opacity-80"
          aria-hidden="true"
        >
          <ellipse
            cx="50"
            cy="22"
            rx="42"
            ry="15"
            fill="none"
            stroke="#67e8f9"
            strokeWidth="2.4"
            strokeDasharray="190 22"
            strokeLinecap="round"
          />
        </svg>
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
 * Interactive 2.5D Stone Creature Guardians (`shrine_kitsune`, `shrine_turtle`, `shrine_golem`, `shrine_komainu`)
 * switching visibly from dormant weathered stonework to awakened luminous mystical creatures with floating stones.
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
  const spriteSrc = `./sprites/${spriteBase}_${isDefeated ? 'restored' : 'dormant'}.png`;

  return (
    <div
      data-testid={`sanctuary-${shrineId}`}
      data-restored={isDefeated ? 'true' : 'false'}
      className={`relative flex items-center justify-center ${sizeClass}`}
      style={glowStyle}
    >
      {isDefeated && (
        <>
          <div
            className="absolute inset-[-14%] rounded-full pointer-events-none animate-pulse"
            style={{ background: 'radial-gradient(circle, rgba(103,232,249,0.28) 0%, transparent 72%)' }}
          />
          <svg
            viewBox="0 0 30 30"
            className="absolute -left-[8%] top-[18%] w-[2.6cqw] h-[2.6cqw] pointer-events-none animate-garden-float-stone"
            aria-hidden="true"
          >
            <polygon points="14,3 25,11 21,24 7,22 5,10" fill="#64748b" stroke="#0f172a" strokeWidth="2.2" />
            <circle cx="14" cy="14" r="3" fill="#67e8f9" opacity="0.85" />
          </svg>
          <svg
            viewBox="0 0 24 24"
            className="absolute -right-[6%] top-[28%] w-[2.1cqw] h-[2.1cqw] pointer-events-none animate-garden-float-stone"
            style={{ animationDelay: '-1.5s' }}
            aria-hidden="true"
          >
            <polygon points="12,3 20,10 17,20 6,18 4,9" fill="#475569" stroke="#0f172a" strokeWidth="2.2" />
            <circle cx="12" cy="12" r="2.4" fill="#67e8f9" opacity="0.8" />
          </svg>
        </>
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
 * Mystical gravity-defying balanced stone stacks that slowly lift & glow as the garden awakens.
 */
export function FloatingMysticStonesSVG({
  restorationProgress,
  phaseDelaySec = 0
}: {
  restorationProgress: number;
  phaseDelaySec?: number;
}) {
  const liftFactor = Math.max(0, Math.min(1, restorationProgress));
  const topStoneOffset = -liftFactor * 7;
  const midStoneOffset = -liftFactor * 3.5;

  return (
    <div
      className={liftFactor > 0.12 ? 'animate-garden-float-stone' : undefined}
      style={{ animationDelay: `${-phaseDelaySec}s` }}
    >
      <svg viewBox="0 0 48 56" className="w-[5.2cqw] h-[6.2cqw] drop-shadow-md overflow-visible">
        <ellipse cx="24" cy="48" rx="14" ry="5.5" fill="#475569" stroke="#0f172a" strokeWidth="2" />
        <g transform={`translate(0, ${midStoneOffset})`}>
          <ellipse cx="24" cy="36" rx="10.5" ry="4.5" fill="#64748b" stroke="#0f172a" strokeWidth="2" />
          {liftFactor > 0.18 && (
            <path d="M19 36 Q24 33 29 36" fill="none" stroke="#67e8f9" strokeWidth="1.4" opacity={liftFactor * 0.9} />
          )}
        </g>
        <g transform={`translate(0, ${topStoneOffset})`}>
          <ellipse cx="24" cy="24" rx="7" ry="3.8" fill="#94a3b8" stroke="#0f172a" strokeWidth="2" />
          {liftFactor > 0.3 && (
            <circle cx="24" cy="24" r="2" fill="#67e8f9" opacity={liftFactor * 0.9} />
          )}
        </g>
      </svg>
    </div>
  );
}

/**
 * Shiny vs. Matte Floor Collectible rendered with raycast reflection tinting and dark-adaptation clarity.
 */
export function FloorPickupSVG({
  itemId,
  emoji,
  isShiny,
  isDirectLit = false,
  isIlluminated,
  reflectionTint = null,
  reflectionIntensity = 1,
  adaptRatio
}: {
  itemId: string;
  emoji: string;
  isShiny: boolean;
  isDirectLit?: boolean;
  isIlluminated: boolean;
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
    : isShiny
      ? (isIlluminated ? Math.max(0.84, Math.min(1, reflectionIntensity + 0.14)) : 0.28)
      : Math.max(0.26, 0.26 + adaptRatio * 0.68);

  const filter = isDirectLit
    ? `brightness(1.1) saturate(1.06) drop-shadow(0 2px 6px rgba(251,191,36,0.38))`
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

export function WaterBuffaloSVG({ scaleX, isLit, adaptRatio = 0 }: { scaleX: number; isLit: boolean; adaptRatio?: number }) {
  const blurPx = isLit ? 0 : Number((1.35 - adaptRatio * 0.85).toFixed(2));
  const filter = isLit
    ? 'brightness(1.05) saturate(1.05) drop-shadow(0 2px 5px rgba(251,191,36,0.3))'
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
  isMoving = false,
  hopArcHeight = 0,
  frameTick = 0
}: {
  kind: 'frog' | 'owl';
  isLit: boolean;
  isMoving?: boolean;
  hopArcHeight?: number;
  frameTick?: number;
}) {
  const lightFilter = isLit
    ? 'brightness(1.06) saturate(1.12) drop-shadow(0 2px 6px rgba(251,191,36,0.45))'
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

export function LanternMonkSVG({ isLit }: { isLit: boolean }) {
  return (
    <svg
      viewBox="0 0 96 116"
      className="w-[11.6cqw] h-[13.4cqw] select-none drop-shadow-lg"
      aria-label={isLit ? 'Lit Stone Lantern Monk' : 'Unlit Stone Lantern Monk'}
    >
      {/* Carved stone pedestal */}
      <polygon points="18,98 78,98 84,110 12,110" fill="#525b68" stroke="#14181f" strokeWidth="3" strokeLinejoin="round" />
      <polygon points="22,90 74,90 78,98 18,98" fill="#6b7584" stroke="#14181f" strokeWidth="2.8" strokeLinejoin="round" />
      {/* Monk robe body & shoulders */}
      <path
        d="M25 90 Q24 58 32 45 Q48 39 64 45 Q72 58 71 90 Z"
        fill={isLit ? '#7a838e' : '#646e7b'}
        stroke="#14181f"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path d="M32 54 Q48 64 64 54" fill="none" stroke="#39414d" strokeWidth="2.2" />
      {/* Olive moss patches */}
      <path d="M26 83 Q30 77 35 83 Q32 88 26 86 Z" fill="#6b7f3e" stroke="#14181f" strokeWidth="1.5" />
      <path d="M58 46 Q65 48 66 55 Q60 56 57 50 Z" fill="#6b7f3e" stroke="#14181f" strokeWidth="1.5" />
      {/* Stone hood & serene head */}
      <circle cx="48" cy="30" r="16" fill={isLit ? '#8a939e' : '#737d8b'} stroke="#14181f" strokeWidth="3" />
      <path d="M35 20 Q48 11 61 20" fill="none" stroke="#47505c" strokeWidth="2" />
      <path d="M40 28 Q43 31 46 28" fill="none" stroke="#14181f" strokeWidth="2" strokeLinecap="round" />
      <path d="M50 28 Q53 31 56 28" fill="none" stroke="#14181f" strokeWidth="2" strokeLinecap="round" />
      <path d="M44 36 Q48 39 52 36" fill="none" stroke="#14181f" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M40 16 Q46 13 51 17 Q46 20 40 16 Z" fill="#6b7f3e" stroke="#14181f" strokeWidth="1.2" />
      {/* Stone lantern held in front of chest */}
      <polygon points="35,55 61,55 57,49 39,49" fill="#4b5563" stroke="#14181f" strokeWidth="2.5" strokeLinejoin="round" />
      <rect x="37" y="55" width="22" height="22" rx="2" fill="#525b68" stroke="#14181f" strokeWidth="2.6" />
      <polygon points="34,77 62,77 58,82 38,82" fill="#4b5563" stroke="#14181f" strokeWidth="2.5" strokeLinejoin="round" />
      {/* Firebox window (dark when unlit, glowing warm candle flame when lit) */}
      <rect
        x="41.5"
        y="59"
        width="13"
        height="14"
        rx="1.5"
        fill={isLit ? '#78350f' : '#1e2430'}
        stroke="#14181f"
        strokeWidth="2"
      />
      {isLit && (
        <>
          <ellipse cx="48" cy="66" rx="5.5" ry="6.2" fill="#f59e0b" opacity="0.55" />
          <path d="M48 60 Q52 65 50 70 Q48 72 46 70 Q44 65 48 60 Z" fill="#fef08a" stroke="#f59e0b" strokeWidth="1" />
          <path d="M36 56 Q48 53 60 56" fill="none" stroke="#fde68a" strokeWidth="1.4" opacity="0.75" />
        </>
      )}
      {/* Clasped stone hands cradling the lantern */}
      <ellipse cx="34" cy="67" rx="6" ry="5" fill={isLit ? '#8c929c' : '#6f7987'} stroke="#14181f" strokeWidth="2.4" />
      <ellipse cx="62" cy="67" rx="6" ry="5" fill={isLit ? '#8c929c' : '#6f7987'} stroke="#14181f" strokeWidth="2.4" />
    </svg>
  );
}

export function IwakuraClusterSVG({ restorationProgress = 0 }: { restorationProgress?: number }) {
  const runeOpacity = Math.max(0.18, Math.min(0.95, restorationProgress));
  return (
    <svg viewBox="0 0 120 108" className="w-[15.2cqw] h-[13.4cqw] select-none drop-shadow-lg">
      {/* Left & right flanking standing stones */}
      <polygon points="14,94 20,46 36,36 44,92" fill="#596370" stroke="#14181f" strokeWidth="3" strokeLinejoin="round" />
      <polygon points="74,92 84,38 100,48 106,94" fill="#525b68" stroke="#14181f" strokeWidth="3" strokeLinejoin="round" />
      {/* Tall central Iwakura monolith */}
      <polygon points="36,96 42,20 60,8 78,24 84,96" fill="#6c7684" stroke="#14181f" strokeWidth="3.2" strokeLinejoin="round" />
      <polygon points="60,8 78,24 84,96 62,96" fill="#545e6b" opacity="0.6" />
      {/* Moss patches & carved runes */}
      <path d="M38 86 Q44 74 52 84 Q49 93 38 92 Z" fill="#6b7f3e" stroke="#14181f" strokeWidth="1.6" />
      <path d="M84 62 Q92 56 97 65 Q91 72 84 68 Z" fill="#6b7f3e" stroke="#14181f" strokeWidth="1.6" />
      <path d="M54 32 Q60 27 65 32 Q62 38 56 36" fill="none" stroke="#67e8f9" strokeWidth="2.2" strokeLinecap="round" opacity={runeOpacity} />
      <circle cx="60" cy="44" r="2.2" fill="#67e8f9" opacity={runeOpacity} />
      {/* Braided straw Shimenawa rope around central stone */}
      <path
        d="M39 58 Q60 66 81 58 Q83 63 80 66 Q60 74 40 66 Q37 63 39 58 Z"
        fill="#c29b5b"
        stroke="#14181f"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path d="M46 61 L50 67 M56 63 L60 69 M66 63 L70 69" stroke="#7c5d2c" strokeWidth="1.6" strokeLinecap="round" />
      {/* Hanging white paper Shide zigzags */}
      <polygon points="46,66 51,66 49,73 53,73 48,82 46,75 43,75" fill="#f1f5f9" stroke="#14181f" strokeWidth="1.8" strokeLinejoin="round" />
      <polygon points="60,68 65,68 63,75 67,75 62,84 60,77 57,77" fill="#f8fafc" stroke="#14181f" strokeWidth="1.8" strokeLinejoin="round" />
      <polygon points="73,65 78,65 76,72 80,72 75,81 73,74 70,74" fill="#f1f5f9" stroke="#14181f" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

export function LowCoverPropSVG({
  kind,
  phaseSec = 0,
  restorationProgress = 0
}: {
  kind: 'boulder' | 'reeds' | 'iwakura';
  phaseSec?: number;
  restorationProgress?: number;
}) {
  if (kind === 'iwakura') {
    return <IwakuraClusterSVG restorationProgress={restorationProgress} />;
  }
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

export function KawarimiLogSVG() {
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

export function PropImage({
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
