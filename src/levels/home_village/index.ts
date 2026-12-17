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

const homeVillage: LevelDefinition = {
  id: 'home_village',
  name: 'Home Village',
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
  getObstaclePolygons: (screens = RIVER_SCREENS, geometry = null) =>
    getRiverObstaclePolygons(screens, geometry),
  getObstacleSegments: (puzzleEntities, unlockedZones, defeated, screens = RIVER_SCREENS, geometry = null) =>
    getRiverObstacleSegments(puzzleEntities, unlockedZones, defeated, screens, geometry),
  generatePuzzle: generateRiverCrossingPuzzle
};

export default homeVillage;
