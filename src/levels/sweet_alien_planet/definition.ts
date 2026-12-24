import {
  entities,
  getSweetAlienObstaclePolygons,
  getSweetAlienObstacleSegments,
  items,
  mapNodes,
  SWEET_ALIEN_CAMP_POS,
  SWEET_ALIEN_SCREENS
} from './data.ts';
import { generateSweetAlienPlanetPuzzle } from './generator.ts';
import { DEFAULT_SWEET_ALIEN_SETTINGS, SWEET_ALIEN_PRESETS } from './presets.ts';
import type { LevelDefinition } from '../../types/index.ts';

const sweetAlienPlanetDefinition: LevelDefinition = {
  id: 'sweet_alien_planet',
  name: 'Sweet Alien Planet',
  icon: '🍬',
  items,
  entities,
  mapNodes,
  campPos: SWEET_ALIEN_CAMP_POS,
  presets: SWEET_ALIEN_PRESETS,
  defaultSettings: DEFAULT_SWEET_ALIEN_SETTINGS,
  mechanics: {
    hasWalls: false,
    allowFreeMovement: true,
    hasCampChest: false,
    isVertical: true,
    screens: SWEET_ALIEN_SCREENS
  },
  getObstaclePolygons: () => getSweetAlienObstaclePolygons(),
  getObstacleSegments: () => getSweetAlienObstacleSegments(),
  generatePuzzle: generateSweetAlienPlanetPuzzle
};

export default sweetAlienPlanetDefinition;
