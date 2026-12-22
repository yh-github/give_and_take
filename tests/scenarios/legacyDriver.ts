/**
 * Legacy scenario driver: reproduces the *rules* that `src/components/GameInstance.tsx` applies today,
 * built only from the pure helpers in `src/logic/` (and level `logic.ts` modules). No React, no timers.
 *
 * Each handler names the GameInstance function it characterizes. What it deliberately abstracts away
 * (to be modelled by the engine in later phases):
 * - Movement is instant and always reachable (no `navigateTo` / walls / segmented-rock squeeze checks).
 *   The hero lands on the entity's position (Giant Octopus: its fixed approach point).
 * - Time: fish schools, boats, the river fish respawn timer, ninja peeking/light, the dolphin ride,
 *   ink fog and the air-refill animation are not simulated; their actions always succeed when the
 *   rules allow (e.g. `catchNinja`, `catchFish`).
 * - Presentation-only state (selection, alerts, cutscenes, chest modal open/closed) is not tracked.
 *
 * Ordering quirks are kept on purpose (they are what players get today), e.g. the Sea Witch charges
 * air *before* the transformation cutscene flips the hero into a merman, and a rejected trade still
 * walks the hero to the entity and charges air without adding an undo step.
 */
import LEVEL_LOGIC_REGISTRY from '../../src/levels/logicRegistry.ts';
import {
  DEFAULT_PORTAL_ORIENTATION,
  isPortalSectionMatched,
  rotatePortalOrientation
} from '../../src/levels/ninja_garden/logic.ts';
import {
  getCampChestConfig,
  isCampChestItem,
  isHeroAtCamp,
  storeItemInCampChest,
  takeItemFromCampChest
} from '../../src/logic/campChest.ts';
import {
  canFitInInventory,
  computeUnlockedZones,
  evaluateEntityTrade,
  getBrokenRockSegmentIndices,
  getNextPhaseDefeatToken,
  isSectionedPortal,
  isSegmentedRock,
  isSegmentedRockPassable,
  pickDefaultRockSegmentIndex
} from '../../src/logic/rules.ts';
import {
  computeSeabedSinkPos,
  getDivingAirCost,
  getMaxAir,
  getOutOfAirDropBounds,
  getUnderwaterInspectRadius,
  isAtAirRefillZone,
  isDivingLevel,
  isFishItem,
  isFloatingUnderwaterItem,
  isShipwreckAirPocketPos,
  resolveOutOfAirDrop,
  resolveShipwreckDrowningTarget,
  shouldRefillAirOnTrade
} from '../../src/logic/underwater.ts';
import { SURFACING_REVERTS_MERMAN, UNDERWATER_INSPECT_MOVES_HERO } from '../../src/constants.ts';
import { getSegmentedRockSegmentCenter } from '../../src/logic/visibility.ts';
import { CAVE_WALL_VERTICES } from '../../src/levels/underground/geometry.ts';
import type {
  CampItemState,
  LevelDefinition,
  PortalStoneOrientation,
  PuzzleData,
  PuzzleEntity
} from '../../src/types/index.ts';
import { loadFrozenPuzzle, type FrozenPuzzleLevelId } from '../fixtures/puzzleFixtures.ts';
import type {
  ObservedState,
  RejectReason,
  ScenarioAction,
  ScenarioDriver,
  ScenarioFixture,
  ScenarioSettings,
  StepOutcome
} from './types.ts';

interface HeroPos {
  x: number;
  y: number;
  zone: number;
}

interface OutOfAirPending {
  items: string[];
  dropPos: { x: number; y: number };
  lostAtSea: boolean;
}

/** Everything `saveHistory()` snapshots that the rules care about. */
interface LegacySnapshot {
  inventory: string[];
  defeated: string[];
  unlockedZones: number[];
  campItems: CampItemState[];
  hero: HeroPos;
  air: number | null;
  isTransformed: boolean;
  hasUnlockedMerman: boolean;
  hasDeepTreasure: boolean;
  ninjaFoundIds: string[];
  portalPlaced: Record<number, string>;
  portalOrientations: Record<number, PortalStoneOrientation>;
}

export interface LegacyState extends LegacySnapshot {
  level: LevelDefinition;
  puzzle: PuzzleData;
  settings: ScenarioSettings;
  initial: LegacySnapshot;
  status: 'playing' | 'won';
  outOfAir: OutOfAirPending | null;
  history: LegacySnapshot[];
  /** Deterministic uid source for camp items (the app uses `Date.now() + Math.random()`). */
  uidCounter: number;
}

const clone = <T>(v: T): T => structuredClone(v);

function snapshotOf(s: LegacySnapshot): LegacySnapshot {
  return clone({
    inventory: s.inventory,
    defeated: s.defeated,
    unlockedZones: s.unlockedZones,
    campItems: s.campItems,
    hero: s.hero,
    air: s.air,
    isTransformed: s.isTransformed,
    hasUnlockedMerman: s.hasUnlockedMerman,
    hasDeepTreasure: s.hasDeepTreasure,
    ninjaFoundIds: s.ninjaFoundIds,
    portalPlaced: s.portalPlaced,
    portalOrientations: s.portalOrientations
  });
}

