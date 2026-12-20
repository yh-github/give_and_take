import { CampIcon, WaterfallCoveBackground } from './components.tsx';
import waterfallCoveDefinition from './definition.ts';
import type { LevelDefinition } from '../../types/index.ts';

const waterfallCove: LevelDefinition = {
  ...waterfallCoveDefinition,
  BackgroundComponent: WaterfallCoveBackground,
  CampIcon
};

export default waterfallCove;
