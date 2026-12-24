import homeVillage from './home_village/index.ts';
import homeIsland from './home_island/index.ts';
import riverRide from './river_ride/index.ts';
import waterfallCove from './waterfall_cove/index.ts';
import underground from './underground/index.ts';
import underwater from './underwater/index.ts';
import deepCave from './deep_cave/index.ts';
import shipwreck from './shipwreck/index.ts';
import shipwreckV2 from './shipwreck_v2/index.ts';
import ninjaGarden from './ninja_garden/index.ts';
import sweetAlienPlanet from './sweet_alien_planet/index.ts';
import type { LevelRegistry } from '../types/index.ts';

/**
 * Central registry of all available levels.
 * To add a new level, create its module directory under src/levels/
 * and add a single import + entry here.
 */
const LEVEL_REGISTRY: LevelRegistry = {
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
  [sweetAlienPlanet.id]: sweetAlienPlanet,
};

export default LEVEL_REGISTRY;
