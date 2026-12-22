import { useCallback, useEffect, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import {
  DROWNING_ALERT_DELAY_MS,
  LANTERNFISH_LIGHT_SYNC_MS,
  SURFACING_REVERTS_MERMAN
} from '../../constants.ts';
import { findEngineEvent, hasEngineEvent } from '../../engine/index.ts';
import type { Action, GameState, SeaConfig, SeaHullConfig, SeaViewConfig, StepResult } from '../../engine/index.ts';
import { DOLPHIN_ID, airOf, outOfAirOf } from '../../levels/sea_shared/rules.ts';
import {
  getWaterlineSplashPoint,
  getWildLitEntityKey,
  isAtAirRefillZone,
  isDivingLevel,
  isHeroSubmerged,
  isSchoolFishExpired,
  getSchoolFishPosition
} from '../../logic/underwater.ts';
import type {
  HeroBubbleBurst,
  LevelDefinition,
  PathHistoryPoint,
  Point2D,
  PuzzleEntity,
  SchoolFishState,
  WaterSplashState
} from '../../types/index.ts';

export interface UseSeaEnvironmentParams {
  level: LevelDefinition;
  sea: SeaConfig | null | undefined;
  seaHull: SeaHullConfig | null | undefined;
  seaView: SeaViewConfig | null | undefined;
  schoolsOfFish: SchoolFishState[];
  scheduleTimeout: (fn: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
  scheduleEffectEnd: (fn: () => void, delayMs: number) => void;
  getEngineState: () => GameState | null;
  dispatch: (action: Action, player?: () => void, options?: { undo?: boolean }) => StepResult | null;
  isTransformedRef: MutableRefObject<boolean>;
  schoolsOfFishRef: MutableRefObject<SchoolFishState[]>;
  puzzleEntitiesRef: MutableRefObject<PuzzleEntity[]>;
  wildLightSourcesRef: MutableRefObject<Point2D[]>;
  setHeroBubbleBursts: Dispatch<SetStateAction<HeroBubbleBurst[]>>;
  setWaterSplashes: Dispatch<SetStateAction<WaterSplashState[]>>;
  setAir: Dispatch<SetStateAction<number>>;
  setIsTransformed: Dispatch<SetStateAction<boolean>>;
  setIsMagicAnimating: Dispatch<SetStateAction<boolean>>;
  setAlertEntityId: Dispatch<SetStateAction<string | number | null>>;
  setOutOfAirModal: Dispatch<SetStateAction<{ items: string[]; dropPos: Point2D; lostAtSea?: boolean } | null>>;
  setAttachedEntityId: Dispatch<SetStateAction<string | null>>;
  setIsAnimatingLoot: Dispatch<SetStateAction<boolean>>;
  setPathHistory: Dispatch<SetStateAction<PathHistoryPoint[]>>;
  setWildLightSources: Dispatch<SetStateAction<Point2D[]>>;
}

/**
 * Owns Sea visual effects (bubbles/splashes), the air gauge and the start of drowning, riding the dolphin, and the
 * lanternfish light sync. Air, the dolphin, the boats and the fish themselves are engine state.
 */
export function useSeaEnvironment({
  level,
  sea,
  seaHull,
  seaView,
  schoolsOfFish,
  scheduleTimeout,
  scheduleEffectEnd,
  getEngineState,
  dispatch,
  isTransformedRef,
  schoolsOfFishRef,
  puzzleEntitiesRef,
  wildLightSourcesRef,
  setHeroBubbleBursts,
  setWaterSplashes,
  setAir,
  setIsTransformed,
  setIsMagicAnimating,
  setAlertEntityId,
  setOutOfAirModal,
  setAttachedEntityId,
  setIsAnimatingLoot,
  setPathHistory,
  setWildLightSources
}: UseSeaEnvironmentParams) {
  const triggerAirLossBubbles = useCallback((x: number, y: number, isHeavy = false, countOverride?: number) => {
    if (!isDivingLevel(level) || isTransformedRef.current) return;
    if (!isHeroSubmerged(level, { x, y })) return;
    const burstId = Date.now() + Math.random();
    const bubbleCount = countOverride ?? (isHeavy ? 12 : 6);
    const bubbles = Array.from({ length: bubbleCount }, (_, i) => ({
      id: i,
      dx: (Math.random() - 0.5) * 30,
      endDx: (Math.random() - 0.5) * 50,
      delay: i * (isHeavy ? 45 : 70),
      scale: 0.7 + Math.random() * 0.5,
      speed: 0.9 + Math.random() * 0.4
    }));
    setHeroBubbleBursts(prev => [...prev, { id: burstId, x, y, bubbles }]);
    scheduleEffectEnd(() => {
      setHeroBubbleBursts(prev => prev.filter(b => b.id !== burstId));
    }, 1600);
  }, [level, isTransformedRef, setHeroBubbleBursts, scheduleEffectEnd]);

  const triggerWaterSplash = useCallback((x: number, y: number, intensity: 'normal' | 'bounce' = 'normal') => {
    const splashId = Date.now() + Math.random();
    setWaterSplashes(prev => [...prev, { id: splashId, x, y, intensity }]);
    scheduleEffectEnd(() => {
      setWaterSplashes(prev => prev.filter(s => s.id !== splashId));
    }, 850);
  }, [setWaterSplashes, scheduleEffectEnd]);

  const maybeTriggerWaterSplash = useCallback((fromPos: Point2D | null | undefined, toPos: Point2D | null | undefined) => {
    // A merman in a wreck never breaks the surface.
    if (seaHull && isTransformedRef.current) return;
    const splashPt = getWaterlineSplashPoint(level, fromPos, toPos);
    if (splashPt) {
      triggerWaterSplash(splashPt.x, splashPt.y, 'normal');
    }
  }, [seaHull, isTransformedRef, level, triggerWaterSplash]);

  /**
   * The swim's animation is over: the gauge shows the air the engine charged for it (`sea_shared/air.ts`), and a hero
   * who ran out of air starts to drown.
   */
  const settleAir = useCallback(() => {
    const state = getEngineState();
    if (!isDivingLevel(level) || !state) return;
    setAir(airOf(state, level));
    if (SURFACING_REVERTS_MERMAN && sea?.hasSurface && isTransformedRef.current && isAtAirRefillZone(level, state.hero)) {
      isTransformedRef.current = false;
      setIsTransformed(false);
      setIsMagicAnimating(true);
      scheduleTimeout(() => setIsMagicAnimating(false), 800);
    }
    const drowning = outOfAirOf(state);
    if (drowning) {
      triggerAirLossBubbles(drowning.dropPos.x, drowning.dropPos.y, true, 18);
      setAlertEntityId('out_of_air');
      scheduleTimeout(() => {
        setOutOfAirModal(drowning);
      }, DROWNING_ALERT_DELAY_MS);
    }
  }, [level, sea, getEngineState, scheduleTimeout, triggerAirLossBubbles, isTransformedRef, setAir, setIsTransformed, setIsMagicAnimating, setAlertEntityId, setOutOfAirModal]);

  /** The engine started a ride with the hero on the dolphin's back. */
  const rideDolphin = useCallback(() => {
    setAttachedEntityId(DOLPHIN_ID);
    setIsAnimatingLoot(true);
  }, [setAttachedEntityId, setIsAnimatingLoot]);

  /** The hero goes elsewhere: a dolphin waiting in the deep swims back up. */
  const sendDolphinUp = useCallback(() => {
    if (sea?.hasDolphin) dispatch({ type: 'sendDolphinUp' }, undefined, { undo: false });
  }, [sea, dispatch]);

  /** Plays what the clock brought about: the dolphin arriving with the hero. */
  const onSeaTick = useCallback((result: StepResult) => {
    if (!hasEngineEvent(result, 'LevelEvent', ev => ev.name === 'dolphinArrived')) return;
    const landed = findEngineEvent(result, 'HeroMoved');
    if (!landed) return;
    setAttachedEntityId(null);
    setIsAnimatingLoot(false);
    setPathHistory(prev => [...prev, { ...landed.to }]);
    settleAir();
  }, [settleAir, setAttachedEntityId, setIsAnimatingLoot, setPathHistory]);

  const hasActiveLanternfish =
    Boolean(level.mechanics.hasMurkyWater) &&
    schoolsOfFish.some((f) => f.type === 'blowfish');

  useEffect(() => {
    if (!hasActiveLanternfish) {
      wildLightSourcesRef.current = [];
      setWildLightSources((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    // Drawn lanternfish lights (Ship Wreck v2) follow the fish closely; elsewhere they only reveal murky creatures.
    const drawn = seaView?.wildLights ?? null;
    const syncIntervalMs = drawn ? drawn.syncMs : LANTERNFISH_LIGHT_SYNC_MS;
    const moveThreshold = drawn ? drawn.moveThreshold : 0.6;
    const updateLights = () => {
      const now = Date.now();
      const nextPositions = schoolsOfFishRef.current
        .filter((f) => f.type === 'blowfish' && !isSchoolFishExpired(f, now))
        .map((f) => getSchoolFishPosition(f, now));
      const next = drawn ? nextPositions.filter((p) => p.x >= drawn.minX) : nextPositions;
      wildLightSourcesRef.current = next;
      setWildLightSources((prev) => {
        if (prev.length !== next.length) return next;
        // Only Shipwreck v2 draws these lights; elsewhere they only decide which entities murky water hides.
        const unchanged = drawn
          ? prev.every((p, idx) => Math.hypot(p.x - next[idx].x, p.y - next[idx].y) < moveThreshold)
          : getWildLitEntityKey(level, puzzleEntitiesRef.current, prev) ===
            getWildLitEntityKey(level, puzzleEntitiesRef.current, next);
        return unchanged ? prev : next;
      });
    };
    updateLights();
    const timer = setInterval(updateLights, syncIntervalMs);
    return () => clearInterval(timer);
  }, [hasActiveLanternfish, seaView, level, wildLightSourcesRef, setWildLightSources, schoolsOfFishRef, puzzleEntitiesRef]);

  return {
    triggerAirLossBubbles,
    triggerWaterSplash,
    maybeTriggerWaterSplash,
    settleAir,
    rideDolphin,
    sendDolphinUp,
    onSeaTick
  };
}
