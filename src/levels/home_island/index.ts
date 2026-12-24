import { CampIcon, NoBackground, renderHomeIslandEntity } from './components.tsx';
import homeIslandDefinition from './definition.ts';
import { IslandStage } from './island/IslandStage.tsx';
import type { LevelDefinition } from '../../types/index.ts';

const homeIsland: LevelDefinition = {
  ...homeIslandDefinition,
  WorldStageComponent: IslandStage,
  BackgroundComponent: NoBackground,
  CampIcon,
  renderEntitySprite: renderHomeIslandEntity
};

export default homeIsland;
