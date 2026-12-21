/**
 * River level engine rules. Trades, the troll gatekeeper and the raft goal are all generic; the only level
 * action is catching the river fish (shared with Waterfall Rapids).
 */
import { copyState, rejectWith } from '../../engine/results.ts';
import type { Action, ActionHandler, GameState, LegalActionsOptions, LevelRules } from '../../engine/types.ts';
import { canFitInInventory } from '../../logic/rules.ts';
import { isDivingLevel } from '../../logic/underwater.ts';

/** The entity id used for the river fish in events and alerts. */
export const RIVER_FISH_ID = 'river_fish';

/**
 * `{ type: 'catchFish', fishType? }`: grab the river fish (always a `'fish'` in the app). The fish's
 * swim/respawn timing is still animated by the View.
 */
export const catchRiverFish: ActionHandler = (state, action, ctx) => {
  const allowsFish = ctx.level.mechanics.hasFish || (ctx.options?.abstract && ctx.level.mechanics.hasSchoolsOfFish);
  if (!allowsFish || isDivingLevel(ctx.level)) return rejectWith(state, 'unsupported');
  const fishType = typeof action.fishType === 'string' ? action.fishType : 'fish';
  if (!canFitInInventory(state.inventory, [], fishType, ctx.options?.maxUnique).fits) {
    return rejectWith(state, 'inventory_full', RIVER_FISH_ID);
  }
  const s = copyState(state);
  s.inventory.push(fishType);
  return {
    state: s,
    events: [{ type: 'ItemsGranted', entityId: RIVER_FISH_ID, item: fishType, count: 1 }],
    undoable: true
  };
};

export function riverFishLegalActions(state: GameState, level: { mechanics: { hasFish?: boolean; hasSchoolsOfFish?: boolean } }, options?: LegalActionsOptions): Action[] {
  const allowsFish = level.mechanics.hasFish || (options?.abstract && level.mechanics.hasSchoolsOfFish);
  if (!allowsFish) return [];
  if (canFitInInventory(state.inventory, [], 'fish', options?.maxUnique).fits) {
    return [{ type: 'catchFish', fishType: 'fish' }];
  }
  return [];
}

export const homeVillageRules: LevelRules = {
  id: 'home_village',
  victoryCinematic: 'riverRaft',
  zone2GatekeeperId: 'troll',
  defaultRiverFishY: '29%',
  entityView: {
    persistentPresetIds: ['forage_apple'],
    hideGenericExitBadge: true
  },
  actions: { catchFish: catchRiverFish },
  legalActions: (state, level, options) => riverFishLegalActions(state, level, options)
};
