import { useCallback, useMemo, type Dispatch, type MutableRefObject, type SetStateAction, type MouseEvent } from 'react';
import { ACTION_ANIM_MS, ALERT_DURATION_MS } from '../../constants.ts';
import { getCampChestItems, isHeroAtCamp, type CampChestConfig } from '../../logic/campChest.ts';
import { clampCaveWaypointsToLightRadius, inferTargetZone } from '../../logic/navigation.ts';
import { canFitInInventory } from '../../logic/rules.ts';
import {
  getDivingMoveDurationMs,
  isAtAirRefillZone,
  isDivingLevel,
  isFishItem,
  isHeavyDivingLoad,
  shouldSpookFishFromPoint
} from '../../logic/underwater.ts';
import { checkCollision, isPointInVisibilityPolygon } from '../../logic/visibility.ts';
import {
  findCaveBreach,
  findEngineEvent,
  isPointRevealed,
  type Action,
  type LevelRules,
  type NinjaGardenConfig,
  type SeaConfig,
  type SeaHullConfig,
  type SeaViewConfig,
  type StepResult,
  type WalkGeometry
} from '../../engine/index.ts';
import { GARDEN_SCREENS, isPointInGardenWallOrPond } from '../../levels/ninja_garden/data.ts';
import { clampGardenDarkStep, hopCritters, type BrazierLightPolygon } from '../../levels/ninja_garden/logic.ts';
import type { NinjaGardenSettings } from '../../levels/ninja_garden/presets.ts';
import { DOLPHIN_ID } from '../../levels/sea_shared/rules.ts';
import type { CaveDarknessMode } from '../../levels/cave_shared/presets.ts';
import type { TransformCinematicState } from '../WorldViewport.tsx';
import type {
  AlertReason,
  CampItemState,
  CaveBrazier,
  ClickIndicatorState,
  CollarBounds,
  CustomEntityMovement,
  ExtraLightPolygon,
  LevelDefinition,
  ObstacleSegment,
  PathHistoryPoint,
  Point2D,
  PuzzleData,
  PuzzleEntity,
  SchoolFishState,
  Waypoint
} from '../../types/index.ts';

