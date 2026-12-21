import type { Scenario } from '../types.ts';
import { AIR_SCENARIOS } from './air.ts';
import { CAMP_CHEST_SCENARIOS } from './campChest.ts';
import { NINJA_SCENARIOS } from './ninja.ts';
import { TRADE_SCENARIOS } from './trades.ts';
import { UNDO_SCENARIOS } from './undo.ts';
import { ZONE_SCENARIOS } from './zones.ts';

export const SCENARIO_GROUPS: Record<string, Scenario[]> = {
  'camp chest': CAMP_CHEST_SCENARIOS,
  trades: TRADE_SCENARIOS,
  'gatekeepers & zones': ZONE_SCENARIOS,
  air: AIR_SCENARIOS,
  undo: UNDO_SCENARIOS,
  'ninja garden': NINJA_SCENARIOS
};

export const ALL_SCENARIOS: Scenario[] = Object.values(SCENARIO_GROUPS).flat();
