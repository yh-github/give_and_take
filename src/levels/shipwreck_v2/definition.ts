import { MAX_AIR } from '../../constants.ts';
import { items, entities, mapNodes, sceneryNodes } from './data.ts';
import {
  SHIPWRECK_V2_CAMP_POS,
  SW2_SCREENS_X,
  SW2_SCREENS_Y,
  getShipwreckV2ObstacleSegments
} from './geometry.ts';
import { generateShipwreckV2Puzzle } from './generator.ts';
import type { LevelDefinition } from '../../types/index.ts';

const shipwreckV2Definition: LevelDefinition = {
  id: 'shipwreck_v2',
  name: 'Ship Wreck v2',
  icon: '⚓',
  items,
  entities,
  mapNodes,
  sceneryNodes,
  campPos: { ...SHIPWRECK_V2_CAMP_POS },
  mechanics: {
    campChest: { theme: 'anchor', titleKey: 'anchorChestTitle', fallbackTitle: 'Anchor Salvage Chest' },
    hasAir: true,
    maxAir: MAX_AIR,
    hasSchoolsOfFish: true,
    hasTransformation: true,
    startsTransformed: true,
    hasMurkyWater: true,
    hasDarkness: true,
    darknessType: 'radial',
    hasWalls: true,
    heroBobs: true,
    isVertical: true,
    useIsotropicCoords: true,
    screens: SW2_SCREENS_Y,
    screensX: SW2_SCREENS_X
  },
  specialEntityTemplate: 'clam',
  getObstacleSegments: getShipwreckV2ObstacleSegments,
  generatePuzzle: generateShipwreckV2Puzzle
};

export default shipwreckV2Definition;
