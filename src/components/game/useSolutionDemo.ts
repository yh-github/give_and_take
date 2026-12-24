import { type Dispatch, type MutableRefObject, type RefObject, type SetStateAction } from 'react';
import type { WorldStageHandle } from './worldStage.ts';
import { ACTION_ANIM_MS, DEEP_CAVE_HERO_RADIUS } from '../../constants.ts';
import {
  carriedTo,
  findEngineEvent,
  planWalkthrough,
  type Action,
  type GameState,
  type HeroPos,
  type InteractAction,
  type LevelAction,
  type LevelRules,
  type NinjaGardenConfig,
  type SeaConfig,
  type SeaViewConfig,
  type StepResult
} from '../../engine/index.ts';
import type { GameEngineHandle } from '../useGameEngine.ts';
import { HIDING_SPOTS } from '../../levels/ninja_garden/data.ts';
import { hidingSlotsOf } from '../../levels/ninja_garden/time.ts';
import { strongroomChestPos } from '../../levels/sea_shared/rules.ts';
import { computeWaypoints } from '../../logic/navigation.ts';
import { findGlobalPath } from '../../logic/pathfinding.ts';
import { buildFlyingRewardBurst } from '../../logic/rules.ts';
import { getProceduralObstacleSegments } from '../../logic/visibility.ts';
import type {
  FlyingItemState,
  LevelDefinition,
  PathHistoryPoint,
  Point2D,
  PuzzleData,
  PuzzleEntity,
  SchoolFishState
} from '../../types/index.ts';

/** Where the demo's hero meets a lanternfish before setting out on a level that is too dark without one. */
const DEMO_LANTERNFISH_POS: Point2D = { x: 60, y: 332 };

export interface UseSolutionDemoParams {
  level: LevelDefinition;
  levelRules: LevelRules;
  puzzle: PuzzleData | null;
  sea: SeaConfig | null | undefined;
  seaView: SeaViewConfig | null | undefined;
  garden: NinjaGardenConfig | null | undefined;
  effectiveCampPos: Point2D;
  useIsotropic: boolean;
  screens: number;
  worldWidth: number;
  worldHeight: number;
  yScale: number;
  obstaclePolygons: ReadonlyArray<ReadonlyArray<Point2D>>;
  isAnimatingLoot: boolean;
  resetGameState: () => void;
  scheduleTimeout: (fn: () => void, delayMs: number) => void;
  getShown: () => GameState | null;
  prepare: GameEngineHandle<unknown>['prepare'];
  dispatch: (
    action: Action,
    player?: (result: StepResult) => void,
    options?: { undo?: boolean; from?: HeroPos }
  ) => StepResult | null;
  present: GameEngineHandle<unknown>['present'];
  settleAir: () => void;
  launchStrongroomChestFinale: (chestPos: Point2D, onComplete?: () => void) => void;
  triggerVictory: (outcome?: string) => void;
  triggerRiverRaftVictory: () => void;
  isTransformedRef: MutableRefObject<boolean>;
  stageRef: RefObject<WorldStageHandle | null>;
  massLootBurstIdRef: MutableRefObject<number>;
  demoRef: MutableRefObject<boolean>;
  setWaterfallRapidsActive: Dispatch<SetStateAction<boolean>>;
  setIsDemonstrating: Dispatch<SetStateAction<boolean>>;
  setIsMenuOpen: Dispatch<SetStateAction<boolean>>;
  setPathHistory: Dispatch<SetStateAction<PathHistoryPoint[]>>;
  setDemoFish: Dispatch<SetStateAction<SchoolFishState | null>>;
  setFlyingItem: Dispatch<SetStateAction<FlyingItemState | null>>;
  setMassFlyingTreasures: Dispatch<SetStateAction<FlyingItemState[]>>;
  setIsCampChestOpen: Dispatch<SetStateAction<boolean>>;
  setIsTransformed: Dispatch<SetStateAction<boolean>>;
  setEnvItemState: Dispatch<SetStateAction<string>>;
  setEnvItemCaughtPos: Dispatch<SetStateAction<{ x: number; y: number }>>;
  setSelectedItemTypes: Dispatch<SetStateAction<string[]>>;
  setBreakingRockSegment: Dispatch<SetStateAction<Record<string, number | null>>>;
  setSelectedEntityId: Dispatch<SetStateAction<string | null>>;
  setSelectedRockSegment: Dispatch<SetStateAction<{ entityId: string; segmentIndex: number } | null>>;
  setIsChestShaking: Dispatch<SetStateAction<boolean>>;
}

