import { items, entities, mapNodes, sceneryNodes } from './data.ts';
import { HomeIslandBackground, HomeIslandCampIcon } from './components.tsx';
import { generateHomeIslandPuzzle } from './generator.ts';
import { HOME_ISLAND_PRESETS, DEFAULT_HOME_ISLAND_SETTINGS } from './presets.ts';
import type { LevelDefinition } from '../../types/index.ts';

const homeIsland: LevelDefinition = {
  id: 'home_island',
  name: 'Home Island',
  items,
  entities,
  mapNodes,
  sceneryNodes,
  campPos: { x: 50, y: 84 },
  presets: HOME_ISLAND_PRESETS,
  defaultSettings: DEFAULT_HOME_ISLAND_SETTINGS,
  mechanics: {
    hasCampChest: true
  },
  specialEntityTemplate: 'crab',
  BackgroundComponent: HomeIslandBackground,
  GatekeeperPropComponent: () => null,
  CampIcon: HomeIslandCampIcon,
  generatePuzzle: generateHomeIslandPuzzle
};

export default homeIsland;
