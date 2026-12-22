import { useCallback, useEffect, useMemo, useRef, type Dispatch, type MouseEvent, type MutableRefObject, type SetStateAction } from 'react';
import type { Action, GameState, HeroPos, NinjaGardenConfig, StepResult } from '../../engine/index.ts';
import type { EyeStyleId, NinjaSurrenderOfferState, NinjaWalkOffState } from '../../levels/ninja_garden/components.tsx';
import { CRITTER_PERCHES, GARDEN_SCREENS, TEMPLE_GONG_POS, type GardenBrazierSpec, type HidingSpotSpec } from '../../levels/ninja_garden/data.ts';
import {
  computeGardenWalkPath,
  computeGardenWaypointDurations,
  findNearestGardenStandPoint,
  isGardenStandable,
  isPointInBrazierLight,
  isPortalSectionMatched,
  type BrazierLightPolygon,
  type NinjaCritterState,
  type NinjaVanishGhost
} from '../../levels/ninja_garden/logic.ts';
import { portalOrientationsOf, portalPlacedOf } from '../../levels/ninja_garden/rules.ts';
import { evaluateCatchNow } from '../../levels/ninja_garden/time.ts';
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
  ninjaBrazierPolys: BrazierLightPolygon[];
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
  ninjaLightningActive: boolean;
  ninjaLightningIntensity: number;
  ninjaPortalCutsceneStage: 'idle' | 'awakening' | 'illuminating' | 'sucking' | 'flash';
  ninjaBellRippleAt: number | null;
  ninjaBellCoolingDown: boolean;
  ninjaDarkStepCue: { x: number; y: number; id: number } | null;
  ninjaEyeStyle: EyeStyleId;
  ninjaFoundRef: MutableRefObject<string[]>;
  ninjaPortalPlacedRef: MutableRefObject<Record<number, string>>;
  ninjaPortalOrientationsRef: MutableRefObject<Record<number, PortalStoneOrientation>>;
  ninjaSpookNonceRef: MutableRefObject<number>;
  ninjaWalkTargetRef: MutableRefObject<{ pt: Point2D; arrivalAt: number; sessionId: number } | null>;
  walkSessionRef: MutableRefObject<number>;
  inventoryRef: { readonly current: string[] };
  liveDefeated: () => string[];
  navigateTo: (targetX: number, targetY: number, targetZone: number, targetDepth?: number, avoidBlockers?: boolean) => Waypoint[];
  scheduleTimeout: (fn: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
  saveHistory: (pathHistoryOverride?: PathHistoryPoint[]) => void;
  triggerInventoryFullAlert: (targetId: string | number) => void;
  triggerNinjaGardenPortalVictory: (portalPos: Point2D) => void;
  getEngineState: () => GameState | null;
  /** The game's clock now (critters, ghosts, walk-offs and eyes are timed on it). */
  getClockMs: () => number;
  dispatch: (action: Action, player?: () => void, options?: { undo?: boolean; from?: HeroPos }) => StepResult | null;
  setMoveDurationMs: Dispatch<SetStateAction<number>>;
  setPathHistory: Dispatch<SetStateAction<PathHistoryPoint[]>>;
  setIsMidMultiWaypoint: Dispatch<SetStateAction<boolean>>;
  setIsMultiWaypointWalk: Dispatch<SetStateAction<boolean>>;
  setIsNinjaHeroWalking: Dispatch<SetStateAction<boolean>>;
  setNinjaFoundIds: Dispatch<SetStateAction<string[]>>;
  setNinjaPortalPlaced: Dispatch<SetStateAction<Record<number, string>>>;
  setNinjaPortalOrientations: Dispatch<SetStateAction<Record<number, PortalStoneOrientation>>>;
  setInspectedPortalSection: Dispatch<SetStateAction<number | null>>;
  setPortalSputterIndices: Dispatch<SetStateAction<number[]>>;
  setNinjaVanishGhosts: Dispatch<SetStateAction<NinjaVanishGhost[]>>;
  setNinjaDecoyLogs: Dispatch<SetStateAction<Array<{ id: string; x: number; y: number }>>>;
  setNinjaSurrenderOffer: Dispatch<SetStateAction<(NinjaSurrenderOfferState & { spotId: string }) | null>>;
  setNinjaWalkOffs: Dispatch<SetStateAction<NinjaWalkOffState[]>>;
  setNinjaSpookedSpotId: Dispatch<SetStateAction<string | null>>;
  setNinjaSpookReason: Dispatch<SetStateAction<'bright' | 'adapting' | 'hidden' | null>>;
  setCinematicZoom: Dispatch<SetStateAction<{ scale: number; worldX: number; worldY: number; durationMs?: number } | null>>;
  setFlyingItem: Dispatch<SetStateAction<FlyingItemState | null>>;
  setSelectedItemTypes: Dispatch<SetStateAction<string[]>>;
}

