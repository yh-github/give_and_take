import { useCallback, useEffect, useMemo, useRef, type Dispatch, type MouseEvent, type MutableRefObject, type SetStateAction } from 'react';
import type { Action, NinjaGardenConfig, StepResult } from '../../engine/index.ts';
import type { EyeStyleId, NinjaSurrenderOfferState, NinjaWalkOffState } from '../../levels/ninja_garden/components.tsx';
import { CRITTER_PERCHES, GARDEN_SCREENS, TEMPLE_GONG_POS, type GardenBrazierSpec, type HidingSpotSpec } from '../../levels/ninja_garden/data.ts';
import {
  SWEEP_COOLDOWN_MS,
  SWEEP_DURATION_MS,
  computeBrazierLightPolygons,
  computeGardenWalkPath,
  computeGardenWaypointDurations,
  computeLightningFlashIntensity,
  computeNextLightningDelayMs,
  findNearestGardenStandPoint,
  fleeNinjasFromLight,
  generateLightningFlashProfile,
  hopCritters,
  isGardenStandable,
  isPointInBrazierLight,
  isPortalSectionMatched,
  scatterHiddenNinjas,
  type NinjaCritterState,
  type NinjaVanishGhost
} from '../../levels/ninja_garden/logic.ts';
import { portalOrientationsOf, portalPlacedOf } from '../../levels/ninja_garden/rules.ts';
import { computeNextAdaptation, evaluateNinjaCatch } from '../../levels/ninja_garden/time.ts';
import { canFitInInventory, isSectionedPortal } from '../../logic/rules.ts';
import type {
  FlyingItemState,
  LevelDefinition,
  PathHistoryPoint,
  Point2D,
  PortalStoneOrientation,
  PuzzleData,
  PuzzleEntity,
  Waypoint
} from '../../types/index.ts';

type NinjaSettingsResolved = ReturnType<typeof import('../../levels/ninja_garden/presets.ts').resolveNinjaGardenSettings>;

