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
 * Progressive Zen Balance Cairn (`0/N` empty mossy stone plinth -> stacked river stones ->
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
      <img
        src="./sprites/zen_cairn_plinth.png"
        alt="Carved Zen Cairn Plinth"
        className="absolute inset-x-[12%] bottom-[2%] w-[76%] h-auto object-contain select-none drop-shadow-lg"
        draggable={false}
      />
      <svg viewBox="0 0 120 130" className="relative w-full h-full overflow-visible drop-shadow-lg">
        {placedCount === 0 && (
          <ellipse
            cx="60"
            cy="95"
            rx="16"
            ry="4.2"
            fill="rgba(15,23,42,0.48)"
            stroke="#38bdf8"
            strokeWidth="1.2"
            strokeDasharray="3 2"
            opacity="0.8"
          />
        )}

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

/**
 * Interactive 2.5D Painted Stone Sanctuaries switching visibly from weathered dormant stonework to luminous mystical art.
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
      ? 'w-[14cqw] h-[13cqw]'
      : shrineId === 'shrine_lantern_altar'
        ? 'w-[11.5cqw] h-[14.5cqw]'
        : 'w-[13.5cqw] h-[14cqw]';
  const spriteSrc = `./sprites/${shrineId}_${isDefeated ? 'restored' : 'dormant'}.png`;

  return (
    <div
      data-testid={`sanctuary-${shrineId}`}
      data-restored={isDefeated ? 'true' : 'false'}
      className={`relative flex items-center justify-center ${sizeClass}`}
      style={glowStyle}
    >
      {isDefeated && (
        <div
          className="absolute inset-[-14%] rounded-full pointer-events-none animate-pulse"
          style={{
            background:
              shrineId === 'shrine_lantern_altar'
                ? 'radial-gradient(circle, rgba(251,191,36,0.34) 0%, transparent 72%)'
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
      className="relative w-[7.8cqw] h-[7.8cqw] flex items-center justify-center transition-all duration-300"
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
      className="w-[12.2cqw] h-[9.2cqw] object-contain select-none transition-all duration-300 drop-shadow-md"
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
        className={`${sizeCls} object-contain select-none transition-all duration-150`}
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
      className={`${frogSizeCls} object-contain select-none transition-all duration-150`}
      style={{ filter: lightFilter }}
      draggable={false}
    />
  );
}

export function LowCoverPropSVG({ kind, phaseSec = 0 }: { kind: 'boulder' | 'reeds'; phaseSec?: number }) {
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
