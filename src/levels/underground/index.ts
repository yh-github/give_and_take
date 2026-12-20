import { CaveBackground, CampIcon, ChasmSVG, RockSVG } from './components.tsx';
import undergroundDefinition from './definition.ts';
import type { LevelDefinition } from '../../types/index.ts';

const underground: LevelDefinition = {
  ...undergroundDefinition,
  BackgroundComponent: CaveBackground,
  RockComponent: RockSVG,
  ChasmComponent: ChasmSVG,
  GatekeeperPropComponent: () => null,
  CampIcon
};

export default underground;