function copyState(s: LegacyState): LegacyState {
  return {
    ...snapshotOf(s),
    level: s.level,
    puzzle: s.puzzle,
    settings: s.settings,
    initial: s.initial,
    status: s.status,
    outOfAir: s.outOfAir ? clone(s.outOfAir) : null,
    history: s.history,
    uidCounter: s.uidCounter
  };
}

const campPosOf = (s: Pick<LegacyState, 'level' | 'puzzle'>) => s.puzzle.geometry?.campPos || s.level.campPos;

/** `saveHistory()` — snapshot of the state *before* the action. */
function pushHistory(next: LegacyState, before: LegacyState): void {
  next.history = [...before.history, snapshotOf(before)];
}

function nextUid(s: LegacyState): number {
  s.uidCounter += 1;
  return s.uidCounter;
}

const reject = (state: LegacyState, reason: RejectReason): StepOutcome<LegacyState> => ({ state, rejected: reason });

function resolvePuzzle(fixture: ScenarioFixture): PuzzleData {
  if (fixture.puzzle === 'frozen') return loadFrozenPuzzle(fixture.level as FrozenPuzzleLevelId);
  return clone(fixture.puzzle);
}

// ─── Air (GameInstance: handlePostActionAir / revertMermanOnSurface) ────────────

function revertMermanOnSurface(s: LegacyState): void {
  if (s.level.id !== 'underwater') return;
  s.air = getMaxAir(s.level);
  if (SURFACING_REVERTS_MERMAN && s.isTransformed) s.isTransformed = false;
}

function postActionAir(
  s: LegacyState,
  finalY: number,
  opts: { isVent?: boolean; nextInventory?: string[]; preMoveItemCount?: number; dropX?: number } = {}
): void {
  if (!isDivingLevel(s.level)) return;
  const effectiveInv = opts.nextInventory ?? s.inventory;
  const campPos = campPosOf(s);
  const checkX = opts.dropX ?? campPos.x;
  const isAtRefill = isAtAirRefillZone(s.level, { x: checkX, y: finalY }, campPos);
  if (isAtRefill || opts.isVent) {
    if (isAtRefill && !opts.isVent) revertMermanOnSurface(s);
    s.air = getMaxAir(s.level);
    return;
  }
  if (s.isTransformed) return;
  const cost = getDivingAirCost(s.level, effectiveInv, s.isTransformed, undefined, opts.preMoveItemCount);
  const nextAir = Math.max(0, (s.air ?? 0) - cost);
  if (nextAir <= 0) {
    s.air = 0;
    // Every caller has already moved the hero to where the action ended (the UI's `dropPos`).
    const dropPos = { x: s.hero.x, y: s.hero.y };
    const lostAtSea =
      (s.level.id === 'shipwreck' || s.level.id === 'shipwreck_v2') &&
      resolveShipwreckDrowningTarget(dropPos, s.level.id).mode === 'lost_at_sea';
    s.outOfAir = { items: [...effectiveInv], dropPos, lostAtSea };
  } else {
    s.air = nextAir;
  }
}

// ─── Victory helpers ────────────────────────────────────────────────────────────

const isVerticalPickaxeLevel = (level: LevelDefinition) =>
  Boolean(level.mechanics.isVertical && level.mechanics.hasPickaxe);

const canWinUnderAir = (s: LegacyState) => !isDivingLevel(s.level) || s.isTransformed || (s.air ?? 0) > 0;

// ─── interact (GameInstance: handleInteract) ────────────────────────────────────

