import {
  entities,
  getNinjaGardenObstacleSegments,
  items,
  mapNodes,
  sceneryNodes,
  TEA_PAVILION_CAMP
} from './data.ts';
import { NinjaGardenBackground, NinjaGardenCampIcon } from './components.tsx';
import { generateNinjaGardenPuzzle } from './generator.ts';
import { NINJA_GARDEN_PRESETS } from './presets.ts';
import type { LevelDefinition } from '../../types/index.ts';

const ninjaGarden: LevelDefinition = {
  id: 'ninja_garden',
  name: 'Ninja Stone Garden',
  items,
  entities,
  mapNodes,
  sceneryNodes,
  campPos: TEA_PAVILION_CAMP,
  mechanics: {
    screens: 2.5,
    isVertical: true,
    hasNinjas: true,
    hasEyeAdaptation: true
  },
  getObstacleSegments: getNinjaGardenObstacleSegments,
  presets: NINJA_GARDEN_PRESETS,
  BackgroundComponent: NinjaGardenBackground,
  GatekeeperPropComponent: () => null,
  CampIcon: NinjaGardenCampIcon,
  generatePuzzle: generateNinjaGardenPuzzle
};

export default ninjaGarden;
