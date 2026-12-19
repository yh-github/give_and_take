import {
  entities,
  getSweetAlienObstaclePolygons,
  getSweetAlienObstacleSegments,
  items,
  mapNodes,
  SWEET_ALIEN_CAMP_POS,
  SWEET_ALIEN_SCREENS
} from './data.ts';
import { CampIcon, SweetAlienPlanetBackground } from './components.tsx';
import { generateSweetAlienPlanetPuzzle } from './generator.ts';
import { DEFAULT_SWEET_ALIEN_SETTINGS, SWEET_ALIEN_PRESETS } from './presets.ts';
import type { LevelDefinition } from '../../types/index.ts';

const sweetAlienPlanet: LevelDefinition = {
  id: 'sweet_alien_planet',
  name: 'Sweet Alien Planet',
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
    screens: SWEET_ALIEN_SCREENS
  },
  BackgroundComponent: SweetAlienPlanetBackground,
  CampIcon,
  getObstaclePolygons: () => getSweetAlienObstaclePolygons(),
  getObstacleSegments: () => getSweetAlienObstacleSegments(),
  generatePuzzle: generateSweetAlienPlanetPuzzle
};

export default sweetAlienPlanet;