function interact(
  state: LegacyState,
  action: Extract<ScenarioAction, { type: 'interact' }>
): StepOutcome<LegacyState> {
  const { level, puzzle } = state;
  const entity = puzzle.puzzleEntities.find(e => e.id === action.entityId) as PuzzleEntity | undefined;
  if (!entity) return reject(state, 'unknown_entity');
  const selection = action.offer ?? [];
  if (selection.some(id => !state.inventory.includes(id))) return reject(state, 'not_in_inventory');

  // Hidden ninjas are not rendered as clickable entities until caught (GameEntity.tsx).
  if (
    level.id === 'ninja_garden' &&
    entity.id.startsWith('ninja_') &&
    !state.ninjaFoundIds.includes(entity.id) &&
    !state.defeated.includes(entity.id)
  ) {
    return reject(state, 'hidden');
  }

  const preMoveItemCount = state.inventory.length;
  const isReverseAccess = Boolean(
    entity.isGatekeeper && entity.unlocksZones && entity.unlocksZones.some(z => state.unlockedZones.includes(z))
  );
  const targetY = entity.y;

  if (
    (level.id === 'shipwreck' || level.id === 'shipwreck_v2') &&
    state.isTransformed &&
    (entity.requiresHuman || isShipwreckAirPocketPos(level.id, entity.x, targetY))
  ) {
    return reject(state, 'requires_human');
  }

  const witchEnt = level.mechanics.hasTransformation ? puzzle.puzzleEntities.find(e => e.id === 'sea_witch') : null;
  const isBlockedByTransformation = Boolean(
    level.id !== 'underwater' &&
      !level.mechanics.startsTransformed &&
      witchEnt &&
      !state.isTransformed &&
      entity.zone > (witchEnt.zone || 2)
  );
  if (isBlockedByTransformation) return reject(state, 'requires_transformation');

  const zonesIgnored = ['ninja_garden', 'underwater', 'shipwreck', 'shipwreck_v2'].includes(level.id);
  if (!zonesIgnored && !state.unlockedZones.includes(entity.zone) && !isReverseAccess) {
    return reject(state, 'zone_locked');
  }

  const segmentedRock = isSegmentedRock(entity);
  const brokenSegIndices = segmentedRock ? getBrokenRockSegmentIndices(entity, state.defeated) : [];
  const targetSegIndex = segmentedRock
    ? (typeof action.segment === 'number' && !brokenSegIndices.includes(action.segment)
        ? action.segment
        : (pickDefaultRockSegmentIndex(entity, state.defeated) ?? -1))
    : -1;
  if (segmentedRock && targetSegIndex < 0) return reject(state, 'already_done');

  const isOctopusGoal = entity.id === 'giant_octopus';
  const targetX = isOctopusGoal ? 54 : entity.x;
  const approachY = isOctopusGoal ? 89 : targetY;
  const lastPos = state.hero;
  const distToEntity = Math.hypot(entity.x - lastPos.x, targetY - lastPos.y);
  const targetSegmentSpec = segmentedRock ? (entity.rockSegments?.find(s => s.index === targetSegIndex) || null) : null;
  const nextPhaseToken = segmentedRock
    ? `${entity.id}#s${targetSegIndex}`
    : getNextPhaseDefeatToken(entity, state.defeated);
  const isFinalPhaseHit = segmentedRock
    ? !state.defeated.includes(entity.id) && isSegmentedRockPassable(entity, [...state.defeated, nextPhaseToken])
    : nextPhaseToken === entity.id;
  const tradeEvalEntity = segmentedRock
    ? { ...entity, reward: targetSegmentSpec?.reward || null, rewardCount: targetSegmentSpec?.reward ? 1 : 0 }
    : (isFinalPhaseHit ? entity : { ...entity, reward: null, rewardCount: 1 });

  if (level.id === 'ninja_garden' && isSectionedPortal(entity)) {
    // Clicking the Moon Gate itself only inspects (stones go in via placePortalStone).
    return selection.length === 0 ? { state } : reject(state, 'requirements_unmet');
  }

  const tradeResult = evaluateEntityTrade(state.inventory, tradeEvalEntity, selection, {
    witchGrantsMerman: level.id === 'underwater',
    isTransformed: state.isTransformed,
    hasUnlockedMerman: state.hasUnlockedMerman,
    hasDeepTreasure: state.hasDeepTreasure
  });

  const isInspectOnly =
    (!state.defeated.includes(entity.id) || (segmentedRock && targetSegIndex >= 0)) &&
    !entity.isPreset &&
    !tradeResult.isFreeUnTransform &&
    selection.length === 0 &&
    Boolean(entity.requires && entity.requires.length > 0);

  const shouldAllowFreeInspect =
    entity.id === 'giant_octopus' ||
    ((!isDivingLevel(level) || !UNDERWATER_INSPECT_MOVES_HERO) &&
      distToEntity <= getUnderwaterInspectRadius(state.inventory));
  if (isInspectOnly && shouldAllowFreeInspect) return { state };

  // ── The hero walks to the entity (always reachable in this driver). ──
  const before = state;
  const s = copyState(state);
  // A segmented rock: the hero walks to the clicked segment (`getSegmentedRockSegmentCenter`, as the View did).
  const segCenter = segmentedRock && targetSegIndex >= 0
    ? getSegmentedRockSegmentCenter(entity, targetSegIndex, level.mechanics.useIsotropicCoords ? null : CAVE_WALL_VERTICES)
    : null;
  s.hero = segCenter ? { x: segCenter.x, y: segCenter.y, zone: entity.zone } : { x: targetX, y: approachY, zone: entity.zone };
  const isChasm = Boolean(entity.isGatekeeper && entity.gateType === 'chasm');
  const isGuardian = Boolean(entity.isGatekeeper && entity.gateType === 'guardian');
  const isRock = Boolean(
    (entity.isGatekeeper && level.mechanics.hasPickaxe && entity.id !== 'final_gate' && !isChasm && !isGuardian) ||
      entity.isExtraRock
  );
  const isSearchableContainer = entity.containerType === 'crate' || entity.containerType === 'mound';
  const airAt = (opts: Parameters<typeof postActionAir>[2] = {}) =>
    postActionAir(s, targetY, { dropX: targetX, ...opts });

  // Already-defeated entity (or a vent with nothing selected).
  if ((state.defeated.includes(entity.id) && !(segmentedRock && targetSegIndex >= 0)) || (entity.isVent && selection.length === 0)) {
    if (isSearchableContainer) {
      pushHistory(s, before);
      airAt({ preMoveItemCount });
      return { state: s, rejected: 'already_done' };
    }
    airAt({ isVent: Boolean(entity.isVent) });
    return entity.isVent ? { state: s } : { state: s, rejected: 'already_done' };
  }

  // Free pickups / presets.
  if (entity.isPreset && !entity.isGatekeeper) {
    const rewardCount = Math.max(1, Number(entity.rewardCount) || 1);
    const { fits } = canFitInInventory(s.inventory, [], entity.reward ?? null, undefined, rewardCount);
    const dropCrateRewardOnFloor = Boolean(isSearchableContainer && entity.reward && !fits);
    if (entity.reward && !fits && !isSearchableContainer) return { state: s, rejected: 'inventory_full' };
    pushHistory(s, before);

    if (entity.isExit) {
      if (!s.defeated.includes(entity.id)) s.defeated.push(entity.id);
      s.status = 'won';
      airAt();
      return { state: s };
    }
    if (level.mechanics.isCaveType && entity.isTreasure) {
      const allTreasures = puzzle.puzzleEntities.filter(t => t.isTreasure);
      s.defeated.push(...allTreasures.map(t => t.id));
      s.status = 'won';
      airAt();
      return { state: s };
    }
    if (entity.reward) {
      if (!entity.isVent && !entity.isRepeatable) {
        s.defeated.push(entity.id);
        if (level.mechanics.isVertical && entity.isTreasure) {
          const allTreasures = puzzle.puzzleEntities.filter(t => t.isTreasure);
          if (allTreasures.every(t => s.defeated.includes(t.id))) s.status = 'won';
        }
      }
      if (dropCrateRewardOnFloor) {
        for (let i = 0; i < rewardCount; i++) {
          s.campItems.push({ uid: nextUid(s), id: entity.reward, x: s.hero.x, y: s.hero.y, zone: s.hero.zone });
        }
      } else {
        for (let i = 0; i < rewardCount; i++) s.inventory.push(entity.reward);
      }
      airAt({ isVent: Boolean(entity.isVent), nextInventory: s.inventory });
      return { state: s };
    }
    if (isSearchableContainer) {
      airAt({ preMoveItemCount });
      return { state: s };
    }
    if (!entity.isVent) s.defeated.push(entity.id);
    airAt({ isVent: Boolean(entity.isVent) });
    return { state: s };
  }

  // Walk-up inspection (diving levels always swim over to read the bubble).
  if (isInspectOnly) {
    pushHistory(s, before);
    airAt();
    return { state: s };
  }

  const autoDropRockReward = Boolean(
    (segmentedRock || isRock) && tradeResult.exceedsCapacity && tradeResult.itemsToConsume.length > 0
  );
  if (tradeResult.exceedsCapacity && !autoDropRockReward) return { state: s, rejected: 'inventory_full' };

  if (!(tradeResult.canDefeat || autoDropRockReward)) {
    // Failed trade: alert, the walk still costs air, no undo step.
    airAt({ preMoveItemCount });
    return { state: s, rejected: 'requirements_unmet' };
  }

  // Under the Sea: reaching the goal as a human with the last breath is refused.
  if (
    level.id === 'underwater' &&
    entity.id === puzzle.goalEntityId &&
    !s.isTransformed &&
    (s.air ?? 0) - getDivingAirCost(level, s.inventory, false, undefined, preMoveItemCount) <= 0
  ) {
    airAt({ preMoveItemCount });
    return { state: s, rejected: 'not_enough_air' };
  }

  let transformedJustEnded = false;
  let becomesMerman = false;
  if (level.id === 'underwater') {
    if (entity.id === 'sea_witch') {
      if (!s.isTransformed) becomesMerman = true;
      else return { state: s, rejected: 'already_done' };
    }
    if (entity.isGoal) s.hasDeepTreasure = true;
  } else if ((level.id === 'shipwreck' || level.id === 'shipwreck_v2') && entity.id === 'sea_witch') {
    transformedJustEnded = true;
  }

  pushHistory(s, before);
  const postConsumeInv = [...s.inventory];
  for (const item of tradeResult.itemsToConsume) {
    const idx = postConsumeInv.indexOf(item);
    if (idx > -1) postConsumeInv.splice(idx, 1);
  }
  s.inventory = postConsumeInv;

  // Transformation cutscenes flip the form ~1.4 s later, i.e. after the air charge below.
  const applyTransformation = () => {
    if (becomesMerman) {
      s.isTransformed = true;
      s.hasUnlockedMerman = true;
    }
    if (transformedJustEnded) {
      s.isTransformed = false;
      s.air = getMaxAir(level);
    }
  };

  if (segmentedRock) {
    const liveSegToken = `${entity.id}#s${targetSegIndex}`;
    const liveSegReward = targetSegmentSpec?.reward || null;
    if (!s.defeated.includes(liveSegToken)) s.defeated.push(liveSegToken);
    if (isSegmentedRockPassable(entity, s.defeated) && !s.defeated.includes(entity.id)) {
      s.defeated.push(entity.id);
      if (entity.isGatekeeper && entity.unlocksZones) s.unlockedZones = computeUnlockedZones(s.unlockedZones, entity);
    }
    if (liveSegReward) {
      if (canFitInInventory(postConsumeInv, [], liveSegReward).fits) {
        s.inventory = [...s.inventory, liveSegReward];
      } else {
        s.campItems.push({ uid: nextUid(s), id: liveSegReward, x: s.hero.x, y: s.hero.y, zone: s.hero.zone });
      }
    }
    airAt({ nextInventory: s.inventory, preMoveItemCount });
    applyTransformation();
    return { state: s };
  }

  const liveNextToken = getNextPhaseDefeatToken(entity, s.defeated);
  if (liveNextToken !== entity.id) {
    if (!s.defeated.includes(liveNextToken)) s.defeated.push(liveNextToken);
    airAt({ nextInventory: postConsumeInv, preMoveItemCount });
    applyTransformation();
    return { state: s };
  }

  if (!((entity.id === 'sea_witch' && level.id === 'underwater') || entity.id === 'dolphin_1' || entity.isRepeatable)) {
    s.defeated.push(entity.id);
    if (entity.isGatekeeper && entity.unlocksZones) s.unlockedZones = computeUnlockedZones(s.unlockedZones, entity);
  }
  if (entity.id === 'dolphin_1') {
    // The dolphin ride (dive/return animation) is not simulated.
    return { state: s };
  }

  const refillsMaxAir = shouldRefillAirOnTrade(entity, transformedJustEnded);
  if (entity.reward) {
    const rewardCount = Math.max(1, Number(entity.rewardCount) || 1);
    if (canFitInInventory(postConsumeInv, [], entity.reward, undefined, rewardCount).fits) {
      for (let i = 0; i < rewardCount; i++) s.inventory.push(entity.reward);
    } else if (isRock) {
      for (let i = 0; i < rewardCount; i++) {
        s.campItems.push({ uid: nextUid(s), id: entity.reward, x: s.hero.x, y: s.hero.y, zone: s.hero.zone });
      }
    }
    if (refillsMaxAir && isDivingLevel(level)) s.air = getMaxAir(level);
    else airAt({ nextInventory: s.inventory, preMoveItemCount });
    applyTransformation();
    if (!isVerticalPickaxeLevel(level) && entity.id === puzzle.goalEntityId && canWinUnderAir(s)) s.status = 'won';
    return { state: s };
  }

  if (refillsMaxAir && isDivingLevel(level)) s.air = getMaxAir(level);
  else airAt({ nextInventory: postConsumeInv, preMoveItemCount });
  applyTransformation();
  const endsDirectlyOnGoal = !(level.id === 'shipwreck_v2' && entity.id === 'marooned_spirit');
  const isWaterfallDualExit = level.id === 'waterfall_cove' && (entity.id === 'raft_outlet' || entity.id === 'hidden_cavern');
  if (
    endsDirectlyOnGoal &&
    !isVerticalPickaxeLevel(level) &&
    (entity.id === puzzle.goalEntityId || isWaterfallDualExit) &&
    canWinUnderAir(s)
  ) {
    s.status = 'won';
  }
  return { state: s };
}

