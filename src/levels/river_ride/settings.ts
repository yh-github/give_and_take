import { createStepsAndDiggersSpec } from '../settingsSpec.ts';
import { detectRiverRidePreset, normalizeRiverRideSettings, RIVER_RIDE_KNOBS, RIVER_RIDE_PRESETS } from './presets.ts';

export const riverRideSettings = createStepsAndDiggersSpec({
  testIdPrefix: 'river-ride',
  presets: RIVER_RIDE_PRESETS,
  knobDefs: RIVER_RIDE_KNOBS,
  detect: detectRiverRidePreset,
  normalize: normalizeRiverRideSettings,
  diggerIcon: '🐶'
});