export interface UseNinjaGardenRuntimeParams {
  level: LevelDefinition;
  puzzle: PuzzleData | null;
  garden: NinjaGardenConfig | null | undefined;
  resolvedNinjaGardenSettings: NinjaSettingsResolved;
  ninjaObstacleSegments: ReturnType<typeof import('../../levels/ninja_garden/data.ts').getNinjaGardenObstacleSegments>;
  ninjaMoonlightPoly: Point2D[];
  ninjaBrazierPolys: ReturnType<typeof computeBrazierLightPolygons>;
  ninjaSweepOrigin: Point2D;
  ninjaSweepPoly: Point2D[] | null;
  effectiveCampPos: Point2D;
  defeated: string[];
  pathHistory: PathHistoryPoint[];
  litBraziers: string[];
  selectedItemTypes: string[];
  selectedEntityId: string | null;
  gameTime: number;
  moveDurationMs: number;
  isMidMultiWaypoint: boolean;
  isMultiWaypointWalk: boolean;
  isNinjaHeroWalking: boolean;
  isVictorious: boolean;
  isDemonstrating: boolean;
  isAnimatingLoot: boolean;
  isCutsceneActive: boolean;
  ninjaAdaptationMoves: number;
  ninjaHidingSlots: Record<string, string>;
  ninjaFoundIds: string[];
  inspectedPortalSection: number | null;
  ninjaCritters: NinjaCritterState[];
  ninjaVanishGhosts: NinjaVanishGhost[];
  ninjaHideUntilMap: Record<string, number>;
  ninjaDecoyLogs: Array<{ id: string; x: number; y: number }>;
  ninjaSurrenderOffer: (NinjaSurrenderOfferState & { spotId: string }) | null;
  ninjaWalkOffs: NinjaWalkOffState[];
  ninjaSpookedSpotId: string | null;
  ninjaSpookReason: 'bright' | 'adapting' | 'hidden' | null;
  ninjaSweepActive: boolean;
  ninjaSweepCoolingDown: boolean;
  ninjaLightningActive: boolean;
  ninjaLightningIntensity: number;
  ninjaPortalCutsceneStage: 'idle' | 'awakening' | 'illuminating' | 'sucking' | 'flash';
  ninjaBellRippleAt: number | null;
  ninjaBellCoolingDown: boolean;
  ninjaDarkStepCue: { x: number; y: number; id: number } | null;
  ninjaEyeStyle: EyeStyleId;
  ninjaAdaptRef: MutableRefObject<number>;
  ninjaSlotsRef: MutableRefObject<Record<string, string>>;
  ninjaFoundRef: MutableRefObject<string[]>;
  ninjaPortalPlacedRef: MutableRefObject<Record<number, string>>;
  ninjaPortalOrientationsRef: MutableRefObject<Record<number, PortalStoneOrientation>>;
  ninjaCrittersRef: MutableRefObject<NinjaCritterState[]>;
  ninjaHideUntilRef: MutableRefObject<Record<string, number>>;
  ninjaSweepActiveRef: MutableRefObject<boolean>;
  ninjaScatterNonceRef: MutableRefObject<number>;
  ninjaSpookNonceRef: MutableRefObject<number>;
  ninjaWalkTargetRef: MutableRefObject<{ pt: Point2D; arrivalAt: number; sessionId: number } | null>;
  walkSessionRef: MutableRefObject<number>;
  stateRefs: MutableRefObject<{ pathHistory: PathHistoryPoint[]; litBraziers: string[] }>;
  inventoryRef: { readonly current: string[] };
  liveDefeated: () => string[];
  navigateTo: (targetX: number, targetY: number, targetZone: number, targetDepth?: number, avoidBlockers?: boolean) => Waypoint[];
  scheduleTimeout: (fn: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
  saveHistory: (pathHistoryOverride?: PathHistoryPoint[]) => void;
  triggerInventoryFullAlert: (targetId: string | number) => void;
  triggerNinjaGardenPortalVictory: (portalPos: Point2D) => void;
  dispatch: (action: Action, player?: () => void, options?: { undo?: boolean }) => StepResult | null;
  setMoveDurationMs: Dispatch<SetStateAction<number>>;
  setPathHistory: Dispatch<SetStateAction<PathHistoryPoint[]>>;
  setIsMidMultiWaypoint: Dispatch<SetStateAction<boolean>>;
  setIsMultiWaypointWalk: Dispatch<SetStateAction<boolean>>;
  setIsNinjaHeroWalking: Dispatch<SetStateAction<boolean>>;
  setLitBraziers: Dispatch<SetStateAction<string[]>>;
  setNinjaAdaptationMoves: Dispatch<SetStateAction<number>>;
  setNinjaHidingSlots: Dispatch<SetStateAction<Record<string, string>>>;
  setNinjaFoundIds: Dispatch<SetStateAction<string[]>>;
  setNinjaPortalPlaced: Dispatch<SetStateAction<Record<number, string>>>;
  setNinjaPortalOrientations: Dispatch<SetStateAction<Record<number, PortalStoneOrientation>>>;
  setInspectedPortalSection: Dispatch<SetStateAction<number | null>>;
  setPortalSputterIndices: Dispatch<SetStateAction<number[]>>;
  setNinjaCritters: Dispatch<SetStateAction<NinjaCritterState[]>>;
  setNinjaVanishGhosts: Dispatch<SetStateAction<NinjaVanishGhost[]>>;
  setNinjaHideUntilMap: Dispatch<SetStateAction<Record<string, number>>>;
  setNinjaDecoyLogs: Dispatch<SetStateAction<Array<{ id: string; x: number; y: number }>>>;
  setNinjaSurrenderOffer: Dispatch<SetStateAction<(NinjaSurrenderOfferState & { spotId: string }) | null>>;
  setNinjaWalkOffs: Dispatch<SetStateAction<NinjaWalkOffState[]>>;
  setNinjaSpookedSpotId: Dispatch<SetStateAction<string | null>>;
  setNinjaSpookReason: Dispatch<SetStateAction<'bright' | 'adapting' | 'hidden' | null>>;
  setNinjaSweepActive: Dispatch<SetStateAction<boolean>>;
  setNinjaSweepCoolingDown: Dispatch<SetStateAction<boolean>>;
  setNinjaLightningActive: Dispatch<SetStateAction<boolean>>;
  setNinjaLightningIntensity: Dispatch<SetStateAction<number>>;
  setNinjaBellRippleAt: Dispatch<SetStateAction<number | null>>;
  setNinjaBellCoolingDown: Dispatch<SetStateAction<boolean>>;
  setCinematicZoom: Dispatch<SetStateAction<{ scale: number; worldX: number; worldY: number; durationMs?: number } | null>>;
  setFlyingItem: Dispatch<SetStateAction<FlyingItemState | null>>;
  setSelectedItemTypes: Dispatch<SetStateAction<string[]>>;
}

/**
 * Owns Ninja Garden's non-blocking stepper, ambient effects (dark adaptation, critter hops,
 * storm lightning), lantern/gong/stealth/critter handlers, Moon Gate portal handlers,
 * keyboard shortcuts, and `memoizedNinjaGardenProps`.
 */
export function useNinjaGardenRuntime({
  level,
  puzzle,
  garden,
  resolvedNinjaGardenSettings,
  ninjaObstacleSegments,
  ninjaMoonlightPoly,
  ninjaBrazierPolys,
  ninjaSweepOrigin,
  ninjaSweepPoly,
  effectiveCampPos,
  defeated,
  pathHistory,
  litBraziers,
  selectedItemTypes,
  selectedEntityId,
  gameTime,
  moveDurationMs,
  isMidMultiWaypoint,
  isMultiWaypointWalk,
  isNinjaHeroWalking,
  isVictorious,
  isDemonstrating,
  isAnimatingLoot,
  isCutsceneActive,
  ninjaAdaptationMoves,
  ninjaHidingSlots,
  ninjaFoundIds,
  inspectedPortalSection,
  ninjaCritters,
  ninjaVanishGhosts,
  ninjaHideUntilMap,
  ninjaDecoyLogs,
  ninjaSurrenderOffer,
  ninjaWalkOffs,
  ninjaSpookedSpotId,
  ninjaSpookReason,
  ninjaSweepActive,
  ninjaSweepCoolingDown,
  ninjaLightningActive,
  ninjaLightningIntensity,
  ninjaPortalCutsceneStage,
  ninjaBellRippleAt,
  ninjaBellCoolingDown,
  ninjaDarkStepCue,
  ninjaEyeStyle,
  ninjaAdaptRef,
  ninjaSlotsRef,
  ninjaFoundRef,
  ninjaPortalPlacedRef,
  ninjaPortalOrientationsRef,
  ninjaCrittersRef,
  ninjaHideUntilRef,
  ninjaSweepActiveRef,
  ninjaScatterNonceRef,
  ninjaSpookNonceRef,
  ninjaWalkTargetRef,
  walkSessionRef,
  stateRefs,
  inventoryRef,
  liveDefeated,
  navigateTo,
  scheduleTimeout,
  saveHistory,
  triggerInventoryFullAlert,
  triggerNinjaGardenPortalVictory,
  dispatch,
  setMoveDurationMs,
  setPathHistory,
  setIsMidMultiWaypoint,
  setIsMultiWaypointWalk,
  setIsNinjaHeroWalking,
  setLitBraziers,
  setNinjaAdaptationMoves,
  setNinjaHidingSlots,
  setNinjaFoundIds,
  setNinjaPortalPlaced,
  setNinjaPortalOrientations,
  setInspectedPortalSection,
  setPortalSputterIndices,
  setNinjaCritters,
  setNinjaVanishGhosts,
  setNinjaHideUntilMap,
  setNinjaDecoyLogs,
  setNinjaSurrenderOffer,
  setNinjaWalkOffs,
  setNinjaSpookedSpotId,
  setNinjaSpookReason,
  setNinjaSweepActive,
  setNinjaSweepCoolingDown,
  setNinjaLightningActive,
  setNinjaLightningIntensity,
  setNinjaBellRippleAt,
  setNinjaBellCoolingDown,
  setCinematicZoom,
  setFlyingItem,
  setSelectedItemTypes
}: UseNinjaGardenRuntimeParams) {
  /**
   * Non-blocking stair-respecting waypoint stepper for interactive Ninja Garden props
   * (Tōrō lanterns, critters, gong, stealth catches, portal sockets) so multiple rapid
   * interactions can smoothly re-route from the current step without locking UI.
   */
  const walkNinjaGardenNonBlocking = useCallback((
    startPos: Point2D,
    targetPos: Point2D,
    zone = 1,
    onArrive?: (arrivedPt: Point2D) => void
  ) => {
    // Never stand inside a statue/lantern blocker: retarget to the nearest standable spot.
    const standPt = isGardenStandable(targetPos, GARDEN_SCREENS)
      ? targetPos
      : (findNearestGardenStandPoint(targetPos, GARDEN_SCREENS, startPos) ?? targetPos);
    const nav = navigateTo(standPt.x, standPt.y, zone, 3, false);
    const distToStand = Math.hypot(standPt.x - startPos.x, (standPt.y - startPos.y) * GARDEN_SCREENS);
    if (nav.length === 0) {
      if (distToStand <= 4.5) {
        onArrive?.(startPos);
      }
      // No safe route: stay put rather than teleporting into a blocker.
      return { x: startPos.x, y: startPos.y, depth: 3, zone };
    }
    const waypoints: Waypoint[] = nav;
    const finalPt = waypoints[waypoints.length - 1];
    const distToFinal = Math.hypot(finalPt.x - startPos.x, (finalPt.y - startPos.y) * GARDEN_SCREENS);
    const activeWalk = ninjaWalkTargetRef.current;
    if (distToFinal <= 3.0) {
      const remainingMs =
        activeWalk &&
        activeWalk.sessionId === walkSessionRef.current &&
        Math.hypot(activeWalk.pt.x - finalPt.x, (activeWalk.pt.y - finalPt.y) * GARDEN_SCREENS) <= 3.5
          ? activeWalk.arrivalAt - Date.now()
          : 0;
      if (remainingMs > 40) {
        const sid = activeWalk!.sessionId;
        scheduleTimeout(() => {
          if (walkSessionRef.current === sid) {
            onArrive?.(finalPt);
          }
        }, remainingMs);
        return activeWalk!.pt;
      }
      walkSessionRef.current += 1;
      ninjaWalkTargetRef.current = null;
      setIsMidMultiWaypoint(false);
      setIsMultiWaypointWalk(false);
      // The walk this one replaces will never report its arrival.
      setIsNinjaHeroWalking(false);
      onArrive?.(startPos);
      return { x: startPos.x, y: startPos.y, depth: 3, zone };
    }
    const durations = computeGardenWaypointDurations(startPos, waypoints, GARDEN_SCREENS);
    const totalDuration = durations.reduce((sum, d) => sum + (d || 360), 0);
    const sessionId = ++walkSessionRef.current;
    ninjaWalkTargetRef.current = { pt: finalPt, arrivalAt: Date.now() + totalDuration, sessionId };
    setIsMultiWaypointWalk(waypoints.length > 1);
    setIsNinjaHeroWalking(true);

    const advance = (idx: number) => {
      if (walkSessionRef.current !== sessionId || idx >= waypoints.length) return;
      const dur = durations[idx] || 360;
      const hasMore = idx + 1 < waypoints.length;
      if (waypoints.length > 1) {
        setIsMidMultiWaypoint(hasMore);
      } else {
        setIsMidMultiWaypoint(false);
      }
      setMoveDurationMs(dur);
      setPathHistory(prev => [...prev, waypoints[idx]]);
      if (hasMore) {
        scheduleTimeout(() => advance(idx + 1), dur);
      } else {
        scheduleTimeout(() => {
          if (walkSessionRef.current === sessionId) {
            ninjaWalkTargetRef.current = null;
            setIsMidMultiWaypoint(false);
            setIsMultiWaypointWalk(false);
            setIsNinjaHeroWalking(false);
            onArrive?.(waypoints[waypoints.length - 1]);
          }
        }, dur);
      }
    };
    advance(0);
    return finalPt;
  }, [
    navigateTo,
    scheduleTimeout,
    ninjaWalkTargetRef,
    walkSessionRef,
    setIsMidMultiWaypoint,
    setIsMultiWaypointWalk,
    setIsNinjaHeroWalking,
    setMoveDurationMs,
    setPathHistory
  ]);

  const triggerNinjaScatter = useCallback((excludeSpotIds: string[] = [], extraDecoySpot?: { x: number; y: number } | null) => {
    if (!puzzle || !garden) return;
    const unfoundIds = puzzle.puzzleEntities
      .filter(e => e.id.startsWith('ninja_') && !ninjaFoundRef.current.includes(e.id) && !liveDefeated().includes(e.id))
      .map(e => e.id);
    if (unfoundIds.length === 0) return;

    ninjaScatterNonceRef.current += 1;
    const activePolys = computeBrazierLightPolygons(stateRefs.current.litBraziers, ninjaObstacleSegments, GARDEN_SCREENS);
    const { nextSlotMap, vanishGhosts } = scatterHiddenNinjas(
      unfoundIds,
      ninjaSlotsRef.current,
      activePolys,
      `${puzzle.seed || 'ng'}_scatter_${ninjaScatterNonceRef.current}`,
      excludeSpotIds,
      GARDEN_SCREENS
    );
    setNinjaHidingSlots(nextSlotMap);
    setNinjaVanishGhosts(vanishGhosts);
    const nextHideUntil = Date.now() + 1800;
    const hideMap: Record<string, number> = {};
    unfoundIds.forEach(id => { hideMap[id] = nextHideUntil; });
    setNinjaHideUntilMap(hideMap);
    scheduleTimeout(() => setNinjaVanishGhosts(prev => (prev === vanishGhosts ? [] : prev)), 1150);

    if (resolvedNinjaGardenSettings.hasKawarimiDecoy) {
      const decoyPoints = [
        ...(extraDecoySpot ? [extraDecoySpot] : []),
        ...vanishGhosts.slice(0, 2).map(g => ({ x: g.x, y: g.y }))
      ];
      const nextLogs = decoyPoints.map((pt, idx) => ({
        id: `log_${ninjaScatterNonceRef.current}_${idx}`,
        x: pt.x,
        y: pt.y
      }));
      setNinjaDecoyLogs(nextLogs);
      scheduleTimeout(() => setNinjaDecoyLogs(prev => (prev === nextLogs ? [] : prev)), 2200);
    }
  }, [
    puzzle,
    garden,
    ninjaObstacleSegments,
    resolvedNinjaGardenSettings.hasKawarimiDecoy,
    scheduleTimeout,
    ninjaFoundRef,
    liveDefeated,
    ninjaScatterNonceRef,
    stateRefs,
    ninjaSlotsRef,
    setNinjaHidingSlots,
    setNinjaVanishGhosts,
    setNinjaHideUntilMap,
    setNinjaDecoyLogs
  ]);

  const updateGardenAdaptationAt = useCallback((
    pos: Point2D,
    nextBraziers: readonly string[],
    prevPos?: Point2D,
    prevBraziers?: readonly string[]
  ) => {
    if (!garden) return;
    setNinjaAdaptationMoves(prev =>
      computeNextAdaptation(
        pos,
        nextBraziers,
        prev,
        resolvedNinjaGardenSettings.adaptMoves,
        prevPos,
        prevBraziers,
        ninjaObstacleSegments
      )
    );
  }, [garden, ninjaObstacleSegments, resolvedNinjaGardenSettings.adaptMoves, setNinjaAdaptationMoves]);

  // Gentle passive dark-adaptation recovery when standing quietly in moonlight/shadows outside Tōrō light
  useEffect(() => {
    if (!garden) return;
    if (ninjaAdaptationMoves >= resolvedNinjaGardenSettings.adaptMoves) return;
    if (isNinjaHeroWalking || isAnimatingLoot) return;
    if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test') return;
    const curPos = pathHistory[pathHistory.length - 1];
    if (curPos && isPointInBrazierLight(curPos, ninjaBrazierPolys, GARDEN_SCREENS)) return;
    const timer = window.setTimeout(() => {
      setNinjaAdaptationMoves(prev => Math.min(resolvedNinjaGardenSettings.adaptMoves, prev + 1));
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [garden, ninjaAdaptationMoves, resolvedNinjaGardenSettings.adaptMoves, isNinjaHeroWalking, isAnimatingLoot, pathHistory, ninjaBrazierPolys, setNinjaAdaptationMoves]);

  // Occasional autonomous nocturnal critter movement (natural garden life & subtle misdirection)
  useEffect(() => {
    if (!garden || isVictorious || Boolean(ninjaSurrenderOffer)) return;
    if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test') return;
    const timer = window.setInterval(() => {
      const current = ninjaCrittersRef.current;
      if (current.length === 0) return;
      ninjaScatterNonceRef.current += 1;
      const picked = current[ninjaScatterNonceRef.current % current.length];
      setNinjaCritters(prev =>
        hopCritters(prev, `critter_auto_${ninjaScatterNonceRef.current}`, picked.id, {
          startled: false,
          nowMs: Date.now()
        })
      );
    }, 7600);
    return () => window.clearInterval(timer);
  }, [garden, isVictorious, ninjaSurrenderOffer, ninjaCrittersRef, ninjaScatterNonceRef, setNinjaCritters]);

  // Realistic randomized multi-stroke storm lightning flash (1-4 return strokes, irregular cadence)
  useEffect(() => {
    if (!garden || isVictorious || !puzzle || ninjaPortalCutsceneStage !== 'idle') return;
    if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test') return;
    const shrines = puzzle.puzzleEntities.filter(e => e.id.startsWith('shrine_'));
    const restoredCount = shrines.filter(s => defeated.includes(s.id)).length;
    const isRainingNow = restoredCount < Math.min(2, Math.max(1, shrines.length));
    let nextTimer: number | null = null;
    let tickTimer: number | null = null;
    let cancelled = false;

    const scheduleNext = () => {
      if (cancelled) return;
      const delayMs = computeNextLightningDelayMs(isRainingNow);
      nextTimer = window.setTimeout(() => {
        if (!cancelled) triggerMultiStrokeFlash();
      }, delayMs);
    };

    const triggerMultiStrokeFlash = () => {
      const profile = generateLightningFlashProfile();
      const startedAt = Date.now();
      setNinjaLightningActive(true);
      setNinjaLightningIntensity(computeLightningFlashIntensity(0, profile));

      // Scotopic photostress: bright storm flash momentarily bumps eye adaptation down 1 step when in darkness
      const curPos = stateRefs.current.pathHistory[stateRefs.current.pathHistory.length - 1];
      const polys = computeBrazierLightPolygons(stateRefs.current.litBraziers, ninjaObstacleSegments, GARDEN_SCREENS);
      const inLanternLight = curPos ? isPointInBrazierLight(curPos, polys, GARDEN_SCREENS) : false;
      if (!inLanternLight && ninjaAdaptRef.current > 0) {
        setNinjaAdaptationMoves(prev => Math.max(0, prev - 1));
      }

      if (tickTimer !== null) window.clearInterval(tickTimer);
      tickTimer = window.setInterval(() => {
        const elapsed = Date.now() - startedAt;
        const intensity = computeLightningFlashIntensity(elapsed, profile);
        if (elapsed >= profile.totalDurationMs || intensity <= 0) {
          setNinjaLightningIntensity(0);
          setNinjaLightningActive(false);
          if (tickTimer !== null) {
            window.clearInterval(tickTimer);
            tickTimer = null;
          }
          scheduleNext();
        } else {
          setNinjaLightningIntensity(intensity);
        }
      }, 16);
    };

    scheduleNext();
    return () => {
      cancelled = true;
      if (nextTimer !== null) window.clearTimeout(nextTimer);
      if (tickTimer !== null) window.clearInterval(tickTimer);
    };
  }, [
    garden,
    isVictorious,
    puzzle,
    defeated,
    ninjaObstacleSegments,
    ninjaPortalCutsceneStage,
    stateRefs,
    ninjaAdaptRef,
    setNinjaLightningActive,
    setNinjaLightningIntensity,
    setNinjaAdaptationMoves
  ]);

  const handleTriggerGardenSweep = () => {
    if (!garden || isVictorious || Boolean(ninjaSurrenderOffer) || ninjaSweepActive || ninjaSweepCoolingDown) return;
    setNinjaSweepActive(true);
    scheduleTimeout(() => {
      setNinjaSweepActive(false);
      setNinjaSweepCoolingDown(true);
      scheduleTimeout(() => setNinjaSweepCoolingDown(false), SWEEP_COOLDOWN_MS);
    }, SWEEP_DURATION_MS);
  };

  const handleMoveToGardenBrazier = (brazier: GardenBrazierSpec, _e: MouseEvent) => {
    if (!garden || isVictorious || isAnimatingLoot || isDemonstrating || Boolean(ninjaSurrenderOffer)) return;
    saveHistory();
    const lastPos = pathHistory[pathHistory.length - 1] || effectiveCampPos;
    walkNinjaGardenNonBlocking(lastPos, brazier, brazier.zone, (arrivedPt) => {
      const currentBraziers = stateRefs.current.litBraziers;
      updateGardenAdaptationAt(arrivedPt, currentBraziers, lastPos, currentBraziers);
    });
  };

  const handleToggleGardenBrazier = async (brazier: GardenBrazierSpec, _e: MouseEvent) => {
    if (!garden || isVictorious || isAnimatingLoot || isDemonstrating || Boolean(ninjaSurrenderOffer)) return;
    saveHistory();
    const lastPos = pathHistory[pathHistory.length - 1] || effectiveCampPos;
    walkNinjaGardenNonBlocking(lastPos, brazier, brazier.zone, (arrivedPt) => {
      const prevBraziers = stateRefs.current.litBraziers;
      const alreadyLit = prevBraziers.includes(brazier.id);
      const nextBraziers = alreadyLit
        ? prevBraziers.filter(id => id !== brazier.id)
        : [...prevBraziers, brazier.id];
      setLitBraziers(nextBraziers);
      updateGardenAdaptationAt(
        arrivedPt,
        nextBraziers,
        arrivedPt,
        prevBraziers
      );

      if (!alreadyLit && puzzle) {
        const nextPolys = computeBrazierLightPolygons(nextBraziers, ninjaObstacleSegments, GARDEN_SCREENS);
        const unfoundIds = puzzle.puzzleEntities
          .filter(e => e.id.startsWith('ninja_') && !ninjaFoundRef.current.includes(e.id) && !liveDefeated().includes(e.id))
          .map(e => e.id);
        if (unfoundIds.length > 0) {
          ninjaScatterNonceRef.current += 1;
          const { fledIds, nextSlotMap, vanishGhosts } = fleeNinjasFromLight(
            unfoundIds,
            ninjaSlotsRef.current,
            nextPolys,
            `${puzzle.seed || 'ng'}_flee_${ninjaScatterNonceRef.current}`,
            GARDEN_SCREENS
          );
          if (fledIds.length > 0) {
            setNinjaHidingSlots(nextSlotMap);
            setNinjaVanishGhosts(vanishGhosts);
            const until = Date.now() + 1500;
            setNinjaHideUntilMap(prev => {
              const copy = { ...prev };
              fledIds.forEach(id => { copy[id] = until; });
              return copy;
            });
            scheduleTimeout(() => setNinjaVanishGhosts(prev => (prev === vanishGhosts ? [] : prev)), 1350);
          }
        }
      }
    });
  };

  const handleCatchGardenNinja = (ninja: PuzzleEntity, spot: HidingSpotSpec, _e: MouseEvent) => {
    if (!garden || isVictorious || isAnimatingLoot || isDemonstrating || Boolean(ninjaSurrenderOffer)) return;
    if (ninjaFoundRef.current.includes(ninja.id) || defeated.includes(ninja.id)) return;

    const lastPos = pathHistory[pathHistory.length - 1] || effectiveCampPos;
    const catchEval = evaluateNinjaCatch({
      ninjaId: ninja.id,
      spot,
      heroPos: lastPos,
      brazierPolys: ninjaBrazierPolys,
      sweepActive: ninjaSweepActiveRef.current,
      obstacleSegments: ninjaObstacleSegments,
      nowMs: Date.now(),
      hideUntilMs: ninjaHideUntilRef.current[ninja.id] || 0,
      adaptationMoves: ninjaAdaptRef.current,
      settings: resolvedNinjaGardenSettings
    });
    const { nextAdapt, catchable, spookReason: reason, approachPos, adaptHideDeltaMs } = catchEval;
    const heroApproachX = approachPos.x;
    const heroApproachPt = { x: approachPos.x, y: approachPos.y, depth: 3, zone: approachPos.zone };

    saveHistory();
    walkNinjaGardenNonBlocking(lastPos, heroApproachPt, spot.zone, () => {
      if (ninjaFoundRef.current.includes(ninja.id) || liveDefeated().includes(ninja.id)) return;
      setNinjaAdaptationMoves(nextAdapt);

      if (!catchable) {
        setNinjaSpookReason(reason);
        setNinjaSpookedSpotId(spot.id);
        const spookId = ++ninjaSpookNonceRef.current;
        scheduleTimeout(() => {
          if (ninjaSpookNonceRef.current !== spookId) return;
          setNinjaSpookedSpotId(null);
          setNinjaSpookReason(null);
        }, 1050);
        if (adaptHideDeltaMs > 0) {
          const until = Date.now() + adaptHideDeltaMs;
          setNinjaHideUntilMap(prev => ({ ...prev, [ninja.id]: until }));
        }
        return;
      }

      // Caught! Cutscene zoom in -> ninja steps out -> bows & presents truthful offer (player clicks to accept)
      setCinematicZoom({
        scale: 1.65,
        worldX: (spot.x + heroApproachX) * 0.5,
        worldY: spot.y,
        durationMs: 550
      });
      setNinjaSurrenderOffer({
        ninjaId: ninja.id,
        spotId: spot.id,
        x: spot.x,
        y: spot.y,
        stage: 'stepping_out',
        requires: ninja.requires || [],
        reward: ninja.reward || null,
        isDirectGift: !ninja.requires || ninja.requires.length === 0
      });

      scheduleTimeout(() => {
        setNinjaSurrenderOffer(prev => (
          prev && prev.ninjaId === ninja.id ? { ...prev, stage: 'bowing_offer' } : prev
        ));
      }, 450);
    });
  };

  const handleAcceptNinjaOffer = (_e: MouseEvent) => {
    const offer = ninjaSurrenderOffer;
    if (!offer || offer.stage !== 'bowing_offer' || !puzzle) return;

    const caughtEnt = puzzle.puzzleEntities.find(ent => ent.id === offer.ninjaId);
    const destX = (caughtEnt?.meditateX as number | undefined) ?? caughtEnt?.x ?? 12;
    const destY = (caughtEnt?.meditateY as number | undefined) ?? caughtEnt?.y ?? 80;
    const isDirectGift = !caughtEnt?.requires || caughtEnt.requires.length === 0;

    setNinjaSurrenderOffer(null);
    setCinematicZoom(null);

    // Found (a ninja who wants nothing hands over its gift at once) is the engine's rule. The undo step was
    // taken when the hero went for the hiding spot. It runs before the View's own found-list catches up, since
    // `sync` copies that list into the engine state.
    dispatch({ type: 'catchNinja', entityId: offer.ninjaId }, undefined, { undo: false });
    const nextFound = ninjaFoundRef.current.includes(offer.ninjaId)
      ? ninjaFoundRef.current
      : [...ninjaFoundRef.current, offer.ninjaId];
    ninjaFoundRef.current = nextFound;
    setNinjaFoundIds(nextFound);

    if (isDirectGift) {
      const giftItem = caughtEnt?.reward || 'banded_basalt';
      const giftDef = level.items.find(it => it.id === giftItem);
      setFlyingItem({ itemId: giftItem, emoji: giftDef?.emoji || '🪨', x: offer.x, y: offer.y, zIndex: 216 });
      scheduleTimeout(() => setFlyingItem(null), 500);
    }

    // Caught ninja walks slowly with animated sprite to their nearby Meditation Cushion
    const walkWaypoints = computeGardenWalkPath(
      { x: offer.x, y: offer.y },
      { x: destX, y: destY },
      GARDEN_SCREENS
    );
    const walkDist = Math.hypot(destX - offer.x, (destY - offer.y) * GARDEN_SCREENS);
    const walkDurationMs = Math.min(3600, Math.max(1500, Math.round(walkDist * 85)));
    const walkEntry: NinjaWalkOffState = {
      ninjaId: offer.ninjaId,
      fromX: offer.x,
      fromY: offer.y,
      toX: destX,
      toY: destY,
      waypoints: walkWaypoints.length > 0 ? walkWaypoints : undefined,
      startedAt: Date.now(),
      durationMs: walkDurationMs
    };
    setNinjaWalkOffs(prev => [...prev, walkEntry]);
    scheduleTimeout(() => {
      setNinjaWalkOffs(prev => prev.filter(w => w.ninjaId !== offer.ninjaId));
    }, walkDurationMs + 50);
  };

  const handleClickGardenCritter = (critter: NinjaCritterState, _e: MouseEvent) => {
    if (!garden || isVictorious || isAnimatingLoot || isDemonstrating || Boolean(ninjaSurrenderOffer)) return;
    saveHistory();
    const perch = CRITTER_PERCHES.find(p => p.id === critter.perchId);
    const lastPos = pathHistory[pathHistory.length - 1] || effectiveCampPos;
    const triggerHop = () => {
      ninjaScatterNonceRef.current += 1;
      setNinjaCritters(prev =>
        hopCritters(prev, `critter_hop_${ninjaScatterNonceRef.current}`, critter.id, {
          startled: true,
          nowMs: Date.now()
        })
      );
    };
    if (perch) {
      const heroApproachX = perch.x + (perch.x > 50 ? -6.5 : 6.5);
      const approachPt = { x: heroApproachX, y: perch.y, depth: 3, zone: 1 };
      walkNinjaGardenNonBlocking(lastPos, approachPt, 1, (arrivedPt) => {
        updateGardenAdaptationAt(arrivedPt, stateRefs.current.litBraziers, lastPos, stateRefs.current.litBraziers);
        triggerHop();
      });
    } else {
      triggerHop();
    }
  };

  const walkToGardenGong = (onArrive?: () => void) => {
    saveHistory();
    const lastPos = pathHistory[pathHistory.length - 1] || effectiveCampPos;
    const approachPt = { x: TEMPLE_GONG_POS.x + (lastPos.x < TEMPLE_GONG_POS.x ? -5 : 5), y: TEMPLE_GONG_POS.y + 3, depth: 3, zone: 1 };
    walkNinjaGardenNonBlocking(lastPos, approachPt, 1, (arrivedPt) => {
      updateGardenAdaptationAt(arrivedPt, stateRefs.current.litBraziers, lastPos, stateRefs.current.litBraziers);
      onArrive?.();
    });
  };

  const handleMoveToGardenGong = () => {
    if (!garden || isVictorious || isAnimatingLoot || isDemonstrating || isCutsceneActive || Boolean(ninjaSurrenderOffer)) return;
    walkToGardenGong();
  };

  const handleRingGardenGong = () => {
    if (!garden || isVictorious || isAnimatingLoot || isDemonstrating || isCutsceneActive || ninjaBellCoolingDown) return;
    walkToGardenGong(() => {
      const now = Date.now();
      setNinjaBellRippleAt(now);
      setNinjaBellCoolingDown(true);
      scheduleTimeout(() => setNinjaBellRippleAt(prev => (prev === now ? null : prev)), 1550);
      scheduleTimeout(() => setNinjaBellCoolingDown(false), 2200);
      triggerNinjaScatter();
    });
  };

  const runPortalAction = useCallback((
    entity: PuzzleEntity,
    action: Action,
    beforeShow?: () => void
  ): boolean => {
    const result = dispatch(action, undefined, { undo: false });
    if (!result || result.rejected) return false;
    const nextPlaced = portalPlacedOf(result.state) as Record<number, string>;
    const nextOrientations = portalOrientationsOf(result.state) as Record<number, PortalStoneOrientation>;
    ninjaPortalPlacedRef.current = nextPlaced;
    ninjaPortalOrientationsRef.current = nextOrientations;
    setNinjaPortalPlaced(nextPlaced);
    setNinjaPortalOrientations(nextOrientations);
    beforeShow?.();

    const sections = entity.portalSections || [];
    if (result.state.defeated.includes(entity.id)) {
      setInspectedPortalSection(null);
      triggerNinjaGardenPortalVictory({ x: entity.x, y: entity.y });
      return true;
    }

    const allFilled = sections.length > 0 && sections.every(s => Boolean(nextPlaced[s.index]));
    if (allFilled) {
      const mismatched = sections
        .filter(s => !isPortalSectionMatched(s, nextPlaced[s.index], nextOrientations[s.index]))
        .map(s => s.index);
      if (mismatched.length > 0) {
        setPortalSputterIndices(mismatched);
        scheduleTimeout(() => setPortalSputterIndices([]), 650);
      }
    }
    return true;
  }, [
    dispatch,
    scheduleTimeout,
    triggerNinjaGardenPortalVictory,
    ninjaPortalPlacedRef,
    ninjaPortalOrientationsRef,
    setNinjaPortalPlaced,
    setNinjaPortalOrientations,
    setInspectedPortalSection,
    setPortalSputterIndices
  ]);

  const handlePortalSectionClick = useCallback((entity: PuzzleEntity, sectionIndex: number, _e: MouseEvent) => {
    if (!garden || !puzzle || !isSectionedPortal(entity)) return;
    if (isVictorious || isDemonstrating || isAnimatingLoot || isCutsceneActive) return;

    const sections = entity.portalSections || [];
    const sec = sections.find(s => s.index === sectionIndex);
    if (!sec) return;

    const currentPlacedMap = ninjaPortalPlacedRef.current;
    const currentlyPlaced = currentPlacedMap[sectionIndex];
    if (defeated.includes(entity.id)) return;

    const curPos = pathHistory[pathHistory.length - 1] || effectiveCampPos;
    const portalApproachPt = { x: entity.x, y: entity.y + 4.8, depth: 3, zone: 1 };

    // Empty-handed click on a socket: toggle inspection/adjuster popover
    if (selectedItemTypes.length === 0) {
      setInspectedPortalSection(prev => (prev === sectionIndex ? null : sectionIndex));
      return;
    }

    // Placing or swapping a selected item into this socket
    const chosenItem = selectedItemTypes.find(id => inventoryRef.current.includes(id));
    if (!chosenItem) {
      setSelectedItemTypes([]);
      return;
    }
    if (chosenItem === currentlyPlaced) {
      setSelectedItemTypes([]);
      setInspectedPortalSection(sectionIndex);
      return;
    }

    // Check inventory fit if swapping out a previously placed item
    if (currentlyPlaced) {
      const swapFit = canFitInInventory(inventoryRef.current, [chosenItem], currentlyPlaced);
      if (!swapFit.fits) {
        triggerInventoryFullAlert(entity.id);
        return;
      }
    }

    saveHistory();
    const applyPortalPlace = () => {
      // The undo step was taken when the hero set off for the gate.
      runPortalAction(entity, { type: 'placePortalStone', entityId: entity.id, section: sectionIndex, itemId: chosenItem }, () => {
        setSelectedItemTypes([]);
        setInspectedPortalSection(sectionIndex);
      });
    };

    if (Math.hypot(curPos.x - portalApproachPt.x, (curPos.y - portalApproachPt.y) * GARDEN_SCREENS) > 12) {
      walkNinjaGardenNonBlocking(curPos, portalApproachPt, 1, (arrivedPt) => {
        updateGardenAdaptationAt(arrivedPt, stateRefs.current.litBraziers, curPos, stateRefs.current.litBraziers);
        applyPortalPlace();
      });
      return;
    }

    applyPortalPlace();
  }, [
    garden,
    puzzle,
    isVictorious,
    isDemonstrating,
    isAnimatingLoot,
    isCutsceneActive,
    defeated,
    pathHistory,
    effectiveCampPos,
    selectedItemTypes,
    saveHistory,
    walkNinjaGardenNonBlocking,
    updateGardenAdaptationAt,
    runPortalAction,
    ninjaPortalPlacedRef,
    inventoryRef,
    triggerInventoryFullAlert,
    stateRefs,
    setInspectedPortalSection,
    setSelectedItemTypes
  ]);

  const handleRotatePortalSection = useCallback((entity: PuzzleEntity, sectionIndex: number, _e?: MouseEvent) => {
    if (!garden || !puzzle || !isSectionedPortal(entity)) return;
    if (isVictorious || isDemonstrating || isAnimatingLoot || isCutsceneActive || defeated.includes(entity.id)) return;
    if (!ninjaPortalPlacedRef.current[sectionIndex]) return;
    // Turning a stone is not an undo step.
    runPortalAction(entity, { type: 'rotatePortalStone', entityId: entity.id, section: sectionIndex });
  }, [garden, puzzle, isVictorious, isDemonstrating, isAnimatingLoot, isCutsceneActive, defeated, runPortalAction, ninjaPortalPlacedRef]);

  const handleRemovePortalSection = useCallback((entity: PuzzleEntity, sectionIndex: number, _e?: MouseEvent) => {
    if (!garden || !puzzle || !isSectionedPortal(entity)) return;
    if (isVictorious || isDemonstrating || isAnimatingLoot || isCutsceneActive || defeated.includes(entity.id)) return;
    const currentPlacedMap = ninjaPortalPlacedRef.current;
    const currentlyPlaced = currentPlacedMap[sectionIndex];
    if (!currentlyPlaced) return;

    const fit = canFitInInventory(inventoryRef.current, [], currentlyPlaced);
    if (!fit.fits) {
      triggerInventoryFullAlert(entity.id);
      return;
    }

    const curPos = pathHistory[pathHistory.length - 1] || effectiveCampPos;
    const portalApproachPt = { x: entity.x, y: entity.y + 4.8, depth: 3, zone: 1 };
    saveHistory();
    const applyPortalRemove = () => {
      const liveRemoved = ninjaPortalPlacedRef.current[sectionIndex];
      if (liveDefeated().includes(entity.id) || !liveRemoved) return;
      if (!canFitInInventory(inventoryRef.current, [], liveRemoved).fits) {
        triggerInventoryFullAlert(entity.id);
        return;
      }
      // The undo step was taken when the hero set off for the gate.
      runPortalAction(entity, { type: 'removePortalStone', entityId: entity.id, section: sectionIndex }, () => {
        setInspectedPortalSection(null);
      });
    };

    if (Math.hypot(curPos.x - portalApproachPt.x, (curPos.y - portalApproachPt.y) * GARDEN_SCREENS) > 12) {
      walkNinjaGardenNonBlocking(curPos, portalApproachPt, 1, (arrivedPt) => {
        updateGardenAdaptationAt(arrivedPt, stateRefs.current.litBraziers, curPos, stateRefs.current.litBraziers);
        applyPortalRemove();
      });
      return;
    }

    applyPortalRemove();
  }, [
    garden,
    puzzle,
    isVictorious,
    isDemonstrating,
    isAnimatingLoot,
    isCutsceneActive,
    defeated,
    pathHistory,
    effectiveCampPos,
    saveHistory,
    walkNinjaGardenNonBlocking,
    updateGardenAdaptationAt,
    runPortalAction,
    ninjaPortalPlacedRef,
    inventoryRef,
    liveDefeated,
    triggerInventoryFullAlert,
    stateRefs,
    setInspectedPortalSection
  ]);

  const handleClosePortalInspect = useCallback(() => {
    setInspectedPortalSection(null);
  }, [setInspectedPortalSection]);

  useEffect(() => {
    if (
      !garden ||
      inspectedPortalSection === null ||
      !puzzle ||
      isVictorious ||
      isDemonstrating ||
      isAnimatingLoot ||
      isCutsceneActive
    ) {
      return;
    }
    const portalEnt = puzzle.puzzleEntities.find(e => e.id === 'zen_cairn' || isSectionedPortal(e));
    if (!portalEnt) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInspectedPortalSection(null);
        return;
      }
      if (!ninjaPortalPlacedRef.current[inspectedPortalSection]) return;
      if (e.key === 'r' || e.key === 'R' || e.key === 'ArrowRight') {
        e.preventDefault();
        handleRotatePortalSection(portalEnt, inspectedPortalSection);
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        handleRemovePortalSection(portalEnt, inspectedPortalSection);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    garden,
    inspectedPortalSection,
    puzzle,
    isVictorious,
    isDemonstrating,
    isAnimatingLoot,
    isCutsceneActive,
    handleRotatePortalSection,
    handleRemovePortalSection,
    ninjaPortalPlacedRef,
    setInspectedPortalSection
  ]);

  const ninjaHandlersRef = useRef({
    onCatchNinja: handleCatchGardenNinja,
    onAcceptSurrender: handleAcceptNinjaOffer,
    onClickCritter: handleClickGardenCritter,
    onMoveToBrazier: handleMoveToGardenBrazier,
    onToggleBrazier: handleToggleGardenBrazier,
    onMoveToGong: handleMoveToGardenGong,
    onRingGong: handleRingGardenGong
  });
  ninjaHandlersRef.current = {
    onCatchNinja: handleCatchGardenNinja,
    onAcceptSurrender: handleAcceptNinjaOffer,
    onClickCritter: handleClickGardenCritter,
    onMoveToBrazier: handleMoveToGardenBrazier,
    onToggleBrazier: handleToggleGardenBrazier,
    onMoveToGong: handleMoveToGardenGong,
    onRingGong: handleRingGardenGong
  };
  const stableCatchNinja = useCallback((n: PuzzleEntity, s: HidingSpotSpec, e: MouseEvent) => ninjaHandlersRef.current.onCatchNinja(n, s, e), []);
  const stableAcceptSurrender = useCallback((e: MouseEvent) => ninjaHandlersRef.current.onAcceptSurrender(e), []);
  const stableClickCritter = useCallback((c: NinjaCritterState, e: MouseEvent) => ninjaHandlersRef.current.onClickCritter(c, e), []);
  const stableMoveToBrazier = useCallback((b: GardenBrazierSpec, e: MouseEvent) => ninjaHandlersRef.current.onMoveToBrazier(b, e), []);
  const stableToggleBrazier = useCallback((b: GardenBrazierSpec, e: MouseEvent) => ninjaHandlersRef.current.onToggleBrazier(b, e), []);
  const stableMoveToGong = useCallback(() => ninjaHandlersRef.current.onMoveToGong(), []);
  const stableRingGong = useCallback(() => ninjaHandlersRef.current.onRingGong(), []);
  const ninjaHeroTransitionEasing = isMidMultiWaypoint
    ? 'linear'
    : isMultiWaypointWalk
      ? 'ease-out'
      : 'ease-in-out';

  const isNinjaNightVision =
    Boolean(garden) &&
    !isPointInBrazierLight(ninjaSweepOrigin, ninjaBrazierPolys, GARDEN_SCREENS);

  const memoizedNinjaGardenProps = useMemo(() => {
    if (!garden || !puzzle) return null;
    return {
      puzzleEntities: puzzle.puzzleEntities,
      defeated,
      foundNinjaIds: ninjaFoundIds,
      heroPos: ninjaSweepOrigin,
      heroTransitionDurationMs: moveDurationMs,
      heroTransitionEasing: ninjaHeroTransitionEasing,
      litBraziers,
      adaptationMoves: ninjaAdaptationMoves,
      settings: resolvedNinjaGardenSettings,
      hidingSlots: ninjaHidingSlots,
      critters: ninjaCritters,
      vanishGhosts: ninjaVanishGhosts,
      hideUntilMap: ninjaHideUntilMap,
      decoyLogs: ninjaDecoyLogs,
      surrenderOffer: ninjaSurrenderOffer,
      walkOffs: ninjaWalkOffs,
      sweepActive: ninjaSweepActive,
      lightningActive: ninjaLightningActive,
      lightningIntensity: ninjaLightningIntensity,
      portalCutsceneStage: ninjaPortalCutsceneStage,
      spookedSpotId: ninjaSpookedSpotId,
      spookReason: ninjaSpookReason,
      gameTime,
      hintedEntityId: selectedEntityId,
      bellRippleAt: ninjaBellRippleAt,
      bellCoolingDown: ninjaBellCoolingDown,
      darkStepCue: ninjaDarkStepCue,
      obstacleSegments: ninjaObstacleSegments,
      moonlightPoly: ninjaMoonlightPoly,
      brazierPolygons: ninjaBrazierPolys,
      sweepPolygon: ninjaSweepPoly,
      eyeStyle: ninjaEyeStyle,
      onCatchNinja: stableCatchNinja,
      onAcceptSurrender: stableAcceptSurrender,
      onClickCritter: stableClickCritter,
      onMoveToBrazier: stableMoveToBrazier,
      onToggleBrazier: stableToggleBrazier,
      onMoveToGong: stableMoveToGong,
      onRingGong: stableRingGong
    };
  }, [
    garden,
    level.id,
    puzzle,
    defeated,
    ninjaFoundIds,
    ninjaSweepOrigin,
    moveDurationMs,
    ninjaHeroTransitionEasing,
    litBraziers,
    ninjaAdaptationMoves,
    resolvedNinjaGardenSettings,
    ninjaHidingSlots,
    ninjaCritters,
    ninjaVanishGhosts,
    ninjaHideUntilMap,
    ninjaDecoyLogs,
    ninjaSurrenderOffer,
    ninjaWalkOffs,
    ninjaSweepActive,
    ninjaLightningActive,
    ninjaLightningIntensity,
    ninjaPortalCutsceneStage,
    ninjaSpookedSpotId,
    ninjaSpookReason,
    gameTime,
    selectedEntityId,
    ninjaBellRippleAt,
    ninjaBellCoolingDown,
    ninjaDarkStepCue,
    ninjaObstacleSegments,
    ninjaMoonlightPoly,
    ninjaBrazierPolys,
    ninjaSweepPoly,
    ninjaEyeStyle,
    stableCatchNinja,
    stableAcceptSurrender,
    stableClickCritter,
    stableMoveToBrazier,
    stableToggleBrazier,
    stableMoveToGong,
    stableRingGong
  ]);

  return {
    triggerNinjaScatter,
    updateGardenAdaptationAt,
    handleTriggerGardenSweep,
    handlePortalSectionClick,
    handleRotatePortalSection,
    handleRemovePortalSection,
    handleClosePortalInspect,
    isNinjaNightVision,
    memoizedNinjaGardenProps
  };
}
