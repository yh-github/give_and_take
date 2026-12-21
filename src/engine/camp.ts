/**
 * Core camp and item actions (docs/HEADLESS_ENGINE_PLAN.md Phase 2): walking back to camp (optionally stashing
 * the selected item), the camp chest, picking up items lying in the world, and letting go of an item.
 * Built on `src/logic/campChest.ts`. Air at camp (refill, surfacing) is still played by the View until Phase 4.
 */
import {
  getCampChestConfig,
  getCampYScale,
  isCampChestItem,
  isHeroAtCamp,
  storeItemInCampChest,
  takeItemFromCampChest
} from '../logic/campChest.ts';
import { canFitInInventory } from '../logic/rules.ts';
import type { CampItemState, LevelDefinition, Point2D } from '../types/index.ts';
import { copyState, nextUid, rejectWith } from './results.ts';
import { nextRandom } from './rng.ts';
import type {
  ChestAction,
  DropItemAction,
  EngineEvent,
  GameState,
  GoToCampAction,
  HeroPos,
  LevelRules,
  PickUpItemAction,
  StepResult
} from './types.ts';

/** Where the camp is on this puzzle (procedural maps place it in their geometry). */
export function campPosOf(state: GameState, level: LevelDefinition): Point2D {
  return state.puzzle.geometry?.campPos || level.campPos;
}

/** Whether the hero stands at the camp (the chest can only be used there). */
export function isAtCamp(state: GameState, level: LevelDefinition): boolean {
  return isHeroAtCamp(level, state.hero, campPosOf(state, level), getCampYScale(level, state.puzzle.geometry));
}

/** Removes the first `count` copies of `item` from the working copy's backpack. */
function removeFromInventory(state: GameState, item: string, count: number): void {
  let left = count;
  state.inventory = state.inventory.filter(id => {
    if (id === item && left > 0) {
      left -= 1;
      return false;
    }
    return true;
  });
}

export function goToCamp(state: GameState, action: GoToCampAction, level: LevelDefinition): StepResult {
  const chestEnabled = getCampChestConfig(level).enabled;
  const itemToDrop = action.openChest ? undefined : action.offer?.[0];
  if (itemToDrop && !state.inventory.includes(itemToDrop)) return rejectWith(state, 'not_in_inventory');
  if (!action.openChest && !itemToDrop && !level.mechanics.hasAir && !chestEnabled) {
    return rejectWith(state, 'chest_disabled');
  }

  const campPos = campPosOf(state, level);
  const alreadyAtCamp = isAtCamp(state, level);
  // Already there with nothing to stash: the View just opens the chest (or refills air). Not an undo step.
  if (alreadyAtCamp && !itemToDrop) return { state, events: [], undoable: false };

  const s = copyState(state);
  const events: EngineEvent[] = [];
  if (!alreadyAtCamp) {
    const to: HeroPos = { x: campPos.x, y: campPos.y, zone: 1 };
    s.hero = { ...s.hero, ...to };
    events.push({ type: 'HeroMoved', to });
  }
  if (itemToDrop) {
    if (chestEnabled) {
      const res = storeItemInCampChest(s.inventory, s.campItems, itemToDrop, campPos, false, () => nextUid(s));
      const items = res.nextCampItems.slice(s.campItems.length);
      s.inventory = res.nextInventory;
      s.campItems = res.nextCampItems;
      events.push({ type: 'ItemsReleased', item: itemToDrop, count: res.removedCount, items });
    } else {
      // No chest: the item is left on the ground next to the camp.
      const [rx, rngAfterX] = nextRandom(s.rng);
      const [ry, rngAfterY] = nextRandom(rngAfterX);
      s.rng = rngAfterY;
      const item: CampItemState = {
        uid: nextUid(s),
        id: itemToDrop,
        x: campPos.x + (rx * 14 - 7),
        y: campPos.y + (level.mechanics.useIsotropicCoords ? ry * 8 + 4 : ry * 8 - 4)
      };
      removeFromInventory(s, itemToDrop, 1);
      s.campItems.push(item);
      events.push({ type: 'ItemsReleased', item: itemToDrop, count: 1, items: [item] });
    }
  }
  return { state: s, events, undoable: true };
}

