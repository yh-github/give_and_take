import React, { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { SpriteIcon } from '../../components/sprites/SpriteIcon.tsx';
import type { ObstacleSegment, Point2D, PuzzleEntity } from '../../types/index.ts';
import { isPointInVisibilityPolygon } from '../../logic/visibility.ts';
import {
  CRITTER_PERCHES,
  GARDEN_BRAZIERS,
  GARDEN_PROPS,
  GARDEN_SCREENS,
  HIDING_SPOTS,
  LOW_COVER_PROPS,
  WATER_BUFFALO_HERD,
  WIND_FOLIAGE,
  getNinjaGardenObstacleSegments,
  items as GARDEN_ITEMS,
  type GardenBrazierSpec,
  type HidingSpotSpec
} from './data.ts';
import {
  computeBrazierLightPolygons,
  computeMoonlightPolygon,
  computeSweepLightPolygon,
  getNinjaEyeGlintStrength,
  getNinjaPeekPhase,
  getPointReflectionState,
  isPointInBrazierLight,
  type BrazierLightPolygon,
  type NinjaCritterState,
  type NinjaVanishGhost
} from './logic.ts';
import type { NinjaGardenSettings } from './presets.ts';
import {
  CritterSpriteSVG,
  FloatingMysticStonesSVG,
  FloorPickupSVG,
  GardenSanctuarySVG,
  KawarimiLogSVG,
  LanternMonkSVG,
  LowCoverPropSVG,
  MeditatingNinjaSVG,
  NinjaGardenCampIcon,
  PropImage,
  SharedEyeSlitsSVG,
  WaterBuffaloSVG,
  WindFoliageSVG,
  ZenCairnSVG
} from './sprites.tsx';
import {
  AtmosphericVeilSvg,
  GARDEN_WORLD_H,
  GroundShadowLayer,
  ScotopicDesaturateLayer
} from './LightingLayers.tsx';
import { NinjaGardenHud, type NinjaGardenHudProps } from './Hud.tsx';

export {
  FloorPickupSVG,
  GARDEN_WORLD_H,
  GardenSanctuarySVG,
  MeditatingNinjaSVG,
  NinjaGardenCampIcon,
  NinjaGardenHud,
  ZenCairnSVG,
  type NinjaGardenHudProps
};

export const SHADOW_FILL_HEX = '#0d1322';
const VANISH_GHOST_MS = 1150;
const LIGHT_FLEE_GHOST_MS = 1350;
const BELL_RIPPLE_MS = 1500;

/**
 * Shared Y-to-Z sorter for all ground props, rocks, critters, buffalo, lanterns, and the hero:
 * stays strictly in `20..160` so nothing ever floats above the darkness veil (`185`) or speaking bubbles (`230`).
 */
export function gardenYToZ(y: number): number {
  return 20 + Math.round(y * 1.4);
}

const MYSTIC_STONE_ACCENTS: ReadonlyArray<{ id: string; x: number; y: number; delay: number }> = [
  { id: 'mystic_t3_w', x: 42.5, y: 11.2, delay: 0.2 },
  { id: 'mystic_t3_e', x: 57.5, y: 11.2, delay: 1.4 },
  { id: 'mystic_t2_c', x: 44.0, y: 31.4, delay: 0.8 },
  { id: 'mystic_t1_w', x: 35.5, y: 80.5, delay: 2.1 }
];

/**
 * Top-Down / Isometric Moonlit Zen Garden Terraces Background (`zIndex: 0`).
 */
export function NinjaGardenBackground() {
  return (
    <div
      data-testid="ninja-garden-painted-backdrop"
      className="absolute inset-0 pointer-events-none overflow-hidden select-none bg-[#0a0f1c]"
    >
      <img
        src="./sprites/ninja_garden_bg.png"
        alt="Moonlit Ninja Stone Garden Terraces"
        className="absolute inset-0 w-full h-full object-fill select-none"
        draggable={false}
      />
    </div>
  );
}

export interface NinjaSurrenderOfferState {
  ninjaId: string;
  x: number;
  y: number;
  stage: 'stepping_out' | 'bowing_offer';
  requires?: string[];
  reward?: string | null;
  isDirectGift?: boolean;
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
  gameTime: number;
  hintedEntityId: string | null;
  bellRippleAt?: number | null;
  darkStepCue?: { x: number; y: number; id: number } | null;
  obstacleSegments?: readonly ObstacleSegment[];
  moonlightPoly?: readonly Point2D[];
  brazierPolygons?: readonly BrazierLightPolygon[];
  sweepPolygon?: readonly Point2D[] | null;
  onCatchNinja: (ninja: PuzzleEntity, spot: HidingSpotSpec, e: MouseEvent) => void;
  onAcceptSurrender: (e: MouseEvent) => void;
  onClickCritter: (critter: NinjaCritterState, e: MouseEvent) => void;
  onToggleBrazier: (brazier: GardenBrazierSpec, e: MouseEvent) => void;
}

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
  scaleX?: number;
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
      spriteSize: '10.6cqw',
      eyeLeftPct: 62,
      eyeTopPct: 40
    };
  }

  if (peekState === 'exposed_light') {
    return {
      spriteSrc: './sprites/ninja_revealed.png',
      bodyOpacity: 1,
      imgFilter: 'brightness(1.08) drop-shadow(0 0 10px rgba(251,191,36,0.8))',
      rotationDeg: 0,
      slideXPct: 0,
      slideYPct: -4,
      spriteSize: '10.2cqw',
      eyeLeftPct: 62,
      eyeTopPct: 40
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

  const slideOut = 0.35 + 0.65 * peekProgress;

  if (spot.method === 'edge_peek') {
    const dirX = spot.peekSide === 'left' ? -1 : 1;
    return {
      spriteSrc: './sprites/ninja_edge_peek.png',
      bodyOpacity: 0.96,
      imgFilter: 'brightness(0.68) contrast(1.06)',
      rotationDeg: 0,
      scaleX: dirX,
      slideXPct: dirX * (20 * slideOut),
      slideYPct: 0,
      spriteSize: '10.2cqw',
      eyeLeftPct: 76,
      eyeTopPct: 33
    };
  }

  if (spot.method === 'top_peek' || spot.method === 'pond_reed') {
    return {
      spriteSrc: './sprites/ninja_peek_over.png',
      bodyOpacity: 0.96,
      imgFilter: spot.method === 'pond_reed' ? 'brightness(0.55) saturate(0.8)' : 'brightness(0.65) contrast(1.06)',
      rotationDeg: 0,
      slideXPct: 0,
      slideYPct: -26 * slideOut,
      spriteSize: spot.method === 'top_peek' ? '9.2cqw' : '8.4cqw',
      eyeLeftPct: 49.9,
      eyeTopPct: 61.2
    };
  }

  if (spot.method === 'canopy_perch') {
    const dirX = spot.peekSide === 'left' ? -1 : 1;
    return {
      spriteSrc: './sprites/ninja_edge_peek.png',
      bodyOpacity: 0.92,
      imgFilter: 'brightness(0.46) contrast(1.08)',
      rotationDeg: dirX * 14,
      scaleX: dirX,
      slideXPct: dirX * (12 * slideOut),
      slideYPct: 6 * slideOut,
      spriteSize: '8.6cqw',
      eyeLeftPct: 76,
      eyeTopPct: 33
    };
  }

  if (spot.method === 'buffalo_herd') {
    const rot = spot.peekSide === 'left' ? -28 : 28;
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
      spriteSrc: './sprites/ninja_statue_mimic.png',
      bodyOpacity: 0.96,
      imgFilter: 'brightness(0.76) contrast(1.06)',
      rotationDeg: Math.round((peekProgress - 0.5) * 3),
      slideXPct: 0,
      slideYPct: 0,
      spriteSize: '11.0cqw',
      eyeLeftPct: 50,
      eyeTopPct: 34
    };
  }

  return {
    spriteSrc: './sprites/ninja_revealed.png',
    bodyOpacity: 0.84,
    imgFilter: 'brightness(0.16) contrast(1.4) drop-shadow(0 2px 6px rgba(2,6,23,0.9))',
    rotationDeg: -6,
    slideXPct: 0,
    slideYPct: -4 * slideOut,
    spriteSize: '9.4cqw',
    eyeLeftPct: 62,
    eyeTopPct: 40
  };
}

