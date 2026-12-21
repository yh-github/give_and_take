import { useCallback, useEffect, type Dispatch, type MouseEvent, type MutableRefObject, type RefObject, type SetStateAction } from 'react';
import {
  ACTION_ANIM_MS,
  AIR_REFILL_INTERVAL_MS,
  ALERT_DURATION_MS,
  DROWNING_RETURN_DELAY_MS
} from '../../constants.ts';
import type { Action, SeaConfig, SeaHullConfig, SeaViewConfig, StepResult } from '../../engine/index.ts';
import { drowningReturnPos } from '../../levels/sea_shared/air.ts';
import { SEA_PRESETS } from '../../levels/sea_shared/presets.ts';
import { STRONGROOM_CHEST_CLICKS, strongroomChestPos } from '../../levels/sea_shared/rules.ts';
import type { ReefKelpHabitat } from '../../levels/underwater/data.ts';
import { canFitInInventory } from '../../logic/rules.ts';
import {
  canDirectGrabFish,
  createSpookedFishState,
  findInterceptedFish,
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
  defeated: string[];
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
  shipwreckChestClicks: number;
  mapRef: RefObject<HTMLDivElement | null>;
  innerMapRef: RefObject<HTMLDivElement | null>;
  schoolsOfFishRef: MutableRefObject<SchoolFishState[]>;
  fishUidRef: MutableRefObject<number>;
  fishCleanupTimersRef: MutableRefObject<Record<string, ReturnType<typeof setTimeout>>>;
  kelpCooldownsRef: MutableRefObject<Record<string, number>>;
  drowningRafRef: MutableRefObject<number>;
  dolphinStateRef: MutableRefObject<string>;
  stateRefs: MutableRefObject<{ pathHistory: PathHistoryPoint[] }>;
  airRef: MutableRefObject<number>;
  isTransformedRef: MutableRefObject<boolean>;
  inventoryRef: { readonly current: string[] };
  prepare: (action: Action) => StepResult | null;
  commit: (result: StepResult, action: Action, player?: () => void, options?: { undo?: boolean }) => unknown;
  present: () => void;
  dispatch: (action: Action, player?: () => void, options?: { undo?: boolean }) => StepResult | null;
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
  revertMermanOnSurface: () => void;
  handlePostActionAir: (
    finalY: number,
    isVentAction?: boolean,
    options?: { nextInventory?: string[]; wasFullBeforeMove?: boolean; preMoveItemCount?: number; dropPos?: Point2D }
  ) => void;
  startDolphinReturn: (attachPlayer?: boolean) => void;
  launchStrongroomChestFinale: (chestPos: Point2D, onComplete?: () => void) => void;
  setSchoolsOfFish: Dispatch<SetStateAction<SchoolFishState[]>>;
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
  setRoamingBoats: Dispatch<SetStateAction<RoamingBoatState[]>>;
  setShipwreckChestClicks: Dispatch<SetStateAction<number>>;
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
  defeated,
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
  shipwreckChestClicks,
  mapRef,
  innerMapRef,
  schoolsOfFishRef,
  fishUidRef,
  fishCleanupTimersRef,
  kelpCooldownsRef,
  drowningRafRef,
  dolphinStateRef,
  stateRefs,
  airRef,
  isTransformedRef,
  inventoryRef,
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
  revertMermanOnSurface,
  handlePostActionAir,
  startDolphinReturn,
  launchStrongroomChestFinale,
  setSchoolsOfFish,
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
  setRoamingBoats,
  setShipwreckChestClicks,
  setIsChestShaking,
  setIsSwimmingToSurface
}: UseSeaActionsParams) {
  const spookFishById = useCallback((fishId: string | number) => {
    const now = Date.now();
    let nextSpookedDuration = 4000;
    let spookBurst: { x: number; y: number; flipX: boolean } | null = null;
    const nextList = schoolsOfFishRef.current.map(f => {
      if (f.id !== fishId) return f;
      const livePos = getSchoolFishPosition(f, now);
      const spooked = createSpookedFishState(f, now);
      nextSpookedDuration = ((spooked.speed || 3) * 1000) + 400;
      const fleeRight = Boolean(spooked.isRight);
      spookBurst = {
        x: livePos.x + (fleeRight ? -3 : 3),
        y: livePos.y,
        flipX: fleeRight
      };
      return spooked;
    });
    schoolsOfFishRef.current = nextList;
    setSchoolsOfFish(nextList);

    if (spookBurst) {
      const burstInfo: { x: number; y: number; flipX: boolean } = spookBurst;
      const spookIndicatorId = `spook_${fishId}_${now}`;
      setClickIndicator({
        x: burstInfo.x,
        y: burstInfo.y,
        isValid: false,
        kind: 'fish_spook',
        flipX: burstInfo.flipX,
        id: spookIndicatorId
      });
      scheduleTimeout(() => {
        setClickIndicator(prev => prev?.id === spookIndicatorId ? null : prev);
      }, 650);
    }

    const key = String(fishId);
    if (fishCleanupTimersRef.current[key]) {
      clearTimeout(fishCleanupTimersRef.current[key]);
    }
    fishCleanupTimersRef.current[key] = scheduleTimeout(() => {
      delete fishCleanupTimersRef.current[key];
      setSchoolsOfFish(prev => {
        const filtered = prev.filter(f => f.id !== fishId);
        schoolsOfFishRef.current = filtered;
        return filtered;
      });
    }, nextSpookedDuration);
  }, [scheduleTimeout, schoolsOfFishRef, fishCleanupTimersRef, setSchoolsOfFish, setClickIndicator]);

  const handleConfirmOutOfAir = useCallback((keepItemId: string | null) => {
    if (!outOfAirModal) return;
    if (outOfAirModal.lostAtSea) {
      setOutOfAirModal(null);
      resetGameState();
      return;
    }
    // The hero keeps one item; the rest float or sink around where air ran out (engine rule).
    dispatch({ type: 'outOfAirDrop', keep: keepItemId, dropPos: outOfAirModal.dropPos });
    setSelectedItemTypes([]);
    setOutOfAirModal(null);

    if (dolphinStateRef.current === 'idle_deep') {
      startDolphinReturn(false);
    }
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
    dolphinStateRef,
    startDolphinReturn,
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

    const updatedFish = schoolsOfFishRef.current.filter(f => f.id !== active.fish.id);
    schoolsOfFishRef.current = updatedFish;
    setSchoolsOfFish(updatedFish);

    let nextInv = inventoryRef.current;
    if (caught) {
      // The undo step was taken when the hero swam out for the fish.
      const result = dispatch({ type: 'catchFish', fishType: active.fish.type }, undefined, { undo: false });
      nextInv = result?.state.inventory ?? nextInv;
    }

    setIsAnimatingLoot(false);
    handlePostActionAir(active.targetPos.y, false, {
      nextInventory: nextInv,
      wasFullBeforeMove: active.wasFullBeforeMove,
      dropPos: active.targetPos
    });
  }, [fishingCatch, handlePostActionAir, setFishingCatch, setIsAnimatingLoot, schoolsOfFishRef, setSchoolsOfFish, inventoryRef, dispatch]);

  const handleFlushKelp = useCallback((habitat: ReefKelpHabitat, e: MouseEvent) => {
    e.stopPropagation();
    if (isVictorious || isDemonstrating || isAnimatingLoot || isRefillingAir || alertEntityId === 'out_of_air' || outOfAirModal || fishingCatch) {
      return;
    }
    const now = Date.now();
    if (now - (kelpCooldownsRef.current[habitat.id] || 0) < 2500) return;
    kelpCooldownsRef.current[habitat.id] = now;

    setRustlingKelpId(habitat.id);
    scheduleTimeout(() => {
      setRustlingKelpId(prev => (prev === habitat.id ? null : prev));
    }, 600);

    const id = `kelp_fish_${fishUidRef.current++}`;
    const speed = habitat.fishType === 'fish' ? 12 : habitat.fishType === 'gold_fish' ? 10 : 12;
    const isRight = habitat.x < 50;
    const startX = habitat.x;
    const endX = habitat.fishType === 'blowfish'
      ? (isRight ? 128 : -28)
      : (isRight ? 115 : -15);
    const yPos = Math.max(18, Math.min(habitat.fishType === 'blowfish' ? 95 : 62, habitat.y));

    const flushedFish: SchoolFishState = {
      id,
      type: habitat.fishType,
      y: yPos,
      depth: 3,
      isRight,
      speed,
      spawnTime: now,
      startX,
      endX,
      isSpooked: false,
      spookCount: 0
    };

    setSchoolsOfFish(prev => {
      const next = [...prev.slice(-11), flushedFish];
      schoolsOfFishRef.current = next;
      return next;
    });
    fishCleanupTimersRef.current[String(id)] = scheduleTimeout(() => {
      delete fishCleanupTimersRef.current[String(id)];
      setSchoolsOfFish(prev => {
        const next = prev.filter(f => f.id !== id);
        schoolsOfFishRef.current = next;
        return next;
      });
    }, Math.round(speed * 1000) + 400);
  }, [
    isVictorious,
    isDemonstrating,
    isAnimatingLoot,
    isRefillingAir,
    alertEntityId,
    outOfAirModal,
    fishingCatch,
    scheduleTimeout,
    kelpCooldownsRef,
    fishUidRef,
    fishCleanupTimersRef,
    schoolsOfFishRef,
    setRustlingKelpId,
    setSchoolsOfFish
  ]);

  useEffect(() => {
    if (!isRefillingAir) return;
    const timer = setInterval(() => {
      setAir(prev => {
        if (prev >= maxAir - 1) {
          clearInterval(timer);
          setIsRefillingAir(false);
          airRef.current = maxAir;
          return maxAir;
        }
        const nextVal = prev + 1;
        airRef.current = nextVal;
        return nextVal;
      });
    }, AIR_REFILL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isRefillingAir, maxAir, setAir, setIsRefillingAir, airRef]);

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
        handlePostActionAir(53, false, { nextInventory: inventoryRef.current });
      }, ACTION_ANIM_MS);
    });
  };

  const handleCatchSchoolFish = (e: MouseEvent, fishObj: SchoolFishState) => {
    e.stopPropagation();
    if (outOfAirModal || fishingCatch || alertEntityId === 'out_of_air') return;
    const { fits } = canFitInInventory(inventoryRef.current, [], fishObj.type);
    if (!fits) {
      triggerInventoryFullAlert('school_fish');
      return;
    }
    if (isDemonstrating || isAnimatingLoot || isRefillingAir) return;
    if (!mapRef.current) return;

    if (fishingMode === 'timing_ring') {
      const rect = (innerMapRef.current || mapRef.current).getBoundingClientRect();
      const wasFullBeforeMove = isHeavyDivingLoad(level, inventoryRef.current, isTransformedRef.current);
      const swimDuration = isDivingLevel(level)
        ? getDivingMoveDurationMs(level, 650, inventoryRef.current, isTransformedRef.current, wasFullBeforeMove)
        : 700;
      setMoveDurationMs(swimDuration);

      saveHistory(); setIsAnimatingLoot(true);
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
    const canGrab = canDirectGrabFish(fishObj, startPos, now, isMerman);
    const showFishGrabHint = targetSteps < SEA_PRESETS.expert.targetSteps;

    if (!canGrab) {
      spookFishById(fishObj.id);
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

    saveHistory();
    setIsAnimatingLoot(true);
    triggerAirLossBubbles(startPos.x, startPos.y, wasFullBeforeMove);
    maybeTriggerWaterSplash(startPos, targetPos);
    setPathHistory(prev => [...prev, { x: targetX, y: targetY, depth: fishObj.depth || 3, zone: currentZone }]);

    scheduleTimeout(() => {
      const arrivalNow = Date.now();
      let caughtFish: SchoolFishState | null = null;
      if (canGrab) {
        const live = schoolsOfFishRef.current.find(f => f.id === fishObj.id);
        caughtFish = live ? findInterceptedFish([live], targetPos, arrivalNow, isMerman) : null;
      }
      let nextInv = inventoryRef.current;

      if (caughtFish) {
        const catchFit = canFitInInventory(inventoryRef.current, [], caughtFish.type);
        if (!catchFit.fits) {
          setIsAnimatingLoot(false);
          triggerInventoryFullAlert('school_fish');
          handlePostActionAir(targetY, false, { wasFullBeforeMove, dropPos: targetPos });
          return;
        }

        const cKey = String(caughtFish.id);
        if (fishCleanupTimersRef.current[cKey]) {
          clearTimeout(fishCleanupTimersRef.current[cKey]);
          delete fishCleanupTimersRef.current[cKey];
        }
        const remainingFish = schoolsOfFishRef.current.filter(f => f.id !== caughtFish.id);
        schoolsOfFishRef.current = remainingFish;
        setSchoolsOfFish(remainingFish);

        // The undo step was taken when the hero swam out for the fish.
        const caught = dispatch({ type: 'catchFish', fishType: caughtFish.type }, undefined, { undo: false });
        nextInv = caught?.state.inventory ?? nextInv;

        const fishDef = level.items.find(i => i.id === caughtFish.type);
        const fishEmoji = fishDef?.emoji || '🐟';
        setFlyingItem({ itemId: fishDef?.spriteId || caughtFish.type, spriteSrc: fishDef?.spriteSrc, emoji: fishEmoji, x: targetX, y: targetY, zIndex: 90 });
        scheduleTimeout(() => setFlyingItem(null), Math.round(ACTION_ANIM_MS * 0.6));
      } else if (canGrab) {
        const missId = Date.now();
        setClickIndicator({
          x: targetX,
          y: targetY,
          isValid: false,
          kind: 'fish_whiff',
          flipX: isSchoolFishFacingRight(fishObj, arrivalNow),
          id: missId
        });
        scheduleTimeout(() => setClickIndicator(prev => prev?.id === missId ? null : prev), 650);
      }

      setIsAnimatingLoot(false);
      handlePostActionAir(targetY, false, {
        nextInventory: nextInv,
        wasFullBeforeMove,
        dropPos: targetPos
      });
    }, swimDuration);
  };

  const handleBoatTrade = (e: MouseEvent, boat: RoamingBoatState) => {
    e.stopPropagation();
    if (outOfAirModal || fishingCatch || alertEntityId === 'out_of_air') return;
    const tradeReq = boat.reqItem || 'fish';
    const { fits } = canFitInInventory(inventoryRef.current, [tradeReq], boat.offeredItem);

    if (inventoryRef.current.includes(tradeReq) && !fits) {
      triggerInventoryFullAlert(boat.id);
      return;
    }

    if (!inventoryRef.current.includes(tradeReq) || !fits || isDemonstrating || isAnimatingLoot || isRefillingAir) {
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
    const elapsed = Date.now() - (boat.spawnTime || Math.floor(boat.id));
    const progress = Math.min(1, Math.max(0, elapsed / 20000));
    const boatX = boat.isRight ? (-20 + progress * 140) : (120 - progress * 140);
    const clampedBoatX = Math.max(10, Math.min(90, boatX));
    maybeTriggerWaterSplash(startPos, { x: clampedBoatX, y: 19 });
    setPathHistory(prev => [...prev, { x: clampedBoatX, y: 19, depth: 3, zone: 1 }]);

    scheduleTimeout(() => {
      // The undo step was taken when the hero swam out to the boat.
      const traded = dispatch(
        { type: 'boatTrade', itemId: boat.offeredItem, reqItem: tradeReq, x: clampedBoatX },
        undefined,
        { undo: false }
      );
      const nextInv = traded?.state.inventory ?? inventoryRef.current;

      setRoamingBoats(prev => prev.filter(b => b.id !== boat.id));
      const offeredDef = level.items.find(i => i.id === boat.offeredItem);
      setFlyingItem({ itemId: offeredDef?.spriteId || boat.offeredItem, spriteSrc: offeredDef?.spriteSrc, emoji: offeredDef?.emoji || '', x: clampedBoatX, y: 19 });
      scheduleTimeout(() => {
        setFlyingItem(null);
        setIsAnimatingLoot(false);
        handlePostActionAir(19, false, { nextInventory: nextInv, wasFullBeforeMove });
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
    const strongroom = sea?.strongroom;
    if (!strongroom || !puzzle) return;
    if (isVictorious || isDemonstrating || isAnimatingLoot || isCutsceneActive || isRefillingAir || alertEntityId === 'out_of_air' || outOfAirModal || fishingCatch) return;
    if (shipwreckChestClicks >= STRONGROOM_CHEST_CLICKS) return;

    if (isTransformedRef.current) {
      triggerAirPocketBlocked();
      return;
    }

    const chestPos = strongroomChestPos({ puzzle });
    const curPos = pathHistory[pathHistory.length - 1];
    const guardianId = strongroom.guardianId;

    if (!defeated.includes(guardianId)) {
      const spiritEnt = puzzle.puzzleEntities.find(ent => ent.id === guardianId);
      if (spiritEnt && Math.hypot(curPos.x - chestPos.x, curPos.y - chestPos.y) > 22) {
        const approachPath = navigateTo(spiritEnt.x, spiritEnt.y, 5, 3, true);
        if (approachPath && approachPath.length > 0) {
          const wasFullBeforeMove = isHeavyDivingLoad(level, inventoryRef.current, false);
          saveHistory();
          const completed = await walkWaypointsStepByStep(approachPath, curPos, wasFullBeforeMove);
          setIsAnimatingLoot(false);
          if (!completed) return;
          const landed = approachPath[approachPath.length - 1];
          handlePostActionAir(landed.y, false, { wasFullBeforeMove, dropPos: landed });
        }
      }
      setAlertEntityId(guardianId);
      scheduleTimeout(() => clearAlertIfStill(guardianId), ALERT_DURATION_MS);
      return;
    }

    if (!seaHull?.isInAirPocket(curPos.x, curPos.y) || Math.hypot(curPos.x - chestPos.x, curPos.y - chestPos.y) > 20) {
      const walkPath = navigateTo(chestPos.x, chestPos.y, 5, 3, true);
      if (!walkPath || walkPath.length === 0) return;
      const wasFullBeforeMove = isHeavyDivingLoad(level, inventoryRef.current, false);
      saveHistory();
      const completed = await walkWaypointsStepByStep(walkPath, curPos, wasFullBeforeMove);
      setIsAnimatingLoot(false);
      if (!completed) return;
      const landed = walkPath[walkPath.length - 1];
      handlePostActionAir(landed.y, false, { wasFullBeforeMove, dropPos: landed });
    }

    const nextClicks = Math.min(STRONGROOM_CHEST_CLICKS, shipwreckChestClicks + 1);
    setShipwreckChestClicks(nextClicks);

    if (nextClicks < STRONGROOM_CHEST_CLICKS) {
      setIsChestShaking(true);
      scheduleTimeout(() => setIsChestShaking(false), 380);
    } else {
      launchStrongroomChestFinale(chestPos);
    }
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
        if (airRef.current < maxAir) {
          airRef.current = maxAir;
          setAir(maxAir);
        }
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

    if (dolphinStateRef.current === 'idle_deep') {
      startDolphinReturn(false);
    }
    setAttachedEntityId(null);
    saveHistory();
    setIsSwimmingToSurface(true);

    if (seaView?.stepWalk && resolvedReturnPath.length > 1) {
      triggerAirLossBubbles(curPos.x, curPos.y, wasFullBeforeMove);
      const completed = await walkWaypointsStepByStep(resolvedReturnPath, curPos, wasFullBeforeMove);
      setIsSwimmingToSurface(false);
      setIsAnimatingLoot(false);
      if (!completed) return;
      airRef.current = maxAir;
      setAir(maxAir);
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
      revertMermanOnSurface();
      airRef.current = maxAir;
      setAir(maxAir);
    }, swimDuration);
  };

  return {
    spookFishById,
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
