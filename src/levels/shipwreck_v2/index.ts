import { ShipwreckV2Background, ShipwreckCampIcon, ShipwreckV2WaterOverlay } from './components.tsx';
import { createShipwreckEntityRenderer } from '../sea_shared/renderShipwreckEntity.tsx';
import shipwreckV2Definition from './definition.ts';
import type { LevelDefinition } from '../../types/index.ts';

const shipwreckV2: LevelDefinition = {
  ...shipwreckV2Definition,
  BackgroundComponent: ShipwreckV2Background,
  WaterOverlayComponent: ShipwreckV2WaterOverlay,
  GatekeeperPropComponent: () => null,
  CampIcon: ShipwreckCampIcon,
  renderEntitySprite: createShipwreckEntityRenderer(22)
};

export default shipwreckV2;