const StaticSceneryPropsLayer = React.memo(function StaticSceneryPropsLayer({
  sakuraProgress,
  restorationProgress
}: {
  sakuraProgress: number;
  restorationProgress: number;
}) {
  return (
    <>
      {GARDEN_PROPS.map(prop => (
        <div
          key={prop.id}
          data-testid={`garden-prop-${prop.id}`}
          className="absolute transform -translate-x-1/2 -translate-y-[78%] pointer-events-none"
          style={{ left: `${prop.x}%`, top: `${prop.y}%`, zIndex: gardenYToZ(prop.y) }}
        >
          <PropImage prop={prop} restorationProgress={sakuraProgress} />
        </div>
      ))}

      {LOW_COVER_PROPS.map((cover, idx) => (
        <div
          key={cover.id}
          data-testid={`low-cover-${cover.id}`}
          className="absolute transform -translate-x-1/2 -translate-y-[68%] pointer-events-none"
          style={{ left: `${cover.x}%`, top: `${cover.y}%`, zIndex: gardenYToZ(cover.y) }}
        >
          <LowCoverPropSVG
            kind={cover.kind}
            phaseSec={(idx * 0.85) % 4}
            restorationProgress={restorationProgress}
          />
        </div>
      ))}

      {WIND_FOLIAGE.map(fol => (
        <div
          key={fol.id}
          data-testid={`wind-foliage-${fol.id}`}
          className="absolute transform -translate-x-1/2 -translate-y-[76%] pointer-events-none"
          style={{ left: `${fol.x}%`, top: `${fol.y}%`, zIndex: gardenYToZ(fol.y) }}
        >
          <WindFoliageSVG foliage={fol} />
        </div>
      ))}

      {MYSTIC_STONE_ACCENTS.map(stone => (
        <div
          key={stone.id}
          data-testid={`mystic-floating-stones-${stone.id}`}
          className="absolute transform -translate-x-1/2 -translate-y-[82%] pointer-events-none"
          style={{ left: `${stone.x}%`, top: `${stone.y}%`, zIndex: gardenYToZ(stone.y) }}
        >
          <FloatingMysticStonesSVG restorationProgress={restorationProgress} phaseDelaySec={stone.delay} />
        </div>
      ))}
    </>
  );
});

