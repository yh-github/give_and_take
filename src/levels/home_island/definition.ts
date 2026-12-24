import { CAMP_POS, entities, items, mapNodes } from './data.ts';
import { generateHomeIslandPuzzle } from './generator.ts';
import { DEFAULT_HOME_ISLAND_SETTINGS, HOME_ISLAND_PRESETS } from './presets.ts';
import type { LevelDefinition } from '../../types/index.ts';

const homeIslandDefinition: LevelDefinition = {
  id: 'home_island',
  name: 'Home Island',
  icon: '🏝️',
  items,
  entities,
  mapNodes,
  campPos: CAMP_POS,
  presets: HOME_ISLAND_PRESETS,
  defaultSettings: DEFAULT_HOME_ISLAND_SETTINGS,
  mechanics: {
    hasCampChest: true,
    useIsotropicCoords: true,
    walksTerrain: true,
    gatekeeperId: 'troll'
  },
  specialEntityTemplate: 'dog',
  getObstaclePolygons: () => [],
  getObstacleSegments: () => [],
  generatePuzzle: generateHomeIslandPuzzle
};

export default homeIslandDefinition;