// ─── Camp & chest (goToCamp / handleStoreToCampChest / handleTakeFromCampChest) ─

function heroAtCamp(s: LegacyState, pos: HeroPos = s.hero): boolean {
  return isHeroAtCamp(s.level, pos, campPosOf(s), 1);
}

function goToCamp(state: LegacyState, action: Extract<ScenarioAction, { type: 'goToCamp' }>): StepOutcome<LegacyState> {
  const { level } = state;
  const chestEnabled = getCampChestConfig(level).enabled;
  const itemToDrop = action.openChest ? undefined : action.offer?.[0];
  if (itemToDrop && !state.inventory.includes(itemToDrop)) return reject(state, 'not_in_inventory');
  if (!action.openChest && !itemToDrop && !level.mechanics.hasAir && !chestEnabled) return reject(state, 'chest_disabled');

  const campPos = campPosOf(state);
  const alreadyAtCamp = heroAtCamp(state);
  if (alreadyAtCamp && !itemToDrop) {
    if (level.mechanics.hasAir && isAtAirRefillZone(level, state.hero, campPos)) {
      const s = copyState(state);
      revertMermanOnSurface(s);
      s.air = getMaxAir(level);
      return { state: s };
    }
    return { state };
  }

  const preMoveItemCount = state.inventory.length;
  const s = copyState(state);
  pushHistory(s, state);
  const landed: HeroPos = alreadyAtCamp ? { ...state.hero } : { x: campPos.x, y: campPos.y, zone: 1 };
  s.hero = landed;
  if (itemToDrop) {
    if (chestEnabled) {
      const res = storeItemInCampChest(s.inventory, s.campItems, itemToDrop, campPos, false, 0);
      if (res.changed) {
        s.inventory = res.nextInventory;
        s.campItems = normalizeUids(s, res.nextCampItems);
      }
    } else {
      const idx = s.inventory.indexOf(itemToDrop);
      if (idx > -1) s.inventory.splice(idx, 1);
      s.campItems.push({ uid: nextUid(s), id: itemToDrop, x: campPos.x, y: campPos.y });
    }
  }
  if (level.mechanics.hasAir) {
    if (isAtAirRefillZone(level, landed, campPos)) {
      revertMermanOnSurface(s);
      s.air = getMaxAir(level);
    } else if (!alreadyAtCamp) {
      postActionAir(s, landed.y, { nextInventory: s.inventory, preMoveItemCount, dropX: landed.x });
    }
  }
  return { state: s };
}