const ToroBraziersLayer = React.memo(function ToroBraziersLayer({
  litBraziers,
  brazierPolygons,
  spookedSpotId,
  spookReason,
  onToggleBrazier
}: {
  litBraziers: readonly string[];
  brazierPolygons: readonly BrazierLightPolygon[];
  spookedSpotId: string | null;
  spookReason: 'bright' | 'adapting' | 'hidden' | null;
  onToggleBrazier: (brazier: GardenBrazierSpec, e: MouseEvent) => void;
}) {
  const spookedSpotObj = spookedSpotId && spookReason === 'bright'
    ? HIDING_SPOTS.find(s => s.id === spookedSpotId)
    : null;

  return (
    <>
      {GARDEN_BRAZIERS.map(brazier => {
        const isLit = litBraziers.includes(brazier.id);
        const visualZ = gardenYToZ(brazier.y);
        const poly = brazierPolygons.find(p => p.id === brazier.id);
        const isBlockingSpooked = Boolean(
          isLit &&
          spookedSpotObj &&
          poly &&
          isPointInVisibilityPolygon({ x: spookedSpotObj.x, y: spookedSpotObj.y * GARDEN_SCREENS }, poly.points)
        );
        return (
          <React.Fragment key={brazier.id}>
            {/* Depth-sorted visual sprite strictly below dark veil (`185`) & speaking bubbles (`230`) */}
            <div
              className="absolute transform -translate-x-1/2 -translate-y-[74%] pointer-events-none"
              style={{ left: `${brazier.x}%`, top: `${brazier.y}%`, zIndex: visualZ }}
            >
              {isBlockingSpooked && (
                <div
                  data-testid={`blocking-toro-ring-${brazier.id}`}
                  className="absolute inset-[-45%] rounded-full border-4 border-amber-300 pointer-events-none animate-ping"
                />
              )}
              {isLit && (
                <div
                  className="absolute inset-[-70%] rounded-full pointer-events-none animate-pulse"
                  style={{
                    background: 'radial-gradient(circle, rgba(251,191,36,0.44) 0%, rgba(245,158,11,0.14) 55%, transparent 78%)'
                  }}
                />
              )}
              {brazier.kind === 'lantern_monk' ? (
                <LanternMonkSVG isLit={isLit} />
              ) : (
                <img
                  src={isLit ? './sprites/stone_lantern_lit.png' : './sprites/stone_lantern_unlit.png'}
                  alt="Tōrō Lantern"
                  className="w-[10.8cqw] h-[12.2cqw] object-contain select-none drop-shadow-lg"
                  draggable={false}
                />
              )}
            </div>

            {/* Interactive hitbox above darkness veil (`188`) but well below speaking bubbles (`230`) */}
            <button
              type="button"
              data-testid={`garden-brazier-${brazier.id}`}
              data-brazier-kind={brazier.kind || 'toro'}
              data-lit={isLit ? 'true' : 'false'}
              aria-label={brazier.name}
              onClick={(e) => {
                e.stopPropagation();
                onToggleBrazier(brazier, e);
              }}
              className="absolute transform -translate-x-1/2 -translate-y-[74%] w-[10.8cqw] h-[12.2cqw] cursor-pointer bg-transparent border-0 p-0 focus:outline-none"
              style={{ left: `${brazier.x}%`, top: `${brazier.y}%`, zIndex: 188 }}
            />
          </React.Fragment>
        );
      })}
    </>
  );
});

const RainSheetLayer = React.memo(function RainSheetLayer() {
  return (
    <div
      data-testid="ninja-rain-layer"
      className="absolute inset-0 pointer-events-none overflow-hidden opacity-65"
    >
      <svg viewBox={`0 0 100 ${GARDEN_WORLD_H}`} preserveAspectRatio="none" className="w-[118%] h-[118%] animate-garden-rain">
        {Array.from({ length: 72 }).map((_, i) => {
          const rx = (i * 13 + (i % 5) * 4.7) % 100;
          const ry = (i * 23 + (i % 7) * 9.3) % Math.max(100, GARDEN_WORLD_H - 5);
          const len = 6.5 + (i % 3) * 2.4;
          return (
            <line
              key={i}
              x1={rx}
              y1={ry}
              x2={rx - 1.7}
              y2={ry + len}
              stroke={i % 2 === 0 ? '#bae6fd' : '#cbd5e1'}
              strokeWidth={i % 3 === 0 ? '0.36' : '0.28'}
              strokeLinecap="round"
              opacity={0.44 + (i % 4) * 0.13}
            />
          );
        })}
      </svg>
    </div>
  );
});