/** How long the smoke puffs and decoy logs stay on screen. */
const LIGHT_FLEE_GHOST_MS = 1350;
const SCATTER_GHOST_MS = 1150;
const DECOY_LOG_MS = 2200;

/**
 * Owns Ninja Garden's non-blocking stepper, lantern/gong/stealth/critter handlers, Moon Gate portal handlers,
 * keyboard shortcuts, and `memoizedNinjaGardenProps`. What happens by itself (dark adaptation, critter hops,
 * storm lightning, cooldowns) is the engine's `tick` (`levels/ninja_garden/time.ts`).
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
  ninjaLightningActive,
  ninjaLightningIntensity,
  ninjaPortalCutsceneStage,
  ninjaBellRippleAt,
  ninjaBellCoolingDown,
  ninjaDarkStepCue,
  ninjaEyeStyle,
  ninjaFoundRef,
  ninjaPortalPlacedRef,
  ninjaPortalOrientationsRef,
  ninjaSpookNonceRef,
  ninjaWalkTargetRef,
  walkSessionRef,
  inventoryRef,
  liveDefeated,
  navigateTo,
  scheduleTimeout,
  saveHistory,
  triggerInventoryFullAlert,
  triggerNinjaGardenPortalVictory,
  getEngineState,
  getClockMs,
  dispatch,
  setMoveDurationMs,
  setPathHistory,
  setIsMidMultiWaypoint,
  setIsMultiWaypointWalk,
  setIsNinjaHeroWalking,
  setNinjaFoundIds,
  setNinjaPortalPlaced,
  setNinjaPortalOrientations,
  setInspectedPortalSection,
  setPortalSputterIndices,
  setNinjaVanishGhosts,
  setNinjaDecoyLogs,
  setNinjaSurrenderOffer,
  setNinjaWalkOffs,
  setNinjaSpookedSpotId,
  setNinjaSpookReason,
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

  /** A walk (to a lantern, the gong, the gate) ended: the engine settles the eyes. Its undo step was taken at the tap. */
  const settleWalkEnd = useCallback((to: Point2D, from: Point2D) => {
    dispatch({ type: 'arrive', x: to.x, y: to.y }, undefined, { undo: false, from: { x: from.x, y: from.y, zone: 1 } });
  }, [dispatch]);

  /** Puffs of smoke where ninjas just fled from (and the logs some leave behind). */
  const showVanished = (vanishGhosts: NinjaVanishGhost[], ghostMs: number, decoyLogs: Array<{ id: string; x: number; y: number }> = []) => {
    if (vanishGhosts.length > 0) {
      setNinjaVanishGhosts(vanishGhosts);
      scheduleTimeout(() => setNinjaVanishGhosts(prev => (prev === vanishGhosts ? [] : prev)), ghostMs);
    }
    if (decoyLogs.length > 0) {
      setNinjaDecoyLogs(decoyLogs);
      scheduleTimeout(() => setNinjaDecoyLogs(prev => (prev === decoyLogs ? [] : prev)), DECOY_LOG_MS);
    }
  };

  const handleMoveToGardenBrazier = (brazier: GardenBrazierSpec, _e: MouseEvent) => {
    if (!garden || isVictorious || isAnimatingLoot || isDemonstrating || Boolean(ninjaSurrenderOffer)) return;
    saveHistory();
    const lastPos = pathHistory[pathHistory.length - 1] || effectiveCampPos;
    walkNinjaGardenNonBlocking(lastPos, brazier, brazier.zone, arrivedPt => settleWalkEnd(arrivedPt, lastPos));
  };

  const handleToggleGardenBrazier = (brazier: GardenBrazierSpec, _e: MouseEvent) => {
    if (!garden || isVictorious || isAnimatingLoot || isDemonstrating || Boolean(ninjaSurrenderOffer)) return;
    saveHistory();
    const lastPos = pathHistory[pathHistory.length - 1] || effectiveCampPos;
    walkNinjaGardenNonBlocking(lastPos, brazier, brazier.zone, (arrivedPt) => {
      const toggled = dispatch(
        { type: 'toggleBrazier', brazierId: brazier.id, arrivalPos: { x: arrivedPt.x, y: arrivedPt.y, zone: brazier.zone } },
        undefined,
        { undo: false }
      );
      const fled = toggled?.events.find(ev => ev.type === 'LevelEvent' && ev.name === 'ninjasFledLight');
      if (fled?.type === 'LevelEvent') showVanished(fled.data?.vanishGhosts as NinjaVanishGhost[], LIGHT_FLEE_GHOST_MS);
    });
  };

  const handleCatchGardenNinja = (ninja: PuzzleEntity, spot: HidingSpotSpec, _e: MouseEvent) => {
    if (!garden || isVictorious || isAnimatingLoot || isDemonstrating || Boolean(ninjaSurrenderOffer)) return;
    if (ninjaFoundRef.current.includes(ninja.id) || defeated.includes(ninja.id)) return;

    const lastPos = pathHistory[pathHistory.length - 1] || effectiveCampPos;
    // Whether the hero can see the ninja is decided at the tap, by the clock the eyes blink on.
    const engineState = getEngineState();
    if (!engineState) return;
    const { nextAdapt, catchable, spookReason: reason, approachPos, adaptHideDeltaMs } = evaluateCatchNow(engineState, ninja.id, spot);
    const heroApproachX = approachPos.x;
    const heroApproachPt = { x: approachPos.x, y: approachPos.y, depth: 3, zone: approachPos.zone };

    saveHistory();
    walkNinjaGardenNonBlocking(lastPos, heroApproachPt, spot.zone, () => {
      if (ninjaFoundRef.current.includes(ninja.id) || liveDefeated().includes(ninja.id)) return;
      dispatch(
        { type: 'settleCatchAttempt', entityId: ninja.id, adaptationMoves: nextAdapt, hideMs: catchable ? 0 : adaptHideDeltaMs },
        undefined,
        { undo: false }
      );

      if (!catchable) {
        setNinjaSpookReason(reason);
        setNinjaSpookedSpotId(spot.id);
        const spookId = ++ninjaSpookNonceRef.current;
        scheduleTimeout(() => {
          if (ninjaSpookNonceRef.current !== spookId) return;
          setNinjaSpookedSpotId(null);
          setNinjaSpookReason(null);
        }, 1050);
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
      startedAt: getClockMs(),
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
    const startle = (at: Point2D) => {
      dispatch({ type: 'clickCritter', critterId: critter.id, arrivalPos: { x: at.x, y: at.y, zone: 1 } }, undefined, {
        undo: false,
        from: { x: lastPos.x, y: lastPos.y, zone: 1 }
      });
    };
    if (perch) {
      const heroApproachX = perch.x + (perch.x > 50 ? -6.5 : 6.5);
      const approachPt = { x: heroApproachX, y: perch.y, depth: 3, zone: 1 };
      walkNinjaGardenNonBlocking(lastPos, approachPt, 1, startle);
    } else {
      startle(lastPos);
    }
  };

  const walkToGardenGong = (onArrive: (arrivedPt: Point2D, from: Point2D) => void) => {
    saveHistory();
    const lastPos = pathHistory[pathHistory.length - 1] || effectiveCampPos;
    const approachPt = { x: TEMPLE_GONG_POS.x + (lastPos.x < TEMPLE_GONG_POS.x ? -5 : 5), y: TEMPLE_GONG_POS.y + 3, depth: 3, zone: 1 };
    walkNinjaGardenNonBlocking(lastPos, approachPt, 1, arrivedPt => onArrive(arrivedPt, lastPos));
  };

  const handleMoveToGardenGong = () => {
    if (!garden || isVictorious || isAnimatingLoot || isDemonstrating || isCutsceneActive || Boolean(ninjaSurrenderOffer)) return;
    walkToGardenGong(settleWalkEnd);
  };

  const handleRingGardenGong = () => {
    if (!garden || isVictorious || isAnimatingLoot || isDemonstrating || isCutsceneActive || ninjaBellCoolingDown) return;
    walkToGardenGong((arrivedPt, from) => {
      const rung = dispatch({ type: 'ringGong', arrivalPos: { x: arrivedPt.x, y: arrivedPt.y, zone: 1 } }, undefined, {
        undo: false,
        from: { x: from.x, y: from.y, zone: 1 }
      });
      // Still humming from a ring that ended meanwhile: only the walk counts.
      if (rung?.rejected) settleWalkEnd(arrivedPt, from);
      const ev = rung?.events.find(e => e.type === 'LevelEvent' && e.name === 'gongRung');
      if (ev?.type === 'LevelEvent') {
        showVanished(
          ev.data?.vanishGhosts as NinjaVanishGhost[],
          SCATTER_GHOST_MS,
          ev.data?.decoyLogs as Array<{ id: string; x: number; y: number }>
        );
      }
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
        settleWalkEnd(arrivedPt, curPos);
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
    settleWalkEnd,
    runPortalAction,
    ninjaPortalPlacedRef,
    inventoryRef,
    triggerInventoryFullAlert,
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
        settleWalkEnd(arrivedPt, curPos);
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
    settleWalkEnd,
    runPortalAction,
    ninjaPortalPlacedRef,
    inventoryRef,
    liveDefeated,
    triggerInventoryFullAlert,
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
      getClockMs,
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
    getClockMs,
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
    handlePortalSectionClick,
    handleRotatePortalSection,
    handleRemovePortalSection,
    handleClosePortalInspect,
    isNinjaNightVision,
    memoizedNinjaGardenProps
  };
}
