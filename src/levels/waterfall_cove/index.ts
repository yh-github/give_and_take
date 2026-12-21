import { CampIcon, WaterfallCoveBackground } from './components.tsx';
import { renderWaterfallCoveEntity, WaterfallForegroundOverlay } from './renderEntity.tsx';
import waterfallCoveDefinition from './definition.ts';
import type { LevelDefinition } from '../../types/index.ts';

const waterfallCove: LevelDefinition = {
  ...waterfallCoveDefinition,
  BackgroundComponent: WaterfallCoveBackground,
  ForegroundOverlayComponent: WaterfallForegroundOverlay,
  CampIcon,
  renderEntitySprite: renderWaterfallCoveEntity
};

export default waterfallCove;
