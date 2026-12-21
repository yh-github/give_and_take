import { ShipwreckBackground, ShipwreckCampIcon, ShipwreckWaterOverlay } from './components.tsx';
import { createShipwreckEntityRenderer } from '../sea_shared/renderShipwreckEntity.tsx';
import shipwreckDefinition from './definition.ts';
import type { LevelDefinition } from '../../types/index.ts';

const shipwreck: LevelDefinition = {
  ...shipwreckDefinition,
  BackgroundComponent: ShipwreckBackground,
  WaterOverlayComponent: ShipwreckWaterOverlay,
  GatekeeperPropComponent: () => null,
  CampIcon: ShipwreckCampIcon,
  renderEntitySprite: createShipwreckEntityRenderer(0)
};

export default shipwreck;
