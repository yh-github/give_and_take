import { MAX_AIR } from '../../constants.ts';
import { items, entities, mapNodes, sceneryNodes } from './data.ts';
import {
  getShipwreckObstacleSegments,
  isInShipwreckAirPocket,
  SHIPWRECK_SCREENS_X,
  SHIPWRECK_SCREENS_Y
} from './geometry.ts';
import { generateShipwreckPuzzle } from './generator.ts';
import type { LevelDefinition } from '../../types/index.ts';

const shipwreckDefinition: LevelDefinition = {
  id: 'shipwreck',
  name: 'Ship Wreck',
  icon: '🚢',
  isLegacy: true,
  items,
  entities,
  mapNodes,
  sceneryNodes,
  campPos: { x: 17, y: 81 },
  mechanics: {
    campChest: { theme: 'anchor', titleKey: 'anchorChestTitle', fallbackTitle: 'Anchor Salvage Chest' },
    hasAir: true,
    maxAir: MAX_AIR,
    hasTransformation: true,
    startsTransformed: true,
    hasMurkyWater: true,
    hasDarkness: true,
    darknessType: 'radial',
    hasWalls: true,
    heroBobs: true,
    isVertical: true,
    screens: SHIPWRECK_SCREENS_Y,
    screensX: SHIPWRECK_SCREENS_X,
    yScaleOverride: 1
  },
  specialEntityTemplate: 'clam',
  getObstacleSegments: getShipwreckObstacleSegments,
  inferZone: (x, y) => {
    if (isInShipwreckAirPocket(x, y)) return 5;
    if (x >= 66 && y > 33 && y <= 64) return 4;
    if (x >= 52 && x < 66 && y <= 74) return 3;
    if (x >= 28 && x < 54 && y <= 80) return 2;
    return 1;
  },
  generatePuzzle: generateShipwreckPuzzle
};

export default shipwreckDefinition;
