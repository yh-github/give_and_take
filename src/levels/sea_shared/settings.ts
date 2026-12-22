import { createStepsAndDiggersSpec } from '../settingsSpec.ts';
import { SEA_KNOB_DEFS, SEA_PRESETS, detectSeaPresetId, normalizeSeaSettings } from './presets.ts';

/** All three sea levels share one set of presets. */
export const seaSettings = createStepsAndDiggersSpec({
  testIdPrefix: 'sea',
  presets: SEA_PRESETS,
  knobDefs: SEA_KNOB_DEFS,
  detect: detectSeaPresetId,
  normalize: normalizeSeaSettings,
  diggerIcon: '🐙'
});
