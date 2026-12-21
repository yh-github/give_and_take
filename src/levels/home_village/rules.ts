/**
 * River level engine rules. Trades, the troll gatekeeper and the raft goal are all generic; the only level
 * action is catching the river fish (shared with Waterfall Rapids).
 */
import { copyState, rejectWith } from '../../engine/results.ts';
import type { ActionHandler, LevelRules } from '../../engine/types.ts';
import { canFitInInventory } from '../../logic/rules.ts';
import { isDivingLevel } from '../../logic/underwater.ts';

/** The entity id used for the river fish in events and alerts. */
export const RIVER_FISH_ID = 'river_fish';

/**
 * `{ type: 'catchFish', fishType? }`: grab the river fish (always a `'fish'` in the app). The fish's
 * swim/respawn timing is still animated by the View.
 */
export const catchRiverFish: ActionHandler = (state, action, ctx) => {
  if (!ctx.level.mechanics.hasFish || isDivingLevel(ctx.level)) return rejectWith(state, 'unsupported');
  const fishType = typeof action.fishType === 'string' ? action.fishType : 'fish';
  if (!canFitInInventory(state.inventory, [], fishType).fits) return rejectWith(state, 'inventory_full', RIVER_FISH_ID);
  const s = copyState(state);
  s.inventory.push(fishType);
  return {
    state: s,
    events: [{ type: 'ItemsGranted', entityId: RIVER_FISH_ID, item: fishType, count: 1 }],
    undoable: true
  };
};

export const homeVillageRules: LevelRules = {
  id: 'home_village',
  actions: { catchFish: catchRiverFish }
};
