import React, { memo, useCallback, useEffect, useMemo, useRef, type MouseEvent, type RefObject } from 'react';
import { DROWNING_RETURN_DELAY_MS, LANTERNFISH_WILD_LIGHT_RADIUS } from '../constants.ts';
import { getLevelRules } from '../engine/index.ts';
import {
  canDirectGrabFish,
  getLanternfishGlowOpacity,
  getSchoolFishPosition,
  isCampItemFloating,
  isSchoolFishExpired,
  isSchoolFishFacingRight,
  sampleSchoolFishPath
} from '../logic/underwater.ts';
import {
  CHEST_THEME_STYLES,
  getCampChestConfig,
  isCampChestItem,
  resolveCampChestTitle
} from '../logic/campChest.ts';
import { BoatSVG, BoatWakeEffect, InteractiveKelpSVG } from '../levels/underwater/components.tsx';
import { SeaWitchSVG } from '../levels/sea_shared/components.tsx';
import { SailingRaftSVG, SignpostSVG, type RiverRaftBuildStage } from '../levels/home_village/components.tsx';
import { CaptainsTreasureSVG } from '../levels/shipwreck/components.tsx';
import { SHIPWRECK_V2_CHEST_POS } from '../levels/shipwreck_v2/geometry.ts';
import {
  NinjaGardenOverlay,
  ZenCairnInspectPopover,
  type NinjaGardenOverlayProps
} from '../levels/ninja_garden/components.tsx';
import { getCompletedPortalSectionIndices, isSectionedPortal } from '../logic/rules.ts';
import { GARDEN_SCREENS, getNinjaGardenObstacleSegments } from '../levels/ninja_garden/data.ts';
import {
  computeBrazierLightPolygons,
  computeSweepLightPolygon,
  getPointReflectionState,
  isHeroTooCloseToSpot,
  isPointIlluminatedForSparkle,
  isPointInBrazierLight,
  type PointReflectionState
} from '../levels/ninja_garden/logic.ts';
import { reefKelpHabitats, type ReefKelpHabitat } from '../levels/underwater/data.ts';
import { CaveBrazierProp } from '../levels/deep_cave/components.tsx';
import { walkEaseCss, type WalkEase } from '../logic/walkPace.ts';
import CaveDarkness from '../levels/cave_shared/CaveDarkness.tsx';
import { getCaveRockSilhouettes } from '../levels/cave_shared/components.tsx';
import CaveVisibility from '../levels/underground/CaveVisibility.tsx';
import type { CaveDarknessMode } from '../levels/cave_shared/presets.ts';
import Hero from './Hero.tsx';
import GameEntity from './GameEntity.tsx';
import { SpriteIcon } from './sprites/SpriteIcon.tsx';
import { ClickIndicator, HeroBubbleBursts, WaterSplashBursts, FogOverlay } from './EffectsOverlay.tsx';
import DebugRays from './DebugRays.tsx';
import type {
  AlertReason,
  CampItemState,
  CaveBrazier,
  ClickIndicatorState,
  CustomEntityMovement,
  ExtraLightPolygon,
  FishReachCueState,
  FlyingItemState,
  HeroBubbleBurst,
  LevelDefinition,
  LightingSettings,
  ObstacleSegment,
  PathHistoryPoint,
  Point2D,
  PuzzleData,
  PuzzleEntity,
  RoamingBoatState,
  SchoolFishState,
  TranslationDictionary,
  WaterSplashState
} from '../types/index.ts';

export interface TransformCinematicState {
  stage: 'pose' | 'beam' | 'burst';
  fromX: number;
  fromY: number;
  heroX: number;
  heroY: number;
  toMerman: boolean;
}

export interface WorldViewportProps {
  innerMapRef: RefObject<HTMLDivElement | null>;
  level: LevelDefinition;
  totalMapWidth?: string;
  totalMapHeight: string;
  mapTranslateX?: string;
  mapTranslateY: string;
  unlockedZones: number[];
  isTransformed: boolean;
  hasUnlockedMerman?: boolean;
  hasDeepTreasure: boolean;
  attachedEntityId: string | null;
  debugMode: boolean;
  polyPoints: readonly Point2D[] | null;
  extraLightPolygons?: readonly ExtraLightPolygon[];
  exploredPolygons?: readonly string[];
  caveDarknessMode?: CaveDarknessMode;
  litBraziers?: readonly string[];
  visibleBraziersSet?: Set<string> | null;
  onLightBrazier?: (brazier: CaveBrazier, e: MouseEvent) => void;
  displayPlayerPos: Point2D;
  debugSegments: readonly ObstacleSegment[];
  obstacleSegments: readonly ObstacleSegment[];
  lightingSettings: LightingSettings;
  gameTime: number;
  isLevelEditor: boolean;
  clickIndicator: ClickIndicatorState | null;
  heroBubbleBursts: HeroBubbleBurst[];
  waterSplashes?: WaterSplashState[];
  envItemState: string;
  envItemCaughtPos: Point2D;
  handleCatchRiverFish: (e: MouseEvent) => void;
  schoolsOfFish: SchoolFishState[];
  handleCatchSchoolFish: (e: MouseEvent, fish: SchoolFishState) => void;
  roamingBoats: RoamingBoatState[];
  handleBoatTrade: (e: MouseEvent, boat: RoamingBoatState) => void;
  alertEntityId: string | number | null;
  alertReason: AlertReason;
  isInventoryFullAlert: boolean;
  pathHistory: PathHistoryPoint[];
  tempPlayerPos: Point2D | null;
  playerPos: Point2D;
  campItems: CampItemState[];
  visibleCampItemsSet?: Set<string> | null;
  handleCampItemClick: (e: MouseEvent, item: CampItemState) => void;
  handleCampClick: (e: MouseEvent) => void;
  campChestCount?: number;
  onOpenCampChest?: (e: MouseEvent) => void;
  witchCameoActive?: boolean;
  witchCameoPhase?: 'idle' | 'descending' | 'casting' | 'entering';
  transformCinematic?: TransformCinematicState | null;
  selectedItemTypes: string[];
  flyingItem: FlyingItemState | null;
  massFlyingTreasures: FlyingItemState[];
  puzzle: PuzzleData | null;
  defeated: string[];
  dict: TranslationDictionary;
  selectedEntityId: string | null;
  animatingEntities: string[];
  buriedEntities: string[];
  inkFogEntities: Set<string>;
  visibleEntitiesSet: Set<string> | null;
  wallSegments: readonly ObstacleSegment[];
  breakingRockIds: Record<string, boolean>;
  crackingRockIds?: Record<string, boolean>;
  breakingRockSegment?: Record<string, number | null>;
  selectedRockSegment?: { entityId: string; segmentIndex: number } | null;
  openingCrateIds?: Record<string, boolean>;
  bridgingChasmIds?: Record<string, boolean>;
  inventory?: readonly string[];
  wildLightSources?: readonly Point2D[];
  lanternfishLightCount?: number;
  fishReachCue?: FishReachCueState | null;
  showFishGrabHint?: boolean;
  isMagicAnimating?: boolean;
  getCustomEntityMovement?: ((ent: PuzzleEntity) => CustomEntityMovement | null) | null;
  handleInteract: (ent: PuzzleEntity, e: MouseEvent, segmentIndex?: number) => void;
  playerVisualX: number;
  playerVisualY: number;
  playerRotation: number;
  playerScale: string;
  playerFilter: string;
  playerZ: number;
  playerTransition: string;
  playerTransitionDuration?: string;
  /** Easing of the hero's current walk step (caves); the camera and the torch share it. */
  walkEase?: WalkEase | null;
  isSubmerged: boolean;
  isDrowning: boolean;
  isDrowningAscending?: boolean;
  isSwimmingToSurface?: boolean;
  isMidMultiWaypoint?: boolean;
  heroFace: string;
  isAnimatingLoot: boolean;
  isHeavyUnderwater?: boolean;
  onFlushKelp?: (habitat: ReefKelpHabitat, e: MouseEvent) => void;
  rustlingKelpId?: string | null;
  ninjaGardenProps?: NinjaGardenOverlayProps | null;
  ninjaPortalPlaced?: Record<number, string>;
  ninjaPortalOrientations?: Record<number, import('../types/index.ts').PortalStoneOrientation>;
  inspectedPortalSection?: number | null;
  portalSputterIndices?: readonly number[];
  onPortalSectionClick?: (ent: PuzzleEntity, sectionIndex: number, e: MouseEvent) => void;
  onPortalSectionRotate?: (ent: PuzzleEntity, sectionIndex: number, e: MouseEvent) => void;
  onPortalSectionRemove?: (ent: PuzzleEntity, sectionIndex: number, e: MouseEvent) => void;
  onPortalCloseInspect?: () => void;
  isPortalSucking?: boolean;
  riverRaftCutsceneStage?: RiverRaftBuildStage;
  waterfallRaftSailing?: boolean;
  shipwreckChestClicks?: number;
  isChestShaking?: boolean;
  onStrongroomChestClick?: (e: MouseEvent) => void;
  showTrophy: boolean;
  /** How many a foraging place has left (`LevelRules.stockLeft`). */
  stockLeftOf?: (ent: PuzzleEntity) => number | null;
  /** Not on the map now (`LevelRules.isAbsent`). */
  isAbsent?: (ent: PuzzleEntity) => boolean;
  /** The last item a creature took and did not like (`LevelRules.dislikedItem`). */
  dislikedItemOf?: (ent: PuzzleEntity) => string | null;
  onCellClick: (e: MouseEvent<HTMLDivElement>) => void;
}

