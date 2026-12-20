import { UnderwaterBackground, CampIcon } from './components.tsx';
import underwaterDefinition from './definition.ts';
import type { LevelDefinition } from '../../types/index.ts';

const underwater: LevelDefinition = {
  ...underwaterDefinition,
  BackgroundComponent: UnderwaterBackground,
  GatekeeperPropComponent: () => null,
  CampIcon
};

export default underwater;
