import { useCallback, useRef, type Dispatch, type MouseEvent, type MutableRefObject, type SetStateAction } from 'react';
import {
  ACTION_ANIM_MS,
  ALERT_DURATION_MS,
  INK_FOG_DURATION_MS,
  UNDERWATER_INSPECT_MOVES_HERO
} from '../../constants.ts';
import { isSegmentedRock } from '../../logic/rules.ts';
import {
  getDivingMoveDurationMs,
  isDivingLevel,
  isHeavyDivingLoad,
  isPointIlluminatedByWildLight,
  shouldRefillAirOnTrade
} from '../../logic/underwater.ts';
import {
  findCaveBreach,
  findEngineEvent,
  hasEngineEvent,
  resolveRockSegment,
  selectOccluderType,
  type Action,
  type EngineEvent,
  type InteractAction,
  type LevelRules,
  type NinjaGardenConfig,
  type SeaConfig,
  type SeaViewConfig,
  type StepResult,
  type WalkGeometry
} from '../../engine/index.ts';
import { GARDEN_SCREENS } from '../../levels/ninja_garden/data.ts';
import {
  computeGardenWalkDurationMs,
  isGardenPointClickable,
  isPortalSectionMatched,
  type BrazierLightPolygon
} from '../../levels/ninja_garden/logic.ts';
import type { NinjaGardenSettings } from '../../levels/ninja_garden/presets.ts';
import { DOLPHIN_ID } from '../../levels/sea_shared/rules.ts';
import type { EventPlayer } from '../useGameEngine.ts';
import type { TransformCinematicState } from '../WorldViewport.tsx';
import { isClamEntity } from './usePuzzleLifecycle.ts';
import type {
  AlertReason,
  ClickIndicatorState,
  CollarBounds,
  CustomEntityMovement,
  FlyingItemState,
  GameHistoryEntry,
  LevelDefinition,
  PathHistoryPoint,
  Point2D,
  PortalStoneOrientation,
  PuzzleData,
  PuzzleEntity,
  Waypoint
} from '../../types/index.ts';

export interface UseEntityInteractionParams {
  level: LevelDefinition;
  levelRules: LevelRules;
  puzzle: PuzzleData | null;
  sea: SeaConfig | null;
  seaView: SeaViewConfig | null;
  garden: NinjaGardenConfig | null;
  maxAir: number;
  useIsotropic: boolean;
  walkGeometry: WalkGeometry;
  pathHistory: PathHistoryPoint[];
  defeated: string[];
  buriedEntities: string[];
  selectedItemTypes: string[];
  selectedEntityId: string | null;
  selectedRockSegment: { entityId: string; segmentIndex: number } | null;
  attachedEntityId: string | null;
  isVictorious: boolean;
  isDemonstrating: boolean;
  isAnimatingLoot: boolean;
  isCutsceneActive: boolean;
  isRefillingAir: boolean;
  alertEntityId: string | number | null;
  outOfAirModal: unknown;
  fishingCatch: unknown;
  ninjaBrazierPolys: BrazierLightPolygon[];
  ninjaSweepPoly: Point2D[] | null;
  ninjaAdaptationMoves: number;
  resolvedNinjaGardenSettings: NinjaGardenSettings;
  ninjaLightningActive: boolean;
  inventoryRef: { readonly current: string[] };
  isTransformedRef: MutableRefObject<boolean>;
  hasUnlockedMermanRef: MutableRefObject<boolean>;
  hasTransformedOnceRef: MutableRefObject<boolean>;
  airRef: MutableRefObject<number>;
  dolphinStateRef: MutableRefObject<string>;
  dolphinYPosRef: MutableRefObject<number>;
  wildLightSourcesRef: MutableRefObject<Point2D[]>;
  ninjaPortalPlacedRef: MutableRefObject<Record<number, string>>;
  ninjaPortalOrientationsRef: MutableRefObject<Record<number, PortalStoneOrientation>>;
  stateRefs: MutableRefObject<{ pathHistory: PathHistoryPoint[]; litBraziers: string[] }>;
  prepare: (action: Action) => StepResult | null;
  commit: (
    result: StepResult,
    action: Action,
    play?: EventPlayer,
    options?: { view?: GameHistoryEntry }
  ) => void;
  present: (filter?: (event: EngineEvent) => boolean) => void;
  captureViewSnapshot: (pathHistoryOverride?: PathHistoryPoint[]) => GameHistoryEntry;
  getCustomEntityMovement: (ent: PuzzleEntity) => CustomEntityMovement | null;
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
  triggerAirPocketBlocked: () => void;
  triggerAirLossBubbles: (x: number, y: number, isHeavy?: boolean, count?: number) => void;
  maybeTriggerWaterSplash: (fromPos: Point2D, toPos: Point2D) => void;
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
  startDolphinDive: () => void;
  startDolphinReturn: (attachPlayer?: boolean) => void;
  updateGardenAdaptationAt: (pos: Point2D, litBraziers: string[], prevPos: Point2D, prevLitBraziers: string[]) => void;
  triggerVictory: (outcome?: string) => void;
  triggerUnderwaterGoalVictory: () => void;
  triggerNinjaGardenPortalVictory: (pos: Point2D) => void;
  triggerRiverRaftVictory: () => void;
  launchFlyingReward: (
    input: {
      itemId?: string;
      spriteSrc?: string;
      emoji: string;
      x: number;
      y: number;
      count?: number;
      zIndex?: number;
    },
    delayMs: number,
    onComplete: () => void
  ) => void;
  setAttachedEntityId: Dispatch<SetStateAction<string | null>>;
  setSelectedEntityId: Dispatch<SetStateAction<string | null>>;
  setSelectedItemTypes: Dispatch<SetStateAction<string[]>>;
  setSelectedRockSegment: Dispatch<SetStateAction<{ entityId: string; segmentIndex: number } | null>>;
  setAlertReason: Dispatch<SetStateAction<AlertReason>>;
  setAlertEntityId: Dispatch<SetStateAction<string | number | null>>;
  setIsAnimatingLoot: Dispatch<SetStateAction<boolean>>;
  setTempPlayerPos: Dispatch<SetStateAction<PathHistoryPoint | null>>;
  setClickIndicator: Dispatch<SetStateAction<ClickIndicatorState | null>>;
  setInspectedPortalSection: Dispatch<SetStateAction<number | null>>;
  setBuriedEntities: Dispatch<SetStateAction<string[]>>;
  setOpeningCrateIds: Dispatch<SetStateAction<Record<string, boolean>>>;
  setAnimatingEntities: Dispatch<SetStateAction<string[]>>;
  setMassFlyingTreasures: Dispatch<SetStateAction<FlyingItemState[]>>;
  setIsMagicAnimating: Dispatch<SetStateAction<boolean>>;
  setMoveDurationMs: Dispatch<SetStateAction<number>>;
  setCinematicZoom: Dispatch<SetStateAction<{ scale: number; worldX: number; worldY: number; durationMs?: number } | null>>;
  setTransformCinematic: Dispatch<SetStateAction<TransformCinematicState | null>>;
  setIsTransformed: Dispatch<SetStateAction<boolean>>;
  setHasUnlockedMerman: Dispatch<SetStateAction<boolean>>;
  setAir: Dispatch<SetStateAction<number>>;
  setHasDeepTreasure: Dispatch<SetStateAction<boolean>>;
  setBreakingRockSegment: Dispatch<SetStateAction<Record<string, number | null>>>;
  setFlyingItem: Dispatch<SetStateAction<FlyingItemState | null>>;
  setCrackingRockIds: Dispatch<SetStateAction<Record<string, boolean>>>;
  setBreakingRockIds: Dispatch<SetStateAction<Record<string, boolean>>>;
  setBridgingChasmIds: Dispatch<SetStateAction<Record<string, boolean>>>;
  setWaterfallOutcome: Dispatch<SetStateAction<'sea' | 'cave' | null>>;
  setWaterfallRaftSailing: Dispatch<SetStateAction<boolean>>;
  setPathHistory: Dispatch<SetStateAction<PathHistoryPoint[]>>;
  setInkFogEntities: Dispatch<SetStateAction<Set<string>>>;
}