export function chestStore(state: GameState, action: ChestAction, level: LevelDefinition): StepResult {
  if (!getCampChestConfig(level).enabled) return rejectWith(state, 'chest_disabled');
  if (!isAtCamp(state, level)) return rejectWith(state, 'not_at_camp');
  const s = copyState(state);
  const res = storeItemInCampChest(s.inventory, s.campItems, action.itemId, campPosOf(state, level), Boolean(action.all), () =>
    nextUid(s)
  );
  if (!res.changed) return rejectWith(state, 'not_in_inventory');
  const items = res.nextCampItems.slice(s.campItems.length);
  s.inventory = res.nextInventory;
  s.campItems = res.nextCampItems;
  return {
    state: s,
    events: [{ type: 'ItemsReleased', item: action.itemId, count: res.removedCount, items }],
    undoable: true
  };
}

export function chestTake(state: GameState, action: ChestAction, level: LevelDefinition): StepResult {
  if (!getCampChestConfig(level).enabled) return rejectWith(state, 'chest_disabled');
  if (!isAtCamp(state, level)) return rejectWith(state, 'not_at_camp');
  const res = takeItemFromCampChest(state.inventory, state.campItems, state.levelId, action.itemId, Boolean(action.all));
  if (!res.ok) {
    const inChest = state.campItems.some(ci => isCampChestItem(state.levelId, ci) && ci.id === action.itemId);
    return rejectWith(state, inChest ? 'inventory_full' : 'chest_empty');
  }
  const kept = new Set(res.nextCampItems.map(ci => ci.uid));
  const uids = state.campItems.filter(ci => !kept.has(ci.uid)).map(ci => ci.uid);
  const s = copyState(state);
  s.inventory = res.nextInventory;
  s.campItems = res.nextCampItems;
  return {
    state: s,
    events: [{ type: 'ItemsCollected', item: action.itemId, count: uids.length, uids }],
    undoable: true
  };
}

export function pickUpItem(state: GameState, action: PickUpItemAction): StepResult {
  const item = state.campItems.find(ci => ci.uid === action.uid);
  if (!item || isCampChestItem(state.levelId, item)) return rejectWith(state, 'unknown_entity');
  if (!canFitInInventory(state.inventory, [], item.id).fits) return rejectWith(state, 'inventory_full', String(item.uid));
  const s = copyState(state);
  const to: HeroPos = { x: item.x, y: item.y, zone: item.zone ?? state.hero.zone };
  s.hero = { ...s.hero, ...to };
  s.campItems = s.campItems.filter(ci => ci.uid !== item.uid);
  s.inventory.push(item.id);
  return {
    state: s,
    events: [
      { type: 'HeroMoved', to },
      { type: 'ItemsCollected', item: item.id, count: 1, uids: [item.uid] }
    ],
    undoable: true
  };
}

export function dropItem(state: GameState, action: DropItemAction, level: LevelDefinition, rules: LevelRules): StepResult {
  if (!rules.dropItemAt) return rejectWith(state, 'unsupported');
  if (!state.inventory.includes(action.itemId)) return rejectWith(state, 'not_in_inventory');
  const s = copyState(state);
  removeFromInventory(s, action.itemId, 1);
  const landed = rules.dropItemAt(state, action.itemId, level);
  const items: CampItemState[] = landed ? [{ uid: nextUid(s), ...landed }] : [];
  s.campItems.push(...items);
  return {
    state: s,
    events: [{ type: 'ItemsReleased', item: action.itemId, count: 1, items }],
    undoable: true
  };
}
