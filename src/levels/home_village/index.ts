import { BridgeSVG, CampIcon, RiverBackground } from './components.tsx';
import homeVillageDefinition from './definition.ts';
import type { LevelDefinition } from '../../types/index.ts';

const homeVillage: LevelDefinition = {
  ...homeVillageDefinition,
  BackgroundComponent: RiverBackground,
  GatekeeperPropComponent: BridgeSVG,
  CampIcon
};

export default homeVillage;
