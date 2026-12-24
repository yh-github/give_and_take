import { MAX_AIR } from '../../constants.ts';
import { items, entities, mapNodes, sceneryNodes } from './data.ts';
import { generateUnderwaterPuzzle } from './generator.ts';
import type { LevelDefinition } from '../../types/index.ts';

const underwaterDefinition: LevelDefinition = {
  id: 'underwater',
  name: 'Under the Sea',
  icon: '🤿',
  items,
  entities,
  mapNodes,
  sceneryNodes,
  campPos: { x: 50, y: 14 },
  mechanics: {
    campChest: { theme: 'raft', titleKey: 'raftChestTitle', fallbackTitle: 'Raft Storage Chest' },
    hasSchoolsOfFish: true,
    hasAir: true,
    maxAir: MAX_AIR,
    campArrivalMaxY: 20,
    hasTransformation: true,
    hasMurkyWater: true,
    heroBobs: true,
    isVertical: true,
    screens: 4.2
  },
  specialEntityTemplate: 'clam',
  inferZone: (_x, y) => (y < 37 ? 1 : y < 61 ? 2 : 3),
  generatePuzzle: generateUnderwaterPuzzle
};

export default underwaterDefinition;