/** Replaces the random uids `storeItemInCampChest` mints with deterministic ones. */
function normalizeUids(s: LegacyState, items: CampItemState[]): CampItemState[] {
  const known = new Set(s.campItems.map(ci => ci.uid));
  return items.map(ci => (known.has(ci.uid) ? ci : { ...ci, uid: nextUid(s) }));
}

function chestStore(state: LegacyState, action: Extract<ScenarioAction, { type: 'chestStore' }>): StepOutcome<LegacyState> {
  if (!getCampChestConfig(state.level).enabled) return reject(state, 'chest_disabled');
  if (!heroAtCamp(state)) return reject(state, 'not_at_camp');
  const res = storeItemInCampChest(state.inventory, state.campItems, action.itemId, campPosOf(state), Boolean(action.all), 0);
  if (!res.changed) return reject(state, 'not_in_inventory');
  const s = copyState(state);
  pushHistory(s, state);
  s.inventory = res.nextInventory;
  s.campItems = normalizeUids(s, res.nextCampItems);
  return { state: s };
}

function chestTake(state: LegacyState, action: Extract<ScenarioAction, { type: 'chestTake' }>): StepOutcome<LegacyState> {
  if (!getCampChestConfig(state.level).enabled) return reject(state, 'chest_disabled');
  if (!heroAtCamp(state)) return reject(state, 'not_at_camp');
  const res = takeItemFromCampChest(state.inventory, state.campItems, state.level.id, action.itemId, Boolean(action.all));
  if (!res.ok) {
    const inChest = state.campItems.some(ci => isCampChestItem(state.level.id, ci) && ci.id === action.itemId);
    return reject(state, inChest ? 'inventory_full' : 'chest_empty');
  }
  const s = copyState(state);
  pushHistory(s, state);
  s.inventory = res.nextInventory;
  s.campItems = res.nextCampItems;
  return { state: s };
}

