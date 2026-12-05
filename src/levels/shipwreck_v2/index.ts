import { MAX_AIR } from '../../constants.ts';
import { items, entities, mapNodes, sceneryNodes } from './data.ts';
import { ShipwreckV2Background, ShipwreckCampIcon } from './components.tsx';
import {
  SHIPWRECK_V2_CAMP_POS,
  SW2_SCREENS_X,
  SW2_SCREENS_Y,
  getShipwreckV2ObstacleSegments
} from './geometry.ts';
import { generateShipwreckV2Puzzle } from './generator.ts';
import type { LevelDefinition } from '../../types/index.ts';

const shipwreckV2: LevelDefinition = {
  id: 'shipwreck_v2',
  name: 'Ship Wreck v2',
  items,
  entities,
  mapNodes,
  sceneryNodes,
  campPos: { ...SHIPWRECK_V2_CAMP_POS },
  mechanics: {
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
    screensX: SW2_SCREENS_X,
    yScaleOverride: 1
  },
  specialEntityTemplate: 'clam',
  BackgroundComponent: ShipwreckV2Background,
  GatekeeperPropComponent: () => null,
  CampIcon: ShipwreckCampIcon,
  getObstacleSegments: getShipwreckV2ObstacleSegments,
  generatePuzzle: generateShipwreckV2Puzzle
};

export default shipwreckV2;
