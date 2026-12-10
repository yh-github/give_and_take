import {
  entities,
  GARDEN_SCREENS,
  getNinjaGardenMovementPolygons,
  getNinjaGardenMovementSegments,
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
    screens: GARDEN_SCREENS,
    isVertical: true,
    hasWalls: true,
    hasNinjas: true,
    hasEyeAdaptation: true
  },
  presets: NINJA_GARDEN_PRESETS,
  BackgroundComponent: NinjaGardenBackground,
  GatekeeperPropComponent: () => null,
  CampIcon: NinjaGardenCampIcon,
  getObstacleSegments: (_ents, _zones, _defeated, screens) =>
    getNinjaGardenMovementSegments(screens ?? GARDEN_SCREENS),
  getObstaclePolygons: (screens) =>
    getNinjaGardenMovementPolygons(screens ?? GARDEN_SCREENS),
  generatePuzzle: generateNinjaGardenPuzzle
};

export default ninjaGarden;