// ─── Under the Sea drop (handleDropItemInWater) ─────────────────────────────────

function dropItem(state: LegacyState, action: Extract<ScenarioAction, { type: 'dropItem' }>): StepOutcome<LegacyState> {
  if (state.level.id !== 'underwater') return reject(state, 'unsupported');
  const idx = state.inventory.indexOf(action.itemId);
  if (idx < 0) return reject(state, 'not_in_inventory');
  const s = copyState(state);
  pushHistory(s, state);
  s.inventory.splice(idx, 1);
  const campPos = campPosOf(s);
  const cur = s.hero;
  if (cur.y <= 20) {
    s.campItems.push({ uid: nextUid(s), id: action.itemId, x: campPos.x, y: campPos.y, isFloating: false, isSunken: false, inChest: true });
  } else if (isFishItem(action.itemId)) {
    // Fish swim away.
  } else if (isFloatingUnderwaterItem(action.itemId)) {
    const x = Number(Math.max(14, Math.min(86, cur.x)).toFixed(2));
    const y = Number(Math.max(24, Math.min(88, cur.y)).toFixed(2));
    s.campItems.push({ uid: nextUid(s), id: action.itemId, x, y, isFloating: true, isSunken: false });
  } else {
    const sink = computeSeabedSinkPos(cur.x, 0);
    s.campItems.push({ uid: nextUid(s), id: action.itemId, x: sink.x, y: sink.y, isFloating: false, isSunken: true });
  }
  return { state: s };
}

// ─── Out of air (handleConfirmOutOfAir) ─────────────────────────────────────────

function confirmOutOfAir(state: LegacyState, action: Extract<ScenarioAction, { type: 'confirmOutOfAir' }>): StepOutcome<LegacyState> {
  const pending = state.outOfAir;
  if (!pending) return reject(state, 'no_out_of_air');
  if (pending.lostAtSea) return { state: freshState(state.level, state.puzzle, state.settings, state.initial) };
  const { level } = state;
  const s = copyState(state);
  const drop = resolveOutOfAirDrop(pending.items, action.keep, pending.dropPos, 0, getOutOfAirDropBounds(level), {
    sinkToSeabed: level.id === 'underwater'
  });
  s.inventory = drop.nextInventory;
  s.campItems = [...s.campItems, ...drop.droppedFloatingItems.map(ci => ({ ...ci, uid: nextUid(s) }))];
  s.outOfAir = null;
  const isShipwreck = level.id === 'shipwreck' || level.id === 'shipwreck_v2';
  const target = isShipwreck ? resolveShipwreckDrowningTarget(pending.dropPos, level.id).targetPos : null;
  s.hero = target ? { x: target.x, y: target.y, zone: target.zone } : { x: level.campPos.x, y: level.campPos.y, zone: 1 };
  // The hero then floats up and the gauge refills to max (isRefillingAir animation).
  s.air = getMaxAir(level);
  return { state: s };
}

// ─── Undo (handleUndo) ──────────────────────────────────────────────────────────

function undo(state: LegacyState): StepOutcome<LegacyState> {
  if (state.outOfAir) return reject(state, 'out_of_air_pending');
  if (state.history.length === 0) return reject(state, 'nothing_to_undo');
  const prev = state.history[state.history.length - 1];
  const s = copyState(state);
  Object.assign(s, clone(prev));
  s.air = isDivingLevel(state.level) ? (prev.air ?? getMaxAir(state.level)) : null;
  s.hasUnlockedMerman = Boolean(prev.hasUnlockedMerman || prev.isTransformed);
  s.history = state.history.slice(0, -1);
  s.status = 'playing';
  return { state: s };
}

