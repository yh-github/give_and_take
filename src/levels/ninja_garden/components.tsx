import React, { useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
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
  TEMPLE_GONG_POS,
  WATER_BUFFALO_HERD,
  WIND_FOLIAGE,
  ZEN_CAIRN_POS,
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
  isHeroTooCloseToSpot,
  isPointInBrazierLight,
  type BrazierLightPolygon,
  type NinjaCritterState,
  type NinjaVanishGhost
} from './logic.ts';
import type { NinjaGardenSettings } from './presets.ts';
import {
  CritterSpriteSVG,
  FloorPickupSVG,
  GardenSanctuarySVG,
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
export const LANTERN_HOLD_TOGGLE_MS = 420;
const VANISH_GHOST_MS = 950;
const LIGHT_FLEE_GHOST_MS = 1100;
const BELL_RIPPLE_MS = 1500;

/**
 * Shared Y-to-Z sorter for all ground props, rocks, critters, buffalo, lanterns, and the hero:
 * stays strictly in `20..160` so nothing ever floats above the darkness veil (`185`) or speaking bubbles (`230`).
 */
export function gardenYToZ(y: number): number {
  return 20 + Math.round(y * 1.4);
}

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
  durationMs?: number;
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
  lightningIntensity?: number;
  portalCutsceneStage?: 'idle' | 'awakening' | 'illuminating' | 'sucking' | 'flash';
  spookedSpotId: string | null;
  spookReason: 'bright' | 'adapting' | 'hidden' | null;
  gameTime: number;
  hintedEntityId: string | null;
  bellRippleAt?: number | null;
  bellCoolingDown?: boolean;
  darkStepCue?: { x: number; y: number; id: number } | null;
  obstacleSegments?: readonly ObstacleSegment[];
  moonlightPoly?: readonly Point2D[];
  brazierPolygons?: readonly BrazierLightPolygon[];
  sweepPolygon?: readonly Point2D[] | null;
  onCatchNinja: (ninja: PuzzleEntity, spot: HidingSpotSpec, e: MouseEvent) => void;
  onAcceptSurrender: (e: MouseEvent) => void;
  onClickCritter: (critter: NinjaCritterState, e: MouseEvent) => void;
  onToggleBrazier: (brazier: GardenBrazierSpec, e: MouseEvent) => void;
  onRingGong?: (e: MouseEvent) => void;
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
  restorationProgress,
  mysticalAwakening = false
}: {
  sakuraProgress: number;
  restorationProgress: number;
  mysticalAwakening?: boolean;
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
          <PropImage
            prop={prop}
            restorationProgress={sakuraProgress}
            mysticalAwakening={mysticalAwakening}
          />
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
            mysticalAwakening={mysticalAwakening}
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
    </>
  );
});

