import { useCallback, useEffect, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import {
  BOAT_SPAWN_INTERVAL_MS,
  DROWNING_ALERT_DELAY_MS,
  FISH_SPAWN_INTERVAL_MS,
  LANTERNFISH_LIGHT_SYNC_MS,
  SURFACING_REVERTS_MERMAN
} from '../../constants.ts';
import type { SeaConfig, SeaHullConfig, SeaViewConfig } from '../../engine/index.ts';
import { chargeAir } from '../../levels/sea_shared/air.ts';
import { boatPlanOf, dolphinEase, pickBoatOffer } from '../../levels/sea_shared/time.ts';
import { createShuffleBag } from '../../logic/rng.ts';
import {
  getWaterlineSplashPoint,
  getWildLitEntityKey,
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
  PuzzleData,
  PuzzleEntity,
  RoamingBoatState,
  SchoolFishState,
  WaterSplashState
} from '../../types/index.ts';

export interface UseSeaEnvironmentParams {
  level: LevelDefinition;
  puzzle: PuzzleData | null;
  sea: SeaConfig | null | undefined;
  seaHull: SeaHullConfig | null | undefined;
  seaView: SeaViewConfig | null | undefined;
  maxAir: number;
  effectiveCampPos: Point2D;
  dolphinState: string;
  schoolsOfFish: SchoolFishState[];
  scheduleTimeout: (fn: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
  scheduleEffectEnd: (fn: () => void, delayMs: number) => void;
  inventoryRef: { readonly current: string[] };
  liveDefeated: () => string[];
  stateRefs: MutableRefObject<{ pathHistory: PathHistoryPoint[] }>;
  airRef: MutableRefObject<number>;
  isTransformedRef: MutableRefObject<boolean>;
  dolphinStateRef: MutableRefObject<string>;
  dolphinYPosRef: MutableRefObject<number>;
  dolphinAnimRef: MutableRefObject<{
    startTime: number;
    startY: number;
    targetY: number;
    duration: number;
    isDiving: boolean;
    attachPlayer: boolean;
  }>;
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
  setDolphinState: Dispatch<SetStateAction<string>>;
  setDolphinYPos: Dispatch<SetStateAction<number>>;
  setPathHistory: Dispatch<SetStateAction<PathHistoryPoint[]>>;
  setSchoolsOfFish: Dispatch<SetStateAction<SchoolFishState[]>>;
  setWildLightSources: Dispatch<SetStateAction<Point2D[]>>;
  setRoamingBoats: Dispatch<SetStateAction<RoamingBoatState[]>>;
}

/**
 * Owns Sea visual effects (bubbles/splashes), air charging and surfacing, dolphin shuttle
 * animation loop, school-fish spawner, lanternfish light sync, and roaming boat spawner.
 */
export function useSeaEnvironment({
  level,
  puzzle,
  sea,
  seaHull,
  seaView,
  maxAir,
  effectiveCampPos,
  dolphinState,
  schoolsOfFish,
  scheduleTimeout,
  scheduleEffectEnd,
  inventoryRef,
  liveDefeated,
  stateRefs,
  airRef,
  isTransformedRef,
  dolphinStateRef,
  dolphinYPosRef,
  dolphinAnimRef,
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
  setDolphinState,
  setDolphinYPos,
  setPathHistory,
  setSchoolsOfFish,
  setWildLightSources,
  setRoamingBoats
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

  const revertMermanOnSurface = useCallback(() => {
    if (!sea?.hasSurface) return;
    airRef.current = maxAir;
    setAir(maxAir);
    if (SURFACING_REVERTS_MERMAN && isTransformedRef.current) {
      isTransformedRef.current = false;
      setIsTransformed(false);
      setIsMagicAnimating(true);
      scheduleTimeout(() => setIsMagicAnimating(false), 800);
    }
  }, [sea, maxAir, airRef, isTransformedRef, setAir, setIsTransformed, setIsMagicAnimating, scheduleTimeout]);

  /** Applies one action's air (the rule is `sea_shared/air.ts`, shared with the engine) when its swim ends. */
  const handlePostActionAir = useCallback((
    finalY: number,
    isVentAction = false,
    options?: { nextInventory?: string[]; wasFullBeforeMove?: boolean; preMoveItemCount?: number; dropPos?: Point2D }
  ) => {
    if (!isDivingLevel(level)) return;
    const effectiveInv = options?.nextInventory ?? inventoryRef.current;
    const fallbackPos = stateRefs.current.pathHistory[stateRefs.current.pathHistory.length - 1] || level.campPos;
    const dropPos = options?.dropPos || { x: fallbackPos.x, y: fallbackPos.y };
    const charge = chargeAir({
      level,
      air: airRef.current,
      isMerman: isTransformedRef.current,
      at: { x: options?.dropPos?.x ?? effectiveCampPos.x, y: finalY },
      campPos: effectiveCampPos,
      inventory: effectiveInv,
      preMoveItemCount: options?.preMoveItemCount,
      isVent: isVentAction,
      dropPos
    });
    if (charge.surfaced) revertMermanOnSurface();
    if (charge.air !== airRef.current || charge.refilled) {
      airRef.current = charge.air;
      setAir(charge.air);
    }
    const drowning = charge.outOfAir;
    if (drowning) {
      triggerAirLossBubbles(dropPos.x, dropPos.y, true, 18);
      setAlertEntityId('out_of_air');
      scheduleTimeout(() => {
        setOutOfAirModal(drowning);
      }, DROWNING_ALERT_DELAY_MS);
    }
  }, [level, effectiveCampPos, revertMermanOnSurface, scheduleTimeout, triggerAirLossBubbles, inventoryRef, stateRefs, airRef, isTransformedRef, setAir, setAlertEntityId, setOutOfAirModal]);

  const startDolphinDive = useCallback(() => {
    setAttachedEntityId('dolphin_1');
    setIsAnimatingLoot(true);
    setDolphinState('diving');
    dolphinAnimRef.current = {
      startTime: performance.now(),
      startY: dolphinYPosRef.current,
      targetY: 58,
      duration: 1500,
      isDiving: true,
      attachPlayer: true
    };
  }, [setAttachedEntityId, setIsAnimatingLoot, setDolphinState, dolphinAnimRef, dolphinYPosRef]);

  const startDolphinReturn = useCallback((attachPlayer = false) => {
    if (attachPlayer) {
      setAttachedEntityId('dolphin_1');
      setIsAnimatingLoot(true);
    }
    setDolphinState('rising');
    dolphinAnimRef.current = {
      startTime: performance.now(),
      startY: dolphinYPosRef.current,
      targetY: 22,
      duration: 1400,
      isDiving: false,
      attachPlayer
    };
  }, [setAttachedEntityId, setIsAnimatingLoot, setDolphinState, dolphinAnimRef, dolphinYPosRef]);

  useEffect(() => {
    if (!sea?.hasDolphin) return;
    if (dolphinState !== 'diving' && dolphinState !== 'rising') return;

    let frameId = 0;
    let lastRenderTime = 0;
    const update = () => {
      const anim = dolphinAnimRef.current;
      const state = dolphinStateRef.current;

      if (state === 'diving' || state === 'rising') {
        const now = performance.now();
        const elapsed = now - anim.startTime;
        const progress = Math.min(1, Math.max(0, elapsed / anim.duration));
        const shouldUpdate = now - lastRenderTime >= 40 || progress >= 1;
        if (shouldUpdate) {
          lastRenderTime = now;
          const ease = dolphinEase(progress);
          const currentY = anim.startY + (anim.targetY - anim.startY) * ease;
          setDolphinYPos(currentY);
        }

        if (progress >= 1) {
          if (state === 'diving') {
            setDolphinState('idle_deep');
            setAttachedEntityId(null);
            setIsAnimatingLoot(false);
            setPathHistory(prev => [...prev, { x: 50, y: 58, zone: 2 }]);
          } else if (state === 'rising') {
            setDolphinState('idle_surface');
            if (anim.attachPlayer) {
              setAttachedEntityId(null);
              setIsAnimatingLoot(false);
              setPathHistory(prev => [...prev, { x: 50, y: 20, zone: 1 }]);
              handlePostActionAir(20);
            }
          }
          return;
        }
        frameId = requestAnimationFrame(update);
      }
    };
    frameId = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frameId);
  }, [sea, dolphinState, handlePostActionAir, dolphinAnimRef, dolphinStateRef, setDolphinYPos, setDolphinState, setAttachedEntityId, setIsAnimatingLoot, setPathHistory]);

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

  useEffect(() => {
    if (!sea?.hasBoats || !puzzle) return;
    const timeoutIds: Array<ReturnType<typeof setTimeout>> = [];
    // What each boat offers is the module's rule (`sea_shared/time.ts`); the View sails them on its own clock.
    const plan = boatPlanOf(puzzle);
    const requiredBag = createShuffleBag(plan.required);
    const junkBag = plan.junk.length > 0 ? createShuffleBag(plan.junk) : null;
    let boatSpawnCount = 0;

    const spawnBoat = () => {
      if (isDemoRef.current || isVicRef.current) return;
      const spawnTime = Date.now();
      const id = spawnTime + Math.random();
      const { offeredItem, reqItem, isRight } = pickBoatOffer(
        puzzle,
        boatSpawnCount,
        inventoryRef.current,
        liveDefeated(),
        bag => (bag === 'required' ? requiredBag.next() : junkBag!.next())
      );
      boatSpawnCount++;
      const lane: 'far' | 'near' = isRight ? 'near' : 'far';
      setRoamingBoats(prev => [...prev.slice(-3), { id, spawnTime, offeredItem, reqItem, lane, x: isRight ? -20 : 120, isRight }]);
      const tId = setTimeout(() => { setRoamingBoats(prev => prev.filter(b => b.id !== id)); }, 20000);
      timeoutIds.push(tId);
    };
    const initialBoatTimer = setTimeout(spawnBoat, 400);
    timeoutIds.push(initialBoatTimer);
    const intervalId = setInterval(spawnBoat, BOAT_SPAWN_INTERVAL_MS);
    return () => { clearInterval(intervalId); timeoutIds.forEach(clearTimeout); };
  }, [sea, puzzle, isDemoRef, isVicRef, inventoryRef, setRoamingBoats]);

  return {
    triggerAirLossBubbles,
    triggerWaterSplash,
    maybeTriggerWaterSplash,
    revertMermanOnSurface,
    handlePostActionAir,
    startDolphinDive,
    startDolphinReturn
  };
}
