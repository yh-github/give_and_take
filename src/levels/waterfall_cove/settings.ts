import { createStepsAndDiggersSpec } from '../settingsSpec.ts';
import {
  WATERFALL_KNOB_DEFS,
  WATERFALL_PRESETS,
  detectWaterfallPresetId,
  normalizeWaterfallSettings
} from './presets.ts';

export const waterfallCoveSettings = createStepsAndDiggersSpec({
  testIdPrefix: 'waterfall',
  presets: WATERFALL_PRESETS,
  knobDefs: WATERFALL_KNOB_DEFS,
  detect: detectWaterfallPresetId,
  normalize: normalizeWaterfallSettings
});
