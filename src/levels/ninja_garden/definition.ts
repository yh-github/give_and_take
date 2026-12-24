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
import { generateNinjaGardenPuzzle } from './generator.ts';
import { NINJA_GARDEN_PRESETS } from './presets.ts';
import type { LevelDefinition } from '../../types/index.ts';

const ninjaGardenDefinition: LevelDefinition = {
  id: 'ninja_garden',
  name: 'Ninja Stone Garden',
  icon: '🥷',
  items,
  entities,
  mapNodes,
  sceneryNodes,
  campPos: TEA_PAVILION_CAMP,
  mechanics: {
    campChest: { theme: 'pavilion', titleKey: 'pavilionChestTitle', fallbackTitle: 'Pavilion Storage Chest' },
    screens: GARDEN_SCREENS,
    isVertical: true,
    hasWalls: true,
    hasNinjas: true,
    hasEyeAdaptation: true
  },
  presets: NINJA_GARDEN_PRESETS,
  getObstacleSegments: (_ents, _zones, _defeated, screens) =>
    getNinjaGardenMovementSegments(screens ?? GARDEN_SCREENS),
  getObstaclePolygons: (screens) =>
    getNinjaGardenMovementPolygons(screens ?? GARDEN_SCREENS),
  generatePuzzle: generateNinjaGardenPuzzle
};

export default ninjaGardenDefinition;