const ToroBraziersLayer = React.memo(function ToroBraziersLayer({
  litBraziers,
  brazierPolygons,
  spookedSpotId,
  spookReason,
  mysticalAwakening = false,
  onToggleBrazier
}: {
  litBraziers: readonly string[];
  brazierPolygons: readonly BrazierLightPolygon[];
  spookedSpotId: string | null;
  spookReason: 'bright' | 'adapting' | 'hidden' | null;
  mysticalAwakening?: boolean;
  onToggleBrazier: (brazier: GardenBrazierSpec, e: MouseEvent) => void;
}) {
  const [holdState, setHoldState] = useState<{ id: string; progress: number; isLit: boolean } | null>(null);
  const [quickTapHintId, setQuickTapHintId] = useState<string | null>(null);
  const holdRef = useRef<{ brazier: GardenBrazierSpec; timerId: number; startedAt: number; completed: boolean } | null>(null);

  const clearActiveHold = () => {
    if (holdRef.current) {
      window.clearInterval(holdRef.current.timerId);
      holdRef.current = null;
    }
    setHoldState(null);
  };

  useEffect(() => {
    return () => {
      if (holdRef.current) {
        window.clearInterval(holdRef.current.timerId);
        holdRef.current = null;
      }
    };
  }, []);

  const spookedSpotObj = spookedSpotId && spookReason === 'bright'
    ? HIDING_SPOTS.find(s => s.id === spookedSpotId)
    : null;

  const startHold = (brazier: GardenBrazierSpec, isLit: boolean, e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    clearActiveHold();
    const startedAt = Date.now();
    setHoldState({ id: brazier.id, progress: 0.05, isLit });

    const timerId = window.setInterval(() => {
      const ref = holdRef.current;
      if (!ref || ref.brazier.id !== brazier.id) return;
      const elapsed = Date.now() - ref.startedAt;
      const progress = Math.min(1, elapsed / LANTERN_HOLD_TOGGLE_MS);
      if (progress >= 1 && !ref.completed) {
        ref.completed = true;
        window.clearInterval(ref.timerId);
        holdRef.current = null;
        setHoldState(null);
        onToggleBrazier(brazier, e as unknown as MouseEvent);
      } else {
        setHoldState({ id: brazier.id, progress, isLit });
      }
    }, 30);

    holdRef.current = { brazier, timerId, startedAt, completed: false };
  };

  const endHold = (brazierId: string, e: PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const ref = holdRef.current;
    if (ref && ref.brazier.id === brazierId && !ref.completed) {
      setQuickTapHintId(brazierId);
      window.setTimeout(() => {
        setQuickTapHintId(prev => (prev === brazierId ? null : prev));
      }, 650);
    }
    clearActiveHold();
  };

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
        const activeHold = holdState && holdState.id === brazier.id ? holdState : null;
        const showQuickHint = quickTapHintId === brazier.id;
        const ringCircumference = 2 * Math.PI * 22;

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
                    background: mysticalAwakening
                      ? 'radial-gradient(circle, rgba(103,232,249,0.72) 0%, rgba(45,212,191,0.34) 48%, rgba(251,191,36,0.16) 66%, transparent 80%)'
                      : 'radial-gradient(circle, rgba(251,191,36,0.44) 0%, rgba(245,158,11,0.14) 55%, transparent 78%)'
                  }}
                />
              )}
              <img
                src={isLit ? './sprites/stone_lantern_lit.png' : './sprites/stone_lantern_unlit.png'}
                alt="Tōrō Lantern"
                className="w-[10.8cqw] h-[12.2cqw] object-contain select-none drop-shadow-lg"
                draggable={false}
              />
            </div>

            {/* Interactive Hold-to-Toggle hitbox above darkness veil (`188`) */}
            <button
              type="button"
              data-testid={`garden-brazier-${brazier.id}`}
              data-brazier-kind="toro"
              data-lit={isLit ? 'true' : 'false'}
              data-holding={activeHold ? 'true' : 'false'}
              aria-label={brazier.name}
              onPointerDown={(e) => startHold(brazier, isLit, e)}
              onPointerUp={(e) => endHold(brazier.id, e)}
              onPointerLeave={(e) => endHold(brazier.id, e)}
              onPointerCancel={(e) => endHold(brazier.id, e)}
              onClick={(e) => {
                e.stopPropagation();
                // Allow keyboard Enter/Space (`detail === 0`) while keeping pointer clicks hold-gated (`10C`)
                if (e.detail === 0) {
                  onToggleBrazier(brazier, e);
                }
              }}
              className="absolute transform -translate-x-1/2 -translate-y-[74%] w-[10.8cqw] h-[12.2cqw] cursor-pointer bg-transparent border-0 p-0 focus:outline-none touch-none"
              style={{ left: `${brazier.x}%`, top: `${brazier.y}%`, zIndex: 188 }}
            >
              {activeHold && (
                <svg
                  data-testid={`lantern-hold-ring-${brazier.id}`}
                  viewBox="0 0 56 56"
                  className="absolute inset-[-12%] w-[124%] h-[124%] pointer-events-none -rotate-90"
                >
                  <circle
                    cx="28"
                    cy="28"
                    r="22"
                    fill="none"
                    stroke="rgba(15, 23, 42, 0.72)"
                    strokeWidth="4.5"
                  />
                  <circle
                    cx="28"
                    cy="28"
                    r="22"
                    fill="none"
                    stroke={activeHold.isLit ? '#94a3b8' : '#fbbf24'}
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringCircumference * (1 - activeHold.progress)}
                  />
                </svg>
              )}
              {showQuickHint && !activeHold && (
                <div
                  data-testid={`lantern-hold-hint-${brazier.id}`}
                  className="absolute -top-4 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-full bg-slate-950/90 border border-amber-400/70 text-[1.15cqw] font-bold text-amber-200 whitespace-nowrap pointer-events-none shadow-md"
                >
                  {isLit ? '💨 Hold' : '🔥 Hold'}
                </div>
              )}
            </button>
          </React.Fragment>
        );
      })}
    </>
  );
});

