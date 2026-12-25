import { useCallback, useEffect, type Dispatch, type MouseEvent, type MutableRefObject, type RefObject, type SetStateAction } from 'react';
import {
  ACTION_ANIM_MS,
  AIR_REFILL_INTERVAL_MS,
  ALERT_DURATION_MS,
  DROWNING_RETURN_DELAY_MS
} from '../../constants.ts';
import { findEngineEvent, hasEngineEvent } from '../../engine/index.ts';
import type { Action, GameState, HeroPos, SeaConfig, SeaHullConfig, SeaViewConfig, StepResult } from '../../engine/index.ts';
import { drowningReturnPos } from '../../levels/sea_shared/air.ts';
import { SEA_PRESETS } from '../../levels/sea_shared/presets.ts';
import { strongroomChestPos } from '../../levels/sea_shared/rules.ts';
import { boatXAt, findBoat } from '../../levels/sea_shared/time.ts';
import type { ReefKelpHabitat } from '../../levels/underwater/data.ts';
import {
  getDirectGrabRadius,
  getDivingMoveDurationMs,
  getSchoolFishPosition,
  getSurfaceSwimDurationMs,
  isDivingLevel,
  isHeavyDivingLoad,
  isHeroSubmerged,
  isSchoolFishFacingRight
} from '../../logic/underwater.ts';
import type {
  ClickIndicatorState,
  FishReachCueState,
  FlyingItemState,
  LevelDefinition,
  PathHistoryPoint,
  Point2D,
  PuzzleData,
  RoamingBoatState,
  SchoolFishState,
  Waypoint
} from '../../types/index.ts';

