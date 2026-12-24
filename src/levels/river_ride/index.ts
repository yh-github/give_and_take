import type { LevelDefinition } from '../../types/index.ts';
import { NoBackground, renderHomeIslandEntity } from '../home_island/components.tsx';
import riverRideDefinition from './definition.ts';
import { RiverStage } from './RiverStage.tsx';

const riverRide: LevelDefinition = {
  ...riverRideDefinition,
  WorldStageComponent: RiverStage,
  BackgroundComponent: NoBackground,
  // No tent here: one is washed ashore with nothing
  CampIcon: NoBackground,
  renderEntitySprite: renderHomeIslandEntity
};

export default riverRide;
