/**
 * Waterfall Rapids engine rules: two endings (sail away on the repaired raft, or enter the hidden cavern),
 * the waterfall curtain that carries the hero into the alcove, and the river fish.
 */
import { copyState, declareVictory, nextUid, unchanged } from '../../engine/results.ts';
import type { ActionHandler, EngineEvent, InteractContext, LevelRules } from '../../engine/types.ts';
import { canFitInInventory } from '../../logic/rules.ts';
import { catchRiverFish, riverFishLegalActions } from '../home_village/rules.ts';

export const RAFT_OUTLET_ID = 'raft_outlet';
export const HIDDEN_CAVERN_ID = 'hidden_cavern';
export const CAVE_DWARF_ID = 'cave_dwarf';
export const WATERFALL_LEDGE_ID = 'waterfall_ledge';
/** Where the hero lands behind the waterfall curtain. */
export const WATERFALL_ALCOVE_POS = { x: 46, y: 23, zone: 2 } as const;

const ENDINGS: Record<string, string> = { [RAFT_OUTLET_ID]: 'sea', [HIDDEN_CAVERN_ID]: 'cave' };

/** The entity id used for the rapids mini-game's bonus items in events. */
export const RAPIDS_ID = 'rapids';

/**
 * `{ type: 'collectRapidsItems', items }`: the bonus items caught on the rapids ride. Whatever does not fit
 * in the backpack washes up next to the camp. Part of the opening ride, so not an undo step.
 */
const collectRapidsItems: ActionHandler = (state, action, ctx) => {
  const items = Array.isArray(action.items) ? (action.items as string[]) : [];
  if (items.length === 0) return unchanged(state);
  const s = copyState(state);
  const events: EngineEvent[] = [];
  const overflow: string[] = [];
  for (const item of items) {
    if (canFitInInventory(s.inventory, [], item).fits) {
      s.inventory.push(item);
      events.push({ type: 'ItemsGranted', entityId: RAPIDS_ID, item, count: 1 });
    } else {
      overflow.push(item);
    }
  }
  const camp = ctx.level.campPos;
  overflow.forEach((item, idx) => {
    const washedUp = { uid: nextUid(s), id: item, x: Math.min(92, camp.x + 5 + idx * 5), y: Math.min(93, camp.y + 4) };
    s.campItems.push(washedUp);
    events.push({
      type: 'ItemsDropped',
      entityId: RAPIDS_ID,
      item,
      count: 1,
      at: { x: washedUp.x, y: washedUp.y, zone: 1 },
      items: [washedUp]
    });
  });
  return { state: s, events, undoable: false };
};

export const waterfallCoveRules: LevelRules = {
  id: 'waterfall_cove',
  hasIntroRapids: true,
  entityView: {
    hideLockedZone2: true,
    hideDefeatedEntityIds: ['waterfall_ledge'],
    hideGenericExitBadge: true
  },
  actions: { catchFish: catchRiverFish, collectRapidsItems },
  legalActions: (state, level, options) => riverFishLegalActions(state, level, options),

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
