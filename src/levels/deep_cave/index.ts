import { DeepCaveBackground, CampIcon, DeepCaveRockSVG, ChasmSVG } from './components.tsx';
import deepCaveDefinition from './definition.ts';
import type { LevelDefinition } from '../../types/index.ts';

const deepCave: LevelDefinition = {
  ...deepCaveDefinition,
  BackgroundComponent: DeepCaveBackground,
  RockComponent: DeepCaveRockSVG,
  ChasmComponent: ChasmSVG,
  GatekeeperPropComponent: () => null,
  CampIcon
};

export default deepCave;
