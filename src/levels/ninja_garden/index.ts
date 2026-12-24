import { NinjaGardenBackground, NinjaGardenCampIcon } from './components.tsx';
import { PhospheneSettingsPanel } from './phospheneControls.tsx';
import { renderNinjaGardenEntity } from './renderEntity.tsx';
import ninjaGardenDefinition from './definition.ts';
import type { LevelDefinition } from '../../types/index.ts';

const ninjaGarden: LevelDefinition = {
  ...ninjaGardenDefinition,
  BackgroundComponent: NinjaGardenBackground,
  GatekeeperPropComponent: () => null,
  CampIcon: NinjaGardenCampIcon,
  renderEntitySprite: renderNinjaGardenEntity,
  DebugVisualPanel: {
    label: '✨ Phosphenes',
    Component: PhospheneSettingsPanel
  }
};

export default ninjaGarden;
