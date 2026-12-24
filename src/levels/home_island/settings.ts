import { createStepsAndDiggersSpec } from '../settingsSpec.ts';
import { detectHomeIslandPreset, HOME_ISLAND_KNOBS, HOME_ISLAND_PRESETS, normalizeHomeIslandSettings } from './presets.ts';

export const homeIslandSettings = createStepsAndDiggersSpec({
  testIdPrefix: 'home-island',
  presets: HOME_ISLAND_PRESETS,
  knobDefs: HOME_ISLAND_KNOBS,
  detect: detectHomeIslandPreset,
  normalize: normalizeHomeIslandSettings,
  diggerIcon: '🐶'
});
