import homeVillage from './home_village/definition.ts';
import homeIsland from './home_island/definition.ts';
import riverRide from './river_ride/definition.ts';
import waterfallCove from './waterfall_cove/definition.ts';
import underground from './underground/definition.ts';
import underwater from './underwater/definition.ts';
import deepCave from './deep_cave/definition.ts';
import shipwreck from './shipwreck/definition.ts';
import shipwreckV2 from './shipwreck_v2/definition.ts';
import ninjaGarden from './ninja_garden/definition.ts';
import sweetAlienPlanet from './sweet_alien_planet/definition.ts';
import type { LevelRegistry } from '../types/index.ts';

/**
 * Pure-logic registry of all available levels (zero React/TSX component imports).
 * Prefer this in generators, solvers, scripts, and non-UI tests.
 */
export const LEVEL_LOGIC_REGISTRY: LevelRegistry = {
  [homeVillage.id]: homeVillage,
  [homeIsland.id]: homeIsland,
  [riverRide.id]: riverRide,
  [waterfallCove.id]: waterfallCove,
  [underground.id]: underground,
  [underwater.id]: underwater,
  [deepCave.id]: deepCave,
  [shipwreck.id]: shipwreck,
  [shipwreckV2.id]: shipwreckV2,
  [ninjaGarden.id]: ninjaGarden,
  [sweetAlienPlanet.id]: sweetAlienPlanet
};

export default LEVEL_LOGIC_REGISTRY;
