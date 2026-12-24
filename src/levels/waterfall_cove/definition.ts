import {
  entities,
  getWaterfallObstaclePolygons,
  getWaterfallObstacleSegments,
  items,
  mapNodes,
  sceneryNodes,
  WATERFALL_CAMP_POS,
  WATERFALL_SCREENS
} from './data.ts';
import { generateWaterfallCovePuzzle } from './generator.ts';
import { DEFAULT_WATERFALL_SETTINGS, WATERFALL_PRESETS } from './presets.ts';
import type { LevelDefinition } from '../../types/index.ts';

const waterfallCoveDefinition: LevelDefinition = {
  id: 'waterfall_cove',
  name: 'Waterfall Rapids',
  icon: '🌊',
  isLegacy: true,
  items,
  entities,
  mapNodes,
  sceneryNodes,
  campPos: WATERFALL_CAMP_POS,
  presets: WATERFALL_PRESETS,
  defaultSettings: DEFAULT_WATERFALL_SETTINGS,
  mechanics: {
    hasFish: true,
    hasCampChest: true,
    campChest: { theme: 'raft' },
    hasWalls: true,
    isVertical: true,
    screens: WATERFALL_SCREENS,
    gatekeeperId: 'waterfall_ledge'
  },
  specialEntityTemplate: 'beaver',
  getObstaclePolygons: (screens = WATERFALL_SCREENS) => getWaterfallObstaclePolygons(screens),
  getObstacleSegments: (puzzleEntities, unlockedZones, defeated, screens = WATERFALL_SCREENS) =>
    getWaterfallObstacleSegments(puzzleEntities, unlockedZones, defeated, screens),
  generatePuzzle: generateWaterfallCovePuzzle
};

export default waterfallCoveDefinition;
