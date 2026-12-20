import { ShipwreckBackground, ShipwreckCampIcon } from './components.tsx';
import shipwreckDefinition from './definition.ts';
import type { LevelDefinition } from '../../types/index.ts';

const shipwreck: LevelDefinition = {
  ...shipwreckDefinition,
  BackgroundComponent: ShipwreckBackground,
  GatekeeperPropComponent: () => null,
  CampIcon: ShipwreckCampIcon
};

export default shipwreck;