const TempleGongLayer = React.memo(function TempleGongLayer({
  bellRippleActive,
  bellCoolingDown,
  bellRippleAt,
  onRingGong
}: {
  bellRippleActive: boolean;
  bellCoolingDown: boolean;
  bellRippleAt: number | null;
  onRingGong?: (e: MouseEvent) => void;
}) {
  return (
    <>
      <div
        className="absolute transform -translate-x-1/2 -translate-y-[74%] pointer-events-none"
        style={{
          left: `${TEMPLE_GONG_POS.x}%`,
          top: `${TEMPLE_GONG_POS.y}%`,
          zIndex: gardenYToZ(TEMPLE_GONG_POS.y)
        }}
      >
        <img
          src="./sprites/temple_gong.png"
          alt="Temple Gong"
          className={`w-[12.6cqw] h-[12.6cqw] object-contain select-none drop-shadow-lg ${
            bellRippleActive ? 'animate-garden-gong-swing' : ''
          }`}
          draggable={false}
        />
      </div>

      {bellRippleActive && (
        <div
          key={`bell-ripple-${bellRippleAt}`}
          data-testid="ninja-bell-ripple"
          className="absolute rounded-full border-2 border-amber-300/80 shadow-[0_0_24px_rgba(251,191,36,0.5)] pointer-events-none animate-garden-bell-ripple"
          style={{
            left: `${TEMPLE_GONG_POS.x}%`,
            top: `${TEMPLE_GONG_POS.y - 2}%`,
            width: '40cqw',
            height: '40cqw',
            zIndex: 186
          }}
        />
      )}

      <button
        type="button"
        data-testid="garden-temple-gong"
        aria-label="Temple Gong"
        disabled={bellCoolingDown}
        onClick={(e) => {
          e.stopPropagation();
          onRingGong?.(e);
        }}
        className={`absolute transform -translate-x-1/2 -translate-y-[74%] w-[12.6cqw] h-[12.6cqw] bg-transparent border-0 p-0 focus:outline-none ${
          bellCoolingDown ? 'cursor-not-allowed' : 'cursor-pointer'
        }`}
        style={{
          left: `${TEMPLE_GONG_POS.x}%`,
          top: `${TEMPLE_GONG_POS.y}%`,
          zIndex: 188
        }}
      />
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
      <div
        className="w-full h-full rounded-full transition-opacity duration-700"
        style={{
          background: koiRestored
            ? 'radial-gradient(circle, rgba(34,211,238,0.34) 0%, rgba(8,145,178,0.14) 60%, transparent 78%)'
            : `radial-gradient(circle, rgba(34,211,238,${(restorationProgress * 0.2).toFixed(2)}) 0%, transparent 72%)`
        }}
      />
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
  lightningIntensity,
  portalCutsceneStage = 'idle',
  spookedSpotId,
  spookReason,
  gameTime,
  hintedEntityId,
  bellRippleAt = null,
  bellCoolingDown = false,
  darkStepCue = null,
  obstacleSegments: providedSegments,
  moonlightPoly: providedMoonlightPoly,
  brazierPolygons: providedBrazierPolys,
  sweepPolygon: providedSweepPoly,
  onCatchNinja,
  onAcceptSurrender,
  onClickCritter,
  onToggleBrazier,
  onRingGong
}: NinjaGardenOverlayProps) {
  const [localTime, setLocalTime] = useState(0);
  const [animNow, setAnimNow] = useState(() => Date.now());
  const effectiveLightningIntensity = lightningIntensity ?? (lightningActive ? 1 : 0);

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
  const totalCairnPhases = Math.max(1, goalEntity?.portalSections?.length || goalEntity?.maxPhases || totalNinjas);
  let cairnCompletedPhases = 0;
  if (goalEntity) {
    if (defeated.includes(goalEntity.id)) {
      cairnCompletedPhases = totalCairnPhases;
    } else if (goalEntity.portalSections && goalEntity.portalSections.length > 0) {
      cairnCompletedPhases = goalEntity.portalSections.filter(s => defeated.includes(`${goalEntity.id}#sec${s.index}`)).length;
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

  // Precompute buffalo reflection & lighting outside tick-dependent blink math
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
      const inDirectBeam =
        isPointInBrazierLight(buf, brazierPolygons, GARDEN_SCREENS) ||
        inBufSweep;
      const isLit = inDirectBeam || lightningActive;
      const isNearHero = isHeroTooCloseToSpot(heroPos, buf, GARDEN_SCREENS);
      return { buf, refl, inDirectBeam, isLit, isNearHero };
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
  const isCutsceneRunning = portalCutsceneStage !== 'idle';
  const mysticalAwakening =
    portalCutsceneStage === 'illuminating' ||
    portalCutsceneStage === 'sucking' ||
    portalCutsceneStage === 'flash';

  return (
    <>
      <KoiPondLayer koiRestored={koiRestored} restorationProgress={restorationProgress} />

      <GroundShadowLayer
        moonlightPointsStr={moonlightPointsStr}
        brazierPolygons={brazierPolygons}
        sweepPointsStr={sweepPointsStr}
        heroPos={heroPos}
        lightningActive={lightningActive}
        lightningIntensity={effectiveLightningIntensity}
      />

      <StaticSceneryPropsLayer
        sakuraProgress={sakuraProgress}
        restorationProgress={restorationProgress}
        mysticalAwakening={mysticalAwakening}
      />

      <ToroBraziersLayer
        litBraziers={litBraziers}
        brazierPolygons={brazierPolygons}
        spookedSpotId={spookedSpotId}
        spookReason={spookReason}
        mysticalAwakening={mysticalAwakening}
        onToggleBrazier={onToggleBrazier}
      />

      <TempleGongLayer
        bellRippleActive={bellRippleActive}
        bellCoolingDown={bellCoolingDown}
        bellRippleAt={bellRippleAt}
        onRingGong={onRingGong}
      />

      {buffaloStates.map(({ buf, refl, inDirectBeam, isLit, isNearHero }, bIdx) => {
        const eyeCycleMs = settings.glintIntervalMs + bIdx * 480;
        const eyePhaseMs = (effectiveTime + buf.phaseOffsetMs) % eyeCycleMs;
        const blinkOn = lightningActive || eyePhaseMs < settings.glintDurationMs * 1.15;
        // Option 7A: eyes never glow when directly lit by Tōrō/sweep, and never glow in darkness without a ray or lightning
        const eyeOpacity =
          !blinkOn || inDirectBeam
            ? 0
            : lightningActive
              ? 0.88
              : (heroInLight || isDarkAdapted) && refl.lit
                ? Math.max(0.74, refl.intensity)
                : 0;
        return (
          <React.Fragment key={buf.id}>
            <div
              data-testid={`garden-buffalo-${buf.id}`}
              data-lit={isLit ? 'true' : 'false'}
              className="absolute transform -translate-x-1/2 -translate-y-1/2 pointer-events-none"
              style={{ left: `${buf.x}%`, top: `${buf.y}%`, zIndex: gardenYToZ(buf.y) }}
            >
              <WaterBuffaloSVG scaleX={buf.scaleX} isLit={isLit} adaptRatio={adaptRatio} isNearHero={isNearHero} />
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
        const heroTooClose = isHeroTooCloseToSpot(heroPos, spot, GARDEN_SCREENS);

        const peekPhase = getNinjaPeekPhase(
          ninja.id,
          spot,
          cycleNow,
          hideUntilMap[ninja.id] || 0,
          inBrazierLight,
          settings.glintDurationMs + 1450,
          settings.glintIntervalMs,
          inSweepLight,
          heroTooClose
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
              inSweepLight,
              eyeRefl,
              heroInLight,
              lightningActive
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

      {/* Surrender Cutscene: Step Out (smoke puff!) -> Bow & Show Truthful Trade Offer */}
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
              <img
                src="./sprites/smoke_cloud.png"
                alt="Smoke Puff"
                className="absolute inset-[-18%] w-[136%] h-[136%] object-contain select-none animate-garden-smoke-puff pointer-events-none"
                draggable={false}
              />
              <img
                src="./sprites/ninja_revealed.png"
                alt="Stepping Out Ninja"
                className="relative w-full h-full object-contain select-none drop-shadow-[0_0_14px_rgba(251,191,36,0.75)]"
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

      {/* Slow Animated Walk-Off to Meditation Cushion */}
      {walkOffs.map(activeWalk => {
        const WALK_MS = activeWalk.durationMs || 1800;
        const elapsed = Math.max(0, animNow - activeWalk.startedAt);
        const rawT = Math.min(1, elapsed / WALK_MS);
        const easeT = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
        const drawX = activeWalk.fromX + (activeWalk.toX - activeWalk.fromX) * easeT;
        const drawY = activeWalk.fromY + (activeWalk.toY - activeWalk.fromY) * easeT;
        const walkingFlip = activeWalk.toX < activeWalk.fromX ? -1 : 1;
        const walkFrame = Math.floor(elapsed / 200) % 2 === 0 ? './sprites/ninja_walk_1.png' : './sprites/ninja_walk_2.png';
        const walkBob = rawT < 1 ? -Math.abs(Math.sin(elapsed * 0.015)) * 5 : 0;

        return (
          <div
            key={`walk-${activeWalk.ninjaId}`}
            data-testid={`revealed-ninja-${activeWalk.ninjaId}`}
            data-walking-off="true"
            data-walk-frame={walkFrame.includes('walk_1') ? '1' : '2'}
            className="absolute transform -translate-x-1/2 -translate-y-[74%] pointer-events-none"
            style={{
              left: `${drawX}%`,
              top: `${drawY}%`,
              zIndex: 210
            }}
          >
            <img
              src={walkFrame}
              alt="Walking Ninja"
              className="w-[10.2cqw] h-[10.2cqw] object-contain select-none drop-shadow-md"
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
        const inDirectBeam =
          isPointInBrazierLight({ x: drawX, y: drawY }, brazierPolygons, GARDEN_SCREENS) ||
          inCritterSweep;
        const isLit = inDirectBeam || lightningActive;
        const isNearHero = isHeroTooCloseToSpot(heroPos, { x: drawX, y: drawY }, GARDEN_SCREENS);
        const cycleMs = settings.glintIntervalMs + 420 * (idx + 1);
        const phaseMs = (effectiveTime + 450 * (idx + 1)) % cycleMs;
        const blinkOn = !isMoving && (lightningActive || phaseMs < settings.glintDurationMs * 1.15);
        const eyeOpacity =
          !blinkOn || inDirectBeam
            ? 0
            : lightningActive
              ? 0.9
              : (heroInLight || isDarkAdapted) && critterRefl.lit
                ? Math.max(0.76, critterRefl.intensity)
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
                isNearHero={isNearHero}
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

      {/* Smoke Cloud Bursts (ninja is already gone behind the instant puff as the smoke dissipates) */}
      {vanishGhosts.map(ghost => {
        const isLightFlee = ghost.reason === 'light_flee';
        const durMs = isLightFlee ? LIGHT_FLEE_GHOST_MS : VANISH_GHOST_MS;
        const elapsed = Math.max(0, animNow - (ghost.startedAt || animNow));
        const t = Math.min(1, elapsed / durMs);
        // Quick full opaque burst then smooth dissipation
        const cloudOpacity = t < 0.15 ? 1 : Math.max(0, 1 - (t - 0.15) / 0.85);
        return (
          <div
            key={`vanish-ghost-${ghost.id}`}
            data-testid={isLightFlee ? `light-flee-smoke-${ghost.id}` : `vanish-ghost-${ghost.id}`}
            className="absolute transform -translate-x-1/2 -translate-y-[68%] pointer-events-none"
            style={{
              left: `${ghost.x}%`,
              top: `${ghost.y}%`,
              opacity: cloudOpacity,
              zIndex: 206
            }}
          >
            <div className="relative w-[13cqw] h-[13cqw] flex items-center justify-center">
              {isLightFlee && (
                <div className="absolute -top-5 left-1/2 -translate-x-1/2 bg-amber-300 text-stone-950 rounded-full px-1.5 py-0.5 text-[1.15cqw] font-black shadow-lg whitespace-nowrap z-20">
                  ! 🔥
                </div>
              )}
              <img
                src="./sprites/smoke_cloud.png"
                alt="Smoke Cloud"
                className="w-full h-full object-contain select-none animate-garden-smoke-puff"
                draggable={false}
              />
              <img
                src="./sprites/smoke_cloud.png"
                alt=""
                className="absolute -left-[20%] -top-[10%] w-[78%] h-[78%] object-contain select-none opacity-90 animate-garden-smoke-puff"
                style={{ animationDelay: '30ms' }}
                draggable={false}
              />
              <img
                src="./sprites/smoke_cloud.png"
                alt=""
                className="absolute -right-[18%] -top-[8%] w-[76%] h-[76%] object-contain select-none opacity-85 animate-garden-smoke-puff"
                style={{ animationDelay: '55ms' }}
                draggable={false}
              />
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
          <img
            src="./sprites/kawarimi_log.png"
            alt="Kawarimi Substitution Log"
            className="w-[7.8cqw] h-[7.2cqw] object-contain select-none drop-shadow-lg"
            draggable={false}
          />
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

      {adaptRatio > 0 && !lightningActive && !mysticalAwakening && (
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
        data-night-vision={mysticalAwakening ? 'awakened' : isDarkAdapted ? 'scotopic' : adaptRatio > 0 ? 'adapting' : 'dazzled'}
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
          lightningIntensity={effectiveLightningIntensity}
          mysticalAwakening={mysticalAwakening}
          moonlightPointsStr={moonlightPointsStr}
          sweepPointsStr={sweepPointsStr}
          brazierPolygons={brazierPolygons}
        />

        {mysticalAwakening && (
          <div
            data-testid="ninja-mystical-wave-ring"
            className="absolute rounded-full border-2 border-cyan-300/80 shadow-[0_0_40px_rgba(103,232,249,0.75)] pointer-events-none animate-garden-mystical-wave"
            style={{
              left: `${ZEN_CAIRN_POS.x}%`,
              top: `${ZEN_CAIRN_POS.y}%`,
              width: '55cqw',
              height: '55cqw'
            }}
          />
        )}

        {portalCutsceneStage === 'flash' && (
          <div
            data-testid="ninja-portal-flash"
            className="absolute inset-0 pointer-events-none transition-opacity duration-700"
            style={{
              background: 'radial-gradient(circle at 50% 10%, rgba(236,254,255,0.92) 0%, rgba(165,243,252,0.76) 48%, rgba(240,253,250,0.88) 100%)'
            }}
          />
        )}

        {lightningActive && (
          <div
            data-testid="ninja-lightning-flash"
            className="absolute inset-0 bg-sky-100 pointer-events-none"
            style={{ opacity: Number((0.28 * effectiveLightningIntensity).toFixed(2)) }}
          />
        )}

        {isRaining && (
          <div
            data-testid="ninja-rain-wrapper"
            className="absolute inset-0 transition-opacity duration-700 pointer-events-none"
            style={{ opacity: isCutsceneRunning ? 0 : 1 }}
          >
            <RainSheetLayer />
          </div>
        )}

        <DriftingLeavesLayer
          leafCount={leafCount}
          sakuraProgress={sakuraProgress}
          windIntensity={settings.windIntensity}
        />
      </div>
    </>
  );
}
