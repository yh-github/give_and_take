/** Finds a level's settings (`settingsSpec.ts`) by level id. */
import { deepCaveSettings } from './deep_cave/settings.ts';
import { homeVillageSettings } from './home_village/settings.ts';
import { ninjaGardenSettings } from './ninja_garden/settings.ts';
import { homeIslandSettings } from './home_island/settings.ts';
import { riverRideSettings } from './river_ride/settings.ts';
import { underwaterSettings, wreckSettings } from './sea_shared/settings.ts';
import type { LevelSettingsSpec } from './settingsSpec.ts';
import { sweetAlienPlanetSettings } from './sweet_alien_planet/settings.ts';
import { undergroundSettings } from './underground/settings.ts';
import { waterfallCoveSettings } from './waterfall_cove/settings.ts';

const LEVEL_SETTINGS: Readonly<Record<string, LevelSettingsSpec>> = {
  home_village: homeVillageSettings,
  home_island: homeIslandSettings,
  river_ride: riverRideSettings,
  waterfall_cove: waterfallCoveSettings,
  underground: undergroundSettings,
  deep_cave: deepCaveSettings,
  underwater: underwaterSettings,
  shipwreck: wreckSettings,
  shipwreck_v2: wreckSettings,
  ninja_garden: ninjaGardenSettings,
  sweet_alien_planet: sweetAlienPlanetSettings
};

const finiteOr = (value: unknown, fallback: number) => (Number.isFinite(Number(value)) ? Number(value) : fallback);
const genericValues = () => ({ steps: 5, diggers: 0, deepCaveSettings: null });

/** Levels without settings of their own: any step count, edited with the river's controls. */
const GENERIC_SETTINGS: LevelSettingsSpec = {
  defaults: genericValues,
  fromPreset: genericValues,
  normalize: raw => ({ steps: finiteOr(raw.steps, 5), diggers: finiteOr(raw.diggers, 0), deepCaveSettings: null }),
  editor: homeVillageSettings.editor
};

export function getLevelSettingsSpec(levelId: string): LevelSettingsSpec {
  return Object.hasOwn(LEVEL_SETTINGS, levelId) ? LEVEL_SETTINGS[levelId] : GENERIC_SETTINGS;
}
