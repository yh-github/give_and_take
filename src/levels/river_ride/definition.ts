import type { LevelDefinition } from '../../types/index.ts';
import { entities, items, mapNodes, START } from './data.ts';
import { generateRiverRidePuzzle } from './generator.ts';
import { DEFAULT_RIVER_RIDE_SETTINGS, RIVER_RIDE_PRESETS } from './presets.ts';

const riverRideDefinition: LevelDefinition = {
  id: 'river_ride',
  name: 'Down the River',
  icon: '🛶',
  items,
  entities,
  mapNodes,
  campPos: START,
  presets: RIVER_RIDE_PRESETS,
  defaultSettings: DEFAULT_RIVER_RIDE_SETTINGS,
  mechanics: { useIsotropicCoords: true, walksTerrain: true },
  specialEntityTemplate: 'dog',
  getObstaclePolygons: () => [],
  getObstacleSegments: () => [],
  generatePuzzle: generateRiverRidePuzzle
};

export default riverRideDefinition;
