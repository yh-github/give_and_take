import React, { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { SpriteIcon } from '../../components/sprites/SpriteIcon.tsx';
import type { ObstacleSegment, Point2D, PuzzleEntity } from '../../types/index.ts';
import { isPointInVisibilityPolygon } from '../../logic/visibility.ts';
import {
  CRITTER_PERCHES,
  GARDEN_BRAZIERS,
  GARDEN_SCREENS,
  HIDING_SPOTS,
  MOONLIGHT_ORIGIN,
  MOONLIGHT_RADIUS,
  ZEN_CAIRN_POS,
  getNinjaGardenObstacleSegments,
  items as GARDEN_ITEMS,
  type GardenBrazierSpec,
  type HidingSpotSpec
} from './data.ts';
import {
  computeBrazierLightPolygons,
  computeMoonlightPolygon,
  computeNinjaGardenProgress,
  computeSweepLightPolygon,
  getPointReflectionState,
  isHeroTooCloseToSpot,
  isPointInBrazierLight,
  SWEEP_RADIUS,
  type BrazierLightPolygon,
  type NinjaCritterState,
  type NinjaVanishGhost
} from './logic.ts';
import type { NinjaGardenSettings } from './presets.ts';
import { computeWorldLookDir } from './eyeAnchors.ts';
import {
  SpriteEyeOverlay,
  readSavedNinjaEyeStyle,
  toggleNinjaEyeStyle,
  writeSavedNinjaEyeStyle,
  type EyeStyleId
} from './eyeOverlays.tsx';
import {
  BuffaloWallowLayer,
  DriftingLeavesLayer,
  KoiPondLayer,
  LANTERN_HOLD_TOGGLE_MS,
  RainSheetLayer,
  StaticSceneryPropsLayer,
  TempleGongLayer,
  ToroBraziersLayer,
  gardenYToZ
} from './SceneryLayers.tsx';
import {
  CRITTER_FRAME_SPECS,
  CritterSpriteSVG,
  FloorPickupSVG,
  GardenSanctuarySVG,
  MeditatingNinjaSVG,
  NinjaGardenCampIcon,
  ZenCairnInspectPopover,
  ZenCairnSVG,
  resolveCritterFrameKey
} from './sprites.tsx';
import {
  AtmosphericVeilSvg,
  DriftingPhospheneLayer,
  GARDEN_WORLD_H,
  GroundShadowLayer,
  ScotopicDesaturateLayer
} from './LightingLayers.tsx';
import { drawnLight } from './propLight.ts';
import { BuffaloHerdLayer, HiddenNinjasLayer } from './ActorLayers.tsx';
import { NinjaGardenHud, type NinjaGardenHudProps } from './Hud.tsx';

export {
  FloorPickupSVG,
  GARDEN_WORLD_H,
  GardenSanctuarySVG,
  LANTERN_HOLD_TOGGLE_MS,
  MeditatingNinjaSVG,
  NinjaGardenCampIcon,
  NinjaGardenHud,
  SpriteEyeOverlay,
  ZenCairnInspectPopover,
  ZenCairnSVG,
  gardenYToZ,
  readSavedNinjaEyeStyle,
  toggleNinjaEyeStyle,
  writeSavedNinjaEyeStyle,
  type EyeStyleId,
  type NinjaGardenHudProps
};

const VANISH_GHOST_MS = 950;
const LIGHT_FLEE_GHOST_MS = 1100;
const BELL_RIPPLE_MS = 1500;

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

/** Returns -1 when the hero stands left of the ninja (sprites natively face/lean right), else 1. */
export function getNinjaFacingScaleX(ninjaX: number, heroX: number): 1 | -1 {
  return heroX < ninjaX - 0.5 ? -1 : 1;
}

/** Distance (in scaled garden units) covered by one footfall. */
export const NINJA_STRIDE_UNITS = 10;

/**
 * Walk cycle driven by distance traveled so footfalls stay in step with movement
 * (feet stop when the ninja stops). Bob peaks mid-step; slight forward lean while moving.
 */
export function computeNinjaWalkCycle(
  distanceTraveled: number,
  moving: boolean
): { frame: 1 | 2; bobPct: number; leanDeg: number } {
  if (!moving) return { frame: 1, bobPct: 0, leanDeg: 0 };
  const steps = Math.max(0, distanceTraveled) / NINJA_STRIDE_UNITS;
  const frame = Math.floor(steps) % 2 === 0 ? 1 : 2;
  const phase = steps - Math.floor(steps);
  return { frame, bobPct: -Math.sin(phase * Math.PI) * 6, leanDeg: 4 };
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
  waypoints?: readonly Point2D[];
  startedAt: number;
  durationMs?: number;
}

export interface NinjaGardenOverlayProps {
  puzzleEntities: readonly PuzzleEntity[];
  defeated: readonly string[];
  foundNinjaIds: readonly string[];
  heroPos: Point2D;
  heroTransitionDurationMs?: number;
  heroTransitionEasing?: string;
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
  /** The game's clock, which every time in these props is measured on (the overlay's own frames read it). */
  getClockMs?: () => number;
  hintedEntityId: string | null;
  bellRippleAt?: number | null;
  bellCoolingDown?: boolean;
  darkStepCue?: { x: number; y: number; id: number } | null;
  obstacleSegments?: readonly ObstacleSegment[];
  moonlightPoly?: readonly Point2D[];
  brazierPolygons?: readonly BrazierLightPolygon[];
  sweepPolygon?: readonly Point2D[] | null;
  eyeStyle?: EyeStyleId;
  onCatchNinja: (ninja: PuzzleEntity, spot: HidingSpotSpec, e: MouseEvent) => void;
  onAcceptSurrender: (e: MouseEvent) => void;
  onClickCritter: (critter: NinjaCritterState, e: MouseEvent) => void;
  onMoveToBrazier?: (brazier: GardenBrazierSpec, e: MouseEvent) => void;
  onToggleBrazier: (brazier: GardenBrazierSpec, e: MouseEvent) => void;
  onMoveToGong?: (e: MouseEvent) => void;
  onRingGong?: (e: MouseEvent) => void;
}

export function NinjaGardenOverlay({
  puzzleEntities,
  defeated,
  foundNinjaIds,
  heroPos,
  heroTransitionDurationMs = 0,
  heroTransitionEasing = 'ease-out',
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
  getClockMs = Date.now,
  hintedEntityId,
  bellRippleAt = null,
  bellCoolingDown = false,
  darkStepCue = null,
  obstacleSegments: providedSegments,
  moonlightPoly: providedMoonlightPoly,
  brazierPolygons: providedBrazierPolys,
  sweepPolygon: providedSweepPoly,
  eyeStyle = 'glint',
  onCatchNinja,
  onAcceptSurrender,
  onClickCritter,
  onMoveToBrazier,
  onToggleBrazier,
  onMoveToGong,
  onRingGong
}: NinjaGardenOverlayProps) {
  const startedAtRef = useRef<number | null>(null);
  const [clock, setClock] = useState(() => ({ now: getClockMs(), localTime: 0 }));
  const animNow = clock.now;
  const effectiveLightningIntensity = lightningIntensity ?? (lightningActive ? 1 : 0);

  const hasMovingCritter = critters.some(
    c => Boolean(c.prevPerchId && c.moveStartedAt != null && (animNow - c.moveStartedAt) < (c.moveDurationMs || 2400))
  );
  const hasHighFreqAnim =
    hasMovingCritter ||
    walkOffs.length > 0 ||
    vanishGhosts.length > 0 ||
    (bellRippleAt !== null && (animNow - bellRippleAt) < BELL_RIPPLE_MS);

  useEffect(() => {
    if (gameTime > 0 || typeof window === 'undefined') return;
    // One start time for the whole level, so switching tick rate never rewinds blink and mirage phases.
    startedAtRef.current ??= getClockMs();
    const intervalMs = hasHighFreqAnim ? 60 : 600;
    const timer = window.setInterval(() => {
      const now = getClockMs();
      // A restart or a loaded game sets the clock back to zero.
      if (startedAtRef.current === null || now < startedAtRef.current) startedAtRef.current = now;
      setClock({ now, localTime: now - startedAtRef.current });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [gameTime, hasHighFreqAnim, getClockMs]);

  const effectiveTime = gameTime > 0 ? gameTime : clock.localTime;

  const ninjaEntities = useMemo(
    () => puzzleEntities.filter(e => e.id.startsWith('ninja_')),
    [puzzleEntities]
  );
  const {
    isRaining,
    restorationProgress,
    sakuraProgress,
    koiRestored
  } = useMemo(
    () => computeNinjaGardenProgress(puzzleEntities, defeated, foundNinjaIds),
    [puzzleEntities, defeated, foundNinjaIds]
  );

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

  const moonlightPath = useMemo(
    () => drawnLight(moonlightPoly, MOONLIGHT_ORIGIN, MOONLIGHT_RADIUS).path,
    [moonlightPoly]
  );
  const sweepPath = useMemo(
    () => (sweepPolygon ? drawnLight(sweepPolygon, heroPos, SWEEP_RADIUS).path : ''),
    [sweepPolygon, heroPos]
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

  const bellRippleActive = bellRippleAt !== null && (animNow - bellRippleAt) < BELL_RIPPLE_MS;
  const isCutsceneRunning = portalCutsceneStage !== 'idle';
  const mysticalAwakening =
    portalCutsceneStage === 'illuminating' ||
    portalCutsceneStage === 'sucking' ||
    portalCutsceneStage === 'flash';

  return (
    <>
      <KoiPondLayer koiRestored={koiRestored} restorationProgress={restorationProgress} />
      <BuffaloWallowLayer restorationProgress={restorationProgress} />

      <GroundShadowLayer
        moonlightPath={moonlightPath}
        brazierPolygons={brazierPolygons}
        sweepPath={sweepPath}
        sweepOrigin={sweepPath ? heroPos : null}
        lightningActive={lightningActive}
        lightningIntensity={effectiveLightningIntensity}
      />

      <StaticSceneryPropsLayer
        sakuraProgress={sakuraProgress}
        restorationProgress={restorationProgress}
        windIntensity={settings.windIntensity}
        mysticalAwakening={mysticalAwakening}
      />

      <ToroBraziersLayer
        litBraziers={litBraziers}
        brazierPolygons={brazierPolygons}
        sweepPolygon={sweepPolygon}
        lightningActive={lightningActive}
        obstacleSegments={obstacleSegments}
        heroPos={heroPos}
        spookedSpotId={spookedSpotId}
        spookReason={spookReason}
        mysticalAwakening={mysticalAwakening}
        onMoveToBrazier={onMoveToBrazier}
        onToggleBrazier={onToggleBrazier}
      />

      <TempleGongLayer
        bellRippleActive={bellRippleActive}
        bellCoolingDown={bellCoolingDown}
        bellRippleAt={bellRippleAt}
        onMoveToGong={onMoveToGong}
        onRingGong={onRingGong}
      />

      <BuffaloHerdLayer
        brazierPolygons={brazierPolygons}
        sweepPolygon={sweepPolygon}
        lightningActive={lightningActive}
        obstacleSegments={obstacleSegments}
        heroPos={heroPos}
        heroInLight={heroInLight}
        adaptRatio={adaptRatio}
        isDarkAdapted={isDarkAdapted}
        settings={settings}
        eyeStyle={eyeStyle}
        timeMs={effectiveTime}
      />

      <HiddenNinjasLayer
        ninjaEntities={ninjaEntities}
        defeated={defeated}
        foundNinjaIds={foundNinjaIds}
        surrenderingNinjaId={surrenderOffer?.ninjaId ?? null}
        hidingSlots={hidingSlots}
        hideUntilMap={hideUntilMap}
        spookedSpotId={spookedSpotId}
        spookReason={spookReason}
        hintedSpotId={hintedSpotId}
        brazierPolygons={brazierPolygons}
        sweepPolygon={sweepPolygon}
        moonlightPoly={moonlightPoly}
        lightningActive={lightningActive}
        obstacleSegments={obstacleSegments}
        heroPos={heroPos}
        heroInLight={heroInLight}
        isDarkAdapted={isDarkAdapted}
        adaptationMoves={adaptationMoves}
        settings={settings}
        eyeStyle={eyeStyle}
        nowMs={clock.now}
        timeMs={effectiveTime}
        onCatchNinja={onCatchNinja}
      />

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
                style={{ transform: `scaleX(${getNinjaFacingScaleX(surrenderOffer.x, heroPos.x)})` }}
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
                data-facing={getNinjaFacingScaleX(surrenderOffer.x, heroPos.x) < 0 ? 'left' : 'right'}
                style={{ scale: `${getNinjaFacingScaleX(surrenderOffer.x, heroPos.x)} 1` }}
                draggable={false}
              />
              {surrenderOffer.isDirectGift && surrenderOffer.reward ? (
                <div
                  data-testid={`ninja-offer-gift-${surrenderOffer.ninjaId}`}
                  style={!heroInLight ? { filter: 'grayscale(1)' } : undefined}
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
                  style={!heroInLight ? { filter: 'grayscale(1)' } : undefined}
                  className="absolute -top-[30%] left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/92 border-2 border-amber-300/85 shadow-[0_0_16px_rgba(251,191,36,0.5)] pointer-events-none whitespace-nowrap animate-bounce"
                >
                  {(surrenderOffer.requires || []).map((reqId, rIdx) => (
                    <SpriteIcon
                      key={`${reqId}-${rIdx}`}
                      id={reqId}
                      emoji={GARDEN_ITEMS.find(i => i.id === reqId)?.emoji || '❓'}
                      sizeClassName="w-[5.2cqw] h-[5.2cqw]"
                    />
                  ))}
                  <span className="text-amber-200 text-xs font-black">→</span>
                  {surrenderOffer.reward && (
                    <SpriteIcon
                      id={surrenderOffer.reward}
                      emoji={GARDEN_ITEMS.find(i => i.id === surrenderOffer.reward)?.emoji || '✨'}
                      sizeClassName="w-[5.4cqw] h-[5.4cqw]"
                    />
                  )}
                </div>
              )}
            </button>
          )}
        </div>
      )}

      {/* Slow Animated Walk-Off to Meditation Cushion (routing around walls/obstacles when present) */}
      {walkOffs.map(activeWalk => {
        const WALK_MS = activeWalk.durationMs || 1800;
        const elapsed = Math.max(0, animNow - activeWalk.startedAt);
        const rawT = Math.min(1, elapsed / WALK_MS);
        const easeT = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;

        const pts: Point2D[] = [
          { x: activeWalk.fromX, y: activeWalk.fromY },
          ...(activeWalk.waypoints && activeWalk.waypoints.length > 0
            ? activeWalk.waypoints
            : [{ x: activeWalk.toX, y: activeWalk.toY }])
        ];
        const segLens = pts.slice(1).map((p, idx) =>
          Math.hypot(p.x - pts[idx].x, (p.y - pts[idx].y) * GARDEN_SCREENS)
        );
        const totalLen = segLens.reduce((sum, l) => sum + l, 0);

        let drawX = activeWalk.toX;
        let drawY = activeWalk.toY;
        let segDx = activeWalk.toX - activeWalk.fromX;
        if (totalLen > 0.001) {
          let targetLen = totalLen * easeT;
          let segIdx = 0;
          while (segIdx < segLens.length - 1 && targetLen > segLens[segIdx]) {
            targetLen -= segLens[segIdx];
            segIdx++;
          }
          const len = Math.max(0.0001, segLens[segIdx]);
          const localT = Math.min(1, Math.max(0, targetLen / len));
          const a = pts[segIdx];
          const b = pts[segIdx + 1];
          drawX = a.x + (b.x - a.x) * localT;
          drawY = a.y + (b.y - a.y) * localT;
          segDx = b.x - a.x;
        }
        const walkingFlip = segDx < 0 ? -1 : 1;
        const walkAnim = computeNinjaWalkCycle(totalLen * easeT, rawT < 1);
        const walkFrame = walkAnim.frame === 1 ? './sprites/ninja_walk_1.png' : './sprites/ninja_walk_2.png';
        const walkBob = walkAnim.bobPct;
        const walkLean = walkAnim.leanDeg * walkingFlip;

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
              style={{ transform: `translateY(${walkBob}%) rotate(${walkLean}deg) scaleX(${walkingFlip})`, transformOrigin: '50% 90%' }}
              draggable={false}
            />
          </div>
        );
      })}

      {critters.map((critter, idx) => {
        const perch = CRITTER_PERCHES.find(p => p.id === critter.perchId) || CRITTER_PERCHES[0];
        const fromPerch = critter.prevPerchId ? CRITTER_PERCHES.find(p => p.id === critter.prevPerchId) : null;
        const moveDur = critter.moveDurationMs || 2200;
        const moveElapsed = critter.moveStartedAt != null ? Math.max(0, animNow - critter.moveStartedAt) : moveDur;
        const isMoving = Boolean(fromPerch && moveElapsed < moveDur);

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
        const blinkOn = !isMoving && (lightningActive || phaseMs < Math.min(cycleMs * 0.82, settings.glintDurationMs * 1.15));
        const eyeOpacity =
          !blinkOn || inDirectBeam
            ? 0
            : lightningActive
              ? 0.9
              : (heroInLight || isDarkAdapted) && critterRefl.lit
                ? Math.max(0.76, critterRefl.intensity)
                : 0;
        const frameTick = Math.floor(animNow / 140);
        const frameKey = resolveCritterFrameKey(critter.kind, isMoving, hopArcNormalized, frameTick);
        const frameSpec = CRITTER_FRAME_SPECS[frameKey];
        const critterBoxW = `${frameSpec.widthCqw}cqw`;
        const critterBoxH = `${frameSpec.heightCqw}cqw`;

        return (
          <React.Fragment key={critter.id}>
            <div
              data-testid={`garden-critter-${critter.id}`}
              data-critter-moving={isMoving ? 'true' : 'false'}
              onClick={(e) => {
                e.stopPropagation();
                onClickCritter(critter, e);
              }}
              className="absolute cursor-pointer"
              style={{
                left: `${drawX}%`,
                top: `${drawY}%`,
                zIndex: gardenYToZ(drawY) + (isMoving ? 4 : 0),
                transform: `translate(-50%, -50%) rotate(${hopTilt}deg) scale(${hopScale}) scaleX(${facing})`
              }}
            >
              {showStartlePop && (
                <div
                  className="absolute -top-4 left-1/2 text-amber-300 font-black text-xs pointer-events-none"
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
                frameTick={frameTick}
              />
            </div>

            <div
              className="absolute pointer-events-none"
              style={{
                left: `${drawX}%`,
                top: `${drawY}%`,
                width: critterBoxW,
                height: critterBoxH,
                transform: `translate(-50%, -50%) rotate(${hopTilt}deg) scale(${hopScale})`,
                zIndex: 204
              }}
            >
              <SpriteEyeOverlay
                spriteFile={`${frameKey}.png`}
                boxWidthCqw={frameSpec.widthCqw}
                boxHeightCqw={frameSpec.heightCqw}
                flipX={facing < 0}
                eyeStyle={eyeStyle}
                state={{
                  glintStrength: eyeOpacity,
                  bodyOpacity: 1,
                  isLit,
                  isBlinking: blinkOn,
                  isMoving,
                  tint: critterRefl.tint,
                  lookDir: computeWorldLookDir({ x: drawX, y: drawY }, heroPos, GARDEN_SCREENS),
                  phaseMs: effectiveTime + 450 * (idx + 1)
                }}
              />
            </div>
          </React.Fragment>
        );
      })}

      {/* Smoke Cloud Bursts (ninja is already gone behind the instant puff as the smoke dissipates) */}
      {vanishGhosts.map(ghost => {
        const isLightFlee = ghost.reason === 'light_flee';
        const durMs = isLightFlee ? LIGHT_FLEE_GHOST_MS : VANISH_GHOST_MS;
        const elapsed = Math.max(0, animNow - (ghost.startedAt ?? animNow));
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
                <div className="absolute -top-5 left-1/2 -translate-x-1/2 bg-amber-300 text-stone-950 rounded-full px-2 py-0.5 text-[2.6cqw] sm:text-xs font-black shadow-lg whitespace-nowrap z-20">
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
            filter: 'brightness(0.14) contrast(1.25)',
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

      <ScotopicDesaturateLayer
        adaptRatio={adaptRatio}
        restorationProgress={restorationProgress}
        heroInLight={heroInLight}
        heroPos={heroPos}
        heroTransitionDurationMs={heroTransitionDurationMs}
        heroTransitionEasing={heroTransitionEasing}
        lightningActive={lightningActive}
        lightningIntensity={effectiveLightningIntensity}
        mysticalAwakening={mysticalAwakening}
        sweepPath={sweepPath}
        sweepPolygon={sweepPolygon}
        brazierPolygons={brazierPolygons}
      />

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
          heroTransitionDurationMs={heroTransitionDurationMs}
          heroTransitionEasing={heroTransitionEasing}
          lightningActive={lightningActive}
          lightningIntensity={effectiveLightningIntensity}
          mysticalAwakening={mysticalAwakening}
          moonlightPath={moonlightPath}
          moonlightPolygon={moonlightPoly}
          sweepPath={sweepPath}
          sweepPolygon={sweepPolygon}
          brazierPolygons={brazierPolygons}
        />

        <DriftingPhospheneLayer
          adaptRatio={adaptRatio}
          restorationProgress={restorationProgress}
          heroInLight={heroInLight}
          lightningActive={lightningActive}
          lightningIntensity={effectiveLightningIntensity}
          mysticalAwakening={mysticalAwakening}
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