const HERO_TRANSFORM_PARTICLES = [
  { icon: '✨', dx: -44, dy: -46, rot: -30, delay: 0 },
  { icon: '🫧', dx: 38, dy: -52, rot: 15, delay: 0.05 },
  { icon: '🌟', dx: 52, dy: -16, rot: 45, delay: 0.08 },
  { icon: '🫧', dx: -52, dy: -10, rot: -20, delay: 0.1 },
  { icon: '💫', dx: 44, dy: 34, rot: 60, delay: 0.14 },
  { icon: '🫧', dx: -38, dy: 40, rot: -45, delay: 0.16 },
  { icon: '✨', dx: 0, dy: -58, rot: 25, delay: 0.12 },
  { icon: '🫧', dx: 18, dy: -40, rot: -10, delay: 0.2 },
  { icon: '🟣', dx: -22, dy: -36, rot: 35, delay: 0.22 },
  { icon: '🫧', dx: -16, dy: 48, rot: 18, delay: 0.26 },
  { icon: '🌟', dx: 26, dy: 44, rot: -55, delay: 0.28 },
  { icon: '🫧', dx: -48, dy: 16, rot: 22, delay: 0.3 },
  { icon: '✨', dx: 56, dy: 12, rot: -38, delay: 0.32 },
  { icon: '🫧', dx: 4, dy: -28, rot: 12, delay: 0.34 }
] as const;

/** White glow around a camp that can be clicked. */
/** Stands in for missing garden state; a fresh `[]` per render would defeat the entities' `memo`. */
const NO_BRAZIERS: string[] = [];
const CAMP_HALO = 'drop-shadow-[0_0_15px_rgba(255,255,255,0.8)]';

interface SchoolFishSpriteProps {
  fish: SchoolFishState;
  level: LevelDefinition;
  heroPos: Point2D;
  isTransformed: boolean;
  showFishGrabHint?: boolean;
  emoji: string;
  toCssX: (x: number) => number;
  toCssY: (y: number) => number;
  useIsotropic: boolean;
  onClick: (e: MouseEvent, fish: SchoolFishState) => void;
}

