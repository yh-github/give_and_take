import { DeepCaveBackground, CampIcon, DeepCaveRockSVG, ChasmSVG } from './components.tsx';
import deepCaveDefinition from './definition.ts';
import { generateDeepCaveAsync } from './workerClient.ts';
import type { LevelDefinition } from '../../types/index.ts';

const deepCave: LevelDefinition = {
  ...deepCaveDefinition,
  generatePuzzleAsync: (settings, { seed = null, signal }) => generateDeepCaveAsync(settings, { seed, signal }),
  BackgroundComponent: DeepCaveBackground,
  RockComponent: DeepCaveRockSVG,
  ChasmComponent: ChasmSVG,
  GatekeeperPropComponent: () => null,
  CampIcon
};

export default deepCave;
