import { normalizeUndergroundSettings, UNDERGROUND_PRESETS } from '../../src/levels/cave_shared/presets.ts';
import { DEEP_CAVE_PRESETS } from '../../src/levels/deep_cave/presets.ts';
import { RIVER_PRESETS } from '../../src/levels/home_village/presets.ts';
import { NINJA_GARDEN_PRESETS, resolveNinjaGardenSettings } from '../../src/levels/ninja_garden/presets.ts';
import { HOME_ISLAND_PRESETS } from '../../src/levels/home_island/presets.ts';
import { RIVER_RIDE_PRESETS } from '../../src/levels/river_ride/presets.ts';
import { SEA_PRESETS } from '../../src/levels/sea_shared/presets.ts';
import { SWEET_ALIEN_PRESETS } from '../../src/levels/sweet_alien_planet/presets.ts';
import { WATERFALL_PRESETS } from '../../src/levels/waterfall_cove/presets.ts';

export interface PresetCall {
  presetId: string;
  targetSteps: number;
  numDiggers: number;
  settings: Record<string, any> | null;
}

const stepsAndDiggers = (
  presets: Record<string, { targetSteps: number; numDiggers: number }>,
  settingsOf: (preset: any) => Record<string, any> | null = () => null
): PresetCall[] =>
  Object.entries(presets).map(([presetId, p]) => ({
    presetId,
    targetSteps: p.targetSteps,
    numDiggers: p.numDiggers,
    settings: settingsOf(p)
  }));

/** How the app calls the generator for each level and preset (mirrors `usePuzzleLifecycle`). */
export const LEVEL_PRESET_CALLS: Record<string, PresetCall[]> = {
  home_village: stepsAndDiggers(RIVER_PRESETS),
  home_island: stepsAndDiggers(HOME_ISLAND_PRESETS),
  river_ride: stepsAndDiggers(RIVER_RIDE_PRESETS),
  waterfall_cove: stepsAndDiggers(WATERFALL_PRESETS),
  underwater: stepsAndDiggers(SEA_PRESETS),
  shipwreck: stepsAndDiggers(SEA_PRESETS),
  shipwreck_v2: stepsAndDiggers(SEA_PRESETS),
  ninja_garden: Object.entries(NINJA_GARDEN_PRESETS).map(([presetId, p]) => ({
    presetId,
    targetSteps: p.targetSteps,
    numDiggers: p.critterCount,
    settings: resolveNinjaGardenSettings(p.targetSteps, p as any) as unknown as Record<string, any>
  })),
  sweet_alien_planet: stepsAndDiggers(SWEET_ALIEN_PRESETS),
  underground: stepsAndDiggers(UNDERGROUND_PRESETS, p => normalizeUndergroundSettings(p) as Record<string, any>),
  // The app generates Deep Cave in a worker with the same settings object.
  deep_cave: stepsAndDiggers(DEEP_CAVE_PRESETS, p => p)
};

export const CAVE_LEVELS: ReadonlySet<string> = new Set(['underground', 'deep_cave']);
