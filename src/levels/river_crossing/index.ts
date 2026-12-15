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
import { BridgeSVG, CampIcon, RiverBackground } from './components.tsx';
import { generateRiverCrossingPuzzle } from './generator.ts';
import { DEFAULT_RIVER_SETTINGS, RIVER_PRESETS } from './presets.ts';
import type { LevelDefinition } from '../../types/index.ts';

const riverCrossing: LevelDefinition = {
  id: 'river_crossing',
  name: 'River Crossing',
  items,
  entities,
  mapNodes,
  sceneryNodes,
  campPos: RIVER_CAMP_POS,
  presets: RIVER_PRESETS,
  defaultSettings: DEFAULT_RIVER_SETTINGS,
  mechanics: {
    hasFish: true,
    hasCampChest: true,
    hasWalls: true,
    isVertical: true,
    screens: RIVER_SCREENS,
    gatekeeperId: 'troll'
  },
  specialEntityTemplate: 'dog',
  BackgroundComponent: RiverBackground,
  GatekeeperPropComponent: BridgeSVG,
  CampIcon,
  getObstaclePolygons: (screens = RIVER_SCREENS) => getRiverObstaclePolygons(screens),
  getObstacleSegments: (puzzleEntities, unlockedZones, defeated, screens = RIVER_SCREENS) =>
    getRiverObstacleSegments(puzzleEntities, unlockedZones, defeated, screens),
  generatePuzzle: generateRiverCrossingPuzzle
};

export default riverCrossing;
