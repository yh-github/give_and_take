import { MAX_AIR } from '../../constants.ts';
import { items, entities, mapNodes, sceneryNodes } from './data.ts';
import { generateUnderwaterPuzzle } from './generator.ts';
import type { LevelDefinition } from '../../types/index.ts';

const underwaterDefinition: LevelDefinition = {
  id: 'underwater',
  name: 'Under the Sea',
  items,
  entities,
  mapNodes,
  sceneryNodes,
  campPos: { x: 50, y: 14 },
  mechanics: {
    hasSchoolsOfFish: true,
    hasAir: true,
    maxAir: MAX_AIR,
    hasTransformation: true,
    hasMurkyWater: true,
    heroBobs: true,
    isVertical: true,
    screens: 4.2
  },
  specialEntityTemplate: 'clam',
  generatePuzzle: generateUnderwaterPuzzle
};

export default underwaterDefinition;
