import {
  entities,
  getRiverObstaclePolygons,
  getRiverObstacleSegments,
  items,
  mapNodes,
  RIVER_CAMP_POS,
  RIVER_SCREENS,
  sceneryNodes
} from './data.ts';
import { generateRiverCrossingPuzzle } from './generator.ts';
import { DEFAULT_RIVER_SETTINGS, RIVER_PRESETS } from './presets.ts';
import type { LevelDefinition } from '../../types/index.ts';

const homeVillageDefinition: LevelDefinition = {
  id: 'home_village',
  name: 'Home Village',
  icon: '🏡',
  isLegacy: true,
  items,
  entities,
  mapNodes,
  sceneryNodes,
  campPos: RIVER_CAMP_POS,
  presets: RIVER_PRESETS,
  defaultSettings: DEFAULT_RIVER_SETTINGS,
  mechanics: {
    isTutorial: true,
    hasFish: true,
    hasCampChest: true,
    hasWalls: true,
    isVertical: true,
    useRiverCrossingChain: true,
    screens: RIVER_SCREENS,
    gatekeeperId: 'troll'
  },
  specialEntityTemplate: 'dog',
  getObstaclePolygons: (screens = RIVER_SCREENS, geometry = null) =>
    getRiverObstaclePolygons(screens, geometry),
  getObstacleSegments: (puzzleEntities, unlockedZones, defeated, screens = RIVER_SCREENS, geometry = null) =>
    getRiverObstacleSegments(puzzleEntities, unlockedZones, defeated, screens, geometry),
  inferZone: (_x, y, _cur, geometry) => {
    const splitY = typeof geometry?.zoneSplitY === 'number' ? geometry.zoneSplitY : 30;
    return y < splitY ? 2 : 1;
  },
  generatePuzzle: generateRiverCrossingPuzzle
};

export default homeVillageDefinition;
