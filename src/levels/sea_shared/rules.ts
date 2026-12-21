/**
 * Sea levels' engine rules (Under the Sea, Ship Wreck, Ship Wreck v2): open water (no zone gates), the Sea
 * Witch transformation, Ship Wreck air pockets, the dolphin and the Giant Octopus approach.
 *
 * Phase 1 covers what the generic trade flow needs. Air, fishing, boats, kelp, sand mounds and the
 * dolphin ride itself are still played by the View and move here in Phase 4.
 */
import { copyState, nextUid, rejectWith, unchanged } from '../../engine/results.ts';
import type { ActionHandler, EngineEvent, GameState, InteractContext, LevelRules, Rejection } from '../../engine/types.ts';
import { canFitInInventory } from '../../logic/rules.ts';
import {
  computeSeabedSinkPos,
  getOutOfAirDropBounds,
  isFishItem,
  isFloatingUnderwaterItem,
  isShipwreckAirPocketPos,
  resolveOutOfAirDrop
} from '../../logic/underwater.ts';
import type { CampItemState, LevelDefinition, PuzzleEntity } from '../../types/index.ts';

export const SEA_WITCH_ID = 'sea_witch';
export const DOLPHIN_ID = 'dolphin_1';
export const GIANT_OCTOPUS_ID = 'giant_octopus';
/** Where the hero stops in front of the Giant Octopus (its body fills the wreck's mouth). */
export const GIANT_OCTOPUS_APPROACH = { x: 54, y: 89 } as const;

type SeaVariant = 'underwater' | 'shipwreck' | 'shipwreck_v2';

const isMerman = (state: GameState) => state.hero.form === 'merman';
const flag = (state: GameState, key: string) => Boolean(state.levelState[key]);

/** Entity ids used in events for things that are not puzzle entities. */
export const SCHOOL_FISH_ID = 'school_fish';
export const BOAT_ID = 'boat';

/**
 * `{ type: 'catchFish', fishType }`: a fish from a school, a kelp bed or the fishing mini-game lands in the
 * backpack. Whether the hero reaches it in time is still decided by the View (Phase 4).
 */
const catchSeaFish: ActionHandler = (state, action) => {
  const fishType = typeof action.fishType === 'string' ? action.fishType : 'fish';
  if (!canFitInInventory(state.inventory, [], fishType).fits) return rejectWith(state, 'inventory_full', SCHOOL_FISH_ID);
  const s = copyState(state);
  s.inventory.push(fishType);
  return { state: s, events: [{ type: 'ItemsGranted', entityId: SCHOOL_FISH_ID, item: fishType, count: 1 }], undoable: true };
};

/**
 * `{ type: 'boatTrade', itemId, reqItem?, x? }`: a passing boat takes `reqItem` (a fish by default) for
 * `itemId`. The boats' timing and position are still the View's (Phase 4); `x` is where the hero meets it.
 */
const boatTrade: ActionHandler = (state, action) => {
  const offered = String(action.itemId ?? '');
  const req = typeof action.reqItem === 'string' && action.reqItem ? action.reqItem : 'fish';
  if (!offered) return rejectWith(state, 'unknown_entity');
  if (!state.inventory.includes(req)) return rejectWith(state, 'requirements_unmet', BOAT_ID);
  if (!canFitInInventory(state.inventory, [req], offered).fits) return rejectWith(state, 'inventory_full', BOAT_ID);
  const s = copyState(state);
  const x = typeof action.x === 'number' ? action.x : state.hero.x;
  s.hero = { ...s.hero, x: Math.max(10, Math.min(90, x)), y: 19, zone: 1 };
  s.inventory.splice(s.inventory.indexOf(req), 1);
  s.inventory.push(offered);
  return {
    state: s,
    events: [
      { type: 'HeroMoved', to: { x: s.hero.x, y: s.hero.y, zone: 1 } },
      { type: 'ItemsConsumed', entityId: BOAT_ID, items: [req] },
      { type: 'ItemsGranted', entityId: BOAT_ID, item: offered, count: 1 }
    ],
    undoable: true
  };
};

/**
 * `{ type: 'outOfAirDrop', keep, dropPos }`: the hero ran out of air and keeps one item (`keep`, else the
 * first); the rest float or sink around `dropPos` and fish swim away. Air itself is still the View's (Phase 4),
 * so it asks for this once the player has chosen. Not an undo step.
 */
function createOutOfAirDrop(variant: SeaVariant): ActionHandler {
  return (state, action, ctx) => {
    const keep = typeof action.keep === 'string' ? action.keep : null;
    const dropPos = (action.dropPos as { x: number; y: number } | undefined) ?? { x: state.hero.x, y: state.hero.y };
    const drop = resolveOutOfAirDrop(state.inventory, keep, dropPos, 0, getOutOfAirDropBounds(ctx.level), {
      sinkToSeabed: variant === 'underwater'
    });
    if (drop.nextInventory.length === state.inventory.length) return unchanged(state);
    const s = copyState(state);
    const landed = drop.droppedFloatingItems.map(ci => ({ ...ci, uid: nextUid(s) }));
    const keptIndex = state.inventory.indexOf(drop.nextInventory[0]);
    const events: EngineEvent[] = [];
    let next = 0;
    state.inventory.forEach((item, idx) => {
      if (idx === keptIndex) return;
      const items = isFishItem(item) ? [] : [landed[next++]];
      events.push({ type: 'ItemsReleased', item, count: 1, items });
    });
    s.inventory = [...drop.nextInventory];
    s.campItems.push(...landed);
    return { state: s, events, undoable: false };
  };
}

