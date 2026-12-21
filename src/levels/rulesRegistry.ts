/**
 * Engine rules per level (docs/HEADLESS_ENGINE_PLAN.md §2.4). A level without an entry uses the generic
 * rules only. Level-specific behaviour belongs in `src/levels/<level>/rules.ts` (or a shared module such
 * as `sea_shared/rules.ts`), never as `level.id` branches in the engine or the View.
 */
import type { LevelRules } from '../engine/types.ts';
import { deepCaveRules } from './deep_cave/rules.ts';
import { homeVillageRules } from './home_village/rules.ts';
import { ninjaGardenRules } from './ninja_garden/rules.ts';
import { shipwreckRules, shipwreckV2Rules, underwaterRules } from './sea_shared/rules.ts';
import { undergroundRules } from './underground/rules.ts';
import { waterfallCoveRules } from './waterfall_cove/rules.ts';

export const LEVEL_RULES: Record<string, LevelRules> = {
  [homeVillageRules.id]: homeVillageRules,
  [undergroundRules.id]: undergroundRules,
  [deepCaveRules.id]: deepCaveRules,
  [waterfallCoveRules.id]: waterfallCoveRules,
  [underwaterRules.id]: underwaterRules,
  [shipwreckRules.id]: shipwreckRules,
  [shipwreckV2Rules.id]: shipwreckV2Rules,
  [ninjaGardenRules.id]: ninjaGardenRules
};

const GENERIC_RULES: Record<string, LevelRules> = {};

export function getLevelRules(levelId: string): LevelRules {
  const rules = LEVEL_RULES[levelId];
  if (rules) return rules;
  GENERIC_RULES[levelId] ??= { id: levelId };
  return GENERIC_RULES[levelId];
}