const DriftingLeavesLayer = React.memo(function DriftingLeavesLayer({
  leafCount,
  sakuraProgress,
  windIntensity
}: {
  leafCount: number;
  sakuraProgress: number;
  windIntensity: number;
}) {
  const durSec = Math.max(8, Math.round(18 - windIntensity * 6));
  return (
    <>
      {Array.from({ length: leafCount }).map((_, idx) => {
        const topPct = (6 + idx * 8.3) % 92;
        const delaySec = -((idx * 1.9) % durSec);
        const isPetal = sakuraProgress >= 0.55 && idx % 2 === 0;
        return (
          <div
            key={`wind-leaf-${idx}`}
            className="absolute pointer-events-none animate-garden-leaf-drift"
            style={{
              left: 0,
              top: `${topPct}%`,
              animationDuration: `${durSec + (idx % 3) * 2}s`,
              animationDelay: `${delaySec}s`
            }}
          >
            <span className="text-xs select-none">{isPetal ? '🌸' : '🍂'}</span>
          </div>
        );
      })}
    </>
  );
});

const KoiPondLayer = React.memo(function KoiPondLayer({
  koiRestored,
  restorationProgress
}: {
  koiRestored: boolean;
  restorationProgress: number;
}) {
  return (
    <div
      data-testid="ninja-koi-pond"
      className="absolute transform -translate-x-1/2 -translate-y-1/2 pointer-events-none"
      style={{ left: '30%', top: '49.2%', width: '31cqw', height: '18.5cqw', zIndex: 5 }}
    >
      <svg viewBox="0 0 240 170" className="w-full h-full">
        <defs>
          <radialGradient id="ng-pond-glow" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="#06b6d4" stopOpacity={koiRestored ? '0.32' : String((restorationProgress * 0.22).toFixed(2))} />
            <stop offset="70%" stopColor="#0891b2" stopOpacity={koiRestored ? '0.16' : '0.04'} />
            <stop offset="100%" stopColor="#0891b2" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="120" cy="88" rx="95" ry="56" fill="url(#ng-pond-glow)" />
        <g style={{ opacity: koiRestored ? 1 : 0.35 + restorationProgress * 0.65 }}>
          <circle cx="76" cy="70" r="11" fill="#166534" stroke="#052e16" strokeWidth="1.8" />
          <circle cx="164" cy="106" r="13" fill="#15803d" stroke="#052e16" strokeWidth="1.8" />
          {(koiRestored || restorationProgress > 0.25) && (
            <>
              <circle cx="76" cy="70" r="4.5" fill="#f9a8d4" />
              <circle cx="164" cy="106" r="5.5" fill="#fbcfe8" />
              <ellipse cx="115" cy="88" rx="11" ry="4.8" fill="#fb923c" opacity="0.9" />
              <ellipse cx="135" cy="74" rx="9" ry="4" fill="#fde047" opacity="0.86" />
            </>
          )}
        </g>
        <ellipse
          cx="120"
          cy="88"
          rx="42"
          ry="18"
          fill="none"
          stroke="#67e8f9"
          strokeWidth="1.4"
          className="animate-garden-pond-ripple"
          opacity={Math.max(0.14, restorationProgress * 0.48)}
        />
      </svg>
    </div>
  );
});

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
  gameTime,
  hintedEntityId,
  bellRippleAt = null,
  darkStepCue = null,
  obstacleSegments: providedSegments,
  moonlightPoly: providedMoonlightPoly,
  brazierPolygons: providedBrazierPolys,
  sweepPolygon: providedSweepPoly,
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
  const hasHighFreqAnim =
    hasMovingCritter ||
    walkOffs.length > 0 ||
    vanishGhosts.length > 0 ||
    Boolean(bellRippleAt && (animNow - bellRippleAt) < BELL_RIPPLE_MS);

  useEffect(() => {
    if (gameTime > 0 || typeof window === 'undefined') return;
    const start = Date.now();
    const intervalMs = hasHighFreqAnim ? 55 : 250;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setLocalTime(now - start);
      setAnimNow(now);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [gameTime, hasHighFreqAnim]);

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
  const monolithLit = defeated.includes('shrine_monolith');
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
  const sakuraProgress = monolithLit ? 1 : restorationProgress;

  const fallbackSegments = useMemo(
    () => (providedSegments ? [] : getNinjaGardenObstacleSegments(GARDEN_SCREENS)),
    [providedSegments]
  );
  const obstacleSegments = providedSegments ?? fallbackSegments;

  const fallbackMoonlightPoly = useMemo(
    () => (providedMoonlightPoly ? [] : computeMoonlightPolygon(obstacleSegments, GARDEN_SCREENS)),
    [providedMoonlightPoly, obstacleSegments]
  );
  const moonlightPoly = providedMoonlightPoly ?? fallbackMoonlightPoly;

  const fallbackBrazierPolys = useMemo(
    () => (providedBrazierPolys ? [] : computeBrazierLightPolygons(litBraziers, obstacleSegments, GARDEN_SCREENS)),
    [providedBrazierPolys, litBraziers, obstacleSegments]
  );
  const brazierPolygons = providedBrazierPolys ?? fallbackBrazierPolys;

  const fallbackSweepPoly = useMemo(
    () => (providedSweepPoly !== undefined ? null : (sweepActive ? computeSweepLightPolygon(heroPos, obstacleSegments, GARDEN_SCREENS) : null)),
    [providedSweepPoly, sweepActive, heroPos, obstacleSegments]
  );
  const sweepPolygon = providedSweepPoly !== undefined ? providedSweepPoly : fallbackSweepPoly;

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
  const leafCount = Math.round(8 + settings.windIntensity * 10);
  const hintedSpotId = hintedEntityId ? hidingSlots[hintedEntityId] : null;
  const activeOccupiedSpotIds = new Set(
    ninjaEntities
      .filter(n => !foundNinjaIds.includes(n.id) && !defeated.includes(n.id))
      .map(n => hidingSlots[n.id] || (n.hidingSpotId as string))
  );

  // Precompute static buffalo reflection & lighting outside tick-dependent blink math
  const buffaloStates = useMemo(() => {
    return WATER_BUFFALO_HERD.map(buf => {
      const refl = getPointReflectionState(
        buf,
        brazierPolygons,
        sweepPolygon,
        lightningActive,
        obstacleSegments,
        GARDEN_SCREENS,
        heroPos
      );
      const inBufSweep = Boolean(
        sweepPolygon && isPointInVisibilityPolygon({ x: buf.x, y: buf.y * GARDEN_SCREENS }, sweepPolygon)
      );
      const isLit =
        isPointInBrazierLight(buf, brazierPolygons, GARDEN_SCREENS) ||
        inBufSweep ||
        lightningActive;
      return { buf, refl, isLit };
    });
  }, [brazierPolygons, sweepPolygon, lightningActive, obstacleSegments, heroPos]);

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

  const bellRippleActive = Boolean(bellRippleAt && (animNow - bellRippleAt) < BELL_RIPPLE_MS);

  return (
    <>
      <KoiPondLayer koiRestored={koiRestored} restorationProgress={restorationProgress} />

      <GroundShadowLayer
        moonlightPointsStr={moonlightPointsStr}
        brazierPolygons={brazierPolygons}
        sweepPointsStr={sweepPointsStr}
        heroPos={heroPos}
        lightningActive={lightningActive}
      />

      <StaticSceneryPropsLayer
        sakuraProgress={sakuraProgress}
        restorationProgress={restorationProgress}
      />

      <ToroBraziersLayer
        litBraziers={litBraziers}
        brazierPolygons={brazierPolygons}
        spookedSpotId={spookedSpotId}
        spookReason={spookReason}
        onToggleBrazier={onToggleBrazier}
      />

      {buffaloStates.map(({ buf, refl, isLit }, bIdx) => {
        const eyeCycleMs = settings.glintIntervalMs + bIdx * 480;
        const eyePhaseMs = (effectiveTime + buf.phaseOffsetMs) % eyeCycleMs;
        const blinkOn = eyePhaseMs < settings.glintDurationMs * 1.15;
        // Eyes never glow when buffalo is directly inside lit light cones, sweep, or lightning
        const eyeOpacity =
          !blinkOn || isLit
            ? 0
            : heroInLight
              ? (refl.lit ? Math.max(0.76, refl.intensity) : 0)
              : isDarkAdapted
                ? (refl.lit ? Math.max(0.66, refl.intensity) : 0.56)
                : 0;
        return (
          <React.Fragment key={buf.id}>
            <div
              data-testid={`garden-buffalo-${buf.id}`}
              data-lit={isLit ? 'true' : 'false'}
              className="absolute transform -translate-x-1/2 -translate-y-1/2 pointer-events-none"
              style={{ left: `${buf.x}%`, top: `${buf.y}%`, zIndex: gardenYToZ(buf.y) }}
            >
              <WaterBuffaloSVG scaleX={buf.scaleX} isLit={isLit} adaptRatio={adaptRatio} />
            </div>
            <div
              data-testid={`garden-buffalo-eyes-${buf.id}`}
              data-eye-opacity={eyeOpacity.toFixed(2)}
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

      {ninjaEntities.map((ninja, idx) => {
        if (foundNinjaIds.includes(ninja.id) || defeated.includes(ninja.id)) return null;
        if (surrenderOffer && surrenderOffer.ninjaId === ninja.id) return null;

        const spotId = hidingSlots[ninja.id] || (ninja.hidingSpotId as string);
        const spot = HIDING_SPOTS.find(s => s.id === spotId) || HIDING_SPOTS[idx % HIDING_SPOTS.length];
        const parentProp = GARDEN_PROPS.find(p => p.id === spot.propId);
        const parentLowCover = LOW_COVER_PROPS.find(p => p.id === spot.propId);

        let zIdx = gardenYToZ(spot.y) - 1;
        if (parentProp) {
          zIdx = spot.method === 'canopy_perch'
            ? gardenYToZ(parentProp.y) + 1
            : gardenYToZ(parentProp.y) - 1;
        } else if (parentLowCover) {
          zIdx = gardenYToZ(parentLowCover.y) - 1;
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
              eyeRefl,
              heroInLight
            );
        const glintStrength = inBlinkWindow ? rawGlint : 0;

        const boxTransform =
          `translate(-50%, -68%) translate(${pose.slideXPct}%, ${pose.slideYPct}%) rotate(${pose.rotationDeg}deg) scaleX(${pose.scaleX ?? 1})`;
        const isVisiblyExposed = peekPhase.state === 'peeking';
        const isSpotClickable = isVisiblyExposed || peekPhase.state === 'ducked';

        const detailBlurCss =
          lightningActive || inBrazierLight || inSweepLight
            ? ''
            : ` blur(${(1.35 - adaptRatio * 0.85).toFixed(2)}px)`;
        const combinedNinjaFilter =
          pose.imgFilter === 'none'
            ? (detailBlurCss.trim() || 'none')
            : `${pose.imgFilter}${detailBlurCss}`;

        return (
          <React.Fragment key={ninja.id}>
            <div
              data-testid={`hidden-ninja-visual-${ninja.id}`}
              data-ninja-state={peekPhase.state}
              className={`absolute pointer-events-none transition-[transform,opacity] duration-200 ease-out ${
                isHinted ? 'ring-2 ring-amber-400 rounded-full animate-pulse' : ''
              }`}
              style={{
                left: `${spot.x}%`,
                top: `${spot.y}%`,
                width: pose.spriteSize,
                height: pose.spriteSize,
                opacity: pose.bodyOpacity,
                transform: boxTransform,
                zIndex: zIdx
              }}
            >
              <img
                src={pose.spriteSrc}
                alt="Hidden Ninja"
                className="w-full h-full object-contain select-none"
                style={{ filter: combinedNinjaFilter }}
                draggable={false}
              />
            </div>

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
                  style={{ transform: `translateX(-50%) rotate(${-pose.rotationDeg}deg) scaleX(${pose.scaleX ?? 1})` }}
                >
                  🌒
                </div>
              )}
              {isSpooked && spookReason === 'bright' && (
                <div
                  data-testid="ninja-spook-bright"
                  className="absolute -top-6 left-1/2 bg-amber-950/95 border border-amber-300 text-amber-100 rounded-full px-2 py-0.5 text-sm font-bold whitespace-nowrap shadow-lg"
                  style={{ transform: `translateX(-50%) rotate(${-pose.rotationDeg}deg) scaleX(${pose.scaleX ?? 1})` }}
                >
                  🔥
                </div>
              )}
            </div>

            <button
              type="button"
              data-testid={`hidden-ninja-${ninja.id}`}
              data-hiding-kind={spot.kind}
              data-hiding-method={spot.method}
              data-peek-state={peekPhase.state}
              disabled={!isSpotClickable}
              onClick={isSpotClickable ? (e) => {
                e.stopPropagation();
                onCatchNinja(ninja, spot, e);
              } : undefined}
              aria-label="Suspicious Spot"
              className={`absolute bg-transparent border-0 p-0 focus:outline-none ${
                isVisiblyExposed
                  ? 'cursor-pointer pointer-events-auto'
                  : isSpotClickable
                    ? 'cursor-default pointer-events-auto'
                    : 'pointer-events-none'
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

      {/* Surrender Cutscene: Step Out -> Bow & Show Truthful Gift Orb OR Actual Trade Offer */}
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
                src="./sprites/ninja_revealed.png"
                alt="Stepping Out Ninja"
                className="w-full h-full object-contain select-none drop-shadow-[0_0_14px_rgba(251,191,36,0.75)]"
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
              aria-label={surrenderOffer.isDirectGift ? 'Accept Gift' : 'Accept Bow'}
            >
              <div
                className="absolute inset-[-35%] rounded-full pointer-events-none animate-pulse"
                style={{ background: 'radial-gradient(circle, rgba(34,211,238,0.34) 0%, rgba(251,191,36,0.18) 52%, transparent 74%)' }}
              />
              <img
                src="./sprites/ninja_surrender_bow.png"
                alt="Bowing Ninja"
                className="w-full h-full object-contain select-none drop-shadow-[0_4px_14px_rgba(34,211,238,0.55)] transition-transform duration-300 group-hover:scale-105"
                draggable={false}
              />
              {surrenderOffer.isDirectGift && surrenderOffer.reward ? (
                <div
                  data-testid={`ninja-offer-gift-${surrenderOffer.ninjaId}`}
                  className="absolute -top-[34%] left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-none"
                >
                  <div className="relative flex items-center justify-center w-[5.8cqw] h-[5.8cqw] rounded-full bg-slate-950/90 border-2 border-cyan-300 shadow-[0_0_16px_rgba(34,211,238,0.9)] animate-bounce">
                    <div className="absolute inset-[-35%] rounded-full border-2 border-cyan-300/75 animate-ping" />
                    <SpriteIcon
                      id={surrenderOffer.reward}
                      emoji={GARDEN_ITEMS.find(i => i.id === surrenderOffer.reward)?.emoji || '✨'}
                      className="w-[3.6cqw] h-[3.6cqw]"
                    />
                  </div>
                </div>
              ) : (
                <div
                  data-testid={`ninja-offer-trade-preview-${surrenderOffer.ninjaId}`}
                  className="absolute -top-[30%] left-1/2 -translate-x-1/2 flex items-center gap-1 px-2 py-1 rounded-full bg-slate-950/92 border-2 border-amber-300/85 shadow-[0_0_16px_rgba(251,191,36,0.5)] pointer-events-none whitespace-nowrap animate-bounce"
                >
                  {(surrenderOffer.requires || []).map((reqId, rIdx) => (
                    <SpriteIcon
                      key={`${reqId}-${rIdx}`}
                      id={reqId}
                      emoji={GARDEN_ITEMS.find(i => i.id === reqId)?.emoji || '❓'}
                      sizeClassName="w-[2.6cqw] h-[2.6cqw]"
                    />
                  ))}
                  <span className="text-amber-200 text-[1.4cqw] font-black">→</span>
                  {surrenderOffer.reward && (
                    <SpriteIcon
                      id={surrenderOffer.reward}
                      emoji={GARDEN_ITEMS.find(i => i.id === surrenderOffer.reward)?.emoji || '✨'}
                      sizeClassName="w-[2.8cqw] h-[2.8cqw]"
                    />
                  )}
                </div>
              )}
            </button>
          )}
        </div>
      )}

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
        let hopArcNormalized = 0;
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
            hopArcNormalized = 1;
            showStartlePop = true;
          } else {
            const tMove = (rawT - startleSplit) / (1 - startleSplit);
            const ease = tMove < 0.5 ? 2 * tMove * tMove : 1 - Math.pow(-2 * tMove + 2, 2) / 2;
            drawX = fromPerch.x + (perch.x - fromPerch.x) * ease;
            const linearY = fromPerch.y + (perch.y - fromPerch.y) * ease;
            if (critter.kind === 'frog') {
              const sinHop = Math.abs(Math.sin(tMove * Math.PI * 3));
              hopArcNormalized = sinHop;
              drawY = linearY - sinHop * 2.1;
              hopTilt = Math.cos(tMove * Math.PI * 3) * 8;
            } else {
              hopArcNormalized = Math.sin(tMove * Math.PI);
              const arc = hopArcNormalized * 4.8;
              drawY = linearY - arc;
              hopScale = 1 + Math.sin(tMove * Math.PI * 5) * 0.06;
              hopTilt = (perch.y - fromPerch.y) * 0.35;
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
        const inCritterSweep = Boolean(
          sweepPolygon && isPointInVisibilityPolygon({ x: drawX, y: drawY * GARDEN_SCREENS }, sweepPolygon)
        );
        const isLit =
          isPointInBrazierLight({ x: drawX, y: drawY }, brazierPolygons, GARDEN_SCREENS) ||
          inCritterSweep ||
          lightningActive;
        const cycleMs = settings.glintIntervalMs + 420 * (idx + 1);
        const phaseMs = (effectiveTime + 450 * (idx + 1)) % cycleMs;
        const blinkOn = !isMoving && phaseMs < settings.glintDurationMs * 1.15;
        const eyeOpacity =
          !blinkOn || isLit
            ? 0
            : heroInLight
              ? (critterRefl.lit ? Math.max(0.78, critterRefl.intensity) : 0)
              : isDarkAdapted
                ? (critterRefl.lit ? Math.max(0.66, critterRefl.intensity) : 0.56)
                : 0;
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
                zIndex: gardenYToZ(drawY) + (isMoving ? 4 : 0),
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
              <CritterSpriteSVG
                kind={critter.kind}
                isLit={isLit}
                isMoving={isMoving}
                hopArcHeight={hopArcNormalized}
                frameTick={Math.floor(animNow / 140)}
              />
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

      {/* Vanish Ghosts + Dramatic Smoke-Bomb Light-Flee Bursts (ONLY where ninjas WERE) */}
      {vanishGhosts.map(ghost => {
        const isLightFlee = ghost.reason === 'light_flee';
        const durMs = isLightFlee ? LIGHT_FLEE_GHOST_MS : VANISH_GHOST_MS;
        const elapsed = Math.max(0, animNow - (ghost.startedAt || animNow));
        const fade = Math.max(0, 1 - elapsed / durMs);
        const ghostRot =
          ghost.method === 'edge_peek'
            ? (ghost.peekSide === 'left' ? -90 : 90)
            : 0;
        return (
          <div
            key={`vanish-ghost-${ghost.id}`}
            data-testid={isLightFlee ? `light-flee-smoke-${ghost.id}` : `vanish-ghost-${ghost.id}`}
            className="absolute transform -translate-x-1/2 -translate-y-[68%] pointer-events-none"
            style={{
              left: `${ghost.x}%`,
              top: `${ghost.y}%`,
              opacity: fade,
              zIndex: 206
            }}
          >
            <div className="relative w-[11cqw] h-[11cqw] flex items-center justify-center">
              {isLightFlee && (
                <>
                  <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-amber-300 text-stone-950 rounded-full px-1.5 py-0.5 text-[1.15cqw] font-black shadow-lg whitespace-nowrap">
                    ! 🔥
                  </div>
                  <svg
                    viewBox="0 0 100 100"
                    className="absolute left-1/2 top-1/2 w-[18cqw] h-[18cqw] pointer-events-none animate-garden-smoke-bomb"
                    aria-hidden="true"
                  >
                    <circle cx="50" cy="54" r="24" fill="#cbd5e1" opacity="0.88" />
                    <circle cx="32" cy="48" r="18" fill="#e2e8f0" opacity="0.85" />
                    <circle cx="68" cy="46" r="19" fill="#94a3b8" opacity="0.82" />
                    <circle cx="50" cy="34" r="17" fill="#f1f5f9" opacity="0.9" />
                    <circle cx="42" cy="64" r="15" fill="#94a3b8" opacity="0.78" />
                  </svg>
                </>
              )}
              <img
                src="./sprites/ninja_revealed.png"
                alt="Vanishing Ninja Afterimage"
                className="w-full h-full object-contain select-none opacity-85"
                style={{
                  transform: `rotate(${ghostRot}deg) scale(${0.92 + (1 - fade) * 0.2})`,
                  filter: isLightFlee
                    ? 'brightness(1.05) drop-shadow(0 0 10px rgba(251,191,36,0.85))'
                    : ghost.isShadow
                      ? 'brightness(0.18) contrast(1.4)'
                      : undefined
                }}
                draggable={false}
              />
              {!isLightFlee && <span className="absolute -top-2 text-2xl">💨</span>}
            </div>
          </div>
        );
      })}

      {decoyLogs.map(log => (
        <div
          key={log.id}
          data-testid={`kawarimi-log-${log.id}`}
          className="absolute transform -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          style={{ left: `${log.x}%`, top: `${log.y}%`, zIndex: gardenYToZ(log.y) - 1 }}
        >
          <KawarimiLogSVG />
        </div>
      ))}

      {darkStepCue && (
        <div
          key={`dark-cue-${darkStepCue.id}`}
          data-testid="ninja-dark-step-cue"
          className="absolute transform -translate-x-1/2 -translate-y-1/2 pointer-events-none animate-pulse text-sm drop-shadow-[0_0_8px_rgba(125,211,252,0.85)]"
          style={{ left: `${darkStepCue.x}%`, top: `${darkStepCue.y}%`, zIndex: 206 }}
        >
          🌒
        </div>
      )}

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
            filter: 'blur(1.8px) brightness(0.16) contrast(1.4)',
            zIndex: 184
          }}
        >
          <img
            src="./sprites/ninja_revealed.png"
            alt=""
            className="w-full h-full object-contain select-none"
            draggable={false}
          />
        </div>
      )}

      {adaptRatio > 0 && !lightningActive && (
        <ScotopicDesaturateLayer
          adaptRatio={adaptRatio}
          brazierPolygons={brazierPolygons}
          sweepPointsStr={sweepPointsStr}
          heroPos={heroPos}
        />
      )}

      <div
        data-testid="ninja-raycast-shadow-layer"
        data-adapt-level={adaptRatio.toFixed(2)}
        data-night-vision={isDarkAdapted ? 'scotopic' : adaptRatio > 0 ? 'adapting' : 'dazzled'}
        data-sweep-active={sweepActive ? 'true' : 'false'}
        data-lightning={lightningActive ? 'true' : 'false'}
        className="absolute inset-0 pointer-events-none overflow-hidden"
        style={{ zIndex: 185 }}
      >
        <AtmosphericVeilSvg
          adaptRatio={adaptRatio}
          restorationProgress={restorationProgress}
          heroInLight={heroInLight}
          heroPos={heroPos}
          lightningActive={lightningActive}
          moonlightPointsStr={moonlightPointsStr}
          sweepPointsStr={sweepPointsStr}
          brazierPolygons={brazierPolygons}
        />

        {bellRippleActive && (
          <div
            key={`bell-ripple-${bellRippleAt}`}
            data-testid="ninja-bell-ripple"
            className="absolute rounded-full border-2 border-amber-300/75 shadow-[0_0_24px_rgba(251,191,36,0.45)] pointer-events-none animate-garden-bell-ripple"
            style={{
              left: '50%',
              top: '50%',
              width: '42cqw',
              height: '42cqw'
            }}
          />
        )}

        {lightningActive && (
          <div
            data-testid="ninja-lightning-flash"
            className="absolute inset-0 bg-sky-100/25 pointer-events-none"
          />
        )}

        {isRaining && <RainSheetLayer />}

        <DriftingLeavesLayer
          leafCount={leafCount}
          sakuraProgress={sakuraProgress}
          windIntensity={settings.windIntensity}
        />
      </div>
    </>
  );
}
