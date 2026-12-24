/**
 * Engine rules per level (docs/HEADLESS_ENGINE_PLAN.md §2.4). A level without an entry uses the generic
 * rules (or mechanics-derived synthetic rules via `resolveLevelRules` for solver/unit-test stubs).
 * Level-specific behaviour belongs in `src/levels/<level>/rules.ts` (or a shared module such
 * as `sea_shared/rules.ts`), never as `level.id` branches in the engine or the View.
 */
import { MAX_UNIQUE_ITEMS } from '../constants.ts';
import { copyState, rejectWith } from '../engine/results.ts';
import type { Action, ActionHandler, LevelRules } from '../engine/types.ts';
import { uniqueCount } from '../logic/navigation.ts';
import { canFitInInventory, getCompletedPortalSectionIndices, isSectionedPortal } from '../logic/rules.ts';
import type { LevelDefinition } from '../types/index.ts';
import { createCaveRules } from './cave_shared/rules.ts';
import { deepCaveRules } from './deep_cave/rules.ts';
import { catchRiverFish, homeVillageRules, riverFishLegalActions } from './home_village/rules.ts';
import { ninjaGardenRules, placePortalStone, rotatePortalStone } from './ninja_garden/rules.ts';
import { homeIslandRules } from './home_island/rules.ts';
import { riverRideRules } from './river_ride/rules.ts';
import { shipwreckRules, shipwreckV2Rules, underwaterRules } from './sea_shared/rules.ts';
import { sweetAlienPlanetRules } from './sweet_alien_planet/rules.ts';
import { undergroundRules } from './underground/rules.ts';
import { waterfallCoveRules } from './waterfall_cove/rules.ts';

export const LEVEL_RULES: Record<string, LevelRules> = {
  [homeVillageRules.id]: homeVillageRules,
  [homeIslandRules.id]: homeIslandRules,
  [riverRideRules.id]: riverRideRules,
  [undergroundRules.id]: undergroundRules,
  [deepCaveRules.id]: deepCaveRules,
  [waterfallCoveRules.id]: waterfallCoveRules,
  [underwaterRules.id]: underwaterRules,
  [shipwreckRules.id]: shipwreckRules,
  [shipwreckV2Rules.id]: shipwreckV2Rules,
  [ninjaGardenRules.id]: ninjaGardenRules,
  [sweetAlienPlanetRules.id]: sweetAlienPlanetRules
};

const GENERIC_RULES: Record<string, LevelRules> = {};

const abstractBoatTrade: ActionHandler = (state, action, ctx) => {
  if (!ctx.options?.abstract) return rejectWith(state, 'unsupported');
  const offered = String(action.itemId ?? '');
  const req = typeof action.reqItem === 'string' && action.reqItem ? action.reqItem : 'fish';
  if (!offered) return rejectWith(state, 'unknown_entity');
  const maxUnique = ctx.options?.maxUnique;
  if (action.macroFishCatch === true) {
    if (!canFitInInventory(state.inventory, [], offered, maxUnique).fits) return rejectWith(state, 'inventory_full', 'boat');
    const s = copyState(state);
    s.inventory.push(offered);
    return { state: s, events: [{ type: 'ItemsGranted', entityId: 'boat', item: offered, count: 1 }], undoable: true };
  }
  if (!state.inventory.includes(req)) return rejectWith(state, 'requirements_unmet', 'boat');
  if (!canFitInInventory(state.inventory, [req], offered, maxUnique).fits) return rejectWith(state, 'inventory_full', 'boat');
  const s = copyState(state);
  s.inventory.splice(s.inventory.indexOf(req), 1);
  s.inventory.push(offered);
  return {
    state: s,
    events: [
      { type: 'ItemsConsumed', entityId: 'boat', items: [req] },
      { type: 'ItemsGranted', entityId: 'boat', item: offered, count: 1 }
    ],
    undoable: true
  };
};

function genericPortalActions(state: Parameters<NonNullable<LevelRules['legalActions']>>[0], options: Parameters<NonNullable<LevelRules['legalActions']>>[2]): Action[] {
  const actions: Action[] = [];
  const entities = options?.entities ?? state.puzzle.puzzleEntities;
  const defeatedSet = options?.defeatedSet;
  const isDef = (id: string) => (defeatedSet ? defeatedSet.has(id) : state.defeated.includes(id));
  for (const ent of entities) {
    if (!isSectionedPortal(ent) || isDef(ent.id)) continue;
    const done = new Set(getCompletedPortalSectionIndices(ent, state.defeated));
    for (const sec of ent.portalSections || []) {
      if (done.has(sec.index)) continue;
      if (state.inventory.includes(sec.requiredItem)) {
        actions.push({ type: 'placePortalStone', entityId: ent.id, section: sec.index, itemId: sec.requiredItem });
      }
    }
  }
  return actions;
}

export function getLevelRules(levelId: string): LevelRules {
  const rules = LEVEL_RULES[levelId];
  if (rules) return rules;
  GENERIC_RULES[levelId] ??= {
    id: levelId,
    actions: { placePortalStone, rotatePortalStone },
    legalActions: (state, _level, options) => genericPortalActions(state, options)
  };
  return GENERIC_RULES[levelId];
}

/** The level id of a solver/test stub that has only `mechanics`. */
export function syntheticLevelId(mechanics: LevelDefinition['mechanics']): string {
  if (!mechanics.hasTransformation) return 'generic';
  return mechanics.startsTransformed ? shipwreckRules.id : underwaterRules.id;
}

/**
 * Resolves rules for either a registered level or a synthetic solver/test stub with `mechanics` only.
 */
export function resolveLevelRules(level?: (Pick<LevelDefinition, 'mechanics'> & { id?: string }) | null): LevelRules {
  if (level?.id && LEVEL_RULES[level.id]) return LEVEL_RULES[level.id];
  const m = level?.mechanics;
  const id = level?.id || 'generic';
  if (m?.hasTransformation) {
    const base = m.startsTransformed ? shipwreckRules : underwaterRules;
    return { ...base, id };
  }
  if (m?.isCaveType) {
    return createCaveRules({ id, cave: { walls: null, campFireRadius: 24 } });
  }
  if (m?.hasFish || m?.hasSchoolsOfFish) {
    return {
      id,
      actions: { catchFish: catchRiverFish, boatTrade: abstractBoatTrade, placePortalStone, rotatePortalStone },
      legalActions: (state, lvl, options) => {
        const actions = riverFishLegalActions(state, lvl, options);
        if (options?.abstract && options.boatOfferedItems?.length) {
          const maxUnique = options.maxUnique;
          const effectiveMax = maxUnique ?? MAX_UNIQUE_ITEMS;
          const map = options.boatTradeMap ?? {};
          for (const bItem of options.boatOfferedItems) {
            const reqFish = map[bItem] || 'fish';
            if (uniqueCount(state.inventory) < effectiveMax) {
              actions.push({ type: 'boatTrade', itemId: bItem, reqItem: reqFish, macroFishCatch: true });
            } else if (state.inventory.includes(reqFish) && canFitInInventory(state.inventory, [reqFish], bItem, maxUnique).fits) {
              actions.push({ type: 'boatTrade', itemId: bItem, reqItem: reqFish });
            }
          }
        }
        actions.push(...genericPortalActions(state, options));
        return actions;
      }
    };
  }
  return getLevelRules(id);
}