/** Under the Sea: where an item let go of lands (the raft chest at the surface, else float or sink). */
function underwaterDropAt(state: GameState, itemId: string, level: LevelDefinition): Omit<CampItemState, 'uid'> | null {
  const cur = state.hero;
  if (cur.y <= 20) {
    const camp = state.puzzle.geometry?.campPos || level.campPos;
    return { id: itemId, x: camp.x, y: camp.y, isFloating: false, isSunken: false, inChest: true };
  }
  if (isFishItem(itemId)) return null;
  if (isFloatingUnderwaterItem(itemId)) {
    const x = Number(Math.max(14, Math.min(86, cur.x)).toFixed(2));
    const y = Number(Math.max(24, Math.min(88, cur.y)).toFixed(2));
    return { id: itemId, x, y, isFloating: true, isSunken: false };
  }
  const sink = computeSeabedSinkPos(cur.x, 0);
  return { id: itemId, x: sink.x, y: sink.y, isFloating: false, isSunken: true };
}

function createSeaRules(variant: SeaVariant): LevelRules {
  const isWreck = variant === 'shipwreck' || variant === 'shipwreck_v2';
  return {
    id: variant,
    ignoresZones: true,
    actions: {
      catchFish: catchSeaFish,
      outOfAirDrop: createOutOfAirDrop(variant),
      ...(variant === 'underwater' ? { boatTrade } : {})
    },
    ...(variant === 'underwater' ? { dropItemAt: underwaterDropAt } : {}),

    initLevelState: (_puzzle, _level, init) => ({
      hasUnlockedMerman: Boolean(init.hasUnlockedMerman),
      hasDeepTreasure: Boolean(init.hasDeepTreasure)
    }),

    canInteract(state: GameState, entity: PuzzleEntity, level: LevelDefinition): Rejection | null {
      // Ship Wreck: a merman cannot reach the dry air pockets (or anything that needs legs).
      if (isWreck && isMerman(state) && (entity.requiresHuman || isShipwreckAirPocketPos(variant, entity.x, entity.y))) {
        return { reason: 'requires_human', entityId: entity.id };
      }
      // Deep zones beyond the Sea Witch need the merman form (levels that do not start transformed).
      const witch = level.mechanics.hasTransformation
        ? state.puzzle.puzzleEntities.find(e => e.id === SEA_WITCH_ID)
        : null;
      if (
        variant !== 'underwater' &&
        !level.mechanics.startsTransformed &&
        witch &&
        !isMerman(state) &&
        entity.zone > (witch.zone || 2)
      ) {
        return { reason: 'requires_transformation', entityId: witch.id };
      }
      return null;
    },

    approachPoint: (_state, entity) => (entity.id === GIANT_OCTOPUS_ID ? { ...GIANT_OCTOPUS_APPROACH } : null),

    allowsFreeInspect: (_state, entity) => entity.id === GIANT_OCTOPUS_ID,

    tradeState: state => ({
      isTransformed: isMerman(state),
      hasUnlockedMerman: flag(state, 'hasUnlockedMerman'),
      hasDeepTreasure: flag(state, 'hasDeepTreasure')
    }),

    beforeTrade(ctx: InteractContext): Rejection | null {
      // Under the Sea: the witch has nothing more to offer a merman.
      if (variant === 'underwater' && ctx.entity.id === SEA_WITCH_ID && isMerman(ctx.state)) {
        return { reason: 'already_done', entityId: ctx.entity.id };
      }
      return null;
    },

    onTradeAccepted(ctx: InteractContext): void {
      const { entity, state, events } = ctx;
      if (variant === 'underwater') {
        if (entity.id === SEA_WITCH_ID && !isMerman(state)) {
          state.hero.form = 'merman';
          state.levelState.hasUnlockedMerman = true;
          events.push({ type: 'HeroTransformed', form: 'merman', entityId: entity.id });
        }
        if (entity.isGoal) {
          state.levelState.hasDeepTreasure = true;
          events.push({ type: 'LevelEvent', name: 'deepTreasureFound', entityId: entity.id });
        }
      } else if (entity.id === SEA_WITCH_ID) {
        // Ship Wreck: the witch gives the hero legs back (the View refills air when the form flips).
        state.hero.form = 'human';
        events.push({ type: 'HeroTransformed', form: 'human', entityId: entity.id });
      }
      if (entity.id === DOLPHIN_ID) {
        events.push({ type: 'LevelEvent', name: 'dolphinRide', entityId: entity.id });
      }
    },

    keepsEntityAfterTrade: (_state, entity) =>
      entity.id === DOLPHIN_ID || (variant === 'underwater' && entity.id === SEA_WITCH_ID),

    // Ship Wreck v2: satisfying the Marooned Spirit opens the strongroom; the chest click wins.
    isVictory: (_state, entity, defaultWin) =>
      variant === 'shipwreck_v2' && entity.id === 'marooned_spirit' ? false : defaultWin
  };
}

export const underwaterRules = createSeaRules('underwater');
export const shipwreckRules = createSeaRules('shipwreck');
export const shipwreckV2Rules = createSeaRules('shipwreck_v2');