export const SchoolFishSprite = memo(function SchoolFishSprite({
  fish,
  level,
  heroPos,
  isTransformed,
  showFishGrabHint = true,
  emoji,
  toCssX,
  toCssY,
  useIsotropic,
  onClick
}: SchoolFishSpriteProps) {
  const spriteRef = useRef<HTMLDivElement | null>(null);
  const wakeRef = useRef<HTMLDivElement | null>(null);
  const poofRef = useRef<HTMLSpanElement | null>(null);
  const bodyRef = useRef<HTMLSpanElement | null>(null);
  const glowRef = useRef<HTMLDivElement | null>(null);
  const grabRingRef = useRef<HTMLDivElement | null>(null);
  const reticleSvgRef = useRef<SVGSVGElement | null>(null);
  const heroPosRef = useRef(heroPos);
  const isTransformedRef = useRef(isTransformed);
  heroPosRef.current = heroPos;
  isTransformedRef.current = isTransformed;

  const initSnapshot = useMemo(() => {
    const initNow = Date.now();
    const pos = getSchoolFishPosition(fish, initNow);
    return {
      now: initNow,
      pos,
      facingRight: isSchoolFishFacingRight(fish, initNow),
      glowOpacity: getLanternfishGlowOpacity(level, pos),
      hidden: isSchoolFishExpired(fish, initNow, 0)
    };
  }, [fish, level]);

  const initPos = initSnapshot.pos;
  const initFacingRight = initSnapshot.facingRight;
  const initGlowOpacity = initSnapshot.glowOpacity;
  const initHidden = initSnapshot.hidden;
  const initTopPct = toCssY(initPos.y);
  const initGrabbable =
    showFishGrabHint && !fish.isSpooked && canDirectGrabFish(fish, heroPos, initSnapshot.now, isTransformed);

  useEffect(() => {
    if (typeof requestAnimationFrame !== 'function') return;
    let rafId = 0;
    let cancelled = false;
    // Unknown on purpose: this effect can restart mid-swim, when the DOM no longer shows the initial
    // facing/glow/ring, so the first tick always writes the current state.
    let lastFacingRight: boolean | null = null;
    let lastGlowOpacity = Infinity;
    let lastCanGrab: boolean | null = null;
    let lastTopPct = initTopPct;
    let lastTransform = '';

    const isotropicTransform = (pos: Point2D) =>
      `translate3d(${(pos.x - initPos.x).toFixed(2)}cqw, calc(-50% + ${(pos.y - initPos.y).toFixed(2)}cqw), 0)`;
    // Other maps place fish in % of the map height, which a transform can only express in pixels.
    const mapEl = spriteRef.current?.offsetParent;
    const swimTransform = (pos: Point2D, mapHeightPx: number) => useIsotropic
      ? isotropicTransform(pos)
      : `translate3d(${pos.x.toFixed(2)}cqw, calc(-50% + ${(((toCssY(pos.y) - initTopPct) / 100) * mapHeightPx).toFixed(2)}px), 0)`;

    // Preferred path: hand the whole swim to the compositor, so an idle scene needs no main-thread
    // frames at all. A slow timer then only updates discrete state (facing, glow, grab ring, expiry).
    const startedAt = Date.now();
    const swimPath =
      (useIsotropic || mapEl?.clientHeight) && typeof spriteRef.current?.animate === 'function'
        ? sampleSchoolFishPath(fish, startedAt)
        : null;
    const swimKeyframes = () => (swimPath?.points ?? []).map((pt) => ({
      offset: pt.offset,
      transform: swimTransform(pt, mapEl?.clientHeight ?? 0)
    }));
    const swim = swimPath && swimPath.points.length > 1
      ? spriteRef.current!.animate(
          swimKeyframes(),
          { duration: swimPath.durationMs, easing: 'linear', fill: 'forwards' }
        )
      : null;
    let swimTimer: ReturnType<typeof setInterval> | undefined;
    let mapResize: ResizeObserver | undefined;
    if (swim && mapEl && !useIsotropic && typeof ResizeObserver === 'function') {
      let heightPx = mapEl.clientHeight;
      mapResize = new ResizeObserver(() => {
        if (mapEl.clientHeight === heightPx) return;
        heightPx = mapEl.clientHeight;
        (swim.effect as KeyframeEffect).setKeyframes(swimKeyframes());
      });
      mapResize.observe(mapEl);
    }

    const tick = () => {
      if (cancelled) return;
      const el = spriteRef.current;
      if (el) {
        const now = Date.now();
        if (isSchoolFishExpired(fish, now, 0)) {
          el.style.visibility = 'hidden';
          clearInterval(swimTimer);
          return;
        }
        const pos = getSchoolFishPosition(fish, now);
        if (swim) {
          // Game logic runs on wall-clock time; resync if the device slept or the timeline drifted.
          const elapsed = now - startedAt;
          if (Math.abs(Number(swim.currentTime ?? 0) - elapsed) > 250) {
            swim.currentTime = elapsed;
          }
        } else if (useIsotropic) {
          const nextTransform = isotropicTransform(pos);
          if (nextTransform !== lastTransform) {
            lastTransform = nextTransform;
            el.style.transform = nextTransform;
          }
        } else {
          const nextTopPct = toCssY(pos.y);
          if (Math.abs(nextTopPct - lastTopPct) >= 0.08) {
            lastTopPct = nextTopPct;
            el.style.top = `${nextTopPct.toFixed(2)}%`;
          }
          const nextTransform = `translate3d(${pos.x.toFixed(2)}cqw, -50%, 0)`;
          if (nextTransform !== lastTransform) {
            lastTransform = nextTransform;
            el.style.transform = nextTransform;
          }
        }
        if (glowRef.current) {
          const nextGlow = getLanternfishGlowOpacity(level, pos);
          if (Math.abs(nextGlow - lastGlowOpacity) >= 0.02) {
            lastGlowOpacity = nextGlow;
            glowRef.current.style.opacity = String(nextGlow);
          }
        }
        const facingRight = isSchoolFishFacingRight(fish, now);
        if (facingRight !== lastFacingRight) {
          lastFacingRight = facingRight;
          if (bodyRef.current) {
            bodyRef.current.style.transform = facingRight ? 'scaleX(-1)' : 'scaleX(1)';
            bodyRef.current.setAttribute('data-facing-right', facingRight ? 'true' : 'false');
          }
          if (wakeRef.current) {
            wakeRef.current.style.order = facingRight ? '-1' : '1';
            wakeRef.current.style.flexDirection = facingRight ? 'row-reverse' : 'row';
            wakeRef.current.style.marginRight = facingRight ? '0.25rem' : '0';
            wakeRef.current.style.marginLeft = facingRight ? '0' : '0.25rem';
          }
          if (poofRef.current) {
            poofRef.current.style.transform = facingRight ? 'scaleX(-1)' : 'scaleX(1)';
            poofRef.current.setAttribute('data-facing-right', facingRight ? 'true' : 'false');
          }
        }
        if (grabRingRef.current) {
          const canGrabNow =
            showFishGrabHint &&
            !fish.isSpooked &&
            canDirectGrabFish(fish, heroPosRef.current, now, isTransformedRef.current);
          if (canGrabNow !== lastCanGrab) {
            lastCanGrab = canGrabNow;
            grabRingRef.current.style.opacity = canGrabNow ? '1' : '0';
            grabRingRef.current.style.visibility = canGrabNow ? 'visible' : 'hidden';
            if (reticleSvgRef.current) {
              reticleSvgRef.current.style.animationPlayState = canGrabNow ? 'running' : 'paused';
            }
          }
        }
      }
      if (!swim) rafId = requestAnimationFrame(tick);
    };
    if (swim) {
      tick();
      swimTimer = setInterval(tick, 50);
    } else {
      rafId = requestAnimationFrame(tick);
    }
    return () => {
      cancelled = true;
      clearInterval(swimTimer);
      mapResize?.disconnect();
      swim?.cancel();
      if (typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
    };
  }, [fish, level, showFishGrabHint, toCssX, toCssY, useIsotropic, initPos, initTopPct, initGrabbable]);

  return (
    <div
      ref={spriteRef}
      data-testid={`school-fish-${fish.type}`}
      data-fish-id={fish.id}
      data-spooked={fish.isSpooked ? 'true' : 'false'}
      onClick={(e) => onClick(e, fish)}
      className="absolute cursor-pointer"
      style={{
        top: `${initTopPct}%`,
        left: useIsotropic ? `${toCssX(initPos.x)}%` : '0%',
        zIndex: fish.type === 'blowfish' ? 102 : 45,
        visibility: initHidden ? 'hidden' : 'visible',
        transform: useIsotropic ? 'translate3d(0, -50%, 0)' : `translate3d(${initPos.x}cqw, -50%, 0)`
      }}
    >
      <div className="-translate-x-1/2 relative flex items-center hover:scale-125 transition-transform">
        <div
          ref={wakeRef}
          aria-hidden="true"
          className="flex items-center gap-1 opacity-75 pointer-events-none"
          style={{
            order: initFacingRight ? -1 : 1,
            flexDirection: initFacingRight ? 'row-reverse' : 'row',
            marginRight: initFacingRight ? '0.25rem' : '0',
            marginLeft: initFacingRight ? '0' : '0.25rem'
          }}
        >
          {fish.isSpooked && (
            <span
              ref={poofRef}
              data-testid="fish-spook-poof"
              data-facing-right={initFacingRight ? 'true' : 'false'}
              className="inline-block text-sm leading-none drop-shadow-md select-none"
              style={{ transform: initFacingRight ? 'scaleX(-1)' : 'scaleX(1)' }}
            >
              💨
            </span>
          )}
          <span className="w-1.5 h-1.5 rounded-full bg-cyan-200/80 animate-ping" />
          <span className="w-1 h-1 rounded-full bg-white/70" />
        </div>

        {/* Dedicated wrapper around fish body so reticle & light sphere center dead-on the fish */}
        <div className="relative inline-flex items-center justify-center">
          {showFishGrabHint && (
            <div
              ref={grabRingRef}
              data-testid="fish-grabbable-ring"
              aria-hidden="true"
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-14 h-14 pointer-events-none transition-opacity duration-200"
              style={{
                opacity: initGrabbable ? 1 : 0,
                visibility: initGrabbable ? 'visible' : 'hidden'
              }}
            >
              <svg
                ref={reticleSvgRef}
                viewBox="0 0 56 56"
                className="w-full h-full animate-fish-reticle-spin"
                style={{ animationPlayState: initGrabbable ? 'running' : 'paused' }}
              >
                <circle
                  cx="28"
                  cy="28"
                  r="22"
                  fill="none"
                  stroke="#fcd34d"
                  strokeWidth="2.2"
                  strokeDasharray="11 10.5"
                  strokeLinecap="round"
                />
                <line x1="28" y1="2" x2="28" y2="7" stroke="#fef08a" strokeWidth="2" strokeLinecap="round" />
                <line x1="28" y1="49" x2="28" y2="54" stroke="#fef08a" strokeWidth="2" strokeLinecap="round" />
                <line x1="2" y1="28" x2="7" y2="28" stroke="#fef08a" strokeWidth="2" strokeLinecap="round" />
                <line x1="49" y1="28" x2="54" y2="28" stroke="#fef08a" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>
          )}
          {fish.type === 'blowfish' && (
            <div
              ref={glowRef}
              data-testid="lanternfish-glow"
              aria-hidden="true"
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan-200/20 pointer-events-none -z-10"
              style={{
                width: `${LANTERNFISH_WILD_LIGHT_RADIUS * 2}cqw`,
                height: `${LANTERNFISH_WILD_LIGHT_RADIUS * 2}cqw`,
                opacity: initGlowOpacity,
                background:
                  'radial-gradient(circle, rgba(254,240,138,0.74) 0%, rgba(103,232,249,0.44) 50%, rgba(34,211,238,0.18) 78%, rgba(34,211,238,0) 100%)'
              }}
            />
          )}
          <span
            ref={bodyRef}
            data-testid={`school-fish-body-${fish.type}`}
            data-facing-right={initFacingRight ? 'true' : 'false'}
            className="text-4xl inline-flex items-center justify-center"
            style={{ transform: initFacingRight ? 'scaleX(-1)' : 'scaleX(1)' }}
          >
            <SpriteIcon id={fish.type} emoji={emoji} />
          </span>
        </div>

        {fish.isSpooked && (
          <div className=" -top-5 left-1/2 -translate-x-1/2 absolute flex items-center gap-0.5 text-sm font-black pointer-events-none animate-bounce whitespace-nowrap drop-shadow-md">
            <span>👀</span>
            <span>❗</span>
          </div>
        )}
      </div>
    </div>
  );
});

export function WorldViewport({
  innerMapRef,
  level,
  totalMapWidth = '100%',
  totalMapHeight,
  mapTranslateX = '0%',
  mapTranslateY,
  unlockedZones,
  isTransformed,
  hasUnlockedMerman = false,
  hasDeepTreasure,
  attachedEntityId,
  debugMode,
  polyPoints,
  extraLightPolygons = [],
  exploredPolygons = [],
  caveDarknessMode = 'darkness',
  litBraziers = [],
  visibleBraziersSet = null,
  onLightBrazier,
  displayPlayerPos,
  debugSegments,
  obstacleSegments,
  lightingSettings,
  gameTime,
  isLevelEditor,
  clickIndicator,
  heroBubbleBursts,
  waterSplashes = [],
  envItemState,
  envItemCaughtPos,
  handleCatchRiverFish,
  schoolsOfFish,
  handleCatchSchoolFish,
  roamingBoats,
  handleBoatTrade,
  alertEntityId,
  alertReason,
  isInventoryFullAlert,
  pathHistory,
  tempPlayerPos,
  playerPos,
  campItems,
  visibleCampItemsSet = null,
  handleCampItemClick,
  handleCampClick,
  campChestCount = 0,
  onOpenCampChest,
  witchCameoActive = false,
  witchCameoPhase = 'idle',
  transformCinematic = null,
  selectedItemTypes,
  flyingItem,
  massFlyingTreasures,
  puzzle,
  defeated,
  dict,
  selectedEntityId,
  animatingEntities,
  buriedEntities,
  inkFogEntities,
  visibleEntitiesSet,
  wallSegments,
  breakingRockIds,
  crackingRockIds = {},
  breakingRockSegment = {},
  selectedRockSegment = null,
  openingCrateIds = {},
  bridgingChasmIds,
  inventory = [],
  wildLightSources = [],
  lanternfishLightCount = 0,
  fishReachCue = null,
  showFishGrabHint = true,
  isMagicAnimating = false,
  getCustomEntityMovement,
  handleInteract,
  playerVisualX,
  playerVisualY,
  playerRotation,
  playerScale,
  playerFilter,
  playerZ,
  playerTransition,
  playerTransitionDuration,
  walkEase = null,
  isSubmerged,
  isDrowning,
  isDrowningAscending = false,
  isSwimmingToSurface = false,
  isMidMultiWaypoint = false,
  heroFace,
  isAnimatingLoot,
  isHeavyUnderwater = false,
  onFlushKelp,
  rustlingKelpId = null,
  ninjaGardenProps = null,
  ninjaPortalPlaced = {},
  ninjaPortalOrientations = {},
  inspectedPortalSection = null,
  portalSputterIndices = [],
  onPortalSectionClick,
  onPortalSectionRotate,
  onPortalSectionRemove,
  onPortalCloseInspect,
  isPortalSucking = false,
  riverRaftCutsceneStage = 'idle',
  waterfallRaftSailing = false,
  shipwreckChestClicks = 0,
  isChestShaking = false,
  onStrongroomChestClick,
  showTrophy,
  stockLeftOf,
  isAbsent,
  dislikedItemOf,
  onCellClick,
}: WorldViewportProps) {
  const Background = level.BackgroundComponent || (() => <div className="absolute inset-0 bg-[#dcb27b]" />);
  const levelRules = getLevelRules(level.id);
  const sea = levelRules.sea ?? null;
  const seaView = sea?.view ?? null;
  const garden = levelRules.garden ?? null;
  const isCameraLocked = Boolean(attachedEntityId || isDrowningAscending);
  const viewportTransitionClass = isCameraLocked
    ? 'transition-none'
    : isDrowning
      ? 'transition-transform ease-linear'
      : isSwimmingToSurface
        ? 'transition-transform ease-in-out'
        : isMidMultiWaypoint
          ? 'transition-transform ease-linear'
          : garden
            ? `transition-transform ${playerTransition}`
            : 'transition-transform ease-out';

  const useIsotropic = Boolean(level.mechanics.useIsotropicCoords && puzzle?.geometry);
  const worldWidth = (useIsotropic && puzzle?.geometry?.worldWidth)
    ? puzzle.geometry.worldWidth
    : 100;
  const activeScreens = puzzle?.geometry?.screens ?? level.mechanics.screens ?? 1;
  const worldHeight = (useIsotropic && puzzle?.geometry?.worldHeight)
    ? puzzle.geometry.worldHeight
    : (level.mechanics.yScaleOverride != null
        ? 100 * level.mechanics.yScaleOverride
        : activeScreens * 100);
  const yScale = useIsotropic ? 1 : (level.mechanics.yScaleOverride ?? activeScreens);
  const toCssX = useCallback((x: number): number => (useIsotropic ? (x / worldWidth) * 100 : x), [useIsotropic, worldWidth]);
  const toCssY = useCallback((y: number): number => (useIsotropic ? (y / worldHeight) * 100 : y), [useIsotropic, worldHeight]);
  const effectiveCampPos = puzzle?.geometry?.campPos || level.campPos;
  // Under the Sea's raft bobs all the time, so it draws the halo itself (see `RaftCampSVG`).
  const campDrawsOwnHalo = Boolean(sea?.hasSurface);
  const chestConfig = getCampChestConfig(level);
  const chestTheme = CHEST_THEME_STYLES[chestConfig.theme];
  const chestTitle = resolveCampChestTitle(chestConfig, dict);
  const effectiveCaveLighting = useMemo(() => (
    !debugMode && seaView?.hullLighting
      ? seaView.hullLighting(lightingSettings, lanternfishLightCount)
      : lightingSettings
  ), [debugMode, seaView, lightingSettings, lanternfishLightCount]);

  // A lanternfish roaming outside the hull moves its light several times a second, but that light is
  // only drawn inside the hull. Dropping lights that cannot reach it (and keeping the array identity
  // when nothing visible changed) avoids re-rasterizing the map-sized darkness mask for no effect.
  const shownExtraLightsRef = useRef<readonly ExtraLightPolygon[]>([]);
  const shownExtraLightPolygons = useMemo(() => {
    if (debugMode || !seaView?.filterExtraLights) return extraLightPolygons;
    const next = seaView.filterExtraLights(extraLightPolygons, effectiveCaveLighting.blur ?? 0);
    const prev = shownExtraLightsRef.current;
    if (prev.length === next.length && prev.every((light, i) => light === next[i])) return prev;
    shownExtraLightsRef.current = next;
    return next;
  }, [debugMode, seaView, extraLightPolygons, effectiveCaveLighting.blur]);

  const hullDarknessPolygon = useMemo(() => (
    !debugMode && seaView?.hullDarknessPolygon ? seaView.hullDarknessPolygon : null
  ), [debugMode, seaView]);

  const shipwreckV2AlwaysLitPolygons = useMemo(() => (
    !debugMode && seaView?.alwaysLitPolygons ? seaView.alwaysLitPolygons : []
  ), [debugMode, seaView]);

  const caveVisibilityWorldWidth = useIsotropic ? worldWidth : null;
  const caveVisibilityWorldHeight = useIsotropic
    ? worldHeight
    : (level.mechanics.yScaleOverride != null ? 100 * level.mechanics.yScaleOverride : null);

  const fixedCaveWalls = levelRules.cave?.walls ?? null;
  const isRadialDark = Boolean(level.mechanics.hasDarkness && level.mechanics.darknessType === 'radial');
  const hasCaveDarkness = Boolean(level.mechanics.isCaveType && isRadialDark);
  // Boulders on show that block the light. Keyed by their ids: walking changes the set, rarely the rocks in it.
  const shownRockKey = hasCaveDarkness
    ? (puzzle?.puzzleEntities ?? [])
        .filter(e => (e.isGatekeeper || e.isExtraRock) && e.gateType !== 'chasm' && e.gateType !== 'guardian' &&
          e.id !== 'final_gate' && visibleEntitiesSet?.has(e.id))
        .map(e => e.id)
        .join(' ')
    : '';
  const lightBlockingBoulders = useMemo(() => {
    const ids = new Set(shownRockKey.split(' '));
    return (puzzle?.puzzleEntities ?? [])
      .filter(e => ids.has(e.id))
      .flatMap(e => getCaveRockSilhouettes(e, defeated, puzzle?.geometry, fixedCaveWalls));
  }, [shownRockKey, puzzle, defeated, fixedCaveWalls]);

  const ninjaGardenLightState = useMemo(() => {
    if (!garden || !ninjaGardenProps || !puzzle) {
      return {
        illuminatedIds: null as Set<string> | null,
        directLitIds: null as Set<string> | null,
        nearHeroIds: null as Set<string> | null,
        reflections: {} as Record<string, PointReflectionState>,
        adaptRatio: 0,
        foundIds: [] as string[]
      };
    }
    const segs = ninjaGardenProps.obstacleSegments || getNinjaGardenObstacleSegments(GARDEN_SCREENS);
    const brazierPolys =
      ninjaGardenProps.brazierPolygons ||
      computeBrazierLightPolygons(ninjaGardenProps.litBraziers, segs, GARDEN_SCREENS);
    const sweepPoly =
      ninjaGardenProps.sweepPolygon !== undefined
        ? ninjaGardenProps.sweepPolygon
        : (ninjaGardenProps.sweepActive
            ? computeSweepLightPolygon(ninjaGardenProps.heroPos, segs, GARDEN_SCREENS)
            : null);
    const heroInLight = isPointInBrazierLight(ninjaGardenProps.heroPos, brazierPolys, GARDEN_SCREENS);
    const reqMoves = Math.max(1, ninjaGardenProps.settings.adaptMoves);
    const adaptRatio = heroInLight ? 0 : Math.min(1, ninjaGardenProps.adaptationMoves / reqMoves);
    const walkingNinjaIds = new Set((ninjaGardenProps.walkOffs || []).map(w => w.ninjaId));
    const visibleFoundIds = ninjaGardenProps.foundNinjaIds.filter(id => !walkingNinjaIds.has(id));

    const stage = ninjaGardenProps.portalCutsceneStage || 'idle';
    const mysticalAwakeningNow = stage === 'illuminating' || stage === 'sucking' || stage === 'flash';
    const illuminatedIds = new Set<string>();
    const directLitIds = new Set<string>();
    const nearHeroIds = new Set<string>();
    const reflections: Record<string, PointReflectionState> = {};
    for (const ent of puzzle.puzzleEntities) {
      const inBrazier = isPointInBrazierLight(ent, brazierPolys, GARDEN_SCREENS);
      const inSweep = Boolean(
        sweepPoly && sweepPoly.length > 0 && isPointIlluminatedForSparkle(ent, [], sweepPoly, false, GARDEN_SCREENS)
      );
      const inDirect = inBrazier || inSweep || ninjaGardenProps.lightningActive || mysticalAwakeningNow;
      const refl = getPointReflectionState(
        ent,
        brazierPolys,
        sweepPoly,
        ninjaGardenProps.lightningActive,
        segs,
        GARDEN_SCREENS,
        ninjaGardenProps.heroPos
      );
      reflections[ent.id] = refl;
      if (inDirect) {
        directLitIds.add(ent.id);
      }
      if (inDirect || (ent.isShiny && refl.lit)) {
        illuminatedIds.add(ent.id);
      }
      if (isHeroTooCloseToSpot(ninjaGardenProps.heroPos, ent, GARDEN_SCREENS)) {
        nearHeroIds.add(ent.id);
      }
    }
    return { illuminatedIds, directLitIds, nearHeroIds, reflections, adaptRatio, foundIds: visibleFoundIds };
  }, [
    garden,
    puzzle,
    ninjaGardenProps?.obstacleSegments,
    ninjaGardenProps?.brazierPolygons,
    ninjaGardenProps?.sweepPolygon,
    ninjaGardenProps?.litBraziers,
    ninjaGardenProps?.sweepActive,
    ninjaGardenProps?.lightningActive,
    ninjaGardenProps?.heroPos.x,
    ninjaGardenProps?.heroPos.y,
    ninjaGardenProps?.adaptationMoves,
    ninjaGardenProps?.settings.adaptMoves,
    ninjaGardenProps?.foundNinjaIds,
    ninjaGardenProps?.walkOffs,
    ninjaGardenProps?.portalCutsceneStage
  ]);

  return (
    <div 
      ref={innerMapRef}
      onClick={onCellClick}
      className={`isolate absolute left-0 top-0 ${viewportTransitionClass} pointer-events-auto animate-map-appear cursor-pointer`} 
      style={{
        width: totalMapWidth,
        height: totalMapHeight,
        transform: `translate3d(${mapTranslateX}, ${mapTranslateY}, 0)`,
        backfaceVisibility: 'hidden',
        ...(!isCameraLocked && walkEase ? { transitionTimingFunction: walkEaseCss(walkEase) } : {}),
        ...(!isCameraLocked
          ? {
              transitionDuration: isDrowning
                ? `${DROWNING_RETURN_DELAY_MS}ms`
                : isSwimmingToSurface
                  ? (playerTransitionDuration || '1600ms')
                  : (
                      (Boolean(garden || walkEase) && playerTransitionDuration) ||
                      (isAnimatingLoot && playerTransitionDuration && (useIsotropic || Boolean(seaView?.syncViewportDurationToHero)))
                    )
                    ? playerTransitionDuration
                    : isHeavyUnderwater
                      ? '1100ms'
                      : '500ms'
            }
          : {})
      }}
    >
      <Background geometry={puzzle?.geometry} isTransformed={isTransformed} />

      {level.WaterOverlayComponent && <level.WaterOverlayComponent isTransformed={isTransformed} />}
      {Boolean(garden) && !isLevelEditor && ninjaGardenProps && (
        <NinjaGardenOverlay {...ninjaGardenProps} />
      )}

      <FogOverlay 
        level={level} 
        unlockedZones={unlockedZones} 
        isTransformed={isTransformed} 
      />

      <DebugRays 
        debugMode={debugMode}
        level={level}
        polyPoints={polyPoints}
        displayPlayerPos={displayPlayerPos}
        debugSegments={debugSegments}
        worldWidth={caveVisibilityWorldWidth}
        worldHeight={caveVisibilityWorldHeight}
        yScale={yScale}
      />

      {!isLevelEditor && hasCaveDarkness && (
        <CaveDarkness
          heroPos={displayPlayerPos}
          heroGlideMs={playerTransition === 'transition-none' ? 0 : (parseFloat(playerTransitionDuration ?? '') || 0)}
          heroGlideEase={walkEase}
          segments={obstacleSegments}
          extraLightPolygons={shownExtraLightPolygons}
          exploredPolygons={exploredPolygons}
          boulders={lightBlockingBoulders}
          darknessMode={caveDarknessMode}
          worldWidth={worldWidth}
          worldHeight={worldHeight}
          yScale={yScale}
          bottomExtensionUnits={levelRules.cave?.visibilityBottomExtension ?? 0}
          lighting={effectiveCaveLighting}
        />
      )}

      {!isLevelEditor && isRadialDark && !hasCaveDarkness && (
        <CaveVisibility
          heroPos={displayPlayerPos}
          polygon={polyPoints}
          extraLightPolygons={shownExtraLightPolygons}
          exploredPolygons={exploredPolygons}
          darknessMode={caveDarknessMode}
          gameTime={gameTime}
          screens={activeScreens}
          worldWidth={caveVisibilityWorldWidth}
          worldHeight={caveVisibilityWorldHeight}
          yScale={yScale}
          bottomExtensionUnits={levelRules.cave?.visibilityBottomExtension ?? 0}
          lighting={effectiveCaveLighting}
          hullDarknessPolygon={hullDarknessPolygon}
          alwaysLitPolygons={shipwreckV2AlwaysLitPolygons}
        />
      )}

      {!isLevelEditor && level.mechanics.isCaveType && puzzle?.geometry?.braziers?.map((brazier) => (
        <CaveBrazierProp
          key={brazier.id}
          brazier={brazier}
          isLit={litBraziers.includes(brazier.id)}
          isVisible={!visibleBraziersSet || visibleBraziersSet.has(brazier.id)}
          leftPct={toCssX(brazier.x)}
          topPct={toCssY(brazier.y)}
          onClick={(b, ev) => onLightBrazier && onLightBrazier(b, ev)}
        />
      ))}

      <ClickIndicator indicator={!isLevelEditor ? clickIndicator : null} toCssX={toCssX} toCssY={toCssY} />

      <HeroBubbleBursts bursts={heroBubbleBursts} toCssX={toCssX} toCssY={toCssY} />
      <WaterSplashBursts splashes={waterSplashes} toCssX={toCssX} toCssY={toCssY} />

      {(puzzle?.geometry?.sceneryNodes || level.sceneryNodes)?.map((sc, i) => {
        const sDist = level.mechanics.darknessType === 'radial' ? Math.sqrt(Math.pow(sc.x - displayPlayerPos.x, 2) + Math.pow(sc.y - displayPlayerPos.y, 2)) : 100;
        const sZ = sDist < 28 ? 99 : (sc.z || 25);
        return (
          <div
            key={`sc-${i}`}
            className={`absolute transform -translate-x-1/2 -translate-y-1/2 ${sc.s || ''} pointer-events-none`}
            style={{ left: `${sc.x}%`, top: `${sc.y}%`, zIndex: sZ }}
          >
            {sc.signKind ? (
              <SignpostSVG kind={sc.signKind} />
            ) : sc.spriteSrc ? (
              <img
                src={sc.spriteSrc}
                alt={sc.label || ''}
                className={`${sc.sizeClass || 'w-16 h-16'} object-contain drop-shadow-lg ${sc.flipX ? '-scale-x-100' : ''}`}
                draggable={false}
              />
            ) : sc.e}
          </div>
        );
      })}

      {sea?.fishSchools === 'reef' && !isLevelEditor && reefKelpHabitats.map((habitat) => {
        const fishItem = level.items.find(i => i.id === habitat.fishType);
        const fishEmoji = fishItem?.emoji || '🐟';
        return (
          <div
            key={habitat.id}
            data-testid={`kelp-habitat-${habitat.id}`}
            onClick={(e) => onFlushKelp && onFlushKelp(habitat, e)}
            className="absolute transform -translate-x-1/2 -translate-y-1/2 z-[42] cursor-pointer hover:scale-110 transition-transform"
            style={{ left: `${habitat.x}%`, top: `${habitat.y}%` }}
            title={fishItem?.name || fishEmoji}
          >
            <InteractiveKelpSVG
              variant="habitat"
              fishId={habitat.fishType}
              fishEmoji={fishEmoji}
              fishSpriteSrc={fishItem?.spriteSrc}
              isRustling={rustlingKelpId === habitat.id}
            />
          </div>
        );
      })}

      {level.mechanics.hasFish && envItemState === 'active' && (
        <div
          className="absolute cursor-pointer text-3xl animate-fish-swim hover:scale-125 transition-transform"
          style={{
            zIndex: 25,
            '--fish-y': puzzle?.geometry?.homeVillageLayout
              ? `${Number(((puzzle.geometry.homeVillageLayout.riverCenterS / puzzle.geometry.homeVillageLayout.screens) * 100).toFixed(2))}%`
              : (levelRules.defaultRiverFishY ?? '50%')
          } as React.CSSProperties}
          onClick={handleCatchRiverFish}
        >
          <SpriteIcon id="fish" emoji="🐟" />
        </div>
      )}
      {level.mechanics.hasFish && envItemState === 'caught' && (
        <div className="absolute flex flex-col items-center animate-loot-fly pointer-events-none drop-shadow-xl" style={{ left: `${envItemCaughtPos.x}%`, top: `${envItemCaughtPos.y}%`, zIndex: 90 }}>
          <span className="text-3xl"><SpriteIcon id="fish" emoji="🐟" /></span>
        </div>
      )}

      {schoolsOfFish.map(f => (
        <SchoolFishSprite
          key={`${f.id}-${f.spookCount || 0}`}
          fish={f}
          level={level}
          heroPos={displayPlayerPos}
          isTransformed={isTransformed}
          showFishGrabHint={showFishGrabHint}
          emoji={level.items.find(i => i.id === f.type)?.emoji || '🐟'}
          toCssX={toCssX}
          toCssY={toCssY}
          useIsotropic={useIsotropic}
          onClick={handleCatchSchoolFish}
        />
      ))}

      {roamingBoats.map(b => {
        const lane: 'far' | 'near' = b.lane || (b.isRight ? 'near' : 'far');
        const laneTop = lane === 'far' ? '10.8%' : '13.6%';
        const laneZ = lane === 'far' ? 104 : 122;
        const laneScaleClass = lane === 'far' ? 'scale-[0.78]' : 'scale-[0.96]';
        const reqItemDef = level.items.find(i => i.id === (b.reqItem || 'fish'));
        const offeredItemDef = level.items.find(i => i.id === b.offeredItem);
        return (
          <div
            key={b.id}
            data-testid={`roaming-boat-${lane}`}
            onClick={(e) => handleBoatTrade(e, b)}
            className={`absolute cursor-pointer ${b.isRight ? 'animate-boat-glide-right' : 'animate-boat-glide-left'}`}
            style={{ top: laneTop, left: '0%', zIndex: laneZ, animationDelay: `-${b.ageMs ?? 0}ms` }}
          >
            <div className="relative -translate-x-1/2 flex flex-col items-center hover:scale-110 transition-transform">
              <div className={`relative flex flex-col items-center ${laneScaleClass}`}>
                <div className={b.isRight ? 'scale-x-[-1]' : ''}>
                  <BoatSVG />
                </div>
                <div className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1 -z-10 pointer-events-none">
                  <BoatWakeEffect isRight={b.isRight} lane={lane} />
                </div>
              </div>

              <div className="absolute -top-9 left-1/2 -translate-x-1/2 bg-white/95 border-2 border-amber-600 rounded-full px-2.5 py-1 flex items-center gap-1 shadow-lg drop-shadow-xl animate-bounce whitespace-nowrap z-20">
                <span className="text-lg sm:text-xl flex items-center">
                  <SpriteIcon
                    id={reqItemDef?.spriteId || b.reqItem || 'fish'}
                    spriteSrc={reqItemDef?.spriteSrc}
                    emoji={reqItemDef?.emoji || '🐟'}
                  />
                </span>
                <span className="text-xs font-black text-stone-700">➔</span>
                <span className="text-lg sm:text-xl flex items-center">
                  <SpriteIcon
                    id={offeredItemDef?.spriteId || b.offeredItem}
                    spriteSrc={offeredItemDef?.spriteSrc}
                    emoji={offeredItemDef?.emoji}
                  />
                </span>
              </div>
              {alertEntityId === b.id && (
                <div className="absolute inset-0 flex items-center justify-center text-4xl drop-shadow-xl animate-troll-mad z-30">
                  {alertReason === 'inventory_full' ? '🎒' : '🚫'}
                </div>
              )}
            </div>
          </div>
        );
      })}

      {!isLevelEditor && campItems.map(item => {
        if (isCampChestItem(level.id, item)) return null;
        const itemData = level.items.find(i => i.id === item.id);
        if (!itemData) return null;
        const isAlerting = alertEntityId === item.uid;
        const isUnderwaterFloating = isCampItemFloating(level, item, effectiveCampPos);
        const isUnderwaterSunken = Boolean(sea?.canDropItems && item.isSunken);
        const isHiddenInDark = Boolean(visibleCampItemsSet && !visibleCampItemsSet.has(String(item.uid)));
        return (
          <div key={item.uid} onClick={(e) => handleCampItemClick(e, item)} className={`absolute transform -translate-x-1/2 -translate-y-1/2 z-[120] transition-transform ${isHiddenInDark ? 'opacity-0 pointer-events-none' : 'cursor-pointer hover:scale-125'} ${isAlerting ? 'animate-troll-mad' : ''}`} style={{ left: `${toCssX(item.x)}%`, top: `${toCssY(item.y)}%` }}>
            {isUnderwaterFloating ? (
              <div
                data-testid={`floating-item-${item.id}`}
                className="animate-bob bg-sky-950/60 border border-cyan-300/70 rounded-full w-11 h-11 flex items-center justify-center shadow-[0_0_12px_rgba(34,211,238,0.55)] text-2xl"
              >
                {isAlerting ? (alertReason === 'inventory_full' ? '🎒' : '🚫') : (
                  <SpriteIcon id={itemData.spriteId || itemData.id} spriteSrc={itemData.spriteSrc} emoji={itemData.emoji} />
                )}
              </div>
            ) : isUnderwaterSunken ? (
              <div
                data-testid={`sunken-item-${item.id}`}
                className="relative flex flex-col items-center justify-center"
              >
                <div className="bg-slate-900/85 border border-slate-500/70 rounded-full w-10 h-10 flex items-center justify-center shadow-[0_4px_10px_rgba(0,0,0,0.85)] text-2xl rotate-[-10deg]">
                  {isAlerting ? (alertReason === 'inventory_full' ? '🎒' : '🚫') : (
                    <SpriteIcon id={itemData.spriteId || itemData.id} spriteSrc={itemData.spriteSrc} emoji={itemData.emoji} />
                  )}
                </div>
                <div className="w-8 h-1.5 rounded-full bg-slate-950/85 blur-[1px] -mt-1 pointer-events-none" />
              </div>
            ) : (
              <div
                data-testid={`ground-item-${item.id}`}
                className={level.mechanics.isCaveType
                  ? 'bg-stone-950/75 border border-amber-400/50 rounded-full w-9 h-9 flex items-center justify-center shadow-[0_3px_10px_rgba(0,0,0,0.85)] text-2xl'
                  : 'text-3xl drop-shadow-md flex items-center justify-center'}
              >
                {isAlerting ? (alertReason === 'inventory_full' ? '🎒' : '🚫') : (
                  <SpriteIcon id={itemData.spriteId || itemData.id} spriteSrc={itemData.spriteSrc} emoji={itemData.emoji} />
                )}
              </div>
            )}
          </div>
        );
      })}

      {!isLevelEditor && (
        <div 
          onClick={handleCampClick} 
          className={`absolute transform -translate-x-1/2 -translate-y-1/2 transition-all ${(selectedItemTypes.length > 0 || level.mechanics.hasAir || (chestConfig.enabled && Boolean(onOpenCampChest))) ? `cursor-pointer hover:scale-110 pointer-events-auto ${campDrawsOwnHalo ? '' : CAMP_HALO}` : 'pointer-events-none'}`} 
          style={{
            left: `${toCssX(effectiveCampPos.x)}%`,
            top: `${toCssY(effectiveCampPos.y)}%`,
            zIndex: sea?.hasSurface
              ? 115
              : sea?.hull
                ? 112
                : (Math.hypot(effectiveCampPos.x - displayPlayerPos.x, effectiveCampPos.y - displayPlayerPos.y) < 28)
                  ? 110
                  : 30
          }}
        >
          <div className="relative">
            {level.CampIcon ? <level.CampIcon /> : <div className="text-6xl drop-shadow-lg scale-x-[-1] animate-flicker">🔥</div>}
            {chestConfig.enabled && onOpenCampChest && (
              <button
                type="button"
                data-testid="camp-chest-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenCampChest(e);
                }}
                className={`${campDrawsOwnHalo ? CAMP_HALO : ''} -right-3 -bottom-1 absolute z-[125] border-2 rounded-xl px-1.5 py-0.5 shadow-lg flex items-center gap-1 text-xs font-black cursor-pointer pointer-events-auto ${chestTheme.triggerButtonClass}`}
                title={chestTitle}
              >
                <span>{chestConfig.icon}</span>
                {campChestCount > 0 && (
                  <span data-testid="camp-chest-count" className={`rounded-full px-1 text-[10px] leading-tight ${chestTheme.triggerBadgeClass}`}>
                    {campChestCount}
                  </span>
                )}
              </button>
            )}
            {selectedItemTypes.length > 0 && (
              <div className={`${campDrawsOwnHalo ? CAMP_HALO : ''} absolute -top-8 left-1/2 transform -translate-x-1/2 bg-white text-stone-900 text-xs font-black px-2 py-1 rounded-xl shadow-xl animate-bounce whitespace-nowrap border-2 border-stone-800 pointer-events-auto`}>
                {dict.dropItem || '⬇️ Drop Item'}
              </div>
            )}
          </div>
        </div>
      )}

      {!isLevelEditor && flyingItem && (
        <div data-testid="flying-loot-item" className="absolute animate-loot-fly drop-shadow-2xl text-6xl pointer-events-none" style={{ left: `${toCssX(flyingItem.x)}%`, top: `${toCssY(flyingItem.y)}%`, zIndex: flyingItem.zIndex || 90 }}>
          <SpriteIcon id={flyingItem.itemId} spriteSrc={flyingItem.spriteSrc} emoji={flyingItem.emoji} />
        </div>
      )}

      {!isLevelEditor && massFlyingTreasures.map((item, idx) => (
        <div
          key={`mass-treas-${item.burstId ?? 0}-${idx}`}
          data-testid="flying-loot-item"
          className="absolute animate-loot-fly drop-shadow-2xl text-6xl pointer-events-none"
          style={{
            left: item.offsetX ? `calc(${toCssX(item.x)}% + ${item.offsetX}px)` : `${toCssX(item.x)}%`,
            top: item.offsetY ? `calc(${toCssY(item.y)}% + ${item.offsetY}px)` : `${toCssY(item.y)}%`,
            zIndex: item.zIndex || 110,
            animationDelay: `${item.delay || 0}ms`
          }}
        >
          <SpriteIcon id={item.itemId} spriteSrc={item.spriteSrc} emoji={item.emoji} />
        </div>
      ))}

      {Boolean(sea?.strongroom) && !isLevelEditor && puzzle && (() => {
        const chestPos = puzzle.geometry?.chestPos || SHIPWRECK_V2_CHEST_POS;
        const spiritDefeated = defeated.includes('marooned_spirit');
        const chestOpen = shipwreckChestClicks >= 3;
        return (
          <div
            data-testid="shipwreck-v2-strongroom-chest"
            data-chest-clicks={String(shipwreckChestClicks)}
            data-chest-guarded={spiritDefeated ? 'false' : 'true'}
            onClick={(e) => onStrongroomChestClick && onStrongroomChestClick(e)}
            style={{
              left: `${toCssX(chestPos.x)}%`,
              top: `${toCssY(chestPos.y)}%`,
              zIndex: 102
            }}
            className={`absolute transform -translate-x-1/2 -translate-y-1/2 transition-transform ${
              chestOpen
                ? 'pointer-events-none scale-105'
                : spiritDefeated
                  ? 'cursor-pointer hover:scale-110'
                  : 'cursor-pointer'
            }`}
          >
            <CaptainsTreasureSVG
              isDefeated={chestOpen}
              isTransformed={isTransformed}
              isGuarded={!spiritDefeated}
              isShaking={isChestShaking}
              unlockClicks={shipwreckChestClicks}
              sizeClassName="w-[14cqw] h-[12cqw]"
              tiltDeg={22}
            />
            {spiritDefeated && !chestOpen && shipwreckChestClicks > 0 && (
              <div
                data-testid="shipwreck-chest-progress"
                className="absolute -top-3 left-1/2 -translate-x-1/2 bg-amber-950/90 border border-amber-300 text-amber-200 text-[2cqw] font-black px-1.5 py-0.2 rounded-full shadow-md whitespace-nowrap pointer-events-none"
              >
                🔓 {shipwreckChestClicks}/3
              </div>
            )}
          </div>
        );
      })()}

      {!isLevelEditor && puzzle?.puzzleEntities.map(ent => (
        (isAbsent?.(ent) || (Boolean(sea?.goalWitchCameo) && witchCameoActive && ent.id === 'sea_witch')) ? null : (
        <GameEntity 
          key={ent.id}
          ent={ent}
          puzzle={puzzle}
          level={level}
          defeated={defeated}
          alertEntityId={alertEntityId}
          alertReason={alertReason}
          selectedEntityId={selectedEntityId}
          animatingEntities={animatingEntities}
          buriedEntities={buriedEntities}
          inkFogEntities={inkFogEntities}
          unlockedZones={unlockedZones}
          isLit={Boolean(visibleEntitiesSet?.has(ent.id))}
          wallSegments={wallSegments}
          // In the caves only lit rocks are shaded by where the hero stands; the rest need not follow every step.
          displayPlayerPos={
            !hasCaveDarkness || ((ent.isGatekeeper || ent.isExtraRock) && visibleEntitiesSet?.has(ent.id))
              ? displayPlayerPos
              : null
          }
          breakingRockIds={breakingRockIds}
          crackingRockIds={crackingRockIds}
          breakingRockSegment={breakingRockSegment}
          selectedRockSegment={selectedRockSegment}
          openingCrateIds={openingCrateIds}
          bridgingChasmIds={bridgingChasmIds}
          inventory={inventory}
          wildLightSources={wildLightSources}
          isTransformed={isTransformed}
          hasUnlockedMerman={hasUnlockedMerman}
          hasDeepTreasure={hasDeepTreasure}
          isMagicAnimating={isMagicAnimating}
          getCustomEntityMovement={getCustomEntityMovement}
          handleInteract={handleInteract}
          dict={dict}
          toCssX={toCssX}
          toCssY={toCssY}
          yScale={yScale}
          ninjaFoundIds={ninjaGardenLightState.foundIds}
          ninjaIlluminatedIds={ninjaGardenLightState.illuminatedIds}
          ninjaDirectLit={Boolean(ninjaGardenLightState.directLitIds?.has(ent.id))}
          ninjaNearHero={Boolean(ninjaGardenLightState.nearHeroIds?.has(ent.id))}
          ninjaReflectionState={ninjaGardenLightState.reflections[ent.id] || null}
          ninjaAdaptRatio={ninjaGardenLightState.adaptRatio}
          ninjaPortalPlaced={ninjaPortalPlaced}
          ninjaPortalOrientations={ninjaPortalOrientations}
          ninjaLitBraziers={ninjaGardenProps?.litBraziers || NO_BRAZIERS}
          ninjaHidePortalMatch={ninjaGardenProps?.settings?.presetId === 'expert'}
          inspectedPortalSection={inspectedPortalSection}
          portalSputterIndices={portalSputterIndices}
          hasSelectedItem={selectedItemTypes.length > 0}
          stockLeft={stockLeftOf?.(ent) ?? null}
          dislikedItem={dislikedItemOf?.(ent) ?? null}
          riverRaftBuildStage={ent.id === 'raft_dock' ? riverRaftCutsceneStage : 'idle'}
          ninjaMysticalAwakening={Boolean(
            ninjaGardenProps?.portalCutsceneStage === 'illuminating' ||
            ninjaGardenProps?.portalCutsceneStage === 'sucking' ||
            ninjaGardenProps?.portalCutsceneStage === 'flash'
          )}
          // Only the garden has a portal; these change on every step and would redraw every entity elsewhere.
          onPortalSectionClick={garden ? onPortalSectionClick : undefined}
          onPortalSectionRotate={garden ? onPortalSectionRotate : undefined}
          onPortalSectionRemove={garden ? onPortalSectionRemove : undefined}
          onPortalCloseInspect={garden ? onPortalCloseInspect : undefined}
        />
        )
      ))}

      {(riverRaftCutsceneStage === 'sailing' || waterfallRaftSailing) && (
        <div
          data-testid="sailing-raft-wrapper"
          className={`absolute pointer-events-none transition-[left,top,transform,opacity] ${playerTransition}`}
          style={{
            left: `${toCssX(playerVisualX)}%`,
            top: `${toCssY(playerVisualY)}%`,
            transform: 'translate(-50%, -24%)',
            zIndex: Math.max(10, playerZ - 1),
            transitionDuration: playerTransitionDuration || '800ms'
          }}
        >
          <SailingRaftSVG />
        </div>
      )}

      <Hero 
        playerVisualX={playerVisualX}
        playerVisualY={playerVisualY}
        playerVisualXPct={toCssX(playerVisualX)}
        playerVisualYPct={toCssY(playerVisualY)}
        playerRotation={playerRotation}
        playerScale={playerScale}
        playerFilter={playerFilter}
        playerZ={playerZ}
        playerTransition={playerTransition}
        playerTransitionDuration={playerTransitionDuration}
        playerTransitionEasing={walkEase ? walkEaseCss(walkEase) : undefined}
        isTransformed={isTransformed}
        isSubmerged={isSubmerged}
        isDrowning={isDrowning}
        isInventoryFullAlert={isInventoryFullAlert}
        heroFace={heroFace}
        level={level}
        isAnimatingLoot={isAnimatingLoot}
        isHeavy={isHeavyUnderwater}
        lanternfishLightCount={lanternfishLightCount}
        fishReachCue={fishReachCue}
        isPortalSucking={isPortalSucking}
      />

      {Boolean(garden) && !isLevelEditor && inspectedPortalSection !== null && (() => {
        const zenCairnEnt = puzzle?.puzzleEntities.find(e => e.id === 'zen_cairn' || isSectionedPortal(e));
        if (!zenCairnEnt) return null;
        const sections = zenCairnEnt.portalSections || [];
        const isCairnComplete =
          defeated.includes(zenCairnEnt.id) ||
          (sections.length > 0 && getCompletedPortalSectionIndices(zenCairnEnt, defeated).length >= sections.length);
        if (isCairnComplete) return null;
        return (
          <div
            data-testid="zen-cairn-inspect-overlay"
            className="absolute w-[20cqw] h-[20cqw] pointer-events-none flex items-center justify-center"
            style={{
              left: `${toCssX(zenCairnEnt.x)}%`,
              top: `${toCssY(zenCairnEnt.y)}%`,
              transform: 'translate(-50%, -50%)',
              zIndex: 250
            }}
          >
            <ZenCairnInspectPopover
              portalSections={sections}
              placedItems={ninjaPortalPlaced}
              placedOrientations={ninjaPortalOrientations}
              litBraziers={ninjaGardenProps?.litBraziers || []}
              hideIndividualMatch={ninjaGardenProps?.settings?.presetId === 'expert'}
              inspectedSectionIndex={inspectedPortalSection}
              isComplete={isCairnComplete}
              onRotateSection={(sectionIdx, e) => onPortalSectionRotate?.(zenCairnEnt, sectionIdx, e)}
              onRemoveSection={(sectionIdx, e) => onPortalSectionRemove?.(zenCairnEnt, sectionIdx, e)}
              onCloseInspect={onPortalCloseInspect}
            />
          </div>
        );
      })()}

      {!isLevelEditor && transformCinematic?.stage === 'beam' && (() => {
        const sx = `${toCssX(transformCinematic.fromX)}%`;
        const sy = `${toCssY(transformCinematic.fromY)}%`;
        const ex = `${toCssX(transformCinematic.heroX)}%`;
        const ey = `${toCssY(transformCinematic.heroY)}%`;
        const boltColor = transformCinematic.toMerman ? '#c084fc' : '#38bdf8';
        return (
          <div
            data-testid="witch-spell-beam"
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none z-[185]"
          >
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full">
              <defs>
                <linearGradient id="witchBeamGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={boltColor} stopOpacity="0.95" />
                  <stop offset="50%" stopColor="#67e8f9" stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#fef08a" stopOpacity="1" />
                </linearGradient>
              </defs>
              <line
                x1={toCssX(transformCinematic.fromX)}
                y1={toCssY(transformCinematic.fromY)}
                x2={toCssX(transformCinematic.heroX)}
                y2={toCssY(transformCinematic.heroY)}
                stroke="url(#witchBeamGrad)"
                strokeWidth="0.9"
                strokeLinecap="round"
                pathLength={100}
                className="animate-spell-beam"
              />
            </svg>
            <div
              className="absolute w-7 h-7 rounded-full flex items-center justify-center animate-spell-bolt"
              style={{
                '--sx': sx,
                '--sy': sy,
                '--ex': ex,
                '--ey': ey,
                background: `radial-gradient(circle, #ffffff 0%, ${boltColor} 55%, transparent 100%)`,
                boxShadow: `0 0 18px 6px ${boltColor}`
              } as React.CSSProperties}
            >
              <span className="text-lg leading-none select-none">🔮</span>
            </div>
          </div>
        );
      })()}

      {!isLevelEditor && transformCinematic?.stage === 'burst' && (
        <div
          data-testid="hero-transform-burst"
          aria-hidden="true"
          className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none z-[190] w-28 h-28 flex items-center justify-center"
          style={{
            left: `${toCssX(transformCinematic.heroX)}%`,
            top: `${toCssY(transformCinematic.heroY)}%`
          }}
        >
          <div
            className="absolute left-1/2 top-1/2 w-24 h-24 rounded-full animate-hero-burst-ring"
            style={{
              background: transformCinematic.toMerman
                ? 'radial-gradient(circle, rgba(192,132,252,0.55) 0%, rgba(34,211,238,0.4) 55%, transparent 75%)'
                : 'radial-gradient(circle, rgba(250,204,21,0.55) 0%, rgba(56,189,248,0.4) 55%, transparent 75%)',
              border: '2px solid rgba(255,255,255,0.65)'
            }}
          />
          {HERO_TRANSFORM_PARTICLES.map((p, idx) => (
            <span
              key={idx}
              className="absolute left-1/2 top-1/2 text-2xl animate-magic-particle select-none"
              style={{
                '--dx': `${p.dx}px`,
                '--dy': `${p.dy}px`,
                '--rot': `${p.rot}deg`,
                animationDelay: `${p.delay}s`
              } as React.CSSProperties}
            >
              {p.icon}
            </span>
          ))}
        </div>
      )}

      {!isLevelEditor && Boolean(sea?.hasSurface) && (() => {
        const murkRx = lanternfishLightCount <= 0 ? 28 : lanternfishLightCount === 1 ? 50 : lanternfishLightCount === 2 ? 70 : 90;
        const murkRy = Math.round(murkRx * 0.28);
        const relY = ((displayPlayerPos.y - 48) / 52) * 100;
        const verticalMask = 'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.16) 28%, rgba(0,0,0,0.62) 60%, black 92%)';
        return (
          <div
            data-testid="abyssal-murk-veil"
            aria-hidden="true"
            className="absolute left-0 right-0 bottom-0 pointer-events-none z-[95] transition-all duration-300"
            style={{
              top: '48%',
              maskImage: verticalMask,
              WebkitMaskImage: verticalMask,
              background: `radial-gradient(ellipse ${murkRx}% ${murkRy}% at ${toCssX(displayPlayerPos.x)}% ${relY}%, rgba(5,28,44,0) 0%, rgba(5,28,44,0.42) 55%, rgba(4,18,34,0.70) 100%)`
            }}
          />
        );
      })()}

      {!isLevelEditor && Boolean(sea?.goalWitchCameo) && witchCameoActive && (
        <div
          data-testid="witch-cameo-ending"
          data-cameo-phase={witchCameoPhase}
          className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none z-[170] flex flex-col items-center"
          style={{ left: `${toCssX(56)}%`, top: `${toCssY(88)}%` }}
        >
          <div className="animate-witch-descend">
            <SeaWitchSVG
              variant="underwater"
              isTransformed={false}
              isCastingMagic={witchCameoPhase === 'casting'}
            />
          </div>
        </div>
      )}

      {level.ForegroundOverlayComponent && !isLevelEditor && (
        <level.ForegroundOverlayComponent
          unlockedZones={unlockedZones}
          puzzle={puzzle}
          handleInteract={handleInteract}
        />
      )}

      {showTrophy && (
        <div className="absolute -right-8 top-0 text-4xl animate-bounce drop-shadow-[0_0_15px_rgba(251,191,36,0.8)]" style={{ animationDelay: '0.2s' }}>
          🏆
        </div>
      )}
    </div>
  );
}

export default WorldViewport;