export function useEntityInteraction(p: UseEntityInteractionParams) {
  const {
    level, levelRules, puzzle, sea, seaView, garden, maxAir, useIsotropic, walkGeometry,
    pathHistory, defeated, buriedEntities, selectedItemTypes, selectedEntityId,
    selectedRockSegment, attachedEntityId, isVictorious, isDemonstrating, isAnimatingLoot,
    isCutsceneActive, isRefillingAir, alertEntityId, outOfAirModal, fishingCatch,
    ninjaBrazierPolys, ninjaSweepPoly, ninjaAdaptationMoves, resolvedNinjaGardenSettings,
    ninjaLightningActive, inventoryRef, isTransformedRef, hasUnlockedMermanRef,
    hasTransformedOnceRef, airRef, dolphinStateRef, dolphinYPosRef, wildLightSourcesRef,
    ninjaPortalPlacedRef, ninjaPortalOrientationsRef, stateRefs, prepare, commit, present,
    captureViewSnapshot, getCustomEntityMovement, navigateTo, walkWaypointsStepByStep,
    scheduleTimeout, clearAlertIfStill, saveHistory, triggerInventoryFullAlert,
    triggerSqueezeFeedback, triggerAirPocketBlocked, triggerAirLossBubbles,
    maybeTriggerWaterSplash, handlePostActionAir, startDolphinDive, startDolphinReturn,
    updateGardenAdaptationAt, triggerVictory, triggerUnderwaterGoalVictory,
    triggerNinjaGardenPortalVictory, triggerRiverRaftVictory, launchFlyingReward,
    setAttachedEntityId, setSelectedEntityId, setSelectedItemTypes, setSelectedRockSegment,
    setAlertReason, setAlertEntityId, setIsAnimatingLoot, setTempPlayerPos, setClickIndicator,
    setInspectedPortalSection, setBuriedEntities, setOpeningCrateIds, setAnimatingEntities,
    setMassFlyingTreasures, setIsMagicAnimating, setMoveDurationMs, setCinematicZoom,
    setTransformCinematic, setIsTransformed, setHasUnlockedMerman, setAir, setHasDeepTreasure,
    setBreakingRockSegment, setFlyingItem, setCrackingRockIds, setBreakingRockIds,
    setBridgingChasmIds, setWaterfallOutcome, setWaterfallRaftSailing, setPathHistory,
    setInkFogEntities
  } = p;

  const handleInteractRef = useRef<((entity: PuzzleEntity, e: MouseEvent, segmentIndex?: number) => void) | null>(null);
  const handleInteractStable = useCallback(
    (entity: PuzzleEntity, e: MouseEvent, segmentIndex?: number) => {
      handleInteractRef.current?.(entity, e, segmentIndex);
    },
    []
  );

  const handleInteract = async (entity: PuzzleEntity, e: MouseEvent, segmentIndex?: number) => {
    e.stopPropagation();
    if (isVictorious || isDemonstrating || isAnimatingLoot || isCutsceneActive || isRefillingAir || alertEntityId === 'out_of_air' || outOfAirModal || fishingCatch) return;
    if (!puzzle) return;

    const preMoveItemCount = inventoryRef.current.length;
    const wasFullBeforeMove = isHeavyDivingLoad(level, inventoryRef.current, isTransformedRef.current);
    const interactSwimDuration = isDivingLevel(level)
      ? getDivingMoveDurationMs(level, 500, inventoryRef.current, isTransformedRef.current, wasFullBeforeMove)
      : ACTION_ANIM_MS;

    if (attachedEntityId && attachedEntityId !== entity.id) setAttachedEntityId(null);
    if (dolphinStateRef.current === 'idle_deep' && entity.id !== 'dolphin_1') {
      startDolphinReturn(false);
    }

    let targetY = entity.y;

    if (sea?.hasDolphin && entity.id === DOLPHIN_ID) {
      const cm = getCustomEntityMovement(entity);
      if (cm) targetY = cm.y;
    }

    // The engine decides what the click does; the rest of this handler plays it.
    const isWildLit = isPointIlluminatedByWildLight(level, entity, wildLightSourcesRef.current);
    const interactAction: InteractAction = {
      type: 'interact',
      entityId: entity.id,
      offer: [...selectedItemTypes],
      ...(typeof segmentIndex === 'number' ? { segment: segmentIndex } : {}),
      inspectInPlace:
        selectedEntityId === entity.id || ((!isDivingLevel(level) || !UNDERWATER_INSPECT_MOVES_HERO) && isWildLit),
      ...(targetY !== entity.y ? { entityPos: { x: entity.x, y: targetY } } : {})
    };
    const result = prepare(interactAction);
    if (!result) return;
    const rejectedReason = result.rejected?.reason ?? null;
    const heroWalks = result.events.some(ev => ev.type === 'HeroMoved');

    if (rejectedReason === 'requires_human') {
      triggerAirPocketBlocked();
      return;
    }

    const isBlockedByTransformation = rejectedReason === 'requires_transformation';
    if (isBlockedByTransformation && selectedItemTypes.length === 0) {
      setSelectedEntityId(prev => prev === entity.id ? null : entity.id);
      return;
    }

    if (rejectedReason === 'zone_locked' || isBlockedByTransformation) {
      // Peeking (caves): a creature across a barrier, clicked with empty hands, shows what it wants without moving.
      if (!isBlockedByTransformation && hasEngineEvent(result, 'EntityInspected')) {
        setSelectedRockSegment(null);
        setSelectedEntityId(prev => prev === entity.id ? null : entity.id);
        return;
      }

      setSelectedItemTypes([]);
      setSelectedEntityId(prev => prev === entity.id ? null : entity.id);

      // The blocking gatekeeper (or the Sea Witch) named by the engine.
      const targetAlert = puzzle.puzzleEntities.find(ent => ent.id === result.rejected?.entityId) || entity;

      if (level.mechanics.isCaveType && !isBlockedByTransformation) {
        const startPos = pathHistory[pathHistory.length - 1];
        const breach = findCaveBreach({ levelId: level.id, puzzle, defeated }, startPos, { x: entity.x, y: targetY }, walkGeometry);
        if (breach) {
          if (breach.path.length > 0) {
            saveHistory();
            const completed = await walkWaypointsStepByStep(breach.path, startPos, wasFullBeforeMove);
            if (!completed) return;
            setIsAnimatingLoot(false);
          }
          triggerSqueezeFeedback(breach.rock.id, breach.nudgePoint, breach.rock.zone);
          return;
        }
        setAlertReason(null);
        setAlertEntityId(targetAlert.id);
        scheduleTimeout(() => clearAlertIfStill(targetAlert.id), ALERT_DURATION_MS);
        return;
      }

      if (useIsotropic && !isBlockedByTransformation) {
        setAlertEntityId(targetAlert.id);
        scheduleTimeout(() => clearAlertIfStill(targetAlert.id), ALERT_DURATION_MS);
        return;
      }

      setIsAnimatingLoot(true);

      const prevPoint = pathHistory[pathHistory.length - 1];
      let alertX = (targetAlert.roamClass && !targetAlert.roamClass.includes('elevator')) ? 50 : targetAlert.x;
      let alertY = targetAlert.roamClass?.includes('elevator') ? targetY : targetAlert.y;

      if (!targetAlert.roamClass) {
        const dx = alertX - prevPoint.x;
        const dy = alertY - prevPoint.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > 0) {
          alertX = alertX - (dx / dist) * 3.5;
          alertY = alertY - (dy / dist) * 3.5;
        }
      }

      setTempPlayerPos({ x: alertX, y: alertY, depth: 3 });
      scheduleTimeout(() => {
        setAlertEntityId(targetAlert.id);
        scheduleTimeout(() => {
          clearAlertIfStill(targetAlert.id);
          setTempPlayerPos(null);
          scheduleTimeout(() => setIsAnimatingLoot(false), 700);
        }, ALERT_DURATION_MS);
      }, 700);
      return;
    }

    // Nothing else stops the hero before moving: a rock with no segment left, an unknown entity, an item that
    // is not in the backpack, a hidden ninja (none of these are reachable from the UI).
    if (rejectedReason && !heroWalks && rejectedReason !== 'requirements_unmet') return;

    const segmentedRock = isSegmentedRock(entity);
    const targetSegIndex = segmentedRock ? resolveRockSegment(entity, defeated, segmentIndex) : -1;
    const lastPos = pathHistory[pathHistory.length - 1];
    if (
      garden &&
      entity.id.startsWith('pickup_') &&
      !entity.isShiny &&
      lastPos &&
      !isGardenPointClickable(
        { x: entity.x, y: targetY },
        lastPos,
        ninjaBrazierPolys,
        ninjaSweepPoly,
        ninjaAdaptationMoves,
        resolvedNinjaGardenSettings.adaptMoves,
        ninjaLightningActive,
        GARDEN_SCREENS
      )
    ) {
      const indicatorId = Date.now();
      setClickIndicator({ x: entity.x, y: targetY, isValid: false, id: indicatorId });
      scheduleTimeout(() => setClickIndicator(prev => prev?.id === indicatorId ? null : prev), 750);
      return;
    }
    if (!heroWalks && hasEngineEvent(result, 'LevelEvent', ev => ev.name === 'portalInspected')) {
      // Ninja Garden: clicking the Moon Gate opens its first open / mismatched socket.
      const sections = entity.portalSections || [];
      const firstTarget =
        sections.find(s => !ninjaPortalPlacedRef.current[s.index]) ||
        sections.find(
          s =>
            !isPortalSectionMatched(
              s,
              ninjaPortalPlacedRef.current[s.index],
              ninjaPortalOrientationsRef.current[s.index]
            )
        );
      if (firstTarget) {
        setInspectedPortalSection(prev => (prev === firstTarget.index ? null : firstTarget.index));
      }
      return;
    }
    if (!heroWalks && rejectedReason === 'requirements_unmet') {
      // Refused on the spot (an item offered to the Moon Gate itself instead of a socket).
      setAlertEntityId(entity.id);
      scheduleTimeout(() => clearAlertIfStill(entity.id), 650);
      return;
    }

    // Requirement bubble shown without walking (nearby, already selected, or lit).
    if (!heroWalks && hasEngineEvent(result, 'EntityInspected')) {
      if (isClamEntity(entity) && selectedEntityId !== entity.id && !buriedEntities.includes(entity.id)) {
        saveHistory();
        setBuriedEntities(prev => (prev.includes(entity.id) ? prev : [...prev, entity.id]));
      }
      if (segmentedRock && targetSegIndex >= 0) {
        const sameSegSelected =
          selectedEntityId === entity.id &&
          selectedRockSegment?.entityId === entity.id &&
          selectedRockSegment.segmentIndex === targetSegIndex;
        if (sameSegSelected) {
          setSelectedEntityId(null);
          setSelectedRockSegment(null);
        } else {
          setSelectedEntityId(entity.id);
          setSelectedRockSegment({ entityId: entity.id, segmentIndex: targetSegIndex });
        }
      } else {
        setSelectedRockSegment(null);
        const wasAlreadySelected = selectedEntityId === entity.id;
        setSelectedEntityId(prev => prev === entity.id ? null : entity.id);
        if (entity.isGatekeeper && !defeated.includes(entity.id) && wasAlreadySelected) {
          setAlertEntityId(entity.id);
          scheduleTimeout(() => clearAlertIfStill(entity.id), ALERT_DURATION_MS);
        }
      }
      return;
    }

    const walkTo = findEngineEvent(result, 'HeroMoved');
    if (!walkTo) return;
    // Where the engine sends the hero (a segmented rock: the clicked segment) and what the walk goes around.
    const targetX = walkTo.to.x;
    const approachY = walkTo.to.y;
    const occluderType = selectOccluderType(level.id, entity);
    const isRock = occluderType === 'rock';
    const isChasm = occluderType === 'chasm';
    const newPath = navigateTo(targetX, approachY, entity.zone, 3, true, occluderType, entity.collarBounds || null);
    if (!newPath || newPath.length === 0) return;
    const finalPos = newPath[newPath.length - 1];
    const preWalkPathHistory = [...stateRefs.current.pathHistory];
    const shouldStepCaveWalk = Boolean((level.mechanics.isCaveType || seaView?.stepWalk) && newPath.length > 1);
    const shouldStepGardenWalk =
      Boolean(garden) &&
      newPath.length > 0 &&
      Boolean(
        lastPos &&
          finalPos &&
          Math.hypot(finalPos.x - lastPos.x, (finalPos.y - lastPos.y) * GARDEN_SCREENS) > 2.5
      );
    const historyPathOverride = (shouldStepCaveWalk || shouldStepGardenWalk) ? preWalkPathHistory : undefined;
    // Same decision, with the hero landing where the walk actually ends (loot that does not fit lands there).
    const arrivalAction: InteractAction = {
      ...interactAction,
      arrivalPos: { x: finalPos.x, y: finalPos.y, zone: finalPos.zone ?? entity.zone }
    };
    const arrivalResult = prepare(arrivalAction) ?? result;

    const triggerTransientContainerOpen = (durationMs: number, finishPostAction: boolean) => {
      setOpeningCrateIds(prev => ({ ...prev, [entity.id]: true }));
      setAnimatingEntities(prev => (prev.includes(entity.id) ? prev : [...prev, entity.id]));
      scheduleTimeout(() => {
        setOpeningCrateIds(prev => {
          const copy = { ...prev };
          delete copy[entity.id];
          return copy;
        });
        setAnimatingEntities(prev => prev.filter(id => id !== entity.id));
        if (finishPostAction) {
          setIsAnimatingLoot(false);
          handlePostActionAir(targetY, false, { wasFullBeforeMove, preMoveItemCount, dropPos: finalPos });
        }
      }, durationMs);
    };

    const completeInteractAtArrival = () => {
      if (garden && finalPos && (!lastPos || lastPos.x !== finalPos.x || lastPos.y !== finalPos.y)) {
        updateGardenAdaptationAt(finalPos, stateRefs.current.litBraziers, lastPos, stateRefs.current.litBraziers);
      }

      // Under the Sea: a human reaching the Giant Octopus on the last breath is refused (engine rule); the swim
      // there is still paid for, which drowns the hero.
      if (rejectedReason === 'not_enough_air') {
        setSelectedItemTypes([]);
        setSelectedEntityId(null);
        setIsAnimatingLoot(true);
        scheduleTimeout(() => {
          setIsAnimatingLoot(false);
          handlePostActionAir(targetY, false, { wasFullBeforeMove, preMoveItemCount, dropPos: finalPos });
        }, interactSwimDuration);
        return;
      }
      // Committing takes the undo step (when the step is one), with the View as it was before the walk.
      commit(arrivalResult, arrivalAction, playInteractArrival, { view: captureViewSnapshot(historyPathOverride) });
    };

    /** Event player for an interaction, run when the hero arrives: animations + applying the engine's events. */
    const playInteractArrival: EventPlayer = (res) => {
      const isSearchableContainer = entity.containerType === 'crate' || entity.containerType === 'mound';
      const victory = findEngineEvent(res, 'Victory');
      /** Shows the engine's defeat tokens (phases, segments, the entity itself). */
      const applyDefeats = (onlyEntityId = entity.id) => {
        present(ev => ev.type === 'EntityDefeated' && ev.entityId === onlyEntityId);
      };
      const applyZoneUnlocks = () => {
        present(ev => ev.type === 'ZoneUnlocked');
      };
      /** Shows whatever the step changed that is not shown yet (the reward landing, loot on the floor). */
      const showRest = () => present();
      const granted = findEngineEvent(res, 'ItemsGranted', ev => ev.entityId === entity.id);
      const dropped = findEngineEvent(res, 'ItemsDropped', ev => ev.entityId === entity.id);

      if (hasEngineEvent(res, 'EntityRevisited') || hasEngineEvent(res, 'ContainerOpened', ev => ev.revisit)) {
        if (isSearchableContainer) {
          setIsAnimatingLoot(true);
          triggerTransientContainerOpen(550, true);
          return;
        }
        if (entity.id === 'dolphin_1') {
          if (dolphinStateRef.current === 'idle_deep' || dolphinYPosRef.current > 40) {
            startDolphinReturn(true);
          } else {
            startDolphinDive();
          }
          return;
        }
        if (entity.roamClass?.includes('elevator')) {
          setAttachedEntityId(entity.id);
        }
        if (sea?.hasSurface && entity.isVent) {
          setIsAnimatingLoot(true);
          setAnimatingEntities(prev => [...prev, entity.id]);
          scheduleTimeout(() => {
            setIsAnimatingLoot(false);
            setAnimatingEntities(prev => prev.filter(id => id !== entity.id));
            handlePostActionAir(targetY, true, { wasFullBeforeMove, preMoveItemCount, dropPos: finalPos });
          }, interactSwimDuration);
        } else {
          handlePostActionAir(targetY, Boolean(entity.isVent), { wasFullBeforeMove, preMoveItemCount, dropPos: finalPos });
        }
        return;
      }

      if (entity.isPreset && !entity.isGatekeeper) {
        const rewardCount = Math.max(1, Number(entity.rewardCount) || 1);
        if (rejectedReason === 'inventory_full') {
          triggerInventoryFullAlert(entity.id);
          return;
        }

        setIsAnimatingLoot(true);

        if (entity.isExit) {
          applyDefeats();
          scheduleTimeout(() => {
            triggerVictory();
            setIsAnimatingLoot(false);
            handlePostActionAir(targetY, false, { wasFullBeforeMove, dropPos: finalPos });
          }, ACTION_ANIM_MS);
          return;
        }

        const hoard = findEngineEvent(res, 'TreasureHoardCollected');
        if (hoard) {
          const allTreasures = hoard.entityIds.flatMap(id => puzzle.puzzleEntities.filter(t => t.id === id));
          setMassFlyingTreasures(allTreasures.map((t, idx) => ({ itemId: t.reward || t.id, spriteSrc: t.spriteSrc, emoji: t.emoji || '💎', x: t.x, y: t.y, delay: idx * 150 })));
          showRest();
          scheduleTimeout(() => {
            triggerVictory();
            setMassFlyingTreasures([]);
            setIsAnimatingLoot(false);
            handlePostActionAir(targetY, false, { wasFullBeforeMove, dropPos: finalPos });
          }, ACTION_ANIM_MS + (allTreasures.length * 150));
          return;
        }

        if (entity.reward) {
          if (isSearchableContainer) {
            setOpeningCrateIds(prev => ({ ...prev, [entity.id]: true }));
          }
          setAnimatingEntities(prev => [...prev, entity.id]);
          applyDefeats();
          // Collecting the last treasure of a vertical level wins while the loot is still flying.
          if (victory) triggerVictory();

          const rewardId = entity.reward;
          const entityX = (entity.roamClass && !entity.roamClass.includes('elevator')) ? 50 : entity.x;
          const rewardDef = level.items.find(i => i.id === rewardId);
          const rewardEmoji = rewardDef?.emoji || entity.emoji || '';
          launchFlyingReward(
            {
              itemId: rewardDef?.spriteId || rewardId,
              spriteSrc: rewardDef?.spriteSrc,
              emoji: rewardEmoji,
              x: entityX,
              y: targetY,
              count: rewardCount,
              zIndex: 60
            },
            ACTION_ANIM_MS,
            () => {
              // The reward lands in the backpack, or on the floor when a crate's loot does not fit.
              showRest();
              const nextInv = inventoryRef.current;
              setIsAnimatingLoot(false);
              setAnimatingEntities(prev => prev.filter(id => id !== entity.id));
              if (isSearchableContainer) {
                setOpeningCrateIds(prev => {
                  const copy = { ...prev };
                  delete copy[entity.id];
                  return copy;
                });
              }
              handlePostActionAir(targetY, Boolean(entity.isVent), {
                nextInventory: nextInv,
                wasFullBeforeMove,
                dropPos: finalPos
              });
            }
          );
        } else if (isSearchableContainer) {
          triggerTransientContainerOpen(550, true);
        } else {
          setAnimatingEntities(prev => [...prev, entity.id]);
          applyDefeats();
          setIsAnimatingLoot(false);
          scheduleTimeout(() => setAnimatingEntities(prev => prev.filter(id => id !== entity.id)), ACTION_ANIM_MS);
          handlePostActionAir(targetY, Boolean(entity.isVent), { wasFullBeforeMove, dropPos: finalPos });
        }
        return;
      }

      if (hasEngineEvent(res, 'EntityInspected')) {
        setSelectedEntityId(entity.id);
        setSelectedRockSegment(
          segmentedRock && targetSegIndex >= 0
            ? { entityId: entity.id, segmentIndex: targetSegIndex }
            : null
        );
        if (isClamEntity(entity) && !buriedEntities.includes(entity.id)) {
          setBuriedEntities(prev => (prev.includes(entity.id) ? prev : [...prev, entity.id]));
        }
        if (isDivingLevel(level)) {
          setIsAnimatingLoot(true);
          scheduleTimeout(() => {
            setIsAnimatingLoot(false);
            handlePostActionAir(targetY, false, { wasFullBeforeMove, dropPos: finalPos });
          }, interactSwimDuration);
        } else {
          handlePostActionAir(targetY, false, { wasFullBeforeMove, dropPos: finalPos });
          setIsAnimatingLoot(false);
        }
        return;
      }

      if (rejectedReason === 'inventory_full') {
        triggerInventoryFullAlert(entity.id);
        return;
      }

      const consumed = findEngineEvent(res, 'ItemsConsumed');
      if (consumed || rejectedReason === 'already_done') {
        let transformedJustEnded = false;

        let isSeaWitchTransform = false;
        const startSeaWitchTransformCutscene = (toMerman: boolean, onFlipForm: () => void) => {
          isSeaWitchTransform = true;
          const legsStage = seaView?.legsCutsceneStage?.(entity) ?? { hero: { x: 26, y: 74, zone: 1 }, witch: { x: 10, y: 69 } };
          const heroStage = toMerman ? { x: 36, y: 56, zone: 2 } : legsStage.hero;
          const witchStage = toMerman ? { x: 64, y: 56 } : legsStage.witch;

          setIsMagicAnimating(true);
          setMoveDurationMs(450);
          setTempPlayerPos(heroStage);
          setCinematicZoom({
            scale: 1.42,
            worldX: (witchStage.x + heroStage.x) / 2,
            worldY: (witchStage.y + heroStage.y) / 2,
            durationMs: 700
          });
          setTransformCinematic({
            stage: 'pose',
            fromX: witchStage.x,
            fromY: witchStage.y,
            heroX: heroStage.x,
            heroY: heroStage.y,
            toMerman
          });
          scheduleTimeout(() => {
            setTransformCinematic((prev) => (prev ? { ...prev, stage: 'beam' } : null));
          }, 420);
          scheduleTimeout(() => {
            setTransformCinematic((prev) => (prev ? { ...prev, stage: 'burst' } : null));
          }, 1150);
          scheduleTimeout(() => {
            onFlipForm();
          }, 1380);
          scheduleTimeout(() => {
            setCinematicZoom(null);
            setTempPlayerPos(null);
          }, 1850);
          scheduleTimeout(() => {
            setTransformCinematic(null);
            setIsMagicAnimating(false);
            setIsAnimatingLoot(false);
            setAnimatingEntities(prev => prev.filter(id => id !== entity.id));
          }, 2350);
        };

        if (!consumed) {
          // The level refused a valid offer (the Sea Witch has nothing more for a merman).
          setAlertEntityId(entity.id);
          scheduleTimeout(() => clearAlertIfStill(entity.id), ALERT_DURATION_MS);
          return;
        }
        const transformation = findEngineEvent(res, 'HeroTransformed');
        if (transformation?.form === 'merman') {
          startSeaWitchTransformCutscene(true, () => {
            isTransformedRef.current = true;
            setIsTransformed(true);
            hasUnlockedMermanRef.current = true;
            setHasUnlockedMerman(true);
            hasTransformedOnceRef.current = true;
          });
        } else if (transformation?.form === 'human') {
          transformedJustEnded = true;
          startSeaWitchTransformCutscene(false, () => {
            isTransformedRef.current = false;
            setIsTransformed(false);
            airRef.current = maxAir;
            setAir(maxAir);
          });
        }
        if (hasEngineEvent(res, 'LevelEvent', ev => ev.name === 'deepTreasureFound')) {
          setHasDeepTreasure(true);
        }

        setIsAnimatingLoot(true);
        if (isClamEntity(entity)) {
          setBuriedEntities(prev => prev.filter(id => id !== entity.id));
        }
        if (!entity.roamClass?.includes('elevator')) {
          setAnimatingEntities(prev => [...prev, entity.id]);
        }

        // The offered items leave the backpack now; any reward lands when its animation does.
        present(ev => ev.type === 'ItemsConsumed');
        const postConsumeInv = inventoryRef.current;

        const brokenSegment = findEngineEvent(res, 'RockSegmentBroken');
        if (brokenSegment) {
          const liveSegIdx = brokenSegment.index;
          const liveSegReward = granted?.item ?? dropped?.item ?? null;
          const opensGapNow = brokenSegment.opensGap;

          setBreakingRockSegment(prev => ({ ...prev, [entity.id]: liveSegIdx }));
          scheduleTimeout(() => {
            setBreakingRockSegment(prev => {
              const copy = { ...prev };
              delete copy[entity.id];
              return copy;
            });
          }, 750);

          applyDefeats();
          applyZoneUnlocks();

          setSelectedItemTypes([]);
          setSelectedEntityId(null);
          setSelectedRockSegment(null);

          if (liveSegReward) {
            const rewardDef = level.items.find(i => i.id === liveSegReward);
            setFlyingItem({
              itemId: rewardDef?.spriteId || liveSegReward,
              spriteSrc: rewardDef?.spriteSrc,
              emoji: rewardDef?.emoji || '💎',
              x: entity.x,
              y: targetY,
              zIndex: 60
            });
            scheduleTimeout(() => {
              // In the backpack, or on the floor next to the hero when it does not fit.
              showRest();
              const nextInv = inventoryRef.current;
              setFlyingItem(null);
              setIsAnimatingLoot(false);
              setAnimatingEntities(prev => prev.filter(id => id !== entity.id));
              handlePostActionAir(targetY, false, { nextInventory: nextInv, wasFullBeforeMove, preMoveItemCount, dropPos: finalPos });
            }, ACTION_ANIM_MS);
          } else {
            showRest();
            scheduleTimeout(() => {
              setIsAnimatingLoot(false);
              setAnimatingEntities(prev => prev.filter(id => id !== entity.id));
            }, opensGapNow ? 550 : 450);
            handlePostActionAir(targetY, false, { nextInventory: postConsumeInv, wasFullBeforeMove, preMoveItemCount, dropPos: finalPos });
          }
          return;
        }

        const isFinalDefeat = !hasEngineEvent(res, 'EntityDefeated', ev => !ev.final);

        if (!isFinalDefeat) {
          if (isRock) {
            setCrackingRockIds(prev => ({ ...prev, [entity.id]: true }));
            scheduleTimeout(() => {
              setCrackingRockIds(prev => {
                const copy = { ...prev };
                delete copy[entity.id];
                return copy;
              });
            }, 700);
          }
          applyDefeats();
          showRest();
          setSelectedItemTypes([]);
          setSelectedEntityId(null);
          setSelectedRockSegment(null);
          scheduleTimeout(() => {
            setIsAnimatingLoot(false);
            setAnimatingEntities(prev => prev.filter(id => id !== entity.id));
          }, 450);
          handlePostActionAir(targetY, false, { nextInventory: postConsumeInv, wasFullBeforeMove, preMoveItemCount, dropPos: finalPos });
          return;
        }

        if (isRock) {
          setBreakingRockIds(prev => ({ ...prev, [entity.id]: true }));
          scheduleTimeout(() => {
            setBreakingRockIds(prev => {
              const copy = { ...prev };
              delete copy[entity.id];
              return copy;
            });
          }, 1000);
        } else if (isChasm) {
          setBridgingChasmIds(prev => ({ ...prev, [entity.id]: true }));
          scheduleTimeout(() => {
            setBridgingChasmIds(prev => {
              const copy = { ...prev };
              delete copy[entity.id];
              return copy;
            });
          }, 900);
        }

        applyDefeats();
        applyZoneUnlocks();

        if (hasEngineEvent(res, 'LevelEvent', ev => ev.name === 'dolphinRide')) {
          if (dolphinStateRef.current === 'idle_deep' || dolphinYPosRef.current > 40) {
            startDolphinReturn(true);
          } else {
            startDolphinDive();
          }
          showRest();
          setSelectedItemTypes([]); setSelectedEntityId(null);
          return;
        } else if (entity.roamClass?.includes('elevator')) {
          setAttachedEntityId(entity.id);
        }

        setSelectedItemTypes([]); setSelectedEntityId(null);

        const postActionDelay = isDivingLevel(level) ? Math.max(ACTION_ANIM_MS, interactSwimDuration) : ACTION_ANIM_MS;
        const refillsMaxAir = shouldRefillAirOnTrade(entity, transformedJustEnded);

        if (entity.reward) {
          const rewardId = entity.reward;
          const rewardCount = Math.max(1, Number(entity.rewardCount) || 1);
          const entityX = (entity.roamClass && !entity.roamClass.includes('elevator')) ? 50 : entity.x;
          const rewardDef = level.items.find(i => i.id === rewardId);
          launchFlyingReward(
            {
              itemId: rewardDef?.spriteId || rewardId,
              spriteSrc: rewardDef?.spriteSrc,
              emoji: rewardDef?.emoji || '',
              x: entityX,
              y: targetY,
              count: rewardCount,
              zIndex: 60
            },
            postActionDelay,
            () => {
              // The reward lands in the backpack (or on the floor when it does not fit), and any ending it opens.
              showRest();
              const nextInv = inventoryRef.current;
              setIsAnimatingLoot(false);
              setAnimatingEntities(prev => prev.filter(id => id !== entity.id));
              if (refillsMaxAir && isDivingLevel(level)) {
                airRef.current = maxAir;
                setAir(maxAir);
              } else {
                handlePostActionAir(targetY, false, { nextInventory: nextInv, wasFullBeforeMove, preMoveItemCount, dropPos: finalPos });
              }
              const endingEntity = victory?.entityId && victory.entityId !== entity.id
                ? puzzle.puzzleEntities.find((e) => e.id === victory.entityId)
                : null;
              if (victory && endingEntity) {
                // The reward opens another ending (Waterfall Rapids: the dwarf's lantern lights the hidden cavern).
                applyDefeats(endingEntity.id);
                setIsAnimatingLoot(true);
                setWaterfallOutcome((victory.outcome as 'sea' | 'cave' | undefined) ?? null);
                setMoveDurationMs(420);
                setTempPlayerPos({ x: endingEntity.x, y: endingEntity.y, zone: endingEntity.zone });
                scheduleTimeout(() => {
                  setIsAnimatingLoot(false);
                  triggerVictory(victory.outcome);
                }, 480);
                return;
              }
              if (victory && (!isDivingLevel(level) || isTransformedRef.current || airRef.current > 0)) {
                if (sea?.goalWitchCameo) triggerUnderwaterGoalVictory();
                else triggerVictory(victory.outcome);
              }
            }
          );
        } else {
          showRest();
          if (!isSeaWitchTransform) {
            setIsAnimatingLoot(false);
            scheduleTimeout(() => setAnimatingEntities(prev => prev.filter(id => id !== entity.id)), ACTION_ANIM_MS);
          }
          if (refillsMaxAir && isDivingLevel(level)) {
            airRef.current = maxAir;
            setAir(maxAir);
          } else {
            handlePostActionAir(targetY, false, { nextInventory: postConsumeInv, wasFullBeforeMove, preMoveItemCount, dropPos: finalPos });
          }
          if (seaView?.goalCrownBurst && entity.id === puzzle.goalEntityId) {
            setFlyingItem({ itemId: 'crown', emoji: '👑', x: entity.x, y: targetY, zIndex: 120 });
            scheduleTimeout(() => setFlyingItem(null), ACTION_ANIM_MS);
          }
          // The trade carries the hero on (Waterfall Rapids: behind the waterfall curtain).
          const carriedTo = res.events.filter(ev => ev.type === 'HeroMoved')[1];
          if (carriedTo?.type === 'HeroMoved') {
            setMoveDurationMs(420);
            setPathHistory(prev => [...prev, { ...carriedTo.to }]);
          }
          if (victory && (!isDivingLevel(level) || isTransformedRef.current || airRef.current > 0)) {
            if (garden) {
              triggerNinjaGardenPortalVictory({ x: entity.x, y: entity.y });
            } else if (levelRules.victoryCinematic === 'riverRaft') {
              triggerRiverRaftVictory();
            } else if (victory.outcome === 'sea') {
              setIsAnimatingLoot(true);
              setWaterfallOutcome('sea');
              setMoveDurationMs(280);
              setTempPlayerPos({ x: entity.x, y: entity.y, zone: 1 });
              scheduleTimeout(() => {
                setWaterfallRaftSailing(true);
              }, 300);
              scheduleTimeout(() => {
                setMoveDurationMs(620);
                setTempPlayerPos({ x: 91, y: 95, zone: 1 });
              }, 350);
              scheduleTimeout(() => {
                setIsAnimatingLoot(false);
                triggerVictory('sea');
              }, 1020);
            } else if (victory.outcome === 'cave') {
              setIsAnimatingLoot(true);
              setWaterfallOutcome('cave');
              setMoveDurationMs(450);
              setTempPlayerPos({ x: entity.x, y: entity.y, zone: 2 });
              scheduleTimeout(() => {
                setIsAnimatingLoot(false);
                triggerVictory('cave');
              }, 500);
            } else if (sea?.goalWitchCameo) {
              triggerUnderwaterGoalVictory();
            } else {
              triggerVictory();
            }
          }
        }

      } else {
        if (entity.id.startsWith('octopus') && !defeated.includes(entity.id)) {
          const sprayRadius = 25;
          const affected = puzzle.puzzleEntities.filter(e => {
            const dist = Math.sqrt(Math.pow(e.x - entity.x, 2) + Math.pow(e.y - entity.y, 2));
            return dist < sprayRadius && e.id !== entity.id;
          });
          setInkFogEntities(prev => {
            const next = new Set(prev);
            affected.forEach(e => next.add(e.id));
            return next;
          });
          setAlertEntityId(`ink_${entity.id}`);
          scheduleTimeout(() => {
            clearAlertIfStill(`ink_${entity.id}`);
            scheduleTimeout(() => {
              setInkFogEntities(prev => {
                const next = new Set(prev);
                affected.forEach(e => next.delete(e.id));
                return next;
              });
            }, INK_FOG_DURATION_MS);
          }, ALERT_DURATION_MS);
          setIsAnimatingLoot(false);
          setSelectedItemTypes([]);
        } else {
          setAlertEntityId(entity.id);
          scheduleTimeout(() => clearAlertIfStill(entity.id), ALERT_DURATION_MS);
          setSelectedItemTypes([]);
          setIsAnimatingLoot(false);
        }
        handlePostActionAir(targetY, false, { wasFullBeforeMove, preMoveItemCount, dropPos: finalPos });
      }
    };

    if (shouldStepGardenWalk) {
      walkWaypointsStepByStep(newPath, lastPos, wasFullBeforeMove, () => {
        setIsAnimatingLoot(false);
        completeInteractAtArrival();
      });
      return;
    }

    if (shouldStepCaveWalk) {
      if (lastPos && finalPos && (lastPos.x !== finalPos.x || lastPos.y !== finalPos.y)) {
        triggerAirLossBubbles(lastPos.x, lastPos.y, wasFullBeforeMove);
      }
      const completed = await walkWaypointsStepByStep(newPath, lastPos, wasFullBeforeMove);
      if (!completed) return;
      setIsAnimatingLoot(false);
    } else {
      if (isDivingLevel(level) && entity.id !== 'dolphin_1') {
        setMoveDurationMs(interactSwimDuration);
      } else if (garden && lastPos && finalPos) {
        setMoveDurationMs(computeGardenWalkDurationMs(lastPos, finalPos, GARDEN_SCREENS));
      }

      if (lastPos && finalPos && (lastPos.x !== finalPos.x || lastPos.y !== finalPos.y)) {
        triggerAirLossBubbles(lastPos.x, lastPos.y, wasFullBeforeMove);
        maybeTriggerWaterSplash(lastPos, finalPos);
      }

      setPathHistory(prev => {
        if (lastPos && finalPos && lastPos.x === finalPos.x && lastPos.y === finalPos.y) return prev;
        return [...prev, ...newPath];
      });
    }

    completeInteractAtArrival();
  };
  handleInteractRef.current = handleInteract;

  return { handleInteractStable };
}