const isChestErrand = (action: Action | undefined) => action?.type === 'chestStore' || action?.type === 'chestTake';

/**
 * "Show Solution": plays the engine's own walkthrough (`planWalkthrough`). Every step of the show is a real action
 * sent to the engine, as if the player had made it; this hook only walks the hero there and animates what happened.
 */
export function useSolutionDemo({
  level,
  levelRules,
  puzzle,
  sea,
  seaView,
  garden,
  effectiveCampPos,
  useIsotropic,
  screens,
  worldWidth,
  worldHeight,
  yScale,
  obstaclePolygons,
  isAnimatingLoot,
  resetGameState,
  scheduleTimeout,
  getShown,
  prepare,
  dispatch,
  present,
  settleAir,
  launchStrongroomChestFinale,
  triggerVictory,
  triggerRiverRaftVictory,
  isTransformedRef,
  stageRef,
  massLootBurstIdRef,
  demoRef,
  setWaterfallRapidsActive,
  setIsDemonstrating,
  setIsMenuOpen,
  setPathHistory,
  setDemoFish,
  setFlyingItem,
  setMassFlyingTreasures,
  setIsCampChestOpen,
  setIsTransformed,
  setEnvItemState,
  setEnvItemCaughtPos,
  setSelectedItemTypes,
  setBreakingRockSegment,
  setSelectedEntityId,
  setSelectedRockSegment,
  setIsChestShaking
}: UseSolutionDemoParams) {
  const handleShowSolution = async () => {
    if (!puzzle || !puzzle.solution || demoRef.current || isAnimatingLoot) return;
    const plan = planWalkthrough(level, puzzle, seaView?.needsLanternfish ? { lanternfishAt: DEMO_LANTERNFISH_POS } : {});
    if (!plan) return;
    resetGameState();
    setWaterfallRapidsActive(false);
    setIsDemonstrating(true);
    demoRef.current = true;
    setIsMenuOpen(false);

    stageRef.current?.placeAt(effectiveCampPos);

    const pause = (ms: number) => new Promise<void>(resolve => scheduleTimeout(resolve, ms));
    const path: PathHistoryPoint[] = [{ ...effectiveCampPos, zone: 1 }];
    /** Where the engine has the hero (the sprite stops a little short of what it uses). */
    let heroPos: HeroPos = { x: effectiveCampPos.x, y: effectiveCampPos.y, zone: 1 };
    const spriteAt = () => path[path.length - 1];

    const stepTo = async (to: PathHistoryPoint, ms: number) => {
      path.push(to);
      setPathHistory([...path]);
      await pause(ms);
    };

    /** The way around the walls, or `null` on open levels. */
    const routeTo = (goal: Point2D): Point2D[] | null => {
      const from = spriteAt();
      const shown = getShown();
      const wallsNow = () =>
        level.getObstacleSegments
          ? level.getObstacleSegments(
              puzzle.puzzleEntities,
              shown?.unlockedZones ?? [1],
              shown?.defeated ?? [],
              screens,
              puzzle.geometry,
              isTransformedRef.current
            )
          : getProceduralObstacleSegments(puzzle.puzzleEntities, puzzle.geometry!, shown?.defeated ?? []);
      if (useIsotropic && puzzle.geometry) {
        return findGlobalPath(
          from,
          goal,
          wallsNow(),
          { width: worldWidth, height: worldHeight },
          puzzle.geometry.obstaclePolygons || [],
          2.5,
          { radius: DEEP_CAVE_HERO_RADIUS, maxIters: 25000, cornerClearance: 1.5 }
        );
      }
      if (!level.mechanics.hasWalls || !level.getObstacleSegments) return null;
      const isCompact2DWorld = !useIsotropic && worldHeight <= 120;
      return findGlobalPath(
        { x: from.x, y: from.y * yScale },
        { x: goal.x, y: goal.y * yScale },
        wallsNow(),
        { width: 100, height: worldHeight },
        obstaclePolygons,
        isCompact2DWorld ? 1.5 : 3,
        isCompact2DWorld ? { radius: 1.4, maxIters: 20000, cornerClearance: 0.9 } : {}
      ).map(p => ({ x: p.x, y: p.y / yScale }));
    };

    /** On a level with a map of its own, the map walks the hero there. */
    const walkOnStage = async (goal: Point2D, zone: number, isInteract: boolean): Promise<boolean> => {
      const stage = stageRef.current;
      if (!stage) return false;
      const end = stage.routeTo(goal, isInteract) ?? stage.position();
      if (await stage.walkTo(end)) await stepTo({ ...end, depth: 3, zone }, 60);
      return true;
    };

    const walkTo = async (goal: Point2D, zone: number) => {
      if (await walkOnStage(goal, zone, false)) return;
      const from = spriteAt();
      const dist = Math.hypot(goal.x - from.x, goal.y - from.y);
      if (dist <= 0.5) return;
      if (dist <= 6) return stepTo({ x: goal.x, y: goal.y, depth: 3, zone }, 200);
      const route = routeTo(goal);
      if (!route?.length) return stepTo({ x: goal.x, y: goal.y, depth: 3, zone }, 280);
      for (const wp of route) {
        if (!demoRef.current) return;
        await stepTo({ x: wp.x, y: wp.y, depth: 3, zone }, 240);
      }
    };

    /** Walks to where the engine will have the hero after `action`. */
    const walkToWhere = async (action: Action) => {
      const planned = prepare(action, { from: heroPos });
      const moved = planned && findEngineEvent(planned, 'HeroMoved');
      // Let what carries the hero be seen for a while
      if (moved?.isCarried) await pause(1800);
      else if (moved) await walkTo(moved.to, moved.to.zone);
    };

    /** A point `gap` short of `target` on the straight line from the hero. */
    const shortOf = (target: Point2D, gap: number): Point2D => {
      const from = spriteAt();
      const dx = target.x - from.x;
      const dy = target.y - from.y;
      const d = Math.hypot(dx, dy);
      return d > gap ? { x: target.x - (dx / d) * gap, y: target.y - (dy / d) * gap } : { x: target.x, y: target.y };
    };

    /** Where the entity is drawn now (an uncaught ninja: its hiding spot). */
    const spotOf = (entity: PuzzleEntity): Point2D => {
      const shown = getShown();
      if (garden && entity.id.startsWith('ninja_')) {
        const spotId = (shown && hidingSlotsOf(shown)[entity.id]) || entity.hidingSpotId;
        const spot = HIDING_SPOTS.find(s => s.id === spotId);
        if (spot) return spot;
      }
      return { x: entity.roamClass && !entity.roamClass.includes('elevator') ? 50 : entity.x, y: entity.y };
    };

    const walkToEntity = async (entity: PuzzleEntity) => {
      if (await walkOnStage(entity, entity.zone, true)) return;
      const from = spriteAt();
      const isFree = !(useIsotropic && puzzle.geometry) && !(level.mechanics.hasWalls && level.getObstacleSegments);
      if (isFree) {
        for (const wp of computeWaypoints(from.zone ?? 1, entity.zone)) {
          if (!demoRef.current) return;
          await stepTo(wp, 400);
        }
        const spot = spotOf(entity);
        const at = entity.roamClass ? spot : shortOf(spot, 3.5);
        return stepTo({ ...at, depth: entity.depth || 3, zone: entity.zone }, 280);
      }
      let goal = shortOf(entity, useIsotropic ? DEEP_CAVE_HERO_RADIUS + 1.5 : 3.5);
      if (useIsotropic && entity.collarBounds) {
        const cb = entity.collarBounds;
        goal = cb.orientation === 'vertical'
          ? { x: from.x <= entity.x ? cb.xLeft - 4 : cb.xRight + 4, y: (cb.yTop + cb.yBottom) / 2 }
          : { x: (cb.xLeft + cb.xRight) / 2, y: from.y <= entity.y ? cb.yTop - 4 : cb.yBottom + 4 };
      }
      for (const wp of routeTo(goal) ?? []) {
        if (!demoRef.current) return;
        await stepTo({ x: wp.x, y: wp.y, depth: entity.depth || 3, zone: entity.zone }, 280);
      }
    };

    /** Sends the action to the engine. What it hands out stays hidden until `present`. */
    const act = (action: Action): StepResult | null => {
      const result = dispatch(action, () => present(ev => ev.type !== 'ItemsGranted' && ev.type !== 'ItemsDropped'), {
        undo: false,
        from: heroPos
      });
      if (!result || result.rejected) {
        // The plan was made on this engine, so this cannot happen; never show a step the rules refuse.
        demoRef.current = false;
        return null;
      }
      const { hero } = result.state;
      heroPos = { x: hero.x, y: hero.y, zone: hero.zone };
      const transformed = findEngineEvent(result, 'HeroTransformed');
      if (transformed && transformed.form !== (isTransformedRef.current ? 'merman' : 'human')) {
        isTransformedRef.current = transformed.form === 'merman';
        setIsTransformed(isTransformedRef.current);
      }
      settleAir();
      return result;
    };

    const spriteOf = (itemId: string) => {
      const def = level.items.find(i => i.id === itemId);
      return { itemId: def?.spriteId || itemId, spriteSrc: def?.spriteSrc, emoji: def?.emoji || '' };
    };

    /** Loot flies to the backpack, which shows it on arrival. */
    const flyLoot = async (result: StepResult, from: Point2D) => {
      const loot = findEngineEvent(result, 'ItemsGranted') ?? findEngineEvent(result, 'ItemsDropped');
      if (loot) {
        const burstId = ++massLootBurstIdRef.current;
        const { items, maxDelayMs } = buildFlyingRewardBurst({
          ...spriteOf(loot.item),
          x: from.x,
          y: from.y,
          count: loot.type === 'ItemsGranted' ? loot.count : 1,
          burstId
        });
        if (items.length <= 1) setFlyingItem(items[0]);
        else setMassFlyingTreasures(items);
        await pause(ACTION_ANIM_MS + (items.length > 1 ? maxDelayMs : 0));
        if (!demoRef.current) return;
        setFlyingItem(null);
        if (massLootBurstIdRef.current === burstId) setMassFlyingTreasures([]);
      }
      present();
    };

    const playFish = async (action: LevelAction, isLight: boolean) => {
      if (!sea) {
        setEnvItemState('caught');
        setEnvItemCaughtPos({ x: 50, y: 53 });
        await pause(ACTION_ANIM_MS);
        if (!demoRef.current) return;
        setEnvItemState('hidden');
        if (act(action)) present();
        return pause(400);
      }
      if (isLight) {
        const now = Date.now();
        setDemoFish({
          id: `demo_lanternfish_${now}`,
          type: String(action.fishType),
          depth: 3,
          isRight: true,
          speed: 1.4,
          spawnTime: now,
          startX: 28,
          endX: DEMO_LANTERNFISH_POS.x,
          startY: 310,
          y: DEMO_LANTERNFISH_POS.y,
          endY: DEMO_LANTERNFISH_POS.y,
          isSpooked: false,
          spookCount: 0
        });
        await walkTo(DEMO_LANTERNFISH_POS, 1);
        if (!demoRef.current) return;
        setDemoFish(null);
      }
      if (!isLight) await walkToWhere(action);
      if (!demoRef.current || !act(action)) return;
      setFlyingItem({ ...spriteOf(String(action.fishType)), x: heroPos.x, y: heroPos.y, zIndex: 90 });
      await pause(Math.round(ACTION_ANIM_MS * 0.6));
      if (!demoRef.current) return;
      setFlyingItem(null);
      present();
      return pause(260);
    };

    const playInteract = async (action: InteractAction, entity: PuzzleEntity) => {
      await walkToEntity(entity);
      if (!demoRef.current) return;
      if (action.offer?.length) setSelectedItemTypes([...action.offer]);
      await pause(600);
      if (!demoRef.current) return;
      const from = spotOf(entity);
      const result = act(action);
      if (!result) return;
      setSelectedItemTypes([]);
      setSelectedEntityId(null);
      setSelectedRockSegment(null);

      const broken = findEngineEvent(result, 'RockSegmentBroken');
      if (broken) {
        setBreakingRockSegment(prev => ({ ...prev, [entity.id]: broken.index }));
        scheduleTimeout(() => {
          setBreakingRockSegment(prev => {
            const copy = { ...prev };
            delete copy[entity.id];
            return copy;
          });
        }, 700);
      }
      const hoard = findEngineEvent(result, 'TreasureHoardCollected');
      if (hoard) {
        const treasures = puzzle.puzzleEntities.filter(t => hoard.entityIds.includes(t.id));
        setMassFlyingTreasures(treasures.map((t, idx) => ({
          itemId: t.reward || t.id, spriteSrc: t.spriteSrc, emoji: t.emoji || '💎', x: t.x, y: t.y, delay: idx * 150
        })));
        await pause(ACTION_ANIM_MS);
        setMassFlyingTreasures([]);
        present();
      } else {
        await flyLoot(result, from);
      }
      // The trade carried the hero on (behind the waterfall, down with the dolphin).
      const carriedTo = result.events.filter(ev => ev.type === 'HeroMoved')[1];
      if (carriedTo?.type === 'HeroMoved' && demoRef.current) await stepTo({ ...carriedTo.to, depth: 3 }, 280);
      return showEnding(result);
    };

    const showEnding = (result: StepResult) => {
      const victory = findEngineEvent(result, 'Victory');
      if (!victory || !demoRef.current) return;
      if (levelRules.victoryCinematic === 'riverRaft') triggerRiverRaftVictory();
      else triggerVictory(victory.outcome ?? undefined);
    };

    const playStrongroom = async (action: Action) => {
      const chestPos = strongroomChestPos({ puzzle });
      if (Math.hypot(spriteAt().x - chestPos.x, spriteAt().y - chestPos.y) > 0.5) {
        await pause(550);
        if (!demoRef.current) return;
        await walkTo(chestPos, 5);
      }
      const result = demoRef.current ? act(action) : null;
      if (!result) return;
      if (findEngineEvent(result, 'Victory')) {
        return new Promise<void>(resolve => {
          launchStrongroomChestFinale(chestPos, () => {
            showEnding(result);
            resolve();
          });
        });
      }
      setIsChestShaking(true);
      await pause(420);
      setIsChestShaking(false);
    };

    for (let i = 0; i < plan.length && demoRef.current; i++) {
      const action = plan[i];
      const target = action.type === 'interact' ? (action as InteractAction).entityId : null;
      const entity = puzzle.puzzleEntities.find(e => e.id === target);
      if (entity) {
        await playInteract(action as InteractAction, entity);
      } else if (action.type === 'catchFish') {
        await playFish(action as LevelAction, i === 0 && Boolean(seaView?.needsLanternfish));
      } else if (action.type === 'openStrongroom') {
        await playStrongroom(action);
      } else if (isChestErrand(action)) {
        if (act(action)) present();
        await pause(isChestErrand(plan[i + 1]) ? 160 : 340);
        if (demoRef.current && !isChestErrand(plan[i + 1])) setIsCampChestOpen(false);
      } else if (action.type === 'goToCamp') {
        await walkTo(effectiveCampPos, 1);
        if (!demoRef.current) break;
        if (act(action)) present();
        setIsCampChestOpen(isChestErrand(plan[i + 1]));
        await pause(160);
      } else if (action.type === 'catchNinja' && entity) {
        await walkToEntity(entity);
        if (!demoRef.current) break;
        const from = spotOf(entity);
        const result = act(action);
        if (result) await flyLoot(result, from);
      } else {
        // The rest (a boat, a breath of air, the Moon Gate's stones): the hero goes where the engine says.
        const isPortalTurn = action.type === 'rotatePortalStone';
        await walkToWhere(action);
        const result = demoRef.current ? act(action) : null;
        if (!result) break;
        if (action.type === 'boatTrade') await flyLoot(result, { x: heroPos.x, y: 16 });
        else present();
        const to = carriedTo(result);
        if (to) await stepTo({ ...to, depth: 3 }, 400);
        await pause(isPortalTurn ? 220 : 400);
        showEnding(result);
      }
    }
    setIsDemonstrating(false);
    demoRef.current = false;
  };

  return { handleShowSolution };
}
