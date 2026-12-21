import { UnderwaterBackground, UnderwaterWaterOverlay, CampIcon } from './components.tsx';
import { renderUnderwaterEntity } from './renderEntity.tsx';
import underwaterDefinition from './definition.ts';
import type { LevelDefinition } from '../../types/index.ts';

const underwater: LevelDefinition = {
  ...underwaterDefinition,
  BackgroundComponent: UnderwaterBackground,
  WaterOverlayComponent: UnderwaterWaterOverlay,
  GatekeeperPropComponent: () => null,
  CampIcon,
  renderEntitySprite: renderUnderwaterEntity
};

export default underwater;
