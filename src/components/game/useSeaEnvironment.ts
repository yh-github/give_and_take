import { useCallback, useEffect, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import {
  DROWNING_ALERT_DELAY_MS,
  FISH_SPAWN_INTERVAL_MS,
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
  fishUidRef: MutableRefObject<number>;
  fishCleanupTimersRef: MutableRefObject<Record<string, ReturnType<typeof setTimeout>>>;
  puzzleEntitiesRef: MutableRefObject<PuzzleEntity[]>;
  wildLightSourcesRef: MutableRefObject<Point2D[]>;
  isDemoRef: MutableRefObject<boolean>;
  isVicRef: MutableRefObject<boolean>;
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
  setSchoolsOfFish: Dispatch<SetStateAction<SchoolFishState[]>>;
  setWildLightSources: Dispatch<SetStateAction<Point2D[]>>;
}

/**
 * Owns Sea visual effects (bubbles/splashes), the air gauge and the start of drowning, riding the dolphin, the
 * school-fish spawner, and the lanternfish light sync. Air, the dolphin and the boats themselves are engine state.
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
  fishUidRef,
  fishCleanupTimersRef,
  puzzleEntitiesRef,
  wildLightSourcesRef,
  isDemoRef,
  isVicRef,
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
  setSchoolsOfFish,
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

  useEffect(() => {
    if (!level.mechanics.hasSchoolsOfFish) return;
    const timeoutIds: Array<ReturnType<typeof setTimeout>> = [];
    let sw2LastActiveAt = 0;
    let sw2LaneIndex = 0;
    const spawnFish = (
      tierOverride?: 'fish' | 'gold_fish' | 'blowfish',
      customY?: number,
      forceRight?: boolean,
      isInitial = false
    ) => {
      if (isDemoRef.current || isVicRef.current) return;
      const now = Date.now();
      // Ship Wreck v2's trench: one lanternfish at a time, swimming in and back out on two lanes.
      const isTrench = sea?.fishSchools === 'trench';
      if (isTrench) {
        const activeSw2 = schoolsOfFishRef.current.filter(f => !isSchoolFishExpired(f, now));
        if (activeSw2.length >= 1) {
          sw2LastActiveAt = now;
          return;
        }
        if (!isInitial && sw2LastActiveAt > 0 && now - sw2LastActiveAt < 6500) {
          return;
        }
      }
      const id = `fish_${fishUidRef.current++}`;
      let type: 'fish' | 'gold_fish' | 'blowfish' = tierOverride || (isTrench ? 'blowfish' : 'fish');
      if (!tierOverride && sea?.fishSchools === 'reef') {
        const roll = Math.random();
        type = roll < 0.48 ? 'fish' : roll < 0.80 ? 'gold_fish' : 'blowfish';
      }

      let yPos: number;
      let speed: number;
      let isRight: boolean;
      let startX: number;
      let endX: number;
      let turnaroundX: number | undefined;
      let startY: number | undefined;
      let endY: number | undefined;

      if (isTrench) {
        type = 'blowfish';
        const lane = sw2LaneIndex++ % 2;
        isRight = true;
        // Spawn strictly offscreen left (-30), swim smoothly into left trench channel (x = 62), turn around, and exit offscreen left (-30)
        startX = -30;
        endX = -30;
        turnaroundX = 62;
        startY = lane === 0 ? 220 : 285;
        endY = lane === 0 ? 305 : 360;
        yPos = startY;
        speed = 20 + Math.random() * 4;
        sw2LastActiveAt = now;
      } else {
        yPos =
          customY !== undefined
            ? customY
            : type === 'fish'
              ? 18 + Math.random() * 16
              : type === 'gold_fish'
                ? 30 + Math.random() * 22
                : Math.random() < 0.65
                  ? 76 + Math.random() * 19
                  : 54 + Math.random() * 22;
        speed =
          type === 'fish'
            ? 10 + Math.random() * 5
            : type === 'gold_fish'
              ? 9 + Math.random() * 3
              : 11 + Math.random() * 3;
        isRight = forceRight !== undefined ? forceRight : Math.random() > 0.5;
        startX = type === 'blowfish'
          ? (isRight ? -26 : 126)
          : (isRight ? -12 : 112);
        endX = type === 'blowfish'
          ? (isRight ? 128 : -28)
          : (isRight ? 115 : -15);
      }

      const fishObj: SchoolFishState = {
        id,
        type,
        y: yPos,
        depth: 3,
        isRight,
        speed,
        spawnTime: now,
        startX,
        endX,
        ...(turnaroundX !== undefined ? { turnaroundX } : {}),
        ...(startY !== undefined ? { startY } : {}),
        ...(endY !== undefined ? { endY } : {}),
        isSpooked: false,
        spookCount: 0
      };
      setSchoolsOfFish(prev => {
        const activePrev = prev.filter(f => !isSchoolFishExpired(f, now));
        const keptPrev = isTrench ? [] : activePrev.slice(-11);
        const next = [...keptPrev, fishObj];
        schoolsOfFishRef.current = next;
        return next;
      });
      const tId = setTimeout(() => {
        delete fishCleanupTimersRef.current[String(id)];
        if (isTrench) sw2LastActiveAt = Date.now();
        setSchoolsOfFish(prev => {
          const next = prev.filter(f => f.id !== id);
          schoolsOfFishRef.current = next;
          return next;
        });
      }, Math.round(speed * 1000) + 400);
      fishCleanupTimersRef.current[String(id)] = tId;
      timeoutIds.push(tId);
    };
    if (sea?.fishSchools === 'reef') {
      spawnFish('fish');
      spawnFish('fish');
      spawnFish('gold_fish');
      spawnFish('blowfish', 62);
      spawnFish('blowfish', 88);
    } else if (sea?.fishSchools === 'trench') {
      Object.values(fishCleanupTimersRef.current).forEach(clearTimeout);
      fishCleanupTimersRef.current = {};
      schoolsOfFishRef.current = [];
      setSchoolsOfFish([]);
      spawnFish('blowfish', undefined, true, true);
    }
    const intervalId = setInterval(() => {
      spawnFish();
    }, FISH_SPAWN_INTERVAL_MS);
    return () => {
      clearInterval(intervalId);
      timeoutIds.forEach(clearTimeout);
      Object.values(fishCleanupTimersRef.current).forEach(clearTimeout);
      fishCleanupTimersRef.current = {};
      if (sea?.fishSchools === 'trench') {
        schoolsOfFishRef.current = [];
        setSchoolsOfFish([]);
      }
    };
  }, [level.mechanics.hasSchoolsOfFish, sea, isDemoRef, isVicRef, schoolsOfFishRef, fishUidRef, fishCleanupTimersRef, setSchoolsOfFish]);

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
      const activeFish = schoolsOfFishRef.current.filter((f) => !isSchoolFishExpired(f, now));
      if (activeFish.length !== schoolsOfFishRef.current.length) {
        schoolsOfFishRef.current = activeFish;
        setSchoolsOfFish(activeFish);
      }
      const nextPositions = activeFish
        .filter((f) => f.type === 'blowfish')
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
  }, [hasActiveLanternfish, seaView, level, wildLightSourcesRef, setWildLightSources, schoolsOfFishRef, setSchoolsOfFish, puzzleEntitiesRef]);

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