export interface UseWorldNavigationParams {
  level: LevelDefinition;
  levelRules: LevelRules;
  puzzle: PuzzleData | null;
  sea: SeaConfig | null;
  seaHull: SeaHullConfig | null;
  seaView: SeaViewConfig | null;
  garden: NinjaGardenConfig | null;
  chestConfig: CampChestConfig;
  maxAir: number;
  fishingMode: string;
  screens: number;
  screensX: number;
  useIsotropic: boolean;
  yScale: number;
  effectiveCampPos: Point2D & { depth?: number };
  walkGeometry: WalkGeometry;
  wallSegments: ObstacleSegment[];
  polyPoints: Point2D[] | null;
  extraLightPolygons: ExtraLightPolygon[];
  exploredPolygonPointsList: Point2D[][];
  caveDarknessMode: CaveDarknessMode;
  activeTorchRadius: number;
  visibleEntitiesSet: Set<string> | null;
  campItems: CampItemState[];
  unlockedZones: number[];
  defeated: string[];
  pathHistory: PathHistoryPoint[];
  selectedItemTypes: string[];
  isCampChestOpen: boolean;
  isVictorious: boolean;
  isDemonstrating: boolean;
  isAnimatingLoot: boolean;
  isCutsceneActive: boolean;
  isRefillingAir: boolean;
  alertEntityId: string | number | null;
  outOfAirModal: unknown;
  fishingCatch: unknown;
  dolphinYPos: number;
  transformCinematic: TransformCinematicState | null;
  witchCameoActive: boolean;
  inspectedPortalSection: number | null;
  ninjaBrazierPolys: BrazierLightPolygon[];
  ninjaSweepPoly: Point2D[] | null;
  ninjaAdaptationMoves: number;
  resolvedNinjaGardenSettings: NinjaGardenSettings;
  ninjaLightningActive: boolean;
  ninjaSurrenderOffer: unknown;
  inventoryRef: { readonly current: string[] };
  isTransformedRef: MutableRefObject<boolean>;
  dolphinStateRef: MutableRefObject<string>;
  dolphinAnimRef: MutableRefObject<{ startTime: number; startY: number; targetY: number; duration: number; isDiving: boolean; attachPlayer: boolean }>;
  schoolsOfFishRef: MutableRefObject<SchoolFishState[]>;
  stateRefs: MutableRefObject<{ litBraziers: string[] }>;
  airRef: MutableRefObject<number>;
  ninjaScatterNonceRef: MutableRefObject<number>;
  prepare: (action: Action) => StepResult | null;
  commit: (result: StepResult, action: Action) => void;
  dispatch: (action: Action, onPlay?: undefined, options?: { undo?: boolean }) => StepResult | null;
  navigateTo: (
    targetX: number,
    targetY: number,
    targetZone: number,
    targetDepth?: number,
    isInteract?: boolean,
    occluderType?: string | null,
    collarBounds?: CollarBounds | null
  ) => Waypoint[];
  walkWaypointsStepByStep: (
    waypoints: readonly Waypoint[],
    startPos: Point2D,
    wasFullBeforeMove: boolean,
    onArriveSync?: () => void
  ) => Promise<boolean>;
  scheduleTimeout: (fn: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
  clearAlertIfStill: (alertId: string | number | null) => void;
  saveHistory: (pathHistoryOverride?: PathHistoryPoint[]) => void;
  triggerInventoryFullAlert: (targetId: string | number) => void;
  triggerSqueezeFeedback: (rockId: string, nudgePt: Point2D, rockZone: number) => void;
  triggerAirLossBubbles: (x: number, y: number, isHeavy?: boolean, count?: number) => void;
  maybeTriggerWaterSplash: (fromPos: Point2D, toPos: Point2D) => void;
  revertMermanOnSurface: () => void;
  handlePostActionAir: (
    targetY: number,
    isVent?: boolean,
    options?: {
      nextInventory?: string[];
      wasFullBeforeMove?: boolean;
      preMoveItemCount?: number;
      dropPos?: Point2D;
    }
  ) => void;
  startDolphinReturn: (attachPlayer?: boolean) => void;
  triggerAirPocketBlocked: () => void;
  spookFishById: (fishId: string | number) => void;
  updateGardenAdaptationAt: (pos: Point2D, litBraziers: string[], prevPos: Point2D, prevLitBraziers: string[]) => void;
  setSelectedItemTypes: Dispatch<SetStateAction<string[]>>;
  setSelectedEntityId: Dispatch<SetStateAction<string | null>>;
  setIsCampChestOpen: Dispatch<SetStateAction<boolean>>;
  setAttachedEntityId: Dispatch<SetStateAction<string | null>>;
  setMoveDurationMs: Dispatch<SetStateAction<number>>;
  setIsAnimatingLoot: Dispatch<SetStateAction<boolean>>;
  setPathHistory: Dispatch<SetStateAction<PathHistoryPoint[]>>;
  setAir: Dispatch<SetStateAction<number>>;
  setInspectedPortalSection: Dispatch<SetStateAction<number | null>>;
  setClickIndicator: Dispatch<SetStateAction<ClickIndicatorState | null>>;
  setNinjaDarkStepCue: Dispatch<SetStateAction<{ x: number; y: number; id: number } | null>>;
  setAlertEntityId: Dispatch<SetStateAction<string | number | null>>;
  setAlertReason: Dispatch<SetStateAction<AlertReason>>;
  setLitBraziers: Dispatch<SetStateAction<string[]>>;
  setNinjaCritters: Dispatch<SetStateAction<Array<{ id: string; kind: 'frog' | 'owl'; perchId: string }>>>;
}

export function useWorldNavigation(p: UseWorldNavigationParams) {
  const {
    level, levelRules, puzzle, sea, seaHull, seaView, garden, chestConfig, maxAir, fishingMode,
    screens, screensX, useIsotropic, yScale, effectiveCampPos, walkGeometry, wallSegments,
    polyPoints, extraLightPolygons, exploredPolygonPointsList, caveDarknessMode, activeTorchRadius,
    visibleEntitiesSet, campItems, unlockedZones, defeated, pathHistory, selectedItemTypes,
    isCampChestOpen, isVictorious, isDemonstrating, isAnimatingLoot, isCutsceneActive,
    isRefillingAir, alertEntityId, outOfAirModal, fishingCatch, dolphinYPos, transformCinematic,
    witchCameoActive, inspectedPortalSection, ninjaBrazierPolys, ninjaSweepPoly,
    ninjaAdaptationMoves, resolvedNinjaGardenSettings, ninjaLightningActive, ninjaSurrenderOffer,
    inventoryRef, isTransformedRef, dolphinStateRef, dolphinAnimRef, schoolsOfFishRef, stateRefs,
    airRef, ninjaScatterNonceRef, prepare, commit, dispatch, navigateTo, walkWaypointsStepByStep,
    scheduleTimeout, clearAlertIfStill, saveHistory, triggerInventoryFullAlert,
    triggerSqueezeFeedback, triggerAirLossBubbles, maybeTriggerWaterSplash, revertMermanOnSurface,
    handlePostActionAir, startDolphinReturn, triggerAirPocketBlocked, spookFishById,
    updateGardenAdaptationAt, setSelectedItemTypes, setSelectedEntityId, setIsCampChestOpen,
    setAttachedEntityId, setMoveDurationMs, setIsAnimatingLoot, setPathHistory, setAir,
    setInspectedPortalSection, setClickIndicator, setNinjaDarkStepCue, setAlertEntityId,
    setAlertReason, setLitBraziers, setNinjaCritters
  } = p;

  const campChestItems = useMemo(
    () => getCampChestItems(level, campItems),
    [level, campItems]
  );

  const handleStoreToCampChest = useCallback((itemId: string, moveAll = false) => {
    if (!chestConfig.enabled || isVictorious || isDemonstrating || isAnimatingLoot) return;
    const prepared = prepare({ type: 'chestStore', itemId, all: moveAll });
    if (!prepared || prepared.rejected) return;
    commit(prepared, { type: 'chestStore', itemId, all: moveAll });
    if (!prepared.state.inventory.includes(itemId)) {
      setSelectedItemTypes((prev) => prev.filter((t) => t !== itemId));
    }
  }, [chestConfig.enabled, isVictorious, isDemonstrating, isAnimatingLoot, prepare, commit]);

  const handleTakeFromCampChest = useCallback((itemId: string, moveAll = false): boolean => {
    if (!chestConfig.enabled || isVictorious || isDemonstrating || isAnimatingLoot) return false;
    const prepared = prepare({ type: 'chestTake', itemId, all: moveAll });
    if (!prepared || prepared.rejected) return false;
    commit(prepared, { type: 'chestTake', itemId, all: moveAll });
    return true;
  }, [chestConfig.enabled, isVictorious, isDemonstrating, isAnimatingLoot, prepare, commit]);

  const handleDropItemInWater = useCallback((itemId: string) => {
    if (!sea?.canDropItems || isVictorious || isDemonstrating || isAnimatingLoot || outOfAirModal || fishingCatch) return;
    // Where it lands (the chest at the surface, floating, sunk, or a fish swimming off) is the engine's rule.
    const prepared = prepare({ type: 'dropItem', itemId });
    if (!prepared || prepared.rejected) return;
    commit(prepared, { type: 'dropItem', itemId });
    if (!prepared.state.inventory.includes(itemId)) {
      setSelectedItemTypes((prev) => prev.filter((t) => t !== itemId));
    }

    const curPos = pathHistory[pathHistory.length - 1] || effectiveCampPos;
    if (curPos.y > 20 && isFishItem(itemId)) {
      triggerAirLossBubbles(curPos.x, curPos.y, false, 6);
    }
  }, [sea?.canDropItems, isVictorious, isDemonstrating, isAnimatingLoot, outOfAirModal, fishingCatch, prepare, commit, pathHistory, effectiveCampPos, triggerAirLossBubbles]);

  const goToCamp = async (e: MouseEvent, openChestOnArrival = false) => {
    if (outOfAirModal || fishingCatch || alertEntityId === 'out_of_air') return;
    const itemToDrop = openChestOnArrival ? undefined : selectedItemTypes[0];
    if (!openChestOnArrival && !itemToDrop && !level.mechanics.hasAir && !chestConfig.enabled) return;

    e.stopPropagation();
    if (isVictorious || isDemonstrating || isAnimatingLoot || isCutsceneActive || isRefillingAir) return;
    if (garden && Boolean(ninjaSurrenderOffer)) return;

    const lastPos = pathHistory[pathHistory.length - 1];
    const alreadyAtCamp = isHeroAtCamp(level, lastPos, effectiveCampPos, yScale);
    if (alreadyAtCamp && !itemToDrop) {
      if (level.mechanics.hasAir && isAtAirRefillZone(level, lastPos, effectiveCampPos)) {
        revertMermanOnSurface();
        airRef.current = maxAir;
        setAir(maxAir);
      }
      if (chestConfig.enabled) {
        setIsCampChestOpen(true);
      }
      return;
    }

    const preMoveItemCount = inventoryRef.current.length;
    const wasFullBeforeMove = isHeavyDivingLoad(level, inventoryRef.current, isTransformedRef.current);
    const swimDuration = isDivingLevel(level)
      ? getDivingMoveDurationMs(level, 650, inventoryRef.current, isTransformedRef.current, wasFullBeforeMove)
      : ACTION_ANIM_MS;

    const isCaveOrWalled = Boolean(level.mechanics.isCaveType || level.mechanics.hasWalls);
    let newPath: Waypoint[];
    if (alreadyAtCamp) {
      newPath = [{ x: lastPos.x, y: lastPos.y, depth: effectiveCampPos.depth || 3, zone: 1 }];
    } else {
      newPath = navigateTo(effectiveCampPos.x, effectiveCampPos.y, 1, effectiveCampPos.depth || 3, false);
      if (!newPath || newPath.length === 0) {
        if (isCaveOrWalled) return;
        newPath = [{ x: effectiveCampPos.x, y: effectiveCampPos.y, depth: effectiveCampPos.depth || 3, zone: 1 }];
      }
    }

    if (isDivingLevel(level)) setMoveDurationMs(swimDuration);

    if (dolphinStateRef.current === 'idle_deep') {
      startDolphinReturn(false);
    }
    setAttachedEntityId(null);
    saveHistory();

    const finalPos = newPath[newPath.length - 1];
    const applyCampArrival = () => {
      if (itemToDrop) {
        // Stashed in the chest, or left next to the camp when there is none (engine rule). The undo step was
        // taken when the hero set off.
        dispatch({ type: 'goToCamp', offer: [itemToDrop] }, undefined, { undo: false });
        setSelectedItemTypes([]);
      }
      setIsAnimatingLoot(false);
      if (level.mechanics.hasAir) {
        const landedPos = finalPos || lastPos;
        if (isAtAirRefillZone(level, landedPos, effectiveCampPos)) {
          revertMermanOnSurface();
          airRef.current = maxAir;
          setAir(maxAir);
        } else if (!alreadyAtCamp) {
          handlePostActionAir(landedPos.y, false, {
            nextInventory: inventoryRef.current,
            wasFullBeforeMove,
            preMoveItemCount,
            dropPos: landedPos
          });
        }
      }
      if (garden && finalPos) {
        updateGardenAdaptationAt(finalPos, stateRefs.current.litBraziers, lastPos, stateRefs.current.litBraziers);
      }
      if (chestConfig.enabled && (openChestOnArrival || (!itemToDrop && !level.mechanics.hasAir))) {
        setIsCampChestOpen(true);
      }
    };

    if (isCaveOrWalled && newPath.length > 1) {
      if (lastPos && finalPos && (lastPos.x !== finalPos.x || lastPos.y !== finalPos.y)) {
        triggerAirLossBubbles(lastPos.x, lastPos.y, wasFullBeforeMove);
      }
      const completed = await walkWaypointsStepByStep(newPath, lastPos, wasFullBeforeMove);
      if (!completed) return;
      applyCampArrival();
      return;
    }

    setIsAnimatingLoot(true);
    if (lastPos && finalPos && (lastPos.x !== finalPos.x || lastPos.y !== finalPos.y)) {
      triggerAirLossBubbles(lastPos.x, lastPos.y, wasFullBeforeMove);
      maybeTriggerWaterSplash(lastPos, finalPos);
    }

    setPathHistory(prev => {
      if (lastPos && finalPos && lastPos.x === finalPos.x && lastPos.y === finalPos.y) return prev;
      return [...prev, ...newPath];
    });

    scheduleTimeout(applyCampArrival, swimDuration);
  };

  const handleCampClick = (e: MouseEvent) => goToCamp(e, false);
  const handleOpenCampChest = (e: MouseEvent) => goToCamp(e, true);

  const handleCampItemClick = async (e: MouseEvent, campItem: CampItemState) => {
    e.stopPropagation();
    if (isVictorious || isDemonstrating || isAnimatingLoot || isRefillingAir || alertEntityId === 'out_of_air' || outOfAirModal || fishingCatch) return;

    const { fits } = canFitInInventory(inventoryRef.current, [], campItem.id);
    if (!fits) {
      triggerInventoryFullAlert(campItem.uid);
      return;
    }

    const wasFullBeforeMove = isHeavyDivingLoad(level, inventoryRef.current, isTransformedRef.current);
    const swimDuration = isDivingLevel(level)
      ? getDivingMoveDurationMs(level, 650, inventoryRef.current, isTransformedRef.current, wasFullBeforeMove)
      : ACTION_ANIM_MS;

    const isCaveOrWalled = Boolean(level.mechanics.isCaveType || level.mechanics.hasWalls);
    const lastPos = pathHistory[pathHistory.length - 1];
    const currentZone = lastPos?.zone || 1;
    const targetZone = campItem.zone ?? inferTargetZone(level, campItem.x, campItem.y, currentZone, puzzle?.geometry);
    let newPath = navigateTo(campItem.x, campItem.y, targetZone, level.campPos.depth || 3, false);
    if (!newPath || newPath.length === 0) {
      if (isCaveOrWalled) {
        const distToItem = lastPos ? Math.hypot(campItem.x - lastPos.x, campItem.y - lastPos.y) : Infinity;
        if (distToItem > 8) return;
        newPath = [{ x: lastPos.x, y: lastPos.y, depth: level.campPos.depth || 3, zone: targetZone }];
      } else {
        newPath = [{ x: campItem.x, y: campItem.y, depth: level.campPos.depth || 3, zone: targetZone }];
      }
    }

    if (isDivingLevel(level)) setMoveDurationMs(swimDuration);

    if (dolphinStateRef.current === 'idle_deep') {
      startDolphinReturn(false);
    }
    setAttachedEntityId(null);
    saveHistory();

    const finalPos = newPath[newPath.length - 1];
    const applyCampItemPickup = () => {
      // The undo step was taken when the hero set off for the item.
      const picked = dispatch({ type: 'pickUpItem', uid: campItem.uid }, undefined, { undo: false });
      const nextInv = picked?.state.inventory ?? inventoryRef.current;
      setIsAnimatingLoot(false);
      if (level.mechanics.hasAir) {
        handlePostActionAir(campItem.y, false, {
          nextInventory: nextInv,
          wasFullBeforeMove,
          dropPos: { x: finalPos.x, y: finalPos.y }
        });
      }
    };

    if (level.mechanics.isCaveType && newPath.length > 1) {
      if (lastPos && finalPos && (lastPos.x !== finalPos.x || lastPos.y !== finalPos.y)) {
        triggerAirLossBubbles(lastPos.x, lastPos.y, wasFullBeforeMove);
      }
      const completed = await walkWaypointsStepByStep(newPath, lastPos, wasFullBeforeMove);
      if (!completed) return;
      applyCampItemPickup();
      return;
    }

    setIsAnimatingLoot(true);
    if (lastPos && finalPos && (lastPos.x !== finalPos.x || lastPos.y !== finalPos.y)) {
      triggerAirLossBubbles(lastPos.x, lastPos.y, wasFullBeforeMove);
      maybeTriggerWaterSplash(lastPos, finalPos);
    }

    setPathHistory(prev => {
      if (lastPos && finalPos && lastPos.x === finalPos.x && lastPos.y === finalPos.y) return prev;
      return [...prev, ...newPath];
    });

    scheduleTimeout(applyCampItemPickup, swimDuration);
  };

  const handleCellClick = async (e: MouseEvent, targetX: number, targetY: number) => {
    e.stopPropagation();
    if (isVictorious || isDemonstrating || isAnimatingLoot || isCutsceneActive || isRefillingAir || alertEntityId === 'out_of_air' || outOfAirModal || fishingCatch) return;

    if (screens > 1 || screensX > 1 || useIsotropic || garden || level.mechanics.allowFreeMovement) {
      let isValidClick = true;
      let effectiveTargetX = targetX;
      let effectiveTargetY = targetY;
      let darkStepClamped = false;

      if (garden) {
        if (inspectedPortalSection !== null) {
          setInspectedPortalSection(null);
          return;
        }
        const curPos = pathHistory[pathHistory.length - 1] || effectiveCampPos;
        if (
          targetY < 4.5 ||
          targetX < 6.5 ||
          targetX > 93.5 ||
          isPointInGardenWallOrPond({ x: targetX, y: targetY })
        ) {
          // Outer courtyard wall/fence, terrace retaining walls, and Koi Pond water are impassable
          isValidClick = false;
        } else {
          const darkStep = clampGardenDarkStep(
            { x: targetX, y: targetY },
            curPos,
            ninjaBrazierPolys,
            ninjaSweepPoly,
            ninjaAdaptationMoves,
            resolvedNinjaGardenSettings.adaptMoves,
            ninjaLightningActive,
            GARDEN_SCREENS
          );
          effectiveTargetX = darkStep.point.x;
          effectiveTargetY = darkStep.point.y;
          darkStepClamped = darkStep.clamped;
        }
      }

      let hasCaveReveal = true;
      if (level.mechanics.isCaveType && polyPoints) {
        hasCaveReveal = isPointRevealed({ x: targetX, y: targetY * yScale }, {
          polygon: polyPoints,
          extraPolygons: extraLightPolygons.map(lp => lp.polygon),
          explored: exploredPolygonPointsList,
          mode: caveDarknessMode
        });
      }

      const hullClicks = seaView?.hullClicks;
      if (hullClicks) {
        if (hullClicks.isInsideShell(targetX, targetY)) {
          isValidClick = false;
        } else if (hullClicks.isInsideHull(targetX, targetY)) {
          const curPos = pathHistory[pathHistory.length - 1];
          const testPt = { x: targetX, y: targetY * yScale };
          const inCurrentLight =
            Boolean(polyPoints && isPointInVisibilityPolygon(testPt, polyPoints)) ||
            extraLightPolygons.some(lp => isPointInVisibilityPolygon(testPt, lp.polygon));
          const inExploredFog = exploredPolygonPointsList.some((pts) => (
            pts.length >= 3 && isPointInVisibilityPolygon(testPt, pts)
          ));
          const nearAndClear = Boolean(
            curPos &&
            Math.hypot(targetX - curPos.x, targetY - curPos.y) <= 26 &&
            !checkCollision(curPos, { x: targetX, y: targetY }, wallSegments)
          );
          if (!inCurrentLight && !inExploredFog && !nearAndClear) {
            isValidClick = false;
          }
        }
      }

      const resolveBreachClick = () =>
        level.mechanics.isCaveType && puzzle
          ? findCaveBreach({ levelId: level.id, puzzle, defeated }, pathHistory[pathHistory.length - 1], { x: targetX, y: targetY }, walkGeometry)
          : null;

      let directPeekBreach = null;
      if ((!isValidClick || (level.mechanics.isCaveType && !hasCaveReveal)) && level.mechanics.isCaveType && puzzle) {
        const candidateBreach = resolveBreachClick();
        if (
          candidateBreach &&
          candidateBreach.intent === 'peek' &&
          (!visibleEntitiesSet || visibleEntitiesSet.has(candidateBreach.rock.id))
        ) {
          directPeekBreach = candidateBreach;
          isValidClick = true;
        }
      }

      const indicatorId = Date.now();
      const indicatorX = directPeekBreach ? directPeekBreach.peepPoint.x : effectiveTargetX;
      const indicatorY = directPeekBreach ? directPeekBreach.peepPoint.y : effectiveTargetY;
      const showClickIndicator = (x: number, y: number, isValid: boolean) => {
        setClickIndicator({ x, y, isValid, id: indicatorId });
        scheduleTimeout(() => {
          setClickIndicator(prev => prev?.id === indicatorId ? null : prev);
        }, 750);
      };
      if (darkStepClamped) {
        setNinjaDarkStepCue({ x: effectiveTargetX, y: effectiveTargetY, id: indicatorId });
        scheduleTimeout(() => {
          setNinjaDarkStepCue(prev => prev?.id === indicatorId ? null : prev);
        }, 950);
      }

      if (!isValidClick) {
        showClickIndicator(indicatorX, indicatorY, false);
        return;
      }

      if (seaHull && isTransformedRef.current && seaHull.isInAirPocket(effectiveTargetX, effectiveTargetY)) {
        showClickIndicator(indicatorX, indicatorY, false);
        triggerAirPocketBlocked();
        return;
      }

      const wasFullBeforeMove = isHeavyDivingLoad(level, inventoryRef.current, isTransformedRef.current);

      if (dolphinStateRef.current === 'idle_deep') {
        startDolphinReturn(false);
      }
      setAttachedEntityId(null);

      const currentZone = pathHistory[pathHistory.length - 1].zone || 1;
      const targetZone = inferTargetZone(level, effectiveTargetX, effectiveTargetY, currentZone, puzzle?.geometry);

      const startP = pathHistory[pathHistory.length - 1];
      let newPath = directPeekBreach
        ? directPeekBreach.path
        : navigateTo(effectiveTargetX, effectiveTargetY, targetZone, 3, false);

      if (
        newPath &&
        newPath.length > 0 &&
        level.mechanics.isCaveType &&
        polyPoints &&
        !hasCaveReveal &&
        !directPeekBreach
      ) {
        const stepLimit = Math.max(18, activeTorchRadius * 0.9);
        const clampedStep = clampCaveWaypointsToLightRadius(startP, newPath, stepLimit, yScale);
        newPath = clampedStep.waypoints;
        if (newPath.length > 0) {
          const clampedEnd = newPath[newPath.length - 1];
          effectiveTargetX = clampedEnd.x;
          effectiveTargetY = clampedEnd.y;
        }
      }

      if (!newPath || newPath.length === 0) {
        if (directPeekBreach) {
          showClickIndicator(indicatorX, indicatorY, true);
          return; // Already centered in the peek spot
        }
        const blockedBreach = resolveBreachClick();
        if (blockedBreach) {
          setClickIndicator(
            blockedBreach.path.length > 0
              ? { x: blockedBreach.peepPoint.x, y: blockedBreach.peepPoint.y, isValid: true, id: indicatorId }
              : null
          );
          if (blockedBreach.path.length > 0) {
            scheduleTimeout(() => {
              setClickIndicator(prev => prev?.id === indicatorId ? null : prev);
            }, 750);
            saveHistory();
            const completed = await walkWaypointsStepByStep(blockedBreach.path, startP, wasFullBeforeMove);
            if (!completed) return;
            setIsAnimatingLoot(false);
          }
          if (blockedBreach.intent === 'squeeze') {
            triggerSqueezeFeedback(blockedBreach.rock.id, blockedBreach.nudgePoint, blockedBreach.rock.zone);
          }
          return;
        }
        const zone2GatekeeperId = levelRules.zone2GatekeeperId;
        if (zone2GatekeeperId && !unlockedZones.includes(2) && targetZone === 2) {
          const gateEnt = puzzle?.puzzleEntities.find(e => e.id === zone2GatekeeperId);
          if (gateEnt) {
            setSelectedEntityId(zone2GatekeeperId);
            setAlertEntityId(zone2GatekeeperId);
            scheduleTimeout(() => clearAlertIfStill(zone2GatekeeperId), ALERT_DURATION_MS);
          }
        }
        if (level.mechanics.hasWalls || level.mechanics.isCaveType) {
          showClickIndicator(targetX, targetY, false);
        }
        return;
      }

      const finalDest = newPath[newPath.length - 1];
      showClickIndicator(
        directPeekBreach ? directPeekBreach.peepPoint.x : finalDest.x,
        directPeekBreach ? directPeekBreach.peepPoint.y : finalDest.y,
        true
      );

      saveHistory();

      triggerAirLossBubbles(startP.x, startP.y, wasFullBeforeMove);

      const lastP: Point2D = newPath[newPath.length - 1];
      const onFloorArrive = () => {
        setIsAnimatingLoot(false);
        if (sea?.fishSchools && fishingMode === 'chase') {
          const arrivalNow = Date.now();
          const fishToSpook = schoolsOfFishRef.current.filter(f =>
            shouldSpookFishFromPoint(f, lastP, arrivalNow, isTransformedRef.current)
          );
          fishToSpook.forEach(f => spookFishById(f.id));
        }

        if (level.mechanics.hasAir) {
          handlePostActionAir(effectiveTargetY, false, { wasFullBeforeMove, dropPos: lastP });
        }
        if (garden) {
          updateGardenAdaptationAt(lastP, stateRefs.current.litBraziers, startP, stateRefs.current.litBraziers);
          ninjaScatterNonceRef.current += 1;
          if (ninjaScatterNonceRef.current % 3 === 0) {
            setNinjaCritters(prev => {
              if (prev.length === 0) return prev;
              const picked = prev[ninjaScatterNonceRef.current % prev.length];
              return hopCritters(prev, `critter_walk_${ninjaScatterNonceRef.current}`, picked.id, {
                startled: false,
                nowMs: Date.now()
              });
            });
          }
        }
      };

      if (garden) {
        walkWaypointsStepByStep(newPath, startP, wasFullBeforeMove, onFloorArrive);
        return;
      }

      const completed = await walkWaypointsStepByStep(newPath, startP, wasFullBeforeMove);
      if (!completed) return;
      onFloorArrive();
    } else {
      if (sea?.hasSurface && Math.abs(targetY - level.campPos.y) < 5) {
        handlePostActionAir(targetY);
      }
    }
  };

  const toggleInventoryType = (itemId: string) => {
    if (isDemonstrating || isAnimatingLoot || isCutsceneActive || isRefillingAir || outOfAirModal || fishingCatch) return;
    if (chestConfig.enabled && isCampChestOpen) {
      handleStoreToCampChest(itemId, false);
      return;
    }
    setInspectedPortalSection(null);
    if (selectedItemTypes.includes(itemId)) setSelectedItemTypes(prev => prev.filter(i => i !== itemId));
    else setSelectedItemTypes(prev => [...prev, itemId]);
  };

  const getCustomEntityMovement = useCallback((ent: PuzzleEntity): CustomEntityMovement | null => {
    if (ent.id === 'sea_witch' && transformCinematic && !witchCameoActive) {
      return {
        x: transformCinematic.fromX,
        y: transformCinematic.fromY,
        rotate: 0,
        flip: transformCinematic.fromX > transformCinematic.heroX,
        isActiveMotion: false
      };
    }
    if (!sea?.hasDolphin) return null;
    if (ent.id === DOLPHIN_ID) {
      const state = dolphinStateRef.current;

      if (state === 'diving') {
        const startY = dolphinAnimRef.current.startY || 22;
        const targetY = dolphinAnimRef.current.targetY || 58;
        const rawProg = Math.min(1, Math.max(0, (dolphinYPos - startY) / Math.max(1, targetY - startY)));
        const waveX = 50 + Math.sin(rawProg * Math.PI * 2.5) * 14;
        const isMovingLeft = Math.cos(rawProg * Math.PI * 2.5) < 0;
        const diveTilt = 28 * (isMovingLeft ? -1 : 1);
        return { x: waveX, y: dolphinYPos, rotate: diveTilt, flip: !isMovingLeft, isActiveMotion: true };
      }

      if (state === 'rising') {
        const startY = dolphinAnimRef.current.startY || 58;
        const targetY = dolphinAnimRef.current.targetY || 22;
        const rawProg = Math.min(1, Math.max(0, (startY - dolphinYPos) / Math.max(1, startY - targetY)));
        const waveX = 50 + Math.sin(rawProg * Math.PI * 2.5) * 14;
        const isMovingLeft = Math.cos(rawProg * Math.PI * 2.5) < 0;
        const riseTilt = -28 * (isMovingLeft ? -1 : 1);
        return { x: waveX, y: dolphinYPos, rotate: riseTilt, flip: !isMovingLeft, isActiveMotion: true };
      }

      if (state === 'idle_deep') {
        return { x: 50, y: 58, rotate: 0, flip: false, isActiveMotion: false };
      }

      return { x: ent.x || 50, y: ent.y || 22, rotate: 0, flip: false, isActiveMotion: false };
    }
    return null;
  }, [sea, defeated, transformCinematic, witchCameoActive, dolphinYPos]);

  const handleLightBrazier = async (brazier: CaveBrazier, e: MouseEvent) => {
    e.stopPropagation();
    if (isVictorious || isDemonstrating || isAnimatingLoot || isRefillingAir || alertEntityId === 'out_of_air' || outOfAirModal || fishingCatch) return;
    if (!puzzle) return;

    // The engine decides (`cave_shared` `lightBrazier`): a locked zone names the gate that opens it.
    const lightAction = { type: 'lightBrazier', brazierId: brazier.id };
    const decision = prepare(lightAction);
    if (!decision) return;
    if (decision.rejected) {
      const blockingGateId = decision.rejected.entityId ?? null;
      setAlertEntityId(blockingGateId);
      scheduleTimeout(() => clearAlertIfStill(blockingGateId), ALERT_DURATION_MS);
      return;
    }

    const newPath = navigateTo(brazier.x, brazier.y, brazier.zone, 3, false);
    if (!newPath || newPath.length === 0) return;

    saveHistory();
    const lastPos = pathHistory[pathHistory.length - 1];
    const finalPos = newPath[newPath.length - 1];
    // On arrival: the step is committed (the undo entry was taken above) and the View shows the flame.
    const lightOnArrival = () => {
      const lit = dispatch(
        { ...lightAction, arrivalPos: { x: finalPos.x, y: finalPos.y, zone: finalPos.zone ?? brazier.zone } },
        undefined,
        { undo: false }
      );
      const litEvent = lit && findEngineEvent(lit, 'LevelEvent');
      if (litEvent?.name === 'brazierLit') {
        setLitBraziers(prev => (prev.includes(brazier.id) ? prev : [...prev, brazier.id]));
      }
    };
    if (level.mechanics.isCaveType && newPath.length > 1) {
      const completed = await walkWaypointsStepByStep(newPath, lastPos, false);
      if (!completed) return;
      setIsAnimatingLoot(false);
      lightOnArrival();
      return;
    }

    const moveDist = lastPos && finalPos ? Math.hypot(finalPos.x - lastPos.x, finalPos.y - lastPos.y) : 0;
    setMoveDurationMs(Math.min(700, Math.max(180, Math.round(moveDist * 14))));
    setPathHistory(prev => {
      if (lastPos && finalPos && lastPos.x === finalPos.x && lastPos.y === finalPos.y) return prev;
      return [...prev, ...newPath];
    });
    lightOnArrival();
  };

  return {
    campChestItems,
    handleStoreToCampChest,
    handleTakeFromCampChest,
    handleDropItemInWater,
    handleCampClick,
    handleOpenCampChest,
    handleCampItemClick,
    handleCellClick,
    toggleInventoryType,
    getCustomEntityMovement,
    handleLightBrazier
  };
}