// ─── Level actions ──────────────────────────────────────────────────────────────

function catchFish(state: LegacyState, action: Extract<ScenarioAction, { type: 'catchFish' }>): StepOutcome<LegacyState> {
  const { level } = state;
  if (!canFitInInventory(state.inventory, [], action.fishType).fits) return reject(state, 'inventory_full');
  if (level.mechanics.hasFish && !isDivingLevel(level)) {
    // handleCatchRiverFish (the respawn timer is not simulated).
    const s = copyState(state);
    pushHistory(s, state);
    s.inventory.push(action.fishType);
    return { state: s };
  }
  if (!level.mechanics.hasSchoolsOfFish) return reject(state, 'unsupported');
  // handleCatchSchoolFish + handleResolveFishingCatch: swim to the fish, catch it, then pay air for the
  // *post-catch* load (no preMoveItemCount here, unlike entity trades).
  const s = copyState(state);
  pushHistory(s, state);
  const y = action.y ?? 30;
  s.hero = { x: s.hero.x, y, zone: s.hero.zone };
  s.inventory.push(action.fishType);
  postActionAir(s, y, { nextInventory: s.inventory, dropX: s.hero.x });
  return { state: s };
}

function boatTrade(state: LegacyState, action: Extract<ScenarioAction, { type: 'boatTrade' }>): StepOutcome<LegacyState> {
  if (state.level.id !== 'underwater') return reject(state, 'unsupported');
  const req = action.reqItem || 'fish';
  const { fits } = canFitInInventory(state.inventory, [req], action.itemId);
  if (!state.inventory.includes(req)) return reject(state, 'requirements_unmet');
  if (!fits) return reject(state, 'inventory_full');
  const s = copyState(state);
  pushHistory(s, state);
  s.hero = { x: Math.max(10, Math.min(90, s.hero.x)), y: 19, zone: 1 };
  const idx = s.inventory.indexOf(req);
  if (idx > -1) s.inventory.splice(idx, 1);
  s.inventory.push(action.itemId);
  postActionAir(s, 19, { nextInventory: s.inventory });
  return { state: s };
}

function catchNinja(state: LegacyState, action: Extract<ScenarioAction, { type: 'catchNinja' }>): StepOutcome<LegacyState> {
  if (state.level.id !== 'ninja_garden') return reject(state, 'unsupported');
  const ninja = state.puzzle.puzzleEntities.find(e => e.id === action.entityId);
  if (!ninja) return reject(state, 'unknown_entity');
  if (state.ninjaFoundIds.includes(ninja.id) || state.defeated.includes(ninja.id)) return reject(state, 'already_done');
  // handleCatchGardenNinja (saves history) → handleAcceptNinjaOffer.
  const s = copyState(state);
  pushHistory(s, state);
  s.ninjaFoundIds.push(ninja.id);
  if (!ninja.requires || ninja.requires.length === 0) {
    s.defeated.push(ninja.id);
    s.inventory.push(ninja.reward || 'banded_basalt');
  }
  return { state: s };
}

function syncPortal(s: LegacyState, entity: PuzzleEntity): void {
  const sections = entity.portalSections || [];
  const prefix = `${entity.id}#sec`;
  const next = s.defeated.filter(id => !id.startsWith(prefix) && id !== entity.id);
  for (const sec of sections) {
    if (isPortalSectionMatched(sec, s.portalPlaced[sec.index], s.portalOrientations[sec.index])) {
      next.push(`${entity.id}#sec${sec.index}`);
    }
  }
  const allMatched =
    sections.length > 0 &&
    sections.every(sec => isPortalSectionMatched(sec, s.portalPlaced[sec.index], s.portalOrientations[sec.index]));
  if (allMatched) {
    next.push(entity.id);
    s.status = 'won';
  }
  s.defeated = next;
}

function portalEntity(state: LegacyState, entityId: string): PuzzleEntity | null {
  if (state.level.id !== 'ninja_garden') return null;
  const ent = state.puzzle.puzzleEntities.find(e => e.id === entityId) as PuzzleEntity | undefined;
  return ent && isSectionedPortal(ent) ? ent : null;
}

function placePortalStone(
  state: LegacyState,
  action: Extract<ScenarioAction, { type: 'placePortalStone' }>
): StepOutcome<LegacyState> {
  const entity = portalEntity(state, action.entityId);
  if (!entity) return reject(state, 'unsupported');
  if (!entity.portalSections?.some(sec => sec.index === action.section)) return reject(state, 'unknown_entity');
  if (state.defeated.includes(entity.id)) return reject(state, 'already_done');
  if (!state.inventory.includes(action.itemId)) return reject(state, 'not_in_inventory');
  const current = state.portalPlaced[action.section];
  if (current === action.itemId) return reject(state, 'already_done');
  if (current && !canFitInInventory(state.inventory, [action.itemId], current).fits) return reject(state, 'inventory_full');
  const s = copyState(state);
  pushHistory(s, state);
  s.hero = { x: entity.x, y: entity.y + 4.8, zone: 1 };
  s.inventory.splice(s.inventory.indexOf(action.itemId), 1);
  if (current) s.inventory.push(current);
  s.portalPlaced = { ...s.portalPlaced, [action.section]: action.itemId };
  s.portalOrientations = { ...s.portalOrientations, [action.section]: { ...DEFAULT_PORTAL_ORIENTATION } };
  syncPortal(s, entity);
  return { state: s };
}

