/**
 * Waterfall Rapids engine rules: two endings (sail away on the repaired raft, or enter the hidden cavern),
 * the waterfall curtain that carries the hero into the alcove, and the river fish.
 */
import { declareVictory } from '../../engine/results.ts';
import type { InteractContext, LevelRules } from '../../engine/types.ts';
import { catchRiverFish } from '../home_village/rules.ts';

export const RAFT_OUTLET_ID = 'raft_outlet';
export const HIDDEN_CAVERN_ID = 'hidden_cavern';
export const CAVE_DWARF_ID = 'cave_dwarf';
export const WATERFALL_LEDGE_ID = 'waterfall_ledge';
/** Where the hero lands behind the waterfall curtain. */
export const WATERFALL_ALCOVE_POS = { x: 46, y: 23, zone: 2 } as const;

const ENDINGS: Record<string, string> = { [RAFT_OUTLET_ID]: 'sea', [HIDDEN_CAVERN_ID]: 'cave' };

export const waterfallCoveRules: LevelRules = {
  id: 'waterfall_cove',
  actions: { catchFish: catchRiverFish },

  isVictory: (_state, entity, defaultWin) => defaultWin || entity.id in ENDINGS,
  victoryOutcome: (_state, entity) => ENDINGS[entity.id],

  afterTrade(ctx: InteractContext): void {
    const { entity, state, events } = ctx;
    if (entity.id === WATERFALL_LEDGE_ID) {
      state.hero = { ...state.hero, ...WATERFALL_ALCOVE_POS };
      events.push({ type: 'HeroMoved', to: { ...WATERFALL_ALCOVE_POS }, entityId: entity.id });
    }
    if (entity.id === CAVE_DWARF_ID) {
      // The dwarf's lantern lights the hidden cavern: the hero walks straight in (cave ending).
      const cavern = state.puzzle.puzzleEntities.find(e => e.id === HIDDEN_CAVERN_ID);
      if (!cavern) return;
      if (!state.defeated.includes(cavern.id)) state.defeated.push(cavern.id);
      events.push({ type: 'EntityDefeated', entityId: cavern.id, token: cavern.id, final: true });
      declareVictory(state, events, cavern.id, ENDINGS[HIDDEN_CAVERN_ID]);
    }
  }
};
