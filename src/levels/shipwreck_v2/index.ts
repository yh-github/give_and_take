import { ShipwreckV2Background, ShipwreckCampIcon } from './components.tsx';
import shipwreckV2Definition from './definition.ts';
import type { LevelDefinition } from '../../types/index.ts';

const shipwreckV2: LevelDefinition = {
  ...shipwreckV2Definition,
  BackgroundComponent: ShipwreckV2Background,
  GatekeeperPropComponent: () => null,
  CampIcon: ShipwreckCampIcon
};

export default shipwreckV2;