function rotatePortalStone(
  state: LegacyState,
  action: Extract<ScenarioAction, { type: 'rotatePortalStone' }>
): StepOutcome<LegacyState> {
  const entity = portalEntity(state, action.entityId);
  if (!entity) return reject(state, 'unsupported');
  if (state.defeated.includes(entity.id)) return reject(state, 'already_done');
  if (!state.portalPlaced[action.section]) return reject(state, 'requirements_unmet');
  // handleRotatePortalSection does not save an undo step.
  const s = copyState(state);
  s.portalOrientations = {
    ...s.portalOrientations,
    [action.section]: rotatePortalOrientation(s.portalOrientations[action.section] ?? DEFAULT_PORTAL_ORIENTATION)
  };
  syncPortal(s, entity);
  return { state: s };
}

// ─── Driver ─────────────────────────────────────────────────────────────────────

function freshState(
  level: LevelDefinition,
  puzzle: PuzzleData,
  settings: ScenarioSettings,
  initial: LegacySnapshot
): LegacyState {
  return {
    ...clone(initial),
    level,
    puzzle,
    settings,
    initial,
    status: 'playing',
    outOfAir: null,
    history: [],
    uidCounter: 1000
  };
}

export const legacyDriver: ScenarioDriver<LegacyState> = {
  name: 'legacy (src/logic helpers, GameInstance semantics)',

  init(fixture: ScenarioFixture, settings: ScenarioSettings): LegacyState {
    const level = LEVEL_LOGIC_REGISTRY[fixture.level as keyof typeof LEVEL_LOGIC_REGISTRY] as LevelDefinition | undefined;
    if (!level) throw new Error(`Unknown level "${fixture.level}"`);
    const puzzle = resolvePuzzle(fixture);
    const start = fixture.start ?? {};
    const campPos = puzzle.geometry?.campPos || level.campPos;
    const isTransformed = start.isTransformed ?? Boolean(level.mechanics.startsTransformed);
    const initial: LegacySnapshot = {
      inventory: [...(start.inventory ?? puzzle.startItems ?? [])],
      defeated: [...(start.defeated ?? [])],
      unlockedZones: [...(start.unlockedZones ?? [1])],
      campItems: clone(start.campItems ?? []),
      hero: start.hero
        ? { x: start.hero.x, y: start.hero.y, zone: start.hero.zone ?? 1 }
        : { x: campPos.x, y: campPos.y, zone: 1 },
      air: isDivingLevel(level) ? (start.air ?? getMaxAir(level)) : null,
      isTransformed,
      hasUnlockedMerman: Boolean(start.hasUnlockedMerman || start.isTransformed),
      hasDeepTreasure: false,
      ninjaFoundIds: [...(start.ninjaFoundIds ?? [])],
      portalPlaced: {},
      portalOrientations: {}
    };
    return freshState(level, puzzle, { ...settings }, initial);
  },

  step(state: LegacyState, action: ScenarioAction): StepOutcome<LegacyState> {
    if (action.type === 'undo') return undo(state);
    if (action.type === 'confirmOutOfAir') return confirmOutOfAir(state, action);
    if (state.outOfAir) return reject(state, 'out_of_air_pending');
    if (state.status === 'won') return reject(state, 'game_over');
    switch (action.type) {
      case 'interact':
        return interact(state, action);
      case 'goToCamp':
        return goToCamp(state, action);
      case 'chestStore':
        return chestStore(state, action);
      case 'chestTake':
        return chestTake(state, action);
      case 'dropItem':
        return dropItem(state, action);
      case 'catchFish':
        return catchFish(state, action);
      case 'boatTrade':
        return boatTrade(state, action);
      case 'catchNinja':
        return catchNinja(state, action);
      case 'placePortalStone':
        return placePortalStone(state, action);
      case 'rotatePortalStone':
        return rotatePortalStone(state, action);
      default:
        return reject(state, 'unsupported');
    }
  },

  observe(state: LegacyState): ObservedState {
    const chestItems = state.campItems.filter(ci => isCampChestItem(state.level.id, ci));
    const worldItems = state.campItems.filter(ci => !isCampChestItem(state.level.id, ci));
    return {
      inventory: [...state.inventory],
      defeated: [...state.defeated],
      unlockedZones: [...state.unlockedZones],
      chest: chestItems.map(ci => ci.id),
      worldItems: worldItems.map(ci => ci.id),
      air: state.air,
      isTransformed: state.isTransformed,
      hasUnlockedMerman: state.hasUnlockedMerman,
      status: state.status,
      outOfAir: Boolean(state.outOfAir),
      hero: { ...state.hero },
      atCamp: heroAtCamp(state),
      historyDepth: state.history.length,
      ninjaFoundIds: [...state.ninjaFoundIds],
      portalPlaced: { ...state.portalPlaced }
    };
  }
};
