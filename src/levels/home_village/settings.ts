import { createStepsAndDiggersSpec } from '../settingsSpec.ts';
import { RIVER_KNOB_DEFS, RIVER_PRESETS, detectRiverPresetId, normalizeRiverSettings } from './presets.ts';

export const homeVillageSettings = createStepsAndDiggersSpec({
  testIdPrefix: 'river',
  presets: RIVER_PRESETS,
  knobDefs: RIVER_KNOB_DEFS,
  detect: detectRiverPresetId,
  normalize: normalizeRiverSettings,
  diggerIcon: '🐶'
});
