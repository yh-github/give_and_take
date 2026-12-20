import { NinjaGardenBackground, NinjaGardenCampIcon } from './components.tsx';
import ninjaGardenDefinition from './definition.ts';
import type { LevelDefinition } from '../../types/index.ts';

const ninjaGarden: LevelDefinition = {
  ...ninjaGardenDefinition,
  BackgroundComponent: NinjaGardenBackground,
  GatekeeperPropComponent: () => null,
  CampIcon: NinjaGardenCampIcon
};

export default ninjaGarden;
