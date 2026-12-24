import { items, entities } from './data.ts';
import { getProceduralObstacleSegments } from '../../logic/visibility.ts';
import { generateDeepCavePuzzle } from './generator.ts';
import { DEEP_CAVE_PRESETS, DEFAULT_DEEP_CAVE_SETTINGS } from './presets.ts';
import type {
  LevelDefinition,
  MapNode,
  ProceduralGeometry,
  PuzzleEntity
} from '../../types/index.ts';

const deepCaveDefinition: LevelDefinition = {
  id: 'deep_cave',
  name: 'The Abyssal Descent',
  icon: '🔦',
  items,
  entities,
  mapNodes: [],
  sceneryNodes: [],
  campPos: { x: 50, y: 20 },
  presets: DEEP_CAVE_PRESETS,
  defaultSettings: DEFAULT_DEEP_CAVE_SETTINGS,
  mechanics: {
    isCaveType: true,
    hasPickaxe: true,
    hasDarkness: true,
    darknessType: 'radial',
    hasFog: false,
    isVertical: true,
    useIsotropicCoords: true,
    supportsProceduralWorker: true,
    screens: 3.4
  },
  specialEntityTemplate: 'mole',
  generatePuzzle: generateDeepCavePuzzle,
  getObstacleSegments: (
    puzzleEntities: ReadonlyArray<MapNode | PuzzleEntity>,
    unlockedZonesOrGeometry: readonly number[] | ProceduralGeometry | null | undefined,
    defeated: readonly string[] = [],
    _screens = 1,
    maybeGeometry: ProceduralGeometry | null = null
  ) => {
    const isFiveArgCall = maybeGeometry !== null || Array.isArray(unlockedZonesOrGeometry);
    const geometry = isFiveArgCall
      ? maybeGeometry
      : (unlockedZonesOrGeometry as ProceduralGeometry | null | undefined);
    const actualDefeated = Array.isArray(defeated) ? defeated : [];
    return getProceduralObstacleSegments(puzzleEntities, geometry, actualDefeated);
  }
};

export default deepCaveDefinition;