export interface UseSeaActionsParams {
  level: LevelDefinition;
  puzzle: PuzzleData | null;
  sea: SeaConfig | null | undefined;
  seaHull: SeaHullConfig | null | undefined;
  seaView: SeaViewConfig | null | undefined;
  maxAir: number;
  fishingMode: string;
  targetSteps: number;
  useIsotropic: boolean;
  worldWidth: number;
  worldHeight: number;
  effectiveCampPos: Point2D & { depth?: number };
  pathHistory: PathHistoryPoint[];
  envItemState: string;
  isVictorious: boolean;
  isDemonstrating: boolean;
  isAnimatingLoot: boolean;
  isCutsceneActive: boolean;
  isRefillingAir: boolean;
  alertEntityId: string | number | null;
  outOfAirModal: { items: string[]; dropPos: Point2D; lostAtSea?: boolean } | null;
  fishingCatch: { fish: SchoolFishState; wasFullBeforeMove: boolean; targetPos: Point2D } | null;
  mapRef: RefObject<HTMLDivElement | null>;
  innerMapRef: RefObject<HTMLDivElement | null>;
  drowningRafRef: MutableRefObject<number>;
  stateRefs: MutableRefObject<{ pathHistory: PathHistoryPoint[] }>;
  isTransformedRef: MutableRefObject<boolean>;
  inventoryRef: { readonly current: string[] };
  getEngineState: () => GameState | null;
  prepare: (action: Action) => StepResult | null;
  commit: (result: StepResult, action: Action, player?: (result: StepResult) => void, options?: { undo?: boolean }) => unknown;
  present: () => void;
  dispatch: (action: Action, player?: () => void, options?: { undo?: boolean; from?: HeroPos }) => StepResult | null;
  scheduleTimeout: (fn: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
  clearAlertIfStill: (id: string | number | null) => void;
  triggerInventoryFullAlert: (targetId: string | number) => void;
  resetGameState: () => void;
  saveHistory: (pathHistoryOverride?: PathHistoryPoint[]) => void;
  navigateTo: (targetX: number, targetY: number, targetZone: number, targetDepth?: number, avoidBlockers?: boolean) => Waypoint[];
  walkWaypointsStepByStep: (waypoints: readonly Waypoint[], startPos: Point2D, wasFullBeforeMove: boolean, onArriveSync?: () => void) => Promise<boolean>;
  triggerAirLossBubbles: (x: number, y: number, isHeavy?: boolean, countOverride?: number) => void;
  triggerWaterSplash: (x: number, y: number, intensity?: 'normal' | 'bounce') => void;
  maybeTriggerWaterSplash: (fromPos: Point2D | null | undefined, toPos: Point2D | null | undefined) => void;
  settleAir: () => void;
  sendDolphinUp: () => void;
  launchStrongroomChestFinale: (chestPos: Point2D, onComplete?: () => void) => void;
  setClickIndicator: Dispatch<SetStateAction<ClickIndicatorState | null>>;
  setOutOfAirModal: Dispatch<SetStateAction<{ items: string[]; dropPos: Point2D; lostAtSea?: boolean } | null>>;
  setSelectedItemTypes: Dispatch<SetStateAction<string[]>>;
  setSelectedEntityId: Dispatch<SetStateAction<string | null>>;
  setSelectedRockSegment: Dispatch<SetStateAction<{ entityId: string; segmentIndex: number } | null>>;
  setAttachedEntityId: Dispatch<SetStateAction<string | null>>;
  setIsAnimatingLoot: Dispatch<SetStateAction<boolean>>;
  setDrowningFloatPos: Dispatch<SetStateAction<Point2D | null>>;
  setPathHistory: Dispatch<SetStateAction<PathHistoryPoint[]>>;
  setAlertEntityId: Dispatch<SetStateAction<string | number | null>>;
  setIsRefillingAir: Dispatch<SetStateAction<boolean>>;
  setFishingCatch: Dispatch<SetStateAction<{ fish: SchoolFishState; wasFullBeforeMove: boolean; targetPos: Point2D } | null>>;
  setRustlingKelpId: Dispatch<SetStateAction<string | null>>;
  setAir: Dispatch<SetStateAction<number>>;
  setEnvItemCaughtPos: Dispatch<SetStateAction<{ x: number; y: number }>>;
  setEnvItemState: Dispatch<SetStateAction<string>>;
  setMoveDurationMs: Dispatch<SetStateAction<number>>;
  setFishReachCue: Dispatch<SetStateAction<FishReachCueState | null>>;
  setFlyingItem: Dispatch<SetStateAction<FlyingItemState | null>>;
  setIsChestShaking: Dispatch<SetStateAction<boolean>>;
  setIsSwimmingToSurface: Dispatch<SetStateAction<boolean>>;
}

/**
 * Owns Sea & River interactive handlers: fish spook/catch, kelp flush, boat trade,
 * drowning confirmation, air-refill interval, air-pocket bounce, strongroom chest, and swim-to-surface.
 */
export function useSeaActions({
  level,
  puzzle,
  sea,
  seaHull,
  seaView,
  maxAir,
  fishingMode,
  targetSteps,
  useIsotropic,
  worldWidth,
  worldHeight,
  effectiveCampPos,
  pathHistory,
  envItemState,
  isVictorious,
  isDemonstrating,
  isAnimatingLoot,
  isCutsceneActive,
  isRefillingAir,
  alertEntityId,
  outOfAirModal,
  fishingCatch,
  mapRef,
  innerMapRef,
  drowningRafRef,
  stateRefs,
  isTransformedRef,
  inventoryRef,
  getEngineState,
  prepare,
  commit,
  present,
  dispatch,
  scheduleTimeout,
  clearAlertIfStill,
  triggerInventoryFullAlert,
  resetGameState,
  saveHistory,
  navigateTo,
  walkWaypointsStepByStep,
  triggerAirLossBubbles,
  triggerWaterSplash,
  maybeTriggerWaterSplash,
  settleAir,
  sendDolphinUp,
  launchStrongroomChestFinale,
  setClickIndicator,
  setOutOfAirModal,
  setSelectedItemTypes,
  setSelectedEntityId,
  setSelectedRockSegment,
  setAttachedEntityId,
  setIsAnimatingLoot,
  setDrowningFloatPos,
  setPathHistory,
  setAlertEntityId,
  setIsRefillingAir,
  setFishingCatch,
  setRustlingKelpId,
  setAir,
  setEnvItemCaughtPos,
  setEnvItemState,
  setMoveDurationMs,
  setFishReachCue,
  setFlyingItem,
  setIsChestShaking,
  setIsSwimmingToSurface
}: UseSeaActionsParams) {
  /** Puffs of bubbles where the step startled fish. */
  const showSpookedFish = useCallback((result: StepResult | null) => {
    for (const ev of result?.events ?? []) {
      if (ev.type !== 'LevelEvent' || ev.name !== 'fishSpooked') continue;
      const { fishId, x, y, fleesRight } = ev.data as { fishId: string; x: number; y: number; fleesRight: boolean };
      const id = `spook_${fishId}_${Date.now()}`;
      setClickIndicator({ x: x + (fleesRight ? -3 : 3), y, isValid: false, kind: 'fish_spook', flipX: fleesRight, id });
      scheduleTimeout(() => {
        setClickIndicator(prev => prev?.id === id ? null : prev);
      }, 650);
    }
  }, [scheduleTimeout, setClickIndicator]);

  const handleConfirmOutOfAir = useCallback((keepItemId: string | null) => {
    if (!outOfAirModal) return;
    if (outOfAirModal.lostAtSea) {
      setOutOfAirModal(null);
      resetGameState();
      return;
    }
    // The hero keeps one item; the rest float or sink around where air ran out (engine rule). Air is full again;
    // the gauge fills up once the hero has floated back.
    dispatch({ type: 'confirmOutOfAir', keep: keepItemId });
    setSelectedItemTypes([]);
    setOutOfAirModal(null);

    sendDolphinUp();
    setAttachedEntityId(null);
    setIsAnimatingLoot(true);

    const curPos = stateRefs.current.pathHistory[stateRefs.current.pathHistory.length - 1] || level.campPos;
    const startPos: Point2D = { x: curPos.x, y: curPos.y };
    // A wreck's drowned diver floats to the air pocket; elsewhere up to the camp (`sea_shared/air.ts`).
    const isShipwreck = Boolean(seaHull);
    const targetNode = drowningReturnPos(level, outOfAirModal.dropPos) || { ...level.campPos, zone: 1 };
    const precomputedReturnPath = isShipwreck
      ? navigateTo(targetNode.x, targetNode.y, targetNode.zone, 3, false)
      : [];
    const floatWaypoints: Point2D[] = [
      startPos,
      ...(precomputedReturnPath.length > 0 ? precomputedReturnPath : [targetNode])
    ];
    const segLengths = floatWaypoints.slice(1).map((pt, idx) =>
      Math.hypot(pt.x - floatWaypoints[idx].x, pt.y - floatWaypoints[idx].y)
    );
    const totalLen = segLengths.reduce((sum, d) => sum + d, 0);

    const startTime = performance.now();
    let lastRenderTime = 0;
    let lastBubbleStep = -1;
    let splashFired = false;

    if (drowningRafRef.current) {
      cancelAnimationFrame(drowningRafRef.current);
      drowningRafRef.current = 0;
    }
    setDrowningFloatPos(startPos);

    const stepAscent = () => {
      const now = performance.now();
      const elapsed = now - startTime;
      const progress = Math.min(1, Math.max(0, elapsed / DROWNING_RETURN_DELAY_MS));
      const ease = 0.5 - Math.cos(Math.PI * progress) / 2;

      const shouldCommitFrame = now - lastRenderTime >= 40 || progress >= 1;
      if (shouldCommitFrame) {
        lastRenderTime = now;
        let curX: number;
        let curY: number;
        if (isShipwreck && totalLen > 0) {
          let remaining = ease * totalLen;
          let segIdx = 0;
          while (segIdx < segLengths.length - 1 && remaining > segLengths[segIdx]) {
            remaining -= segLengths[segIdx];
            segIdx++;
          }
          const segD = Math.max(0.0001, segLengths[segIdx] || 1);
          const t = Math.min(1, Math.max(0, remaining / segD));
          const a = floatWaypoints[segIdx];
          const b = floatWaypoints[segIdx + 1] || a;
          curX = a.x + (b.x - a.x) * t;
          curY = a.y + (b.y - a.y) * t;
          if (!splashFired && seaHull?.isInAirPocket(curX, curY)) {
            splashFired = true;
            const [splashMinX, splashMaxX] = seaHull.airPocketSplashX;
            triggerWaterSplash(Math.max(splashMinX, Math.min(splashMaxX, curX)), seaHull.airPocketY, 'normal');
          }
        } else {
          const swayX = Math.sin(progress * Math.PI * 3.5) * 4.5 * Math.sin(progress * Math.PI);
          curX = Math.max(10, Math.min(90, startPos.x + (targetNode.x - startPos.x) * ease + swayX));
          curY = startPos.y + (targetNode.y - startPos.y) * ease;
          if (!splashFired && !isHeroSubmerged(level, { x: curX, y: curY })) {
            splashFired = true;
            maybeTriggerWaterSplash(startPos, { x: curX, y: curY });
          }
        }

        setDrowningFloatPos({ x: curX, y: curY });

        const bubbleStep = Math.floor(progress * 5);
        if (bubbleStep > lastBubbleStep && progress < 0.92) {
          lastBubbleStep = bubbleStep;
          triggerAirLossBubbles(curX, curY, true, 6);
        }
      }

      if (progress < 1) {
        drowningRafRef.current = requestAnimationFrame(stepAscent);
      } else {
        drowningRafRef.current = 0;
      }
    };

    if (typeof requestAnimationFrame === 'function') {
      drowningRafRef.current = requestAnimationFrame(stepAscent);
    }

    scheduleTimeout(() => {
      if (drowningRafRef.current) {
        cancelAnimationFrame(drowningRafRef.current);
        drowningRafRef.current = 0;
      }
      setDrowningFloatPos(null);
      const returnPath = isShipwreck
        ? precomputedReturnPath
        : navigateTo(targetNode.x, targetNode.y, targetNode.zone, 3, false);
      const nextCampPoint = returnPath.length > 0
        ? returnPath
        : [{ x: targetNode.x, y: targetNode.y, depth: 3, zone: targetNode.zone }];
      setPathHistory(prev => [...prev, ...nextCampPoint]);
      setIsAnimatingLoot(false);
      setAlertEntityId(null);
      setIsRefillingAir(true);
    }, DROWNING_RETURN_DELAY_MS);
  }, [
    outOfAirModal,
    resetGameState,
    dispatch,
    sendDolphinUp,
    stateRefs,
    level,
    seaHull,
    navigateTo,
    drowningRafRef,
    scheduleTimeout,
    triggerAirLossBubbles,
    triggerWaterSplash,
    maybeTriggerWaterSplash,
    setOutOfAirModal,
    setSelectedItemTypes,
    setAttachedEntityId,
    setIsAnimatingLoot,
    setDrowningFloatPos,
    setPathHistory,
    setAlertEntityId,
    setIsRefillingAir
  ]);

  const handleResolveFishingCatch = useCallback((caught: boolean) => {
    const active = fishingCatch;
    setFishingCatch(null);
    if (!active) {
      setIsAnimatingLoot(false);
      return;
    }

    // The undo step was taken when the hero swam out for the fish.
    dispatch(
      { type: 'catchFish', fishId: active.fish.id, reeledIn: caught, ...active.targetPos },
      undefined,
      { undo: false }
    );

    setIsAnimatingLoot(false);
    settleAir();
  }, [fishingCatch, settleAir, setFishingCatch, setIsAnimatingLoot, dispatch]);

  const handleFlushKelp = useCallback((habitat: ReefKelpHabitat, e: MouseEvent) => {
    e.stopPropagation();
    if (isVictorious || isDemonstrating || isAnimatingLoot || isRefillingAir || alertEntityId === 'out_of_air' || outOfAirModal || fishingCatch) {
      return;
    }
    // The fish that darts out (and how soon the bed can be shaken again) is the engine's.
    const flushed = dispatch({ type: 'flushKelp', habitatId: habitat.id });
    if (!flushed || flushed.rejected) return;

    setRustlingKelpId(habitat.id);
    scheduleTimeout(() => {
      setRustlingKelpId(prev => (prev === habitat.id ? null : prev));
    }, 600);
  }, [
    isVictorious,
    isDemonstrating,
    isAnimatingLoot,
    isRefillingAir,
    alertEntityId,
    outOfAirModal,
    fishingCatch,
    scheduleTimeout,
    dispatch,
    setRustlingKelpId
  ]);

  // The gauge filling up after a drowning (an animation: the engine's air is already full).
  useEffect(() => {
    if (!isRefillingAir) return;
    const timer = setInterval(() => {
      setAir(prev => {
        if (prev >= maxAir - 1) {
          clearInterval(timer);
          setIsRefillingAir(false);
          return maxAir;
        }
        return prev + 1;
      });
    }, AIR_REFILL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isRefillingAir, maxAir, setAir, setIsRefillingAir]);

  const handleCatchRiverFish = (e: MouseEvent) => {
    e.stopPropagation();
    if (outOfAirModal || alertEntityId === 'out_of_air') return;
    const catchAction = { type: 'catchFish', fishType: 'fish' };
    const result = prepare(catchAction);
    if (!result) return;
    if (result.rejected) {
      if (result.rejected.reason === 'inventory_full') triggerInventoryFullAlert(result.rejected.entityId ?? 'river_fish');
      return;
    }
    if (envItemState !== 'active' || isDemonstrating || isAnimatingLoot || isRefillingAir) return;
    const parentRect = e.currentTarget.parentElement?.getBoundingClientRect();
    if (!parentRect) return;
    // The commit takes the undo step; the fish lands in the backpack when its animation ends.
    commit(result, catchAction, () => {
      setEnvItemCaughtPos({ x: ((e.clientX - parentRect.left) / parentRect.width) * 100, y: ((e.clientY - parentRect.top) / parentRect.height) * 100 });
      setEnvItemState('caught');
      scheduleTimeout(() => {
        setEnvItemState('hidden');
        present();
      }, ACTION_ANIM_MS);
    });
  };

  const handleCatchSchoolFish = (e: MouseEvent, fishObj: SchoolFishState) => {
    e.stopPropagation();
    if (outOfAirModal || fishingCatch || alertEntityId === 'out_of_air') return;
    // Whether the fish is within reach (or startled by the hero's rush) is decided at the tap, by the engine.
    const chaseAction = { type: 'chaseFish', fishId: fishObj.id, ring: fishingMode === 'timing_ring' };
    const refusal = prepare(chaseAction)?.rejected;
    if (refusal?.reason === 'inventory_full') {
      triggerInventoryFullAlert('school_fish');
      return;
    }
    if (refusal || isDemonstrating || isAnimatingLoot || isRefillingAir) return;
    if (!mapRef.current) return;

    if (fishingMode === 'timing_ring') {
      const rect = (innerMapRef.current || mapRef.current).getBoundingClientRect();
      const wasFullBeforeMove = isHeavyDivingLoad(level, inventoryRef.current, isTransformedRef.current);
      const swimDuration = isDivingLevel(level)
        ? getDivingMoveDurationMs(level, 650, inventoryRef.current, isTransformedRef.current, wasFullBeforeMove)
        : 700;
      setMoveDurationMs(swimDuration);

      saveHistory(); setIsAnimatingLoot(true);
      dispatch(chaseAction, undefined, { undo: false });
      const currentZone = pathHistory[pathHistory.length - 1].zone || 1;
      const startPos = pathHistory[pathHistory.length - 1];
      triggerAirLossBubbles(startPos.x, startPos.y, wasFullBeforeMove);
      const rawTargetX = ((e.clientX - rect.left) / rect.width) * 100;
      const targetX = Math.max(10, Math.min(90, rawTargetX));
      const targetY = fishObj.y;
      maybeTriggerWaterSplash(startPos, { x: targetX, y: targetY });
      setPathHistory(prev => [...prev, { x: targetX, y: targetY, depth: fishObj.depth, zone: currentZone }]);
      scheduleTimeout(() => {
        setFishingCatch({
          fish: fishObj,
          wasFullBeforeMove,
          targetPos: { x: targetX, y: targetY }
        });
      }, swimDuration);
      return;
    }

    // Spatial Chase Mode ('chase'):
    // Clicking a distant fish startles it into a guaranteed miss; swim ahead into its path and grab it up close!
    const clickRefEl = innerMapRef.current || mapRef.current;
    const rect = clickRefEl.getBoundingClientRect();
    const wasFullBeforeMove = isHeavyDivingLoad(level, inventoryRef.current, isTransformedRef.current);
    const startPos = pathHistory[pathHistory.length - 1];
    const currentZone = startPos.zone || 1;
    const now = Date.now();
    const liveFishPos = getSchoolFishPosition(fishObj, now);
    // Trench fish (Ship Wreck v2) are reached along the navigation mesh, at the walking pace.
    const isTrench = sea?.fishSchools === 'trench';
    const rawTargetX = rect.width > 0
      ? ((e.clientX - rect.left) / rect.width) * (useIsotropic ? worldWidth : 100)
      : liveFishPos.x;
    let targetX = useIsotropic
      ? Math.max(6, Math.min(worldWidth - 6, Number.isFinite(rawTargetX) ? rawTargetX : liveFishPos.x))
      : Math.max(10, Math.min(90, Number.isFinite(rawTargetX) ? rawTargetX : 50));
    const maxFishY = fishObj.type === 'blowfish' ? 96 : 66;
    let targetY = isTrench
      ? Math.max(10, Math.min(worldHeight - 10, liveFishPos.y))
      : Math.max(14, Math.min(maxFishY, liveFishPos.y));

    if (isTrench) {
      const fishNav = navigateTo(liveFishPos.x, liveFishPos.y, currentZone, 3, false);
      if (fishNav.length > 0) {
        targetX = fishNav[fishNav.length - 1].x;
        targetY = fishNav[fishNav.length - 1].y;
      } else {
        targetX = startPos.x;
        targetY = startPos.y;
      }
    }

    const dist = Math.hypot(targetX - startPos.x, targetY - startPos.y);
    const baseDuration = Math.min(800, Math.max(250, Math.round(dist * (isTrench ? (seaView?.stepWalk?.fishSwimRate ?? 12) : 35))));
    const swimDuration = getDivingMoveDurationMs(level, baseDuration, inventoryRef.current, isTransformedRef.current, wasFullBeforeMove);
    setMoveDurationMs(swimDuration);

    const targetPos = { x: targetX, y: targetY };
    const isMerman = isTransformedRef.current;
    const showFishGrabHint = targetSteps < SEA_PRESETS.expert.targetSteps;

    saveHistory();
    const chase = dispatch(chaseAction, undefined, { undo: false });
    const canGrab = !chase || !hasEngineEvent(chase, 'LevelEvent', ev => ev.name === 'fishSpooked');
    if (!canGrab) {
      showSpookedFish(chase);
      if (showFishGrabHint) {
        const cueId = now;
        const rawGrabDist = getDirectGrabRadius(fishObj.type, isMerman, fishObj.endY !== undefined);
        const radiusCqw = useIsotropic ? (rawGrabDist / worldWidth) * 100 : rawGrabDist;
        setFishReachCue({
          id: cueId,
          radiusCqw
        });
        scheduleTimeout(() => {
          setFishReachCue(prev => (prev?.id === cueId ? null : prev));
        }, 650);
      }
    }

    setIsAnimatingLoot(true);
    triggerAirLossBubbles(startPos.x, startPos.y, wasFullBeforeMove);
    maybeTriggerWaterSplash(startPos, targetPos);
    setPathHistory(prev => [...prev, { x: targetX, y: targetY, depth: fishObj.depth || 3, zone: currentZone }]);

    scheduleTimeout(() => {
      // Caught, or got away while the hero swam: the engine's rule. The undo step was taken when the hero set out.
      const result = dispatch({ type: 'catchFish', fishId: fishObj.id, ...targetPos }, undefined, { undo: false });
      const caught = result && findEngineEvent(result, 'ItemsGranted');
      if (caught) {
        const fishDef = level.items.find(i => i.id === caught.item);
        setFlyingItem({ itemId: fishDef?.spriteId || caught.item, spriteSrc: fishDef?.spriteSrc, emoji: fishDef?.emoji || '🐟', x: targetX, y: targetY, zIndex: 90 });
        scheduleTimeout(() => setFlyingItem(null), Math.round(ACTION_ANIM_MS * 0.6));
      } else if (result?.rejected?.reason === 'inventory_full') {
        triggerInventoryFullAlert('school_fish');
      } else if (canGrab) {
        const missId = Date.now();
        setClickIndicator({
          x: targetX,
          y: targetY,
          isValid: false,
          kind: 'fish_whiff',
          flipX: isSchoolFishFacingRight(fishObj, missId),
          id: missId
        });
        scheduleTimeout(() => setClickIndicator(prev => prev?.id === missId ? null : prev), 650);
      }

      setIsAnimatingLoot(false);
      settleAir();
    }, swimDuration);
  };

  const handleBoatTrade = (e: MouseEvent, boat: RoamingBoatState) => {
    e.stopPropagation();
    if (outOfAirModal || fishingCatch || alertEntityId === 'out_of_air') return;
    const tradeReq = boat.reqItem || 'fish';
    const refusal = prepare({ type: 'boatTrade', boatId: boat.id })?.rejected;
    if (refusal?.reason === 'inventory_full') {
      triggerInventoryFullAlert(boat.id);
      return;
    }

    const engineState = getEngineState();
    const sailing = engineState && findBoat(engineState, boat.id);
    if (refusal || !sailing || isDemonstrating || isAnimatingLoot || isRefillingAir) {
      setAlertEntityId(boat.id);
      scheduleTimeout(() => clearAlertIfStill(boat.id), ALERT_DURATION_MS);
      return;
    }
    const wasFullBeforeMove = isHeavyDivingLoad(level, inventoryRef.current, isTransformedRef.current);
    const swimDuration = isDivingLevel(level)
      ? getDivingMoveDurationMs(level, 650, inventoryRef.current, isTransformedRef.current, wasFullBeforeMove)
      : 700;
    setMoveDurationMs(swimDuration);

    saveHistory(); setIsAnimatingLoot(true);
    const startPos = pathHistory[pathHistory.length - 1];
    triggerAirLossBubbles(startPos.x, startPos.y, wasFullBeforeMove);
    const clampedBoatX = Math.max(10, Math.min(90, boatXAt(sailing, engineState.clockMs - sailing.spawnedAtMs)));
    maybeTriggerWaterSplash(startPos, { x: clampedBoatX, y: 19 });
    setPathHistory(prev => [...prev, { x: clampedBoatX, y: 19, depth: 3, zone: 1 }]);

    scheduleTimeout(() => {
      // The undo step was taken when the hero swam out to the boat. A boat that sailed off during the swim still
      // keeps the deal it was tapped for.
      const live = getEngineState();
      const deal = live && findBoat(live, boat.id)
        ? { boatId: boat.id }
        : { itemId: boat.offeredItem, reqItem: tradeReq, x: clampedBoatX };
      dispatch({ type: 'boatTrade', ...deal }, undefined, { undo: false });
      setSelectedItemTypes([]);
      const offeredDef = level.items.find(i => i.id === boat.offeredItem);
      setFlyingItem({ itemId: offeredDef?.spriteId || boat.offeredItem, spriteSrc: offeredDef?.spriteSrc, emoji: offeredDef?.emoji || '', x: clampedBoatX, y: 19 });
      scheduleTimeout(() => {
        setFlyingItem(null);
        setIsAnimatingLoot(false);
        settleAir();
      }, ACTION_ANIM_MS);
    }, swimDuration);
  };

  const triggerAirPocketBlocked = useCallback(() => {
    setSelectedItemTypes([]);
    setSelectedEntityId(null);
    setSelectedRockSegment(null);
    const curPos = pathHistory[pathHistory.length - 1];
    if (!seaHull) return;
    const targetY = seaHull.airPocketY;
    const bounceTarget = seaHull.airPocketBounce;
    const shouldApproach = Boolean(curPos && seaHull.approachesBounceFrom(curPos));
    if (shouldApproach && curPos) {
      const approachPath = navigateTo(bounceTarget.x, bounceTarget.y, bounceTarget.zone, 3, false);
      if (seaView?.stepWalk && approachPath && approachPath.length > 1) {
        setAlertEntityId('air_pocket_blocked');
        const wasFull = isHeavyDivingLoad(level, inventoryRef.current, isTransformedRef.current);
        void walkWaypointsStepByStep(approachPath, curPos, wasFull).then((completed) => {
          if (!completed) return;
          setIsAnimatingLoot(false);
          triggerWaterSplash(bounceTarget.x, targetY, 'bounce');
          scheduleTimeout(() => {
            setAlertEntityId(prev => (prev === 'air_pocket_blocked' ? null : prev));
          }, 1800);
        });
        return;
      }
      if (approachPath && approachPath.length > 0) {
        setPathHistory(prev => [...prev, ...approachPath]);
      }
    }
    triggerWaterSplash(bounceTarget.x, targetY, 'bounce');
    setAlertEntityId('air_pocket_blocked');
    scheduleTimeout(() => {
      setAlertEntityId(prev => (prev === 'air_pocket_blocked' ? null : prev));
    }, 1800);
  }, [
    level,
    pathHistory,
    seaHull,
    seaView,
    inventoryRef,
    isTransformedRef,
    navigateTo,
    walkWaypointsStepByStep,
    scheduleTimeout,
    triggerWaterSplash,
    setSelectedItemTypes,
    setSelectedEntityId,
    setSelectedRockSegment,
    setAlertEntityId,
    setIsAnimatingLoot,
    setPathHistory
  ]);

  const handleStrongroomChestClick = async (e: MouseEvent) => {
    e.stopPropagation();
    if (!sea?.strongroom || !puzzle) return;
    if (isVictorious || isDemonstrating || isAnimatingLoot || isCutsceneActive || isRefillingAir || alertEntityId === 'out_of_air' || outOfAirModal || fishingCatch) return;

    // Who may open it, how often it must be hit and what the swim there costs are the engine's rules.
    const action: Action = { type: 'openStrongroom' };
    const decision = prepare(action);
    if (!decision) return;
    const refusal = decision.rejected;
    if (refusal?.reason === 'requires_human') {
      triggerAirPocketBlocked();
      return;
    }
    const isLocked = refusal?.reason === 'requirements_unmet';
    if (refusal && !isLocked) return;
    const showGuardian = () => {
      const guardianId = refusal?.entityId ?? null;
      setAlertEntityId(guardianId);
      scheduleTimeout(() => clearAlertIfStill(guardianId), ALERT_DURATION_MS);
    };

    const swim = findEngineEvent(decision, 'HeroMoved')?.to;
    if (swim) {
      const curPos = pathHistory[pathHistory.length - 1];
      const swimPath = navigateTo(swim.x, swim.y, swim.zone, 3, true);
      if (swimPath.length === 0) {
        if (isLocked) showGuardian();
        return;
      }
      saveHistory();
      const completed = await walkWaypointsStepByStep(swimPath, curPos, isHeavyDivingLoad(level, inventoryRef.current, false));
      setIsAnimatingLoot(false);
      if (!completed) return;
    }

    commit(decision, action, (result) => {
      present();
      settleAir();
      if (isLocked) {
        showGuardian();
      } else if (hasEngineEvent(result, 'Victory')) {
        launchStrongroomChestFinale(strongroomChestPos({ puzzle }));
      } else if (hasEngineEvent(result, 'LevelEvent', ev => ev.name === 'strongroomChestClicked')) {
        setIsChestShaking(true);
        scheduleTimeout(() => setIsChestShaking(false), 380);
      }
    }, { undo: false });
  };

  const handleSwimToSurface = async (e?: MouseEvent) => {
    e?.stopPropagation();
    if (isVictorious || isDemonstrating || isAnimatingLoot || isCutsceneActive || isRefillingAir || alertEntityId === 'out_of_air' || outOfAirModal || fishingCatch) return;
    const curPos = pathHistory[pathHistory.length - 1];
    // A wreck's air is in its air pocket (human only); elsewhere at the surface.
    const isShipwreckLevel = Boolean(seaHull);
    if (seaHull) {
      if (isTransformedRef.current) return;
      if (seaHull.isInAirPocket(curPos.x, curPos.y)) {
        dispatch({ type: 'swimToSurface' }, undefined, { undo: false });
        settleAir();
        return;
      }
    } else if (curPos.y <= effectiveCampPos.y + 2) {
      return;
    }

    const airTarget = seaHull
      ? { ...seaHull.airPocketReturnPos, depth: 3 }
      : { ...effectiveCampPos, zone: 1, depth: effectiveCampPos.depth || 3 };

    const wasFullBeforeMove = isHeavyDivingLoad(level, inventoryRef.current, isTransformedRef.current);
    const returnPath = navigateTo(airTarget.x, airTarget.y, airTarget.zone, airTarget.depth || 3, false);
    if (isShipwreckLevel && returnPath.length === 0) return;

    const resolvedReturnPath = returnPath.length > 0
      ? returnPath
      : [{ x: airTarget.x, y: airTarget.y, depth: airTarget.depth || 3, zone: airTarget.zone || 1 }];

    setAttachedEntityId(null);
    saveHistory();
    sendDolphinUp();
    setIsSwimmingToSurface(true);
    // The undo step was taken above; the engine decides from where the hero set out.
    const surface = () => {
      dispatch(
        { type: 'swimToSurface' },
        undefined,
        { undo: false, from: { x: curPos.x, y: curPos.y, zone: curPos.zone ?? 1 } }
      );
      settleAir();
    };

    if (seaView?.stepWalk && resolvedReturnPath.length > 1) {
      triggerAirLossBubbles(curPos.x, curPos.y, wasFullBeforeMove);
      const completed = await walkWaypointsStepByStep(resolvedReturnPath, curPos, wasFullBeforeMove);
      setIsSwimmingToSurface(false);
      setIsAnimatingLoot(false);
      if (!completed) return;
      surface();
      return;
    }

    const swimDuration = getSurfaceSwimDurationMs(
      level,
      curPos,
      airTarget,
      inventoryRef.current,
      isTransformedRef.current,
      wasFullBeforeMove
    );
    setMoveDurationMs(swimDuration);
    triggerAirLossBubbles(curPos.x, curPos.y, wasFullBeforeMove);
    setIsAnimatingLoot(true);
    maybeTriggerWaterSplash(curPos, resolvedReturnPath[resolvedReturnPath.length - 1]);
    setPathHistory(prev => [...prev, ...resolvedReturnPath]);
    scheduleTimeout(() => {
      setIsSwimmingToSurface(false);
      setIsAnimatingLoot(false);
      surface();
    }, swimDuration);
  };

  return {
    showSpookedFish,
    handleConfirmOutOfAir,
    handleResolveFishingCatch,
    handleFlushKelp,
    handleCatchRiverFish,
    handleCatchSchoolFish,
    handleBoatTrade,
    triggerAirPocketBlocked,
    handleStrongroomChestClick,
    handleSwimToSurface
  };
}
