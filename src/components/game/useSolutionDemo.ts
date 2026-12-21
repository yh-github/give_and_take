import { type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import {
  ACTION_ANIM_MS,
  DEEP_CAVE_HERO_RADIUS,
  MAX_UNIQUE_ITEMS,
  SURFACING_REVERTS_MERMAN
} from '../../constants.ts';
import {
  planEntityHit,
  type GameState,
  type LevelRules,
  type NinjaGardenConfig,
  type SeaConfig,
  type SeaViewConfig
} from '../../engine/index.ts';
import { HIDING_SPOTS } from '../../levels/ninja_garden/data.ts';
import { strongroomChestPos } from '../../levels/sea_shared/rules.ts';
import {
  isCampChestItem,
  storeItemInCampChest,
  takeItemFromCampChest,
  type CampChestConfig
} from '../../logic/campChest.ts';
import { computeWaypoints } from '../../logic/navigation.ts';
import { findGlobalPath } from '../../logic/pathfinding.ts';
import {
  buildFlyingRewardBurst,
  canFitInInventory,
  isSectionedPortal,
  isSectionedPortalComplete,
  isSegmentedRock
} from '../../logic/rules.ts';
import { isFishItem } from '../../logic/underwater.ts';
import { getProceduralObstacleSegments } from '../../logic/visibility.ts';
import type {
  CampItemState,
  FlyingItemState,
  LevelDefinition,
  PathHistoryPoint,
  Point2D,
  PortalStoneOrientation,
  PuzzleData,
  SchoolFishState,
  SolutionStep,
  Waypoint
} from '../../types/index.ts';

export interface UseSolutionDemoParams {
  level: LevelDefinition;
  levelRules: LevelRules;
  puzzle: PuzzleData | null;
  sea: SeaConfig | null | undefined;
  seaView: SeaViewConfig | null | undefined;
  garden: NinjaGardenConfig | null | undefined;
  chestConfig: CampChestConfig;
  effectiveCampPos: Point2D;
  defaultTransformed: boolean;
  maxAir: number;
  useIsotropic: boolean;
  screens: number;
  worldWidth: number;
  worldHeight: number;
  yScale: number;
  obstaclePolygons: ReadonlyArray<ReadonlyArray<Point2D>>;
  resolvedNinjaGardenSettings: { adaptMoves: number };
  isAnimatingLoot: boolean;
  resetGameState: () => void;
  scheduleTimeout: (fn: () => void, delayMs: number) => void;
  getShown: () => GameState | null;
  replaceShown: (next: GameState) => void;
  launchStrongroomChestFinale: (chestPos: Point2D, onComplete?: () => void) => void;
  triggerVictory: (outcome?: string) => void;
  triggerRiverRaftVictory: () => void;
  schoolsOfFishRef: MutableRefObject<SchoolFishState[]>;
  airRef: MutableRefObject<number>;
  hasUnlockedMermanRef: MutableRefObject<boolean>;
  ninjaSlotsRef: MutableRefObject<Record<string, string>>;
  massLootBurstIdRef: MutableRefObject<number>;
  demoRef: MutableRefObject<boolean>;
  setWaterfallRapidsActive: Dispatch<SetStateAction<boolean>>;
  setIsDemonstrating: Dispatch<SetStateAction<boolean>>;
  setIsMenuOpen: Dispatch<SetStateAction<boolean>>;
  setPathHistory: Dispatch<SetStateAction<PathHistoryPoint[]>>;
  setSchoolsOfFish: Dispatch<SetStateAction<SchoolFishState[]>>;
  setFlyingItem: Dispatch<SetStateAction<FlyingItemState | null>>;
  setMassFlyingTreasures: Dispatch<SetStateAction<FlyingItemState[]>>;
  setIsCampChestOpen: Dispatch<SetStateAction<boolean>>;
  setIsTransformed: Dispatch<SetStateAction<boolean>>;
  setAir: Dispatch<SetStateAction<number>>;
  setEnvItemState: Dispatch<SetStateAction<string>>;
  setEnvItemCaughtPos: Dispatch<SetStateAction<{ x: number; y: number }>>;
  setSelectedItemTypes: Dispatch<SetStateAction<string[]>>;
  setNinjaFoundIds: Dispatch<SetStateAction<string[]>>;
  setNinjaAdaptationMoves: Dispatch<SetStateAction<number>>;
  setNinjaPortalPlaced: Dispatch<SetStateAction<Record<number, string>>>;
  setNinjaPortalOrientations: Dispatch<SetStateAction<Record<number, PortalStoneOrientation>>>;
  setBreakingRockSegment: Dispatch<SetStateAction<Record<string, number | null>>>;
  setHasUnlockedMerman: Dispatch<SetStateAction<boolean>>;
  setHasDeepTreasure: Dispatch<SetStateAction<boolean>>;
  setSelectedEntityId: Dispatch<SetStateAction<string | null>>;
  setSelectedRockSegment: Dispatch<SetStateAction<{ entityId: string; segmentIndex: number } | null>>;
  setShipwreckChestClicks: Dispatch<SetStateAction<number>>;
  setIsChestShaking: Dispatch<SetStateAction<boolean>>;
}

/**
 * Owns `demoRef` and the animated `handleShowSolution` walkthrough for `GameInstance`.
 */
export function useSolutionDemo({
  level,
  levelRules,
  puzzle,
  sea,
  seaView,
  garden,
  chestConfig,
  effectiveCampPos,
  defaultTransformed,
  maxAir,
  useIsotropic,
  screens,
  worldWidth,
  worldHeight,
  yScale,
  obstaclePolygons,
  resolvedNinjaGardenSettings,
  isAnimatingLoot,
  resetGameState,
  scheduleTimeout,
  getShown,
  replaceShown,
  launchStrongroomChestFinale,
  triggerVictory,
  triggerRiverRaftVictory,
  schoolsOfFishRef,
  airRef,
  hasUnlockedMermanRef,
  ninjaSlotsRef,
  massLootBurstIdRef,
  demoRef,
  setWaterfallRapidsActive,
  setIsDemonstrating,
  setIsMenuOpen,
  setPathHistory,
  setSchoolsOfFish,
  setFlyingItem,
  setMassFlyingTreasures,
  setIsCampChestOpen,
  setIsTransformed,
  setAir,
  setEnvItemState,
  setEnvItemCaughtPos,
  setSelectedItemTypes,
  setNinjaFoundIds,
  setNinjaAdaptationMoves,
  setNinjaPortalPlaced,
  setNinjaPortalOrientations,
  setBreakingRockSegment,
  setHasUnlockedMerman,
  setHasDeepTreasure,
  setSelectedEntityId,
  setSelectedRockSegment,
  setShipwreckChestClicks,
  setIsChestShaking
}: UseSolutionDemoParams) {
  const handleShowSolution = async () => {
    if (!puzzle || !puzzle.solution || demoRef.current || isAnimatingLoot) return;
    resetGameState();
    setWaterfallRapidsActive(false);
    setIsDemonstrating(true);
    demoRef.current = true;
    setIsMenuOpen(false);

    let currentInv = [...(puzzle.startItems || [])];
    let currentCampItems: CampItemState[] = [];
    const currentDefeated: string[] = [];
    const currentPath: PathHistoryPoint[] = [{ ...effectiveCampPos, zone: 1 }];
    let currentZoneSim = 1;
    const unlockedZonesSim = new Set<number>([1]);
    let transformedSim = defaultTransformed;
    let hasTreasureSim = false;
    /**
     * The demo is a scripted show of the certified solution: it shows its simulated backpack, chest, progress
     * and zones as they change.
     */
    const showDemoFrame = () => {
      const base = getShown();
      if (!base) return;
      replaceShown({
        ...base,
        inventory: [...currentInv],
        campItems: [...currentCampItems],
        defeated: [...currentDefeated],
        unlockedZones: Array.from(unlockedZonesSim)
      });
    };

    const getSimSegs = () => (
      useIsotropic && puzzle.geometry
        ? (level.getObstacleSegments
            ? level.getObstacleSegments(
                puzzle.puzzleEntities,
                Array.from(unlockedZonesSim),
                currentDefeated,
                screens,
                puzzle.geometry,
                transformedSim
              )
            : getProceduralObstacleSegments(puzzle.puzzleEntities, puzzle.geometry, currentDefeated))
        : (level.mechanics.hasWalls && level.getObstacleSegments
            ? level.getObstacleSegments(
                puzzle.puzzleEntities,
                Array.from(unlockedZonesSim),
                currentDefeated,
                screens,
                puzzle.geometry,
                transformedSim
              )
            : [])
    );

    const walkDemoTo = async (goalPt: Point2D, targetZone = 1) => {
      const startPos = currentPath[currentPath.length - 1];
      if (Math.hypot(goalPt.x - startPos.x, goalPt.y - startPos.y) <= 6) {
        if (Math.hypot(goalPt.x - startPos.x, goalPt.y - startPos.y) > 0.5) {
          currentPath.push({ x: goalPt.x, y: goalPt.y, depth: 3, zone: targetZone });
          setPathHistory([...currentPath]);
          await new Promise<void>(r => scheduleTimeout(r, 200));
        }
        return;
      }
      if (useIsotropic && puzzle.geometry) {
        const demoSegs = getSimSegs();
        const walkPath = findGlobalPath(
          startPos,
          goalPt,
          demoSegs,
          { width: worldWidth, height: worldHeight },
          puzzle.geometry.obstaclePolygons || [],
          2.5,
          { radius: DEEP_CAVE_HERO_RADIUS, maxIters: 25000, cornerClearance: 1.5 }
        );
        if (walkPath && walkPath.length > 0) {
          for (const wp of walkPath) {
            if (!demoRef.current) break;
            currentPath.push({ x: wp.x, y: wp.y, depth: 3, zone: targetZone });
            setPathHistory([...currentPath]);
            await new Promise<void>(r => scheduleTimeout(r, 240));
          }
          currentZoneSim = targetZone;
          return;
        }
      }
      currentPath.push({ x: goalPt.x, y: goalPt.y, depth: 3, zone: targetZone });
      setPathHistory([...currentPath]);
      currentZoneSim = targetZone;
      await new Promise<void>(r => scheduleTimeout(r, 280));
    };

    const pickStashCandidate = (
      inv: readonly string[],
      neededSet: ReadonlySet<string>,
      futureSteps: readonly SolutionStep[]
    ): string | null => {
      const uniqueTypes = Array.from(new Set(inv));
      const nextUseIndex = (itemId: string): number => {
        for (let f = 0; f < futureSteps.length; f++) {
          const fs = futureSteps[f];
          if (fs.reqType === 'AND' ? (fs.usedItems || []).includes(itemId) : fs.itemId === itemId) {
            return f;
          }
        }
        return Number.POSITIVE_INFINITY;
      };
      const nonLightCandidates = uniqueTypes.filter((id) => !neededSet.has(id) && id !== 'blowfish');
      if (nonLightCandidates.length > 0) {
        nonLightCandidates.sort((a, b) => nextUseIndex(b) - nextUseIndex(a));
        return nonLightCandidates[0];
      }
      const fallback = uniqueTypes.find((id) => !neededSet.has(id));
      return fallback || null;
    };

    if (seaView?.needsLanternfish && !currentInv.includes('blowfish')) {
      const nowDemo = Date.now();
      const demoFishPos = { x: 60, y: 332 };
      const demoFish: SchoolFishState = {
        id: `demo_lanternfish_${nowDemo}`,
        type: 'blowfish',
        y: demoFishPos.y,
        depth: 3,
        isRight: true,
        speed: 1.4,
        spawnTime: nowDemo,
        startX: 28,
        endX: demoFishPos.x,
        startY: 310,
        endY: demoFishPos.y,
        isSpooked: false,
        spookCount: 0
      };
      schoolsOfFishRef.current = [demoFish];
      setSchoolsOfFish([demoFish]);

      await walkDemoTo(demoFishPos, 1);

      if (demoRef.current) {
        const remainingDemo = schoolsOfFishRef.current.filter(f => f.id !== demoFish.id);
        schoolsOfFishRef.current = remainingDemo;
        setSchoolsOfFish(remainingDemo);

        const blowfishDef = level.items.find(i => i.id === 'blowfish');
        setFlyingItem({
          itemId: blowfishDef?.spriteId || 'blowfish',
          spriteSrc: blowfishDef?.spriteSrc,
          emoji: blowfishDef?.emoji || '🐡',
          x: demoFishPos.x,
          y: demoFishPos.y,
          zIndex: 90
        });
        await new Promise<void>(r => scheduleTimeout(r, Math.round(ACTION_ANIM_MS * 0.6)));
        if (demoRef.current) {
          setFlyingItem(null);
          if (!canFitInInventory(currentInv, [], 'blowfish', MAX_UNIQUE_ITEMS, 1).fits && chestConfig.enabled) {
            const stashId = pickStashCandidate(currentInv, new Set(['blowfish']), puzzle.solution);
            if (stashId) {
              await walkDemoTo(effectiveCampPos, 1);
              if (demoRef.current) {
                setIsCampChestOpen(true);
                const storeRes = storeItemInCampChest(currentInv, currentCampItems, stashId, effectiveCampPos, true);
                currentInv = storeRes.nextInventory;
                currentCampItems = storeRes.nextCampItems;
                showDemoFrame();
                await new Promise<void>(r => scheduleTimeout(r, 320));
                setIsCampChestOpen(false);
              }
            }
          }
          currentInv.push('blowfish');
          showDemoFrame();
          await new Promise<void>(r => scheduleTimeout(r, 260));
        }
      }
    }

    for (let stepIdx = 0; stepIdx < puzzle.solution.length; stepIdx++) {
      const step = puzzle.solution[stepIdx];
      if (!demoRef.current) break;
      if (step.isEnvironmentAction) {
        if (step.isBoatTrade) {
          currentPath.push({ x: 50, y: 18, depth: 3, zone: 1 });
          setPathHistory([...currentPath]);
          if (SURFACING_REVERTS_MERMAN && sea?.hasSurface && transformedSim) {
            transformedSim = false;
            setIsTransformed(false);
          }
          airRef.current = maxAir;
          setAir(maxAir);
          const stepDef = level.items.find(i => i.id === step.itemId);
          setFlyingItem({ itemId: stepDef?.spriteId || step.itemId, spriteSrc: stepDef?.spriteSrc, emoji: stepDef?.emoji || '', x: 50, y: 16 });
          await new Promise<void>(r => scheduleTimeout(r, ACTION_ANIM_MS));
          if (!demoRef.current) break;
          setFlyingItem(null);
          if (step.reqItem && currentInv.includes(step.reqItem)) {
            currentInv.splice(currentInv.indexOf(step.reqItem), 1);
          }
        } else if (step.itemId && isFishItem(step.itemId)) {
          setEnvItemState('caught');
          setEnvItemCaughtPos({ x: 50, y: 53 });
          await new Promise<void>(r => scheduleTimeout(r, ACTION_ANIM_MS));
          if (!demoRef.current) break;
          setEnvItemState('hidden');
        } else {
          const stepDef = level.items.find(i => i.id === step.itemId);
          setFlyingItem({ itemId: stepDef?.spriteId || step.itemId, spriteSrc: stepDef?.spriteSrc, emoji: stepDef?.emoji || '', x: 50, y: 19 });
          await new Promise<void>(r => scheduleTimeout(r, ACTION_ANIM_MS));
          if (!demoRef.current) break;
          setFlyingItem(null);
        }
        if (step.itemId) {
          currentInv.push(step.itemId);
        }
        showDemoFrame();
        await new Promise<void>(r => scheduleTimeout(r, 400));
        continue;
      }

      const entity = puzzle.puzzleEntities.find(e => e.id === step.entityId);
      if (!entity) continue;

      if (chestConfig.enabled) {
        const neededItems = step.reqType === 'AND'
          ? [...(step.usedItems || [])]
          : (step.itemId ? [step.itemId] : []);
        const neededSet = new Set(neededItems);
        const neededCounts: Record<string, number> = {};
        neededItems.forEach((id) => { neededCounts[id] = (neededCounts[id] || 0) + 1; });

        const missingFromChest = Object.entries(neededCounts).some(([id, reqCount]) => {
          const haveCount = currentInv.filter((x) => x === id).length;
          return haveCount < reqCount && currentCampItems.some((ci) => isCampChestItem(level.id, ci) && ci.id === id);
        });

        const preSeg = isSegmentedRock(entity);
        const prePortal = isSectionedPortal(entity);
        const preHit = planEntityHit(entity, currentDefeated, step.segmentIndex);
        const preNextToken = prePortal && typeof step.segmentIndex === 'number'
          ? `${entity.id}#sec${step.segmentIndex}`
          : preHit.token;
        const preFinal = prePortal
          ? !currentDefeated.includes(entity.id) && isSectionedPortalComplete(entity, [...currentDefeated, preNextToken])
          : preHit.isFinal;
        const preReward = preSeg ? preHit.reward : (preFinal ? entity.reward : null);
        const preRewardCount = preSeg ? 1 : Math.max(1, Number(entity.rewardCount) || 1);

        const futureSteps = puzzle.solution.slice(stepIdx + 1);
        const keepSetSim = new Set(entity.keepRequires || []);
        const consumedItemsSim = neededItems.filter(id => !keepSetSim.has(id));
        const simulateNeedsChestVisit = (() => {
          if (missingFromChest) return true;
          return !canFitInInventory(currentInv, consumedItemsSim, preReward ?? null, MAX_UNIQUE_ITEMS, preRewardCount).fits;
        })();

        if (simulateNeedsChestVisit) {
          await walkDemoTo(effectiveCampPos, 1);
          if (!demoRef.current) break;
          setIsCampChestOpen(true);

          for (const [reqId, reqCount] of Object.entries(neededCounts)) {
            while (
              currentInv.filter((x) => x === reqId).length < reqCount &&
              currentCampItems.some((ci) => isCampChestItem(level.id, ci) && ci.id === reqId)
            ) {
              if (!canFitInInventory(currentInv, [], reqId, MAX_UNIQUE_ITEMS, 1).fits) {
                const stashId = pickStashCandidate(currentInv, neededSet, futureSteps);
                if (!stashId) break;
                const storeRes = storeItemInCampChest(currentInv, currentCampItems, stashId, effectiveCampPos, true);
                if (!storeRes.changed) break;
                currentInv = storeRes.nextInventory;
                currentCampItems = storeRes.nextCampItems;
              }
              const takeRes = takeItemFromCampChest(currentInv, currentCampItems, level.id, reqId, false);
              if (!takeRes.ok) break;
              currentInv = takeRes.nextInventory;
              currentCampItems = takeRes.nextCampItems;
            }
          }

          while (!canFitInInventory(currentInv, neededItems, preReward ?? null, MAX_UNIQUE_ITEMS, preRewardCount).fits) {
            const stashId = pickStashCandidate(currentInv, neededSet, futureSteps);
            if (!stashId) break;
            const storeRes = storeItemInCampChest(currentInv, currentCampItems, stashId, effectiveCampPos, true);
            if (!storeRes.changed) break;
            currentInv = storeRes.nextInventory;
            currentCampItems = storeRes.nextCampItems;
          }

          showDemoFrame();
          await new Promise<void>(r => scheduleTimeout(r, 340));
          setIsCampChestOpen(false);
          if (!demoRef.current) break;
        }
      }

      let waypoints: Waypoint[] = [];
      let demoWalkPath: Point2D[] | null = null;
      if (useIsotropic && puzzle.geometry) {
        const simSegs = level.getObstacleSegments
          ? level.getObstacleSegments(
              puzzle.puzzleEntities,
              Array.from(unlockedZonesSim),
              currentDefeated,
              screens,
              puzzle.geometry,
              transformedSim
            )
          : getProceduralObstacleSegments(puzzle.puzzleEntities, puzzle.geometry, currentDefeated);
        const startPos = currentPath[currentPath.length - 1];
        let goalX = entity.x;
        let goalY = entity.y;
        if (entity.collarBounds) {
          const cb = entity.collarBounds;
          if (cb.orientation === 'vertical') {
            goalY = (cb.yTop + cb.yBottom) / 2;
            goalX = startPos.x <= entity.x ? (cb.xLeft - 4.0) : (cb.xRight + 4.0);
          } else {
            goalX = (cb.xLeft + cb.xRight) / 2;
            goalY = startPos.y <= entity.y ? (cb.yTop - 4.0) : (cb.yBottom + 4.0);
          }
        } else {
          const dx = goalX - startPos.x;
          const dy = goalY - startPos.y;
          const d = Math.hypot(dx, dy);
          if (d > DEEP_CAVE_HERO_RADIUS + 1.5) {
            goalX -= (dx / d) * (DEEP_CAVE_HERO_RADIUS + 1.5);
            goalY -= (dy / d) * (DEEP_CAVE_HERO_RADIUS + 1.5);
          }
        }
        demoWalkPath = findGlobalPath(
          startPos,
          { x: goalX, y: goalY },
          simSegs,
          { width: worldWidth, height: worldHeight },
          puzzle.geometry.obstaclePolygons || [],
          2.5,
          { radius: DEEP_CAVE_HERO_RADIUS, maxIters: 25000, cornerClearance: 1.5 }
        );
      } else if (level.mechanics.hasWalls && level.getObstacleSegments) {
        const simSegs = level.getObstacleSegments(
          puzzle.puzzleEntities,
          Array.from(unlockedZonesSim),
          currentDefeated,
          screens,
          puzzle.geometry,
          transformedSim
        );
        const startPos = currentPath[currentPath.length - 1];
        const dx = entity.x - startPos.x;
        const dy = entity.y - startPos.y;
        const d = Math.hypot(dx, dy);
        let goalX = entity.x;
        let goalY = entity.y;
        if (d > 3.5) {
          goalX -= (dx / d) * 3.5;
          goalY -= (dy / d) * 3.5;
        }
        const isCompact2DWorld = !useIsotropic && worldHeight <= 120;
        const rawDemoPath = findGlobalPath(
          { x: startPos.x, y: startPos.y * yScale },
          { x: goalX, y: goalY * yScale },
          simSegs,
          { width: 100, height: worldHeight },
          obstaclePolygons,
          isCompact2DWorld ? 1.5 : 3,
          isCompact2DWorld ? { radius: 1.4, maxIters: 20000, cornerClearance: 0.9 } : {}
        );
        demoWalkPath = rawDemoPath.map(p => ({ x: p.x, y: p.y / yScale }));
      } else {
        waypoints = computeWaypoints(currentZoneSim, entity.zone);
      }

      for (const wp of waypoints) {
        if (!demoRef.current) break;
        currentPath.push(wp);
        setPathHistory([...currentPath]);
        currentZoneSim = wp.zone;
        await new Promise<void>(r => scheduleTimeout(r, 400));
      }

      if (demoWalkPath && demoWalkPath.length > 0) {
        for (const wp of demoWalkPath) {
          if (!demoRef.current) break;
          currentPath.push({ x: wp.x, y: wp.y, depth: entity.depth || 3, zone: entity.zone });
          setPathHistory([...currentPath]);
          await new Promise<void>(r => scheduleTimeout(r, 280));
        }
        currentZoneSim = entity.zone;
      }

      await new Promise<void>(r => scheduleTimeout(r, 600));
      if (!demoRef.current) break;

      if (step.reqType === 'AND') {
        setSelectedItemTypes(Array.from(new Set(step.usedItems || [])));
      } else if (step.itemId) {
        setSelectedItemTypes([step.itemId]);
      }

      await new Promise<void>(r => scheduleTimeout(r, 600));
      if (!demoRef.current) break;

      if (garden) {
        setNinjaFoundIds(prev => (prev.includes(entity.id) ? prev : [...prev, entity.id]));
        setNinjaAdaptationMoves(resolvedNinjaGardenSettings.adaptMoves);
      }

      if (!demoWalkPath) {
        const lastSimPos = currentPath[currentPath.length - 1];
        const prevPoint = waypoints.length > 0 ? waypoints[waypoints.length - 1] : lastSimPos;
        const liveNinjaSpot = garden && entity.id.startsWith('ninja_')
          ? HIDING_SPOTS.find(s => s.id === (ninjaSlotsRef.current[entity.id] || entity.hidingSpotId))
          : null;
        let targetX = liveNinjaSpot
          ? liveNinjaSpot.x
          : (entity.roamClass && !entity.roamClass.includes('elevator')) ? 50 : entity.x;
        let targetY = liveNinjaSpot ? liveNinjaSpot.y : entity.y;

        if (!entity.roamClass) {
          const dx = targetX - prevPoint.x;
          const dy = targetY - prevPoint.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist > 0) {
            targetX = targetX - (dx / dist) * 3.5;
            targetY = targetY - (dy / dist) * 3.5;
          }
        }

        currentPath.push({ x: targetX, y: targetY, depth: entity.depth || 3, zone: entity.zone });
        setPathHistory([...currentPath]);
        currentZoneSim = entity.zone;
      }
      await new Promise<void>(r => scheduleTimeout(r, ACTION_ANIM_MS));
      if (!demoRef.current) break;

      const demoKeepSet = new Set(entity.keepRequires || []);
      if (step.reqType === 'AND') {
        (step.usedItems || []).forEach(req => {
          if (demoKeepSet.has(req)) return;
          const idx = currentInv.indexOf(req);
          if (idx > -1) currentInv.splice(idx, 1);
        });
      } else if (step.itemId && !demoKeepSet.has(step.itemId)) {
        const idx = currentInv.indexOf(step.itemId);
        if (idx > -1) currentInv.splice(idx, 1);
      }

      showDemoFrame();
      setSelectedItemTypes([]);

      const demoSegmentedRock = isSegmentedRock(entity);
      const demoSectionedPortal = isSectionedPortal(entity);
      const demoHit = planEntityHit(entity, currentDefeated, step.segmentIndex);
      const demoSegIdx = demoHit.segmentIndex;
      const demoPortalIdx = demoSectionedPortal && typeof step.segmentIndex === 'number'
        ? step.segmentIndex
        : -1;
      const demoSegReward = demoSegmentedRock ? demoHit.reward : null;
      const nextPhaseToken = demoSectionedPortal && demoPortalIdx >= 0
        ? `${entity.id}#sec${demoPortalIdx}`
        : demoHit.token;
      const isFinalPhaseDefeat = demoSectionedPortal
        ? !currentDefeated.includes(entity.id) && isSectionedPortalComplete(entity, [...currentDefeated, nextPhaseToken])
        : demoHit.isFinal;

      if (demoSectionedPortal && demoPortalIdx >= 0) {
        const targetSec = entity.portalSections?.find(s => s.index === demoPortalIdx);
        const placedItemId = step.usedItems?.[0] || targetSec?.requiredItem;
        if (placedItemId) {
          setNinjaPortalPlaced(prev => ({ ...prev, [demoPortalIdx]: placedItemId }));
          setNinjaPortalOrientations(prev => ({
            ...prev,
            [demoPortalIdx]: {
              rotation: targetSec?.targetRotation ?? 0,
              flipped: false
            }
          }));
        }
      }

      if (demoSegmentedRock && demoSegIdx >= 0) {
        setBreakingRockSegment(prev => ({ ...prev, [entity.id]: demoSegIdx }));
        scheduleTimeout(() => {
          setBreakingRockSegment(prev => {
            const copy = { ...prev };
            delete copy[entity.id];
            return copy;
          });
        }, 700);
      }

      const demoReward = demoSegmentedRock ? demoSegReward : (isFinalPhaseDefeat ? entity.reward : null);

      if (isFinalPhaseDefeat) {
        if (entity.id === 'sea_witch') {
          transformedSim = sea ? sea.witchTurnsInto === 'merman' : true;
          setIsTransformed(transformedSim);
          if (sea?.witchTurnsInto === 'merman') {
            hasUnlockedMermanRef.current = true;
            setHasUnlockedMerman(true);
          }
        }
        if (entity.isGoal && level.mechanics.hasTransformation) {
          hasTreasureSim = true;
          setHasDeepTreasure(true);
        }
      }

      if (demoReward) {
        const entityX = entity.roamClass ? 50 : entity.x;
        const rewardDef = level.items.find(i => i.id === demoReward);
        const rCount = demoSegmentedRock ? 1 : Math.max(1, Number(entity.rewardCount) || 1);
        const burstId = ++massLootBurstIdRef.current;
        const { items: demoBurst, maxDelayMs } = buildFlyingRewardBurst({
          itemId: rewardDef?.spriteId || demoReward,
          spriteSrc: rewardDef?.spriteSrc,
          emoji: rewardDef?.emoji || '',
          x: entityX,
          y: entity.y,
          count: rCount,
          burstId
        });
        if (demoBurst.length <= 1) {
          setFlyingItem(demoBurst[0]);
          await new Promise<void>(r => scheduleTimeout(r, ACTION_ANIM_MS));
          if (!demoRef.current) break;
          setFlyingItem(null);
        } else {
          setMassFlyingTreasures(demoBurst);
          await new Promise<void>(r => scheduleTimeout(r, ACTION_ANIM_MS + maxDelayMs));
          if (!demoRef.current) break;
          if (massLootBurstIdRef.current === burstId) {
            setMassFlyingTreasures([]);
          }
        }
        for (let rc = 0; rc < rCount; rc++) {
          currentInv.push(demoReward);
        }
        showDemoFrame();
      }

      if (entity.id !== 'sea_witch') {
        if (!currentDefeated.includes(nextPhaseToken)) {
          currentDefeated.push(nextPhaseToken);
        }
        if ((demoSegmentedRock || demoSectionedPortal) && isFinalPhaseDefeat && !currentDefeated.includes(entity.id)) {
          currentDefeated.push(entity.id);
        }
        showDemoFrame();
      }
      setSelectedEntityId(null);
      setSelectedRockSegment(null);

      if (isFinalPhaseDefeat && entity.isGatekeeper && entity.unlocksZones) {
        entity.unlocksZones.forEach(z => unlockedZonesSim.add(z));
        unlockedZonesSim.add(entity.zone);
        showDemoFrame();
      }

      if (isFinalPhaseDefeat && entity.id === puzzle.goalEntityId && (sea?.goalWitchCameo || !level.mechanics.hasTransformation || level.mechanics.startsTransformed)) {
        if (sea?.strongroom && entity.id === sea.strongroom.guardianId) {
          const chestPos = strongroomChestPos({ puzzle });
          await new Promise<void>(r => scheduleTimeout(r, 550));
          if (!demoRef.current) break;
          currentPath.push({ x: chestPos.x, y: chestPos.y, depth: 3, zone: 5 });
          setPathHistory([...currentPath]);
          for (let c = 1; c <= 3; c++) {
            if (!demoRef.current) break;
            setShipwreckChestClicks(c);
            if (c < 3) {
              setIsChestShaking(true);
              await new Promise<void>(r => scheduleTimeout(r, 420));
              setIsChestShaking(false);
            }
          }
          if (demoRef.current) {
            await new Promise<void>((resolve) => {
              launchStrongroomChestFinale(chestPos, () => {
                triggerVictory();
                resolve();
              });
            });
          }
          continue;
        }
        if (level.mechanics.isCaveType) {
          const exitEnt = puzzle.puzzleEntities.find(e => e.isExit);
          if (exitEnt) {
            currentPath.push({ x: exitEnt.x, y: exitEnt.y, depth: 3, zone: exitEnt.zone });
            setPathHistory([...currentPath]);
            currentDefeated.push(exitEnt.id);
            showDemoFrame();
            await new Promise<void>(r => scheduleTimeout(r, ACTION_ANIM_MS));
          } else {
            const allTreasures = puzzle.puzzleEntities.filter(t => t.isTreasure);
            setMassFlyingTreasures(allTreasures.map((t, idx) => ({ itemId: t.reward || t.id, spriteSrc: t.spriteSrc, emoji: t.emoji || '💎', x: t.x, y: t.y, delay: idx * 150 })));
            currentDefeated.push(...allTreasures.map(t => t.id));
            showDemoFrame();
            await new Promise<void>(r => scheduleTimeout(r, ACTION_ANIM_MS));
            setMassFlyingTreasures([]);
          }
        }
        if (levelRules.victoryCinematic === 'riverRaft') {
          triggerRiverRaftVictory();
        } else {
          triggerVictory();
        }
      } else if (level.mechanics.hasTransformation && !level.mechanics.startsTransformed && hasTreasureSim && !transformedSim && step.isReturnTrip) {
        currentPath.push({ x: level.campPos.x, y: level.campPos.y, depth: 3, zone: 1 });
        setPathHistory([...currentPath]);
        await new Promise<void>(r => scheduleTimeout(r, ACTION_ANIM_MS));
        triggerVictory();
      }
    }
    setIsDemonstrating(false);
    demoRef.current = false;
  };

  return { handleShowSolution };
}
